import uuid
from datetime import datetime, timezone
from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload
from app.api.v1.hubs import serialize_hub
from app.core.database import get_db
from app.core.security import require_roles
from app.models.event import Event
from app.models.governance import AuditLog, ReportStatus, UserReport
from app.models.hub import Hub, HubMember, HubMemberStatus, HubRequest, HubRequestStatus, HubTeacher
from app.models.user import User, UserRole, UserStatus
from app.schemas.admin import (
    AdminDashboardOut,
    AuditLogOut,
    ReportOut,
    ReportResolveRequest,
    UserStatusUpdate,
)
from app.schemas.common import MessageResponse, PaginatedResponse
from app.schemas.hub import HubCreate, HubOut, HubUpdate
from app.schemas.user import UserOut
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/admin", tags=["Admin"])


@router.get("/dashboard", response_model=AdminDashboardOut)
def get_admin_dashboard(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return AdminDashboardOut(
        total_students=db.scalar(
            select(func.count(User.id)).where(User.role == UserRole.STUDENT, User.deleted_at.is_(None))
        )
        or 0,
        total_teachers=db.scalar(
            select(func.count(User.id)).where(User.role == UserRole.TEACHER, User.deleted_at.is_(None))
        )
        or 0,
        total_hubs=db.scalar(select(func.count(Hub.id)).where(Hub.deleted_at.is_(None))) or 0,
        total_events=db.scalar(select(func.count(Event.id)).where(Event.deleted_at.is_(None))) or 0,
        pending_hub_requests=db.scalar(
            select(func.count(HubRequest.id)).where(HubRequest.status == HubRequestStatus.PENDING)
        )
        or 0,
        active_memberships=db.scalar(
            select(func.count(HubMember.id)).where(HubMember.status == HubMemberStatus.ACTIVE)
        )
        or 0,
        open_reports=db.scalar(
            select(func.count(UserReport.id)).where(UserReport.status == ReportStatus.OPEN)
        )
        or 0,
    )


def _list_users_by_role(
    db: Session, role: UserRole, q: Optional[str], page: int, page_size: int
) -> PaginatedResponse[UserOut]:
    stmt = (
        select(User)
        .options(joinedload(User.student_profile), joinedload(User.teacher_profile))
        .where(User.role == role, User.deleted_at.is_(None))
    )
    if q:
        term = f"%{q.strip()}%"
        stmt = stmt.where((User.full_name.ilike(term)) | (User.email.ilike(term)))
    users = db.scalars(stmt.order_by(User.created_at.desc())).all()
    total = len(users)
    start = (page - 1) * page_size
    return PaginatedResponse(items=users[start : start + page_size], total=total, page=page, page_size=page_size)


@router.get("/students", response_model=PaginatedResponse[UserOut])
def admin_list_students(
    q: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return _list_users_by_role(db, UserRole.STUDENT, q, page, page_size)


@router.get("/teachers", response_model=PaginatedResponse[UserOut])
def admin_list_teachers(
    q: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return _list_users_by_role(db, UserRole.TEACHER, q, page, page_size)


@router.patch("/users/{user_id}/status", response_model=UserOut)
def admin_update_user_status(
    user_id: uuid.UUID,
    payload: UserStatusUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    user = db.get(User, user_id)
    if not user or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.status = payload.status
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="UPDATE_USER_STATUS",
        entity_type="user",
        entity_id=str(user.id),
        details={"status": payload.status.value},
    )
    db.commit()
    db.refresh(user)
    return user


@router.delete("/users/{user_id}", response_model=MessageResponse)
def admin_delete_user(
    user_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if user_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot remove your own admin account")
    user = db.get(User, user_id)
    if not user or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    user.status = UserStatus.DELETED
    user.deleted_at = datetime.now(timezone.utc)
    user.cognito_sub = f"deleted-{user.id}"
    user.full_name = "Deleted User"
    user.email = f"deleted-{user.id}@anonymized.local"
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="DELETE_USER",
        entity_type="user",
        entity_id=str(user.id),
        details={"role": user.role.value},
    )
    db.commit()
    return MessageResponse(message="User removed successfully.")


@router.get("/hubs", response_model=list[HubOut])
def admin_list_hubs(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    hubs = db.scalars(select(Hub).where(Hub.deleted_at.is_(None)).order_by(Hub.created_at.desc())).all()
    return [serialize_hub(db, h, current_user.id) for h in hubs]


@router.post("/hubs", response_model=HubOut, status_code=status.HTTP_201_CREATED)
def admin_create_hub(
    payload: HubCreate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    if db.scalar(select(Hub).where(Hub.name.ilike(payload.name.strip()))):
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Hub with this name already exists")
    hub = Hub(
        name=payload.name.strip(),
        description=payload.description,
        category=payload.category.strip(),
        cover_image_key=payload.cover_image_key,
        max_capacity=payload.max_capacity,
        created_by=current_user.id,
    )
    db.add(hub)
    db.flush()
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="CREATE_HUB",
        entity_type="hub",
        entity_id=str(hub.id),
        details={"name": hub.name},
    )
    db.commit()
    db.refresh(hub)
    return serialize_hub(db, hub, current_user.id)


@router.patch("/hubs/{hub_id}", response_model=HubOut)
def admin_update_hub(
    hub_id: uuid.UUID,
    payload: HubUpdate,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub not found")
    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(hub, field, value)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="UPDATE_HUB",
        entity_type="hub",
        entity_id=str(hub.id),
    )
    db.commit()
    db.refresh(hub)
    return serialize_hub(db, hub, current_user.id)


@router.post("/hubs/{hub_id}/teachers/{teacher_id}", response_model=MessageResponse)
def admin_assign_teacher(
    hub_id: uuid.UUID,
    teacher_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    hub = db.get(Hub, hub_id)
    if not hub or hub.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Hub not found")
    teacher = db.get(User, teacher_id)
    if not teacher or teacher.role != UserRole.TEACHER or teacher.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Teacher not found")

    existing = db.scalar(
        select(HubTeacher).where(HubTeacher.hub_id == hub_id, HubTeacher.teacher_id == teacher_id)
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Teacher is already assigned to this hub")

    db.add(HubTeacher(hub_id=hub_id, teacher_id=teacher_id, assigned_by=current_user.id))
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="ASSIGN_TEACHER",
        entity_type="hub_teacher",
        entity_id=f"{hub_id}:{teacher_id}",
        details={"hub_id": str(hub_id), "teacher_id": str(teacher_id)},
    )
    db.commit()
    return MessageResponse(message="Teacher assigned to Learning Hub")


@router.delete("/hubs/{hub_id}/teachers/{teacher_id}", response_model=MessageResponse)
def admin_remove_teacher(
    hub_id: uuid.UUID,
    teacher_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    assignment = db.scalar(
        select(HubTeacher).where(HubTeacher.hub_id == hub_id, HubTeacher.teacher_id == teacher_id)
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Teacher assignment not found")
    db.delete(assignment)
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="REMOVE_TEACHER",
        entity_type="hub_teacher",
        entity_id=f"{hub_id}:{teacher_id}",
    )
    db.commit()
    return MessageResponse(message="Teacher removed from Learning Hub")


@router.get("/reports", response_model=list[ReportOut])
def admin_list_reports(
    status_filter: Optional[ReportStatus] = Query(default=None, alias="status"),
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    stmt = select(UserReport)
    if status_filter:
        stmt = stmt.where(UserReport.status == status_filter)
    return db.scalars(stmt.order_by(UserReport.created_at.desc())).all()


@router.patch("/reports/{report_id}", response_model=ReportOut)
def admin_resolve_report(
    report_id: uuid.UUID,
    payload: ReportResolveRequest,
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    report = db.get(UserReport, report_id)
    if not report:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Report not found")
    report.status = payload.status
    report.admin_notes = payload.admin_notes
    report.resolved_by = current_user.id
    record_audit_log(
        db,
        actor_id=current_user.id,
        action="RESOLVE_REPORT",
        entity_type="user_report",
        entity_id=str(report.id),
        details={"status": payload.status.value},
    )
    db.commit()
    db.refresh(report)
    return report


@router.get("/audit-logs", response_model=list[AuditLogOut])
def admin_audit_logs(
    current_user: User = Depends(require_roles(UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    return db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(100)).all()
