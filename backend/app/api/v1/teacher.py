import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.api.v1.hubs import serialize_hub
from app.core.database import get_db
from app.core.security import require_roles, verify_teacher_hub_access
from app.models.hub import (
    Hub,
    HubMember,
    HubMemberStatus,
    HubQuestion,
    HubResource,
    HubTeacher,
    StudySession,
)
from app.models.user import StudentProfile, User, UserRole
from app.schemas.hub import HubMemberOut, HubOut, HubQuestionOut, HubTeacherUpdate

router = APIRouter(prefix="/teacher", tags=["Teacher Workspace"])


@router.get("/dashboard")
def teacher_dashboard(
    current_user: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    hub_ids = db.scalars(
        select(HubTeacher.hub_id).where(HubTeacher.teacher_id == current_user.id)
    ).all()
    if not hub_ids:
        return {
            "assigned_hubs_count": 0,
            "total_students": 0,
            "pending_questions": 0,
            "total_resources": 0,
            "upcoming_sessions": 0,
        }
    total_students = db.scalar(
        select(func.count(HubMember.id)).where(
            HubMember.hub_id.in_(hub_ids), HubMember.status == HubMemberStatus.ACTIVE
        )
    ) or 0
    pending_questions = db.scalar(
        select(func.count(HubQuestion.id)).where(
            HubQuestion.hub_id.in_(hub_ids), HubQuestion.is_resolved.is_(False)
        )
    ) or 0
    total_resources = db.scalar(
        select(func.count(HubResource.id)).where(HubResource.hub_id.in_(hub_ids))
    ) or 0
    upcoming_sessions = db.scalar(
        select(func.count(StudySession.id)).where(StudySession.hub_id.in_(hub_ids))
    ) or 0

    return {
        "assigned_hubs_count": len(hub_ids),
        "total_students": total_students,
        "pending_questions": pending_questions,
        "total_resources": total_resources,
        "upcoming_sessions": upcoming_sessions,
    }


@router.get("/hubs", response_model=list[HubOut])
def get_my_assigned_hubs(
    current_user: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    hubs = db.scalars(
        select(Hub)
        .join(HubTeacher, HubTeacher.hub_id == Hub.id)
        .where(HubTeacher.teacher_id == current_user.id, Hub.deleted_at.is_(None))
        .order_by(Hub.created_at.desc())
    ).all()
    return [serialize_hub(db, h, current_user.id) for h in hubs]


@router.patch("/hubs/{hub_id}", response_model=HubOut)
def update_assigned_hub(
    hub_id: uuid.UUID,
    payload: HubTeacherUpdate,
    current_user: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub not found")
    if payload.description is not None:
        hub.description = payload.description
    if payload.category is not None:
        hub.category = payload.category
    db.commit()
    db.refresh(hub)
    return serialize_hub(db, hub, current_user.id)


@router.get("/hubs/{hub_id}/students", response_model=list[HubMemberOut])
def get_assigned_hub_students(
    hub_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    rows = db.execute(
        select(HubMember, User, StudentProfile)
        .join(User, HubMember.student_id == User.id)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .where(HubMember.hub_id == hub_id, HubMember.status == HubMemberStatus.ACTIVE)
    ).all()
    return [
        HubMemberOut(
            student_id=u.id,
            full_name=u.full_name,
            email=u.email,
            department=sp.department if sp else None,
            joined_at=hm.created_at,
        )
        for hm, u, sp in rows
    ]


@router.get("/hubs/{hub_id}/questions", response_model=list[HubQuestionOut])
def get_assigned_hub_questions(
    hub_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.TEACHER)),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    from app.api.v1.hubs import list_questions

    return list_questions(hub_id=hub_id, current_user=current_user, db=db)
