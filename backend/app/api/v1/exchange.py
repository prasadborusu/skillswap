import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.notifications import create_notification
from app.core.security import require_roles
from app.models.skill import ExchangeRequestStatus, Skill, SkillExchangeRequest
from app.models.user import User, UserRole, UserStatus
from app.schemas.skill import ExchangeRequestCreate, ExchangeRequestOut

router = APIRouter(prefix="/exchange", tags=["Skill Exchange"])


def _serialize_request(db: Session, req: SkillExchangeRequest) -> ExchangeRequestOut:
    sender = db.get(User, req.sender_id)
    receiver = db.get(User, req.receiver_id)
    offered = db.get(Skill, req.skill_offered_id)
    requested = db.get(Skill, req.skill_requested_id)
    return ExchangeRequestOut(
        id=req.id,
        sender_id=req.sender_id,
        sender_name=sender.full_name if sender else "Unknown",
        receiver_id=req.receiver_id,
        receiver_name=receiver.full_name if receiver else "Unknown",
        skill_offered_id=req.skill_offered_id,
        skill_offered_name=offered.name if offered else "Unknown",
        skill_requested_id=req.skill_requested_id,
        skill_requested_name=requested.name if requested else "Unknown",
        message=req.message,
        proposed_schedule=req.proposed_schedule,
        status=req.status,
        created_at=req.created_at,
        updated_at=req.updated_at,
    )


@router.get("/requests", response_model=list[ExchangeRequestOut])
def list_exchange_requests(
    direction: str = Query(default="all", pattern="^(all|incoming|outgoing)$"),
    status_filter: Optional[ExchangeRequestStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    stmt = select(SkillExchangeRequest)
    if direction == "incoming":
        stmt = stmt.where(SkillExchangeRequest.receiver_id == current_user.id)
    elif direction == "outgoing":
        stmt = stmt.where(SkillExchangeRequest.sender_id == current_user.id)
    else:
        stmt = stmt.where(
            (SkillExchangeRequest.sender_id == current_user.id)
            | (SkillExchangeRequest.receiver_id == current_user.id)
        )
    if status_filter:
        stmt = stmt.where(SkillExchangeRequest.status == status_filter)
    rows = db.scalars(stmt.order_by(SkillExchangeRequest.created_at.desc())).all()
    return [_serialize_request(db, r) for r in rows]


@router.post("/requests", response_model=ExchangeRequestOut, status_code=status.HTTP_201_CREATED)
def create_exchange_request(
    payload: ExchangeRequestCreate,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    if payload.receiver_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot send exchange request to yourself")

    receiver = db.get(User, payload.receiver_id)
    if not receiver or receiver.role != UserRole.STUDENT or receiver.status != UserStatus.ACTIVE:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target student not found")

    if not db.get(Skill, payload.skill_offered_id) or not db.get(Skill, payload.skill_requested_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Skill not found")

    req = SkillExchangeRequest(
        sender_id=current_user.id,
        receiver_id=payload.receiver_id,
        skill_offered_id=payload.skill_offered_id,
        skill_requested_id=payload.skill_requested_id,
        message=payload.message,
        proposed_schedule=payload.proposed_schedule,
        status=ExchangeRequestStatus.PENDING,
    )
    db.add(req)
    create_notification(
        db,
        user_id=receiver.id,
        notif_type="EXCHANGE_REQUEST",
        title="New Skill Exchange Request",
        message=f"{current_user.full_name} sent you a skill exchange request.",
        link="/exchange",
        email_to=receiver.email,
    )
    db.commit()
    db.refresh(req)
    return _serialize_request(db, req)


@router.post("/requests/{request_id}/accept", response_model=ExchangeRequestOut)
def accept_exchange_request(
    request_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    req = db.get(SkillExchangeRequest, request_id)
    if not req or req.receiver_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exchange request not found")
    if req.status != ExchangeRequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only pending requests can be accepted")

    req.status = ExchangeRequestStatus.ACCEPTED
    sender = db.get(User, req.sender_id)
    if sender:
        create_notification(
            db,
            user_id=sender.id,
            notif_type="EXCHANGE_ACCEPTED",
            title="Skill Exchange Accepted",
            message=f"{current_user.full_name} accepted your skill exchange request.",
            link="/exchange",
            email_to=sender.email,
        )
    db.commit()
    db.refresh(req)
    return _serialize_request(db, req)


@router.post("/requests/{request_id}/reject", response_model=ExchangeRequestOut)
def reject_exchange_request(
    request_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    req = db.get(SkillExchangeRequest, request_id)
    if not req or req.receiver_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exchange request not found")
    if req.status != ExchangeRequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only pending requests can be rejected")

    req.status = ExchangeRequestStatus.REJECTED
    sender = db.get(User, req.sender_id)
    if sender:
        create_notification(
            db,
            user_id=sender.id,
            notif_type="EXCHANGE_REJECTED",
            title="Skill Exchange Declined",
            message=f"{current_user.full_name} declined your skill exchange request.",
            link="/exchange",
        )
    db.commit()
    db.refresh(req)
    return _serialize_request(db, req)


@router.post("/requests/{request_id}/cancel", response_model=ExchangeRequestOut)
def cancel_exchange_request(
    request_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    req = db.get(SkillExchangeRequest, request_id)
    if not req or req.sender_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exchange request not found")
    if req.status != ExchangeRequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only pending requests can be cancelled")

    req.status = ExchangeRequestStatus.CANCELLED
    db.commit()
    db.refresh(req)
    return _serialize_request(db, req)


@router.post("/requests/{request_id}/complete", response_model=ExchangeRequestOut)
def complete_exchange_request(
    request_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    req = db.get(SkillExchangeRequest, request_id)
    if not req or current_user.id not in (req.sender_id, req.receiver_id):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Exchange request not found")
    if req.status != ExchangeRequestStatus.ACCEPTED:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Only accepted requests can be completed")

    req.status = ExchangeRequestStatus.COMPLETED
    db.commit()
    db.refresh(req)
    return _serialize_request(db, req)
