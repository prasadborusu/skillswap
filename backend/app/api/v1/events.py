import uuid
from datetime import date, datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.core.storage import create_presigned_download
from app.models.event import Event, EventCategory, EventStatus, SavedEvent
from app.models.user import User, UserRole
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.event import EventCreate, EventOut, EventUpdate
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["Campus Events"])


def _serialize_event(db: Session, ev: Event, user_id: Optional[uuid.UUID] = None) -> EventOut:
    is_saved = False
    if user_id:
        is_saved = bool(
            db.scalar(
                select(SavedEvent.id).where(SavedEvent.user_id == user_id, SavedEvent.event_id == ev.id)
            )
        )
    return EventOut(
        id=ev.id,
        title=ev.title,
        description=ev.description,
        organizer=ev.organizer,
        category=ev.category,
        event_date=ev.event_date,
        start_time=ev.start_time,
        end_time=ev.end_time,
        venue=ev.venue,
        registration_deadline=ev.registration_deadline,
        registration_url=ev.registration_url,
        poster_key=ev.poster_key,
        poster_url=create_presigned_download(ev.poster_key) if ev.poster_key else None,
        status=ev.status,
        is_saved=is_saved,
        created_at=ev.created_at,
    )


@router.get("/events", response_model=PaginatedResponse[EventOut])
def list_events(
    q: Optional[str] = Query(default=None),
    category: Optional[EventCategory] = Query(default=None),
    upcoming_only: bool = Query(default=False),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=50),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Event).where(Event.deleted_at.is_(None), Event.status == EventStatus.PUBLISHED)
    if q:
        stmt = stmt.where(Event.title.ilike(f"%{q.strip()}%"))
    if category:
        stmt = stmt.where(Event.category == category)
    if upcoming_only:
        stmt = stmt.where(Event.event_date >= date.today())

    all_events = db.scalars(stmt.order_by(Event.event_date.asc())).all()
    total = len(all_events)
    start = (page - 1) * page_size
    return PaginatedResponse(
        items=[_serialize_event(db, e, current_user.id) for e in all_events[start : start + page_size]],
        total=total,
        page=page,
        page_size=page_size,
    )


@router.get("/events/saved/mine", response_model=list[EventOut])
def list_saved_events(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    events = db.scalars(
        select(Event)
        .join(SavedEvent, SavedEvent.event_id == Event.id)
        .where(SavedEvent.user_id == current_user.id, Event.deleted_at.is_(None))
        .order_by(Event.event_date.asc())
    ).all()
    return [_serialize_event(db, e, current_user.id) for e in events]


@router.get("/events/{event_id}", response_model=EventOut)
def get_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.get(Event, event_id)
    if not ev or ev.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    if ev.status == EventStatus.DRAFT and current_user.role != UserRole.ADMIN:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    return _serialize_event(db, ev, current_user.id)


@router.post("/events/{event_id}/save", response_model=MessageResponse)
def save_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    ev = db.get(Event, event_id)
    if not ev or ev.deleted_at is not None or ev.status != EventStatus.PUBLISHED:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Published event not found")
    existing = db.scalar(
        select(SavedEvent).where(SavedEvent.user_id == current_user.id, SavedEvent.event_id == event_id)
    )
    if not existing:
        db.add(SavedEvent(user_id=current_user.id, event_id=event_id))
        db.commit()
    return MessageResponse(message="Event saved")


@router.delete("/events/{event_id}/save", response_model=MessageResponse)
def unsave_event(
    event_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing = db.scalar(
        select(SavedEvent).where(SavedEvent.user_id == current_user.id, SavedEvent.event_id == event_id)
    )
    if existing:
        db.delete(existing)
        db.commit()
    return MessageResponse(message="Event removed from saved")


@router.get("/admin/events", response_model=list[EventOut])
def admin_list_events(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    events = db.scalars(
        select(Event).where(Event.deleted_at.is_(None)).order_by(Event.event_date.desc())
    ).all()
    return [_serialize_event(db, e, current_user.id) for e in events]


@router.post("/admin/events", response_model=EventOut, status_code=status.HTTP_201_CREATED)
def admin_create_event(
    payload: EventCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    ev = Event(
        title=payload.title,
        description=payload.description,
        organizer=payload.organizer,
        category=payload.category,
        event_date=payload.event_date,
        start_time=payload.start_time,
        end_time=payload.end_time,
        venue=payload.venue,
        registration_deadline=payload.registration_deadline,
        registration_url=payload.registration_url,
        poster_key=payload.poster_key,
        status=payload.status,
        created_by=current_user.id,
    )
    db.add(ev)
    db.flush()
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="CREATE_EVENT",
        entity_type="event",
        entity_id=str(ev.id),
        details={"title": ev.title, "status": ev.status.value},
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, current_user.id)


@router.delete("/admin/events/{event_id}", response_model=MessageResponse)
def admin_delete_event(
    event_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    ev = db.get(Event, event_id)
    if not ev or ev.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    ev.deleted_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="DELETE_EVENT",
        entity_type="event",
        entity_id=str(ev.id),
        details={"title": ev.title},
    )
    db.commit()
    return MessageResponse(message="Event deleted")


@router.patch("/admin/events/{event_id}", response_model=EventOut)
def admin_update_event(
    event_id: uuid.UUID,
    payload: EventUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    ev = db.get(Event, event_id)
    if not ev or ev.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(ev, field, value)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="UPDATE_EVENT",
        entity_type="event",
        entity_id=str(ev.id),
    )
    db.commit()
    db.refresh(ev)
    return _serialize_event(db, ev, current_user.id)


@router.delete("/admin/events/{event_id}", response_model=MessageResponse)
def admin_delete_event(
    event_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    ev = db.get(Event, event_id)
    if not ev or ev.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Event not found")
    ev.deleted_at = datetime.now(timezone.utc)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="DELETE_EVENT",
        entity_type="event",
        entity_id=str(ev.id),
        details={"title": ev.title},
    )
    db.commit()
    return MessageResponse(message="Event deleted")
