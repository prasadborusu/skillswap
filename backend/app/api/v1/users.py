from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload
from app.core.database import get_db
from app.core.security import get_current_user
from app.models.hub import HubMember
from app.models.skill import SkillExchangeRequest, StudentSkill
from app.models.user import StudentProfile, TeacherProfile, User, UserRole, UserStatus
from app.schemas.common import MessageResponse
from app.schemas.user import ProfileUpdateRequest, UserOut

router = APIRouter(prefix="/users", tags=["Users & Profiles"])


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = db.scalar(
        select(User)
        .options(joinedload(User.student_profile), joinedload(User.teacher_profile))
        .where(User.id == current_user.id)
    )
    return user


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: ProfileUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.avatar_key is not None:
        current_user.avatar_key = payload.avatar_key

    if current_user.role == UserRole.STUDENT:
        profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == current_user.id))
        if not profile:
            profile = StudentProfile(user_id=current_user.id)
            db.add(profile)
        if payload.department is not None:
            profile.department = payload.department
        if payload.year_of_study is not None:
            profile.year_of_study = payload.year_of_study
        if payload.bio is not None:
            profile.bio = payload.bio
        if payload.availability is not None:
            profile.availability = payload.availability
        if payload.preferred_format is not None:
            profile.preferred_format = payload.preferred_format
    elif current_user.role == UserRole.TEACHER:
        profile = db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == current_user.id))
        if not profile:
            profile = TeacherProfile(user_id=current_user.id)
            db.add(profile)
        if payload.department is not None:
            profile.department = payload.department
        if payload.designation is not None:
            profile.designation = payload.designation
        if payload.bio is not None:
            profile.bio = payload.bio
        if payload.expertise is not None:
            profile.expertise = payload.expertise

    db.commit()
    return get_me(current_user, db)


@router.get("/me/export")
def export_my_data(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    skills = db.scalars(select(StudentSkill).where(StudentSkill.user_id == current_user.id)).all()
    requests = db.scalars(
        select(SkillExchangeRequest).where(
            (SkillExchangeRequest.sender_id == current_user.id)
            | (SkillExchangeRequest.receiver_id == current_user.id)
        )
    ).all()
    hubs = db.scalars(select(HubMember).where(HubMember.student_id == current_user.id)).all()
    return {
        "user": {
            "id": str(current_user.id),
            "email": current_user.email,
            "full_name": current_user.full_name,
            "role": current_user.role.value,
            "created_at": current_user.created_at.isoformat(),
        },
        "skills_count": len(skills),
        "exchange_requests_count": len(requests),
        "hub_memberships_count": len(hubs),
    }


@router.delete("/me", response_model=MessageResponse)
def delete_my_account(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    current_user.status = UserStatus.DELETED
    current_user.deleted_at = datetime.now(timezone.utc)
    current_user.full_name = f"Deleted User {str(current_user.id)[:8]}"
    current_user.email = f"deleted-{current_user.id}@anonymized.local"
    db.commit()
    return MessageResponse(message="Account deleted and anonymized successfully")
