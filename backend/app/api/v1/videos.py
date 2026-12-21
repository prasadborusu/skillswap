import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.notifications import create_notification
from app.core.security import get_current_user, require_roles
from app.core.storage import create_presigned_download
from app.models.skill import SkillVideo, VideoStatus
from app.models.user import StudentProfile, User, UserRole
from app.schemas.common import PaginatedResponse
from app.schemas.skill import SkillVideoCreate, SkillVideoOut, SkillVideoReview
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["Skill Videos"])


def _serialize_video(db: Session, vid: SkillVideo) -> SkillVideoOut:
    uploader = db.get(User, vid.uploader_id)
    profile = db.scalar(select(StudentProfile).where(StudentProfile.user_id == vid.uploader_id))
    return SkillVideoOut(
        id=vid.id,
        uploader_id=vid.uploader_id,
        uploader_name=uploader.full_name if uploader else "Student",
        uploader_department=profile.department if profile else None,
        title=vid.title,
        description=vid.description,
        skill_name=vid.skill_name,
        category=vid.category,
        video_key=vid.video_key,
        video_url=create_presigned_download(vid.video_key),
        thumbnail_url=create_presigned_download(vid.thumbnail_key) if vid.thumbnail_key else None,
        status=vid.status,
        admin_remarks=vid.admin_remarks,
        views_count=vid.views_count,
        created_at=vid.created_at,
    )


@router.get("/videos", response_model=PaginatedResponse[SkillVideoOut])
def list_public_videos(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    skill: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(SkillVideo).where(SkillVideo.status == VideoStatus.APPROVED)
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where((SkillVideo.title.ilike(term)) | (SkillVideo.skill_name.ilike(term)))
    if category:
        stmt = stmt.where(SkillVideo.category.ilike(f"%{category.strip()}%"))
    if skill:
        stmt = stmt.where(SkillVideo.skill_name.ilike(f"%{skill.strip()}%"))

    all_videos = db.scalars(stmt.order_by(SkillVideo.created_at.desc())).all()
    total = len(all_videos)
    start = (page - 1) * page_size
    return PaginatedResponse(
        items=[_serialize_video(db, v) for v in all_videos[start : start + page_size]],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/videos/mine", response_model=list[SkillVideoOut])
def list_my_videos(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    videos = db.scalars(
        select(SkillVideo)
        .where(SkillVideo.uploader_id == current_user.id)
        .order_by(SkillVideo.created_at.desc())
    ).all()
    return [_serialize_video(db, v) for v in videos]


@router.get("/videos/{video_id}", response_model=SkillVideoOut)
def get_video(
    video_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vid = db.get(SkillVideo, video_id)
    if not vid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    if vid.status != VideoStatus.APPROVED and current_user.role != UserRole.ADMIN and vid.uploader_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    if vid.status == VideoStatus.APPROVED:
        vid.views_count += 1
        db.commit()
        db.refresh(vid)
    return _serialize_video(db, vid)


@router.post("/videos", response_model=SkillVideoOut, status_code=status.HTTP_201_CREATED)
def upload_skill_video(
    payload: SkillVideoCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    vid = SkillVideo(
        uploader_id=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        skill_name=payload.skill_name.strip(),
        category=payload.category.strip(),
        video_key=payload.video_key,
        thumbnail_key=payload.thumbnail_key,
        status=VideoStatus.PENDING,
    )
    db.add(vid)
    db.commit()
    db.refresh(vid)
    return _serialize_video(db, vid)


@router.get("/admin/videos", response_model=list[SkillVideoOut])
def admin_list_videos(
    status_filter: Optional[VideoStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    stmt = select(SkillVideo)
    if status_filter:
        stmt = stmt.where(SkillVideo.status == status_filter)
    videos = db.scalars(stmt.order_by(SkillVideo.created_at.desc())).all()
    return [_serialize_video(db, v) for v in videos]


@router.post("/admin/videos/{video_id}/approve", response_model=SkillVideoOut)
def admin_approve_video(
    video_id: uuid.UUID,
    payload: SkillVideoReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    vid = db.get(SkillVideo, video_id)
    if not vid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    vid.status = VideoStatus.APPROVED
    vid.admin_remarks = payload.admin_remarks
    vid.reviewed_by = current_user.id

    uploader = db.get(User, vid.uploader_id)
    if uploader:
        create_notification(
            db,
            user_id=uploader.id,
            notif_type="VIDEO_APPROVED",
            title="Skill Video Approved!",
            message=f"Your skill video '{vid.title}' is now public on SkillSwap.",
            link="/videos",
            email_to=uploader.email,
        )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="APPROVE_SKILL_VIDEO",
        entity_type="skill_video",
        entity_id=str(vid.id),
        details={"title": vid.title},
    )
    db.commit()
    db.refresh(vid)
    return _serialize_video(db, vid)


@router.post("/admin/videos/{video_id}/reject", response_model=SkillVideoOut)
def admin_reject_video(
    video_id: uuid.UUID,
    payload: SkillVideoReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    vid = db.get(SkillVideo, video_id)
    if not vid:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Video not found")
    vid.status = VideoStatus.REJECTED
    vid.admin_remarks = payload.admin_remarks
    vid.reviewed_by = current_user.id

    uploader = db.get(User, vid.uploader_id)
    if uploader:
        create_notification(
            db,
            user_id=uploader.id,
            notif_type="VIDEO_REJECTED",
            title="Skill Video Needs Changes",
            message=f"Your video '{vid.title}' was not approved. Remarks: {payload.admin_remarks or 'None'}",
            link="/videos",
            email_to=uploader.email,
        )
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="REJECT_SKILL_VIDEO",
        entity_type="skill_video",
        entity_id=str(vid.id),
        details={"remarks": payload.admin_remarks},
    )
    db.commit()
    db.refresh(vid)
    return _serialize_video(db, vid)
