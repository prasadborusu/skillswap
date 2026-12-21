import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.notifications import create_notification
from app.core.security import get_current_user, require_roles, verify_teacher_hub_access
from app.core.storage import create_presigned_download
from app.models.hub import (
    Hub,
    HubAnnouncement,
    HubAnswer,
    HubMember,
    HubMemberStatus,
    HubQuestion,
    HubResource,
    HubStatus,
    HubTeacher,
    StudySession,
)
from app.models.user import StudentProfile, TeacherProfile, User, UserRole
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.hub import (
    HubAnnouncementCreate,
    HubAnnouncementOut,
    HubAnswerCreate,
    HubAnswerOut,
    HubMemberOut,
    HubOut,
    HubQuestionCreate,
    HubQuestionModerate,
    HubQuestionOut,
    HubResourceCreate,
    HubResourceOut,
    HubTeacherInfo,
    StudySessionCreate,
    StudySessionOut,
)

router = APIRouter(prefix="/hubs", tags=["Learning Hubs"])


def serialize_hub(db: Session, hub: Hub, current_user_id: Optional[uuid.UUID] = None) -> HubOut:
    member_count = db.scalar(
        select(func.count(HubMember.id)).where(
            HubMember.hub_id == hub.id, HubMember.status == HubMemberStatus.ACTIVE
        )
    ) or 0
    is_member = False
    if current_user_id:
        is_member = bool(
            db.scalar(
                select(HubMember.id).where(
                    HubMember.hub_id == hub.id,
                    HubMember.student_id == current_user_id,
                    HubMember.status == HubMemberStatus.ACTIVE,
                )
            )
        )
    teacher_rows = db.execute(
        select(User, TeacherProfile)
        .join(HubTeacher, HubTeacher.teacher_id == User.id)
        .outerjoin(TeacherProfile, TeacherProfile.user_id == User.id)
        .where(HubTeacher.hub_id == hub.id)
    ).all()
    teachers = [
        HubTeacherInfo(
            id=u.id,
            full_name=u.full_name,
            email=u.email,
            department=tp.department if tp else None,
        )
        for u, tp in teacher_rows
    ]
    return HubOut(
        id=hub.id,
        name=hub.name,
        description=hub.description,
        category=hub.category,
        cover_image_key=hub.cover_image_key,
        status=hub.status,
        max_capacity=hub.max_capacity,
        member_count=member_count,
        is_member=is_member,
        assigned_teachers=teachers,
        created_at=hub.created_at,
    )


def _ensure_hub_participant(db: Session, hub_id: uuid.UUID, user: User) -> Hub:
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning Hub not found")
    if user.role == UserRole.ADMIN:
        return hub
    if user.role == UserRole.TEACHER:
        verify_teacher_hub_access(db, user, hub_id)
        return hub
    membership = db.scalar(
        select(HubMember).where(
            HubMember.hub_id == hub_id,
            HubMember.student_id == user.id,
            HubMember.status == HubMemberStatus.ACTIVE,
        )
    )
    if not membership:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Join this hub to participate")
    return hub


@router.get("", response_model=PaginatedResponse[HubOut])
def list_hubs(
    q: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Hub).where(Hub.deleted_at.is_(None), Hub.status == HubStatus.ACTIVE)
    if q:
        stmt = stmt.where(Hub.name.ilike(f"%{q.strip()}%"))
    if category:
        stmt = stmt.where(Hub.category.ilike(f"%{category.strip()}%"))

    all_hubs = db.scalars(stmt.order_by(Hub.created_at.desc())).all()
    total = len(all_hubs)
    start = (page - 1) * page_size
    page_hubs = all_hubs[start : start + page_size]
    return PaginatedResponse(
        items=[serialize_hub(db, h, current_user.id) for h in page_hubs],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/{hub_id}", response_model=HubOut)
def get_hub(hub_id: uuid.UUID, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning Hub not found")
    return serialize_hub(db, hub, current_user.id)


@router.post("/{hub_id}/join", response_model=MessageResponse)
def join_hub(
    hub_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None or hub.status != HubStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active Learning Hub not found")

    existing = db.scalar(
        select(HubMember).where(HubMember.hub_id == hub_id, HubMember.student_id == current_user.id)
    )
    if existing and existing.status == HubMemberStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Already a member of this hub")

    if hub.max_capacity is not None:
        count = db.scalar(
            select(func.count(HubMember.id)).where(
                HubMember.hub_id == hub_id, HubMember.status == HubMemberStatus.ACTIVE
            )
        ) or 0
        if count >= hub.max_capacity:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hub has reached maximum capacity")

    if existing:
        existing.status = HubMemberStatus.ACTIVE
    else:
        db.add(HubMember(hub_id=hub_id, student_id=current_user.id, status=HubMemberStatus.ACTIVE))
    db.commit()
    return MessageResponse(message="Joined Learning Hub successfully")


@router.post("/{hub_id}/leave", response_model=MessageResponse)
def leave_hub(
    hub_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    membership = db.scalar(
        select(HubMember).where(
            HubMember.hub_id == hub_id,
            HubMember.student_id == current_user.id,
            HubMember.status == HubMemberStatus.ACTIVE,
        )
    )
    if not membership:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Membership not found")
    membership.status = HubMemberStatus.LEFT
    db.commit()
    return MessageResponse(message="Left Learning Hub")


@router.get("/{hub_id}/members", response_model=list[HubMemberOut])
def list_hub_members(
    hub_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Learning Hub not found")
    rows = db.execute(
        select(HubMember, User, StudentProfile)
        .join(User, HubMember.student_id == User.id)
        .outerjoin(StudentProfile, StudentProfile.user_id == User.id)
        .where(HubMember.hub_id == hub_id, HubMember.status == HubMemberStatus.ACTIVE)
        .order_by(HubMember.created_at.desc())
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


@router.get("/{hub_id}/announcements", response_model=list[HubAnnouncementOut])
def list_announcements(
    hub_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(HubAnnouncement, User)
        .join(User, HubAnnouncement.author_id == User.id)
        .where(HubAnnouncement.hub_id == hub_id)
        .order_by(HubAnnouncement.is_pinned.desc(), HubAnnouncement.created_at.desc())
    ).all()
    return [
        HubAnnouncementOut(
            id=a.id,
            hub_id=a.hub_id,
            author_id=a.author_id,
            author_name=u.full_name,
            title=a.title,
            content=a.content,
            is_pinned=a.is_pinned,
            created_at=a.created_at,
        )
        for a, u in rows
    ]


@router.post("/{hub_id}/announcements", response_model=HubAnnouncementOut, status_code=status.HTTP_201_CREATED)
def create_announcement(
    hub_id: uuid.UUID,
    payload: HubAnnouncementCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    ann = HubAnnouncement(
        hub_id=hub_id,
        author_id=current_user.id,
        title=payload.title,
        content=payload.content,
        is_pinned=payload.is_pinned,
    )
    db.add(ann)

    member_ids = db.scalars(
        select(HubMember.student_id).where(
            HubMember.hub_id == hub_id, HubMember.status == HubMemberStatus.ACTIVE
        )
    ).all()
    for mid in member_ids:
        create_notification(
            db,
            user_id=mid,
            notif_type="HUB_ANNOUNCEMENT",
            title=f"Hub Announcement: {payload.title}",
            message=payload.content[:200],
            link=f"/hubs/{hub_id}",
        )
    db.commit()
    db.refresh(ann)
    return HubAnnouncementOut(
        id=ann.id,
        hub_id=ann.hub_id,
        author_id=ann.author_id,
        author_name=current_user.full_name,
        title=ann.title,
        content=ann.content,
        is_pinned=ann.is_pinned,
        created_at=ann.created_at,
    )


@router.get("/{hub_id}/questions", response_model=list[HubQuestionOut])
def list_questions(
    hub_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q_rows = db.execute(
        select(HubQuestion, User)
        .join(User, HubQuestion.author_id == User.id)
        .where(HubQuestion.hub_id == hub_id)
        .order_by(HubQuestion.created_at.desc())
    ).all()
    out: list[HubQuestionOut] = []
    for q, qu in q_rows:
        ans_rows = db.execute(
            select(HubAnswer, User)
            .join(User, HubAnswer.author_id == User.id)
            .where(HubAnswer.question_id == q.id)
            .order_by(HubAnswer.created_at.asc())
        ).all()
        out.append(
            HubQuestionOut(
                id=q.id,
                hub_id=q.hub_id,
                author_id=q.author_id,
                author_name=qu.full_name,
                title=q.title,
                body=q.body,
                is_resolved=q.is_resolved,
                is_locked=q.is_locked,
                answers=[
                    HubAnswerOut(
                        id=a.id,
                        question_id=a.question_id,
                        author_id=a.author_id,
                        author_name=au.full_name,
                        author_role=au.role.value,
                        body=a.body,
                        is_accepted=a.is_accepted,
                        created_at=a.created_at,
                    )
                    for a, au in ans_rows
                ],
                created_at=q.created_at,
            )
        )
    return out


@router.post("/{hub_id}/questions", response_model=HubQuestionOut, status_code=status.HTTP_201_CREATED)
def ask_question(
    hub_id: uuid.UUID,
    payload: HubQuestionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _ensure_hub_participant(db, hub_id, current_user)
    q = HubQuestion(
        hub_id=hub_id,
        author_id=current_user.id,
        title=payload.title,
        body=payload.body,
    )
    db.add(q)
    db.commit()
    db.refresh(q)
    return HubQuestionOut(
        id=q.id,
        hub_id=q.hub_id,
        author_id=q.author_id,
        author_name=current_user.full_name,
        title=q.title,
        body=q.body,
        is_resolved=q.is_resolved,
        is_locked=q.is_locked,
        answers=[],
        created_at=q.created_at,
    )


@router.post("/{hub_id}/questions/{question_id}/answers", response_model=HubAnswerOut, status_code=status.HTTP_201_CREATED)
def answer_question(
    hub_id: uuid.UUID,
    question_id: uuid.UUID,
    payload: HubAnswerCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _ensure_hub_participant(db, hub_id, current_user)
    question = db.scalar(select(HubQuestion).where(HubQuestion.id == question_id, HubQuestion.hub_id == hub_id))
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    if question.is_locked:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Question is locked by a moderator")

    ans = HubAnswer(question_id=question.id, author_id=current_user.id, body=payload.body)
    db.add(ans)
    if question.author_id != current_user.id:
        create_notification(
            db,
            user_id=question.author_id,
            notif_type="HUB_ANSWER",
            title="New Reply to Your Question",
            message=f"{current_user.full_name} replied to: {question.title}",
            link=f"/hubs/{hub_id}",
        )
    db.commit()
    db.refresh(ans)
    return HubAnswerOut(
        id=ans.id,
        question_id=ans.question_id,
        author_id=ans.author_id,
        author_name=current_user.full_name,
        author_role=current_user.role.value,
        body=ans.body,
        is_accepted=ans.is_accepted,
        created_at=ans.created_at,
    )


@router.patch("/{hub_id}/questions/{question_id}/moderate", response_model=MessageResponse)
def moderate_question(
    hub_id: uuid.UUID,
    question_id: uuid.UUID,
    payload: HubQuestionModerate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    question = db.scalar(select(HubQuestion).where(HubQuestion.id == question_id, HubQuestion.hub_id == hub_id))
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    if payload.is_resolved is not None:
        question.is_resolved = payload.is_resolved
    if payload.is_locked is not None:
        question.is_locked = payload.is_locked
    db.commit()
    return MessageResponse(message="Question moderation updated")


@router.get("/{hub_id}/resources", response_model=list[HubResourceOut])
def list_resources(
    hub_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(HubResource, User)
        .join(User, HubResource.uploader_id == User.id)
        .where(HubResource.hub_id == hub_id)
        .order_by(HubResource.created_at.desc())
    ).all()
    return [
        HubResourceOut(
            id=r.id,
            hub_id=r.hub_id,
            uploader_id=r.uploader_id,
            uploader_name=u.full_name,
            title=r.title,
            description=r.description,
            file_key=r.file_key,
            file_name=r.file_name,
            download_url=create_presigned_download(r.file_key) if r.file_key else None,
            external_url=r.external_url,
            created_at=r.created_at,
        )
        for r, u in rows
    ]


@router.post("/{hub_id}/resources", response_model=HubResourceOut, status_code=status.HTTP_201_CREATED)
def add_resource(
    hub_id: uuid.UUID,
    payload: HubResourceCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    _ensure_hub_participant(db, hub_id, current_user)
    if not payload.file_key and not payload.external_url:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Provide a file_key or external_url")

    res = HubResource(
        hub_id=hub_id,
        uploader_id=current_user.id,
        title=payload.title,
        description=payload.description,
        file_key=payload.file_key,
        file_name=payload.file_name,
        mime_type=payload.mime_type,
        file_size=payload.file_size,
        external_url=payload.external_url,
    )
    db.add(res)
    db.commit()
    db.refresh(res)
    return HubResourceOut(
        id=res.id,
        hub_id=res.hub_id,
        uploader_id=res.uploader_id,
        uploader_name=current_user.full_name,
        title=res.title,
        description=res.description,
        file_key=res.file_key,
        file_name=res.file_name,
        download_url=create_presigned_download(res.file_key) if res.file_key else None,
        external_url=res.external_url,
        created_at=res.created_at,
    )


@router.get("/{hub_id}/sessions", response_model=list[StudySessionOut])
def list_sessions(
    hub_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = db.execute(
        select(StudySession, User)
        .join(User, StudySession.organizer_id == User.id)
        .where(StudySession.hub_id == hub_id)
        .order_by(StudySession.session_date.asc(), StudySession.start_time.asc())
    ).all()
    return [
        StudySessionOut(
            id=s.id,
            hub_id=s.hub_id,
            organizer_id=s.organizer_id,
            organizer_name=u.full_name,
            title=s.title,
            description=s.description,
            session_date=s.session_date,
            start_time=s.start_time,
            end_time=s.end_time,
            location_or_link=s.location_or_link,
            created_at=s.created_at,
        )
        for s, u in rows
    ]


@router.post("/{hub_id}/sessions", response_model=StudySessionOut, status_code=status.HTTP_201_CREATED)
def schedule_session(
    hub_id: uuid.UUID,
    payload: StudySessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    verify_teacher_hub_access(db, current_user, hub_id)
    session = StudySession(
        hub_id=hub_id,
        organizer_id=current_user.id,
        title=payload.title,
        description=payload.description,
        session_date=payload.session_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        location_or_link=payload.location_or_link,
    )
    db.add(session)
    member_ids = db.scalars(
        select(HubMember.student_id).where(
            HubMember.hub_id == hub_id, HubMember.status == HubMemberStatus.ACTIVE
        )
    ).all()
    for mid in member_ids:
        create_notification(
            db,
            user_id=mid,
            notif_type="STUDY_SESSION",
            title=f"Study Session Scheduled: {payload.title}",
            message=f"Scheduled on {payload.session_date} at {payload.start_time}",
            link=f"/hubs/{hub_id}",
        )
    db.commit()
    db.refresh(session)
    return StudySessionOut(
        id=session.id,
        hub_id=session.hub_id,
        organizer_id=session.organizer_id,
        organizer_name=current_user.full_name,
        title=session.title,
        description=session.description,
        session_date=session.session_date,
        start_time=session.start_time,
        end_time=session.end_time,
        location_or_link=session.location_or_link,
        created_at=session.created_at,
    )
