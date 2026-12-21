import uuid
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.notifications import create_notification
from app.core.security import require_roles
from app.models.hub import Hub, HubRequest, HubRequestStatus, HubStatus
from app.models.user import User, UserRole
from app.schemas.hub import HubRequestCreate, HubRequestOut, HubRequestReview
from app.services.audit_service import record_audit_log

router = APIRouter(tags=["Hub Requests"])


def _serialize_hub_request(db: Session, req: HubRequest) -> HubRequestOut:
    requester = db.get(User, req.requester_id)
    return HubRequestOut(
        id=req.id,
        requester_id=req.requester_id,
        requester_name=requester.full_name if requester else "Unknown",
        proposed_name=req.proposed_name,
        category=req.category,
        description=req.description,
        justification=req.justification,
        expected_interest=req.expected_interest,
        status=req.status,
        admin_remarks=req.admin_remarks,
        created_hub_id=req.created_hub_id,
        created_at=req.created_at,
    )


@router.post("/hub-requests", response_model=HubRequestOut, status_code=status.HTTP_201_CREATED)
def submit_hub_request(
    payload: HubRequestCreate,
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    req = HubRequest(
        requester_id=current_user.id,
        proposed_name=payload.proposed_name.strip(),
        category=payload.category.strip(),
        description=payload.description,
        justification=payload.justification,
        expected_interest=payload.expected_interest,
        status=HubRequestStatus.PENDING,
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return _serialize_hub_request(db, req)


@router.get("/hub-requests/mine", response_model=list[HubRequestOut])
def list_my_hub_requests(
    current_user: User = Depends(require_roles(UserRole.STUDENT)),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(HubRequest)
        .where(HubRequest.requester_id == current_user.id)
        .order_by(HubRequest.created_at.desc())
    ).all()
    return [_serialize_hub_request(db, r) for r in rows]


@router.get("/admin/hub-requests", response_model=list[HubRequestOut])
def admin_list_hub_requests(
    status_filter: Optional[HubRequestStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    stmt = select(HubRequest)
    if status_filter:
        stmt = stmt.where(HubRequest.status == status_filter)
    rows = db.scalars(stmt.order_by(HubRequest.created_at.desc())).all()
    return [_serialize_hub_request(db, r) for r in rows]


@router.post("/admin/hub-requests/{request_id}/approve", response_model=HubRequestOut)
def admin_approve_hub_request(
    request_id: uuid.UUID,
    payload: HubRequestReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    req = db.get(HubRequest, request_id)
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub request not found")
    if req.status != HubRequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hub request is already reviewed")

    existing_hub = db.scalar(select(Hub).where(Hub.name.ilike(req.proposed_name)))
    if existing_hub:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A hub with this name already exists")

    hub = Hub(
        name=req.proposed_name,
        description=req.description,
        category=req.category,
        status=HubStatus.ACTIVE,
        created_by=current_user.id,
    )
    db.add(hub)
    db.flush()

    req.status = HubRequestStatus.APPROVED
    req.admin_remarks = payload.admin_remarks
    req.reviewed_by = current_user.id
    req.created_hub_id = hub.id

    requester = db.get(User, req.requester_id)
    if requester:
        create_notification(
            db,
            user_id=requester.id,
            notif_type="HUB_REQUEST_APPROVED",
            title="Learning Hub Request Approved",
            message=f"Your request for '{req.proposed_name}' has been approved!",
            link=f"/hubs/{hub.id}",
            email_to=requester.email,
        )

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="APPROVE_HUB_REQUEST",
        entity_type="hub_request",
        entity_id=str(req.id),
        details={"created_hub_id": str(hub.id), "hub_name": hub.name},
    )
    db.commit()
    db.refresh(req)
    return _serialize_hub_request(db, req)


@router.post("/admin/hub-requests/{request_id}/reject", response_model=HubRequestOut)
def admin_reject_hub_request(
    request_id: uuid.UUID,
    payload: HubRequestReview,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    req = db.get(HubRequest, request_id)
    if not req:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub request not found")
    if req.status != HubRequestStatus.PENDING:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hub request is already reviewed")

    req.status = HubRequestStatus.REJECTED
    req.admin_remarks = payload.admin_remarks
    req.reviewed_by = current_user.id

    requester = db.get(User, req.requester_id)
    if requester:
        create_notification(
            db,
            user_id=requester.id,
            notif_type="HUB_REQUEST_REJECTED",
            title="Learning Hub Request Declined",
            message=f"Your request for '{req.proposed_name}' was declined. Remarks: {payload.admin_remarks or 'None'}",
            link="/hubs",
            email_to=requester.email,
        )

    record_audit_log(
        db,
        actor_id=current_user.id,
        action="REJECT_HUB_REQUEST",
        entity_type="hub_request",
        entity_id=str(req.id),
        details={"remarks": payload.admin_remarks},
    )
    db.commit()
    db.refresh(req)
    return _serialize_hub_request(db, req)
