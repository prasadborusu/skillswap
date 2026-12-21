import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models.skill import ProficiencyLevel, Skill, SkillCategory, SkillType, StudentSkill
from app.models.user import StudentProfile, User, UserRole, UserStatus
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.skill import SkillCategoryOut, SkillMatchOut, SkillOut, StudentSkillCreate, StudentSkillOut

router = APIRouter(prefix="/skills", tags=["Skills & Matching"])


def _get_or_create_skill(db: Session, skill_name: str, category_name: str) -> tuple[Skill, SkillCategory]:
    cat_name = category_name.strip()
    category = db.scalar(select(SkillCategory).where(SkillCategory.name.ilike(cat_name)))
    if not category:
        category = SkillCategory(name=cat_name)
        db.add(category)
        db.flush()

    s_name = skill_name.strip()
    skill = db.scalar(select(Skill).where(Skill.name.ilike(s_name)))
    if not skill:
        skill = Skill(category_id=category.id, name=s_name)
        db.add(skill)
        db.flush()
    else:
        category = db.get(SkillCategory, skill.category_id) or category
    return skill, category


def _to_student_skill_out(ss: StudentSkill, skill: Skill, category: SkillCategory) -> StudentSkillOut:
    return StudentSkillOut(
        id=ss.id,
        user_id=ss.user_id,
        skill_id=ss.skill_id,
        skill_name=skill.name,
        category_name=category.name,
        skill_type=ss.skill_type,
        proficiency_level=ss.proficiency_level,
        description=ss.description,
        preferred_format=ss.preferred_format,
        availability=ss.availability,
        created_at=ss.created_at,
    )


def _list_my_skills(db: Session, user_id: uuid.UUID, skill_type: SkillType) -> list[StudentSkillOut]:
    rows = db.execute(
        select(StudentSkill, Skill, SkillCategory)
        .join(Skill, StudentSkill.skill_id == Skill.id)
        .join(SkillCategory, Skill.category_id == SkillCategory.id)
        .where(StudentSkill.user_id == user_id, StudentSkill.skill_type == skill_type)
        .order_by(StudentSkill.created_at.desc())
    ).all()
    return [_to_student_skill_out(ss, sk, cat) for ss, sk, cat in rows]


def _add_my_skill(
    db: Session, user_id: uuid.UUID, skill_type: SkillType, payload: StudentSkillCreate
) -> StudentSkillOut:
    skill, category = _get_or_create_skill(db, payload.skill_name, payload.category_name)
    existing = db.scalar(
        select(StudentSkill).where(
            StudentSkill.user_id == user_id,
            StudentSkill.skill_id == skill.id,
            StudentSkill.skill_type == skill_type,
        )
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Skill already added to this list")

    ss = StudentSkill(
        user_id=user_id,
        skill_id=skill.id,
        skill_type=skill_type,
        proficiency_level=payload.proficiency_level,
        description=payload.description,
        preferred_format=payload.preferred_format,
        availability=payload.availability,
    )
    db.add(ss)
    db.commit()
    db.refresh(ss)
    return _to_student_skill_out(ss, skill, category)


def _delete_my_skill(db: Session, user_id: uuid.UUID, student_skill_id: uuid.UUID, skill_type: SkillType) -> MessageResponse:
    ss = db.scalar(
        select(StudentSkill).where(
            StudentSkill.id == student_skill_id,
            StudentSkill.user_id == user_id,
            StudentSkill.skill_type == skill_type,
        )
    )
    if not ss:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill entry not found")
    db.delete(ss)
    db.commit()
    return MessageResponse(message="Skill removed")


@router.get("/categories", response_model=list[SkillCategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.scalars(select(SkillCategory).order_by(SkillCategory.name)).all()


@router.get("", response_model=list[SkillOut])
def list_skills(q: Optional[str] = Query(default=None), db: Session = Depends(get_db)):
    stmt = select(Skill)
    if q:
        stmt = stmt.where(Skill.name.ilike(f"%{q.strip()}%"))
    return db.scalars(stmt.order_by(Skill.name).limit(100)).all()


@router.get("/offered", response_model=list[StudentSkillOut])
def get_offered_skills(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _list_my_skills(db, current_user.id, SkillType.TEACH)


@router.post("/offered", response_model=StudentSkillOut, status_code=status.HTTP_201_CREATED)
def add_offered_skill(
    payload: StudentSkillCreate,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _add_my_skill(db, current_user.id, SkillType.TEACH, payload)


@router.delete("/offered/{student_skill_id}", response_model=MessageResponse)
def delete_offered_skill(
    student_skill_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _delete_my_skill(db, current_user.id, student_skill_id, SkillType.TEACH)


@router.get("/wanted", response_model=list[StudentSkillOut])
def get_wanted_skills(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _list_my_skills(db, current_user.id, SkillType.LEARN)


@router.post("/wanted", response_model=StudentSkillOut, status_code=status.HTTP_201_CREATED)
def add_wanted_skill(
    payload: StudentSkillCreate,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _add_my_skill(db, current_user.id, SkillType.LEARN, payload)


@router.delete("/wanted/{student_skill_id}", response_model=MessageResponse)
def delete_wanted_skill(
    student_skill_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    return _delete_my_skill(db, current_user.id, student_skill_id, SkillType.LEARN)


@router.get("/matches", response_model=PaginatedResponse[SkillMatchOut])
def find_skill_matches(
    skill: Optional[str] = Query(default=None),
    proficiency: Optional[ProficiencyLevel] = Query(default=None),
    department: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    """Rule-based PostgreSQL skill matching engine prioritizing mutual exchanges."""
    my_skills = db.execute(
        select(StudentSkill, Skill)
        .join(Skill, StudentSkill.skill_id == Skill.id)
        .where(StudentSkill.user_id == current_user.id)
    ).all()
    my_teach_names = {sk.name.lower() for ss, sk in my_skills if ss.skill_type == SkillType.TEACH}
    my_learn_names = {sk.name.lower() for ss, sk in my_skills if ss.skill_type == SkillType.LEARN}

    stmt = (
        select(User, StudentProfile)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .where(
            User.role == UserRole.STUDENT,
            User.status == UserStatus.ACTIVE,
            User.deleted_at.is_(None),
            User.id != current_user.id,
        )
    )
    if department:
        stmt = stmt.where(StudentProfile.department.ilike(f"%{department.strip()}%"))

    candidates = db.execute(stmt).all()
    results: list[SkillMatchOut] = []

    for candidate, profile in candidates:
        cand_rows = db.execute(
            select(StudentSkill, Skill)
            .join(Skill, StudentSkill.skill_id == Skill.id)
            .where(StudentSkill.user_id == candidate.id)
        ).all()

        if proficiency:
            has_prof = any(
                ss.skill_type == SkillType.TEACH and ss.proficiency_level == proficiency
                for ss, _ in cand_rows
            )
            if not has_prof:
                continue

        cand_teach = [sk.name for ss, sk in cand_rows if ss.skill_type == SkillType.TEACH]
        cand_learn = [sk.name for ss, sk in cand_rows if ss.skill_type == SkillType.LEARN]

        if skill:
            q = skill.strip().lower()
            if not any(q in s.lower() for s in cand_teach):
                continue

        matched_teach = [s for s in cand_teach if s.lower() in my_learn_names]
        matched_learn = [s for s in cand_learn if s.lower() in my_teach_names]
        is_mutual = bool(matched_teach and matched_learn)
        score = (len(matched_teach) * 3) + (len(matched_learn) * 2) + (5 if is_mutual else 0)
        if not skill and score == 0 and not cand_teach:
            continue

        results.append(
            SkillMatchOut(
                student_id=candidate.id,
                full_name=candidate.full_name,
                department=profile.department if profile else None,
                year_of_study=profile.year_of_study if profile else None,
                can_teach=cand_teach,
                wants_to_learn=cand_learn,
                matched_teach_skills=matched_teach,
                matched_learn_skills=matched_learn,
                is_mutual_match=is_mutual,
                match_score=score,
            )
        )

    results.sort(key=lambda item: (item.is_mutual_match, item.match_score, item.full_name), reverse=True)
    total = len(results)
    start = (page - 1) * page_size
    return PaginatedResponse(
        items=results[start : start + page_size],
        total=total,
        page=page,
        page_size=page_size,
    )
