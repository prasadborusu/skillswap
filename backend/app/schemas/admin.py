import uuid
from datetime import datetime
from typing import Any, Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.governance import ReportStatus, ReportTargetType
from app.models.user import UserStatus


class NotificationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    type: str
    title: str
    message: str
    link: Optional[str] = None
    is_read: bool
    created_at: datetime


class PresignUploadRequest(BaseModel):
    prefix: str
    file_name: str = Field(min_length=3, max_length=255)
    mime_type: str = Field(min_length=3, max_length=120)
    file_size: int = Field(ge=1)


class PresignUploadResponse(BaseModel):
    object_key: str
    upload_url: str
    method: str


class ReportCreate(BaseModel):
    reported_user_id: Optional[uuid.UUID] = None
    target_type: ReportTargetType
    target_id: uuid.UUID
    reason: str = Field(min_length=5, max_length=2000)


class ReportOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    reporter_id: uuid.UUID
    reported_user_id: Optional[uuid.UUID] = None
    target_type: ReportTargetType
    target_id: uuid.UUID
    reason: str
    status: ReportStatus
    admin_notes: Optional[str] = None
    created_at: datetime


class ReportResolveRequest(BaseModel):
    status: ReportStatus
    admin_notes: Optional[str] = Field(default=None, max_length=1000)


class UserStatusUpdate(BaseModel):
    status: UserStatus


class AdminDashboardOut(BaseModel):
    total_students: int
    total_teachers: int
    total_hubs: int
    total_events: int
    pending_hub_requests: int
    active_memberships: int
    open_reports: int


class AuditLogOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    actor_id: Optional[uuid.UUID] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[dict[str, Any]] = None
    created_at: datetime
