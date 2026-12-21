import uuid
from datetime import date, datetime, time
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.hub import HubRequestStatus, HubStatus


class HubTeacherInfo(BaseModel):
    id: uuid.UUID
    full_name: str
    email: str
    department: Optional[str] = None


class HubOut(BaseModel):
    id: uuid.UUID
    name: str
    description: str
    category: str
    cover_image_key: Optional[str] = None
    status: HubStatus
    max_capacity: Optional[int] = None
    member_count: int = 0
    is_member: bool = False
    assigned_teachers: list[HubTeacherInfo] = []
    created_at: datetime


class HubCreate(BaseModel):
    name: str = Field(min_length=3, max_length=150)
    description: str = Field(min_length=10, max_length=3000)
    category: str = Field(min_length=2, max_length=100)
    cover_image_key: Optional[str] = Field(default=None, max_length=500)
    max_capacity: Optional[int] = Field(default=None, ge=5, le=2000)


class HubUpdate(BaseModel):
    name: Optional[str] = Field(default=None, min_length=3, max_length=150)
    description: Optional[str] = Field(default=None, min_length=10, max_length=3000)
    category: Optional[str] = Field(default=None, min_length=2, max_length=100)
    status: Optional[HubStatus] = None
    max_capacity: Optional[int] = Field(default=None, ge=5, le=2000)


class HubTeacherUpdate(BaseModel):
    description: Optional[str] = Field(default=None, min_length=10, max_length=3000)
    category: Optional[str] = Field(default=None, min_length=2, max_length=100)


class HubMemberOut(BaseModel):
    student_id: uuid.UUID
    full_name: str
    email: str
    department: Optional[str] = None
    joined_at: datetime


class HubAnnouncementCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    content: str = Field(min_length=5, max_length=4000)
    is_pinned: bool = False


class HubAnnouncementOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    hub_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    title: str
    content: str
    is_pinned: bool
    created_at: datetime


class HubQuestionCreate(BaseModel):
    title: str = Field(min_length=5, max_length=220)
    body: str = Field(min_length=5, max_length=5000)


class HubAnswerCreate(BaseModel):
    body: str = Field(min_length=2, max_length=4000)


class HubAnswerOut(BaseModel):
    id: uuid.UUID
    question_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    author_role: str
    body: str
    is_accepted: bool
    created_at: datetime


class HubQuestionOut(BaseModel):
    id: uuid.UUID
    hub_id: uuid.UUID
    author_id: uuid.UUID
    author_name: str
    title: str
    body: str
    is_resolved: bool
    is_locked: bool
    answers: list[HubAnswerOut] = []
    created_at: datetime


class HubQuestionModerate(BaseModel):
    is_resolved: Optional[bool] = None
    is_locked: Optional[bool] = None


class HubResourceCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=1500)
    file_key: Optional[str] = Field(default=None, max_length=500)
    file_name: Optional[str] = Field(default=None, max_length=255)
    mime_type: Optional[str] = Field(default=None, max_length=120)
    file_size: Optional[int] = Field(default=None, ge=1)
    external_url: Optional[str] = Field(default=None, max_length=500)


class HubResourceOut(BaseModel):
    id: uuid.UUID
    hub_id: uuid.UUID
    uploader_id: uuid.UUID
    uploader_name: str
    title: str
    description: Optional[str] = None
    file_key: Optional[str] = None
    file_name: Optional[str] = None
    download_url: Optional[str] = None
    external_url: Optional[str] = None
    created_at: datetime


class StudySessionCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=1500)
    session_date: date
    start_time: time
    end_time: time
    location_or_link: str = Field(min_length=3, max_length=500)


class StudySessionOut(BaseModel):
    id: uuid.UUID
    hub_id: uuid.UUID
    organizer_id: uuid.UUID
    organizer_name: str
    title: str
    description: Optional[str] = None
    session_date: date
    start_time: time
    end_time: time
    location_or_link: str
    created_at: datetime


class HubRequestCreate(BaseModel):
    proposed_name: str = Field(min_length=3, max_length=150)
    category: str = Field(min_length=2, max_length=100)
    description: str = Field(min_length=10, max_length=3000)
    justification: str = Field(min_length=10, max_length=3000)
    expected_interest: Optional[str] = Field(default=None, max_length=255)


class HubRequestReview(BaseModel):
    admin_remarks: Optional[str] = Field(default=None, max_length=1000)


class HubRequestOut(BaseModel):
    id: uuid.UUID
    requester_id: uuid.UUID
    requester_name: str
    proposed_name: str
    category: str
    description: str
    justification: str
    expected_interest: Optional[str] = None
    status: HubRequestStatus
    admin_remarks: Optional[str] = None
    created_hub_id: Optional[uuid.UUID] = None
    created_at: datetime
