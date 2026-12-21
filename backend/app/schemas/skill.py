import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, Field
from app.models.skill import ExchangeRequestStatus, LearningFormat, ProficiencyLevel, SkillType, VideoStatus


class SkillCategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    name: str
    description: Optional[str] = None


class SkillOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    category_id: uuid.UUID
    name: str
    description: Optional[str] = None


class StudentSkillCreate(BaseModel):
    skill_name: str = Field(min_length=2, max_length=120)
    category_name: str = Field(default="General", min_length=2, max_length=100)
    proficiency_level: ProficiencyLevel = ProficiencyLevel.INTERMEDIATE
    description: Optional[str] = Field(default=None, max_length=1000)
    preferred_format: LearningFormat = LearningFormat.HYBRID
    availability: Optional[str] = Field(default=None, max_length=200)


class StudentSkillOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    user_id: uuid.UUID
    skill_id: uuid.UUID
    skill_name: str
    category_name: str
    skill_type: SkillType
    proficiency_level: ProficiencyLevel
    description: Optional[str] = None
    preferred_format: LearningFormat
    availability: Optional[str] = None
    created_at: datetime


class SkillMatchOut(BaseModel):
    student_id: uuid.UUID
    full_name: str
    department: Optional[str] = None
    year_of_study: Optional[int] = None
    can_teach: list[str]
    wants_to_learn: list[str]
    matched_teach_skills: list[str]
    matched_learn_skills: list[str]
    is_mutual_match: bool
    match_score: int


class ExchangeRequestCreate(BaseModel):
    receiver_id: uuid.UUID
    skill_offered_id: uuid.UUID
    skill_requested_id: uuid.UUID
    message: Optional[str] = Field(default=None, max_length=1500)
    proposed_schedule: Optional[str] = Field(default=None, max_length=255)


class ExchangeRequestOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    sender_id: uuid.UUID
    sender_name: str
    receiver_id: uuid.UUID
    receiver_name: str
    skill_offered_id: uuid.UUID
    skill_offered_name: str
    skill_requested_id: uuid.UUID
    skill_requested_name: str
    message: Optional[str] = None
    proposed_schedule: Optional[str] = None
    status: ExchangeRequestStatus
    created_at: datetime
    updated_at: datetime


class SkillVideoCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=3000)
    skill_name: str = Field(min_length=2, max_length=120)
    category: str = Field(default="Programming", min_length=2, max_length=100)
    video_key: Optional[str] = Field(default=None, max_length=500)
    external_url: Optional[str] = Field(default=None, max_length=500)
    thumbnail_key: Optional[str] = Field(default=None, max_length=500)


class SkillVideoReview(BaseModel):
    admin_remarks: Optional[str] = Field(default=None, max_length=1000)


class SkillVideoOut(BaseModel):
    id: uuid.UUID
    uploader_id: uuid.UUID
    uploader_name: str
    uploader_department: Optional[str] = None
    title: str
    description: Optional[str] = None
    skill_name: str
    category: str
    video_key: Optional[str] = None
    external_url: Optional[str] = None
    video_url: str
    is_embed: bool = False
    thumbnail_url: Optional[str] = None
    status: VideoStatus
    admin_remarks: Optional[str] = None
    views_count: int
    created_at: datetime
