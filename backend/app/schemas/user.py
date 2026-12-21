import uuid
from datetime import datetime
from typing import Optional
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from app.models.user import UserRole, UserStatus


class StudentProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    department: Optional[str] = None
    year_of_study: Optional[int] = None
    bio: Optional[str] = None
    availability: Optional[str] = None
    preferred_format: Optional[str] = None


class TeacherProfileOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    department: Optional[str] = None
    designation: Optional[str] = None
    bio: Optional[str] = None
    expertise: Optional[str] = None


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: uuid.UUID
    email: EmailStr
    full_name: str
    role: UserRole
    status: UserStatus
    avatar_key: Optional[str] = None
    created_at: datetime
    student_profile: Optional[StudentProfileOut] = None
    teacher_profile: Optional[TeacherProfileOut] = None


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=150)
    avatar_key: Optional[str] = Field(default=None, max_length=500)
    department: Optional[str] = Field(default=None, max_length=120)
    year_of_study: Optional[int] = Field(default=None, ge=1, le=8)
    bio: Optional[str] = Field(default=None, max_length=1500)
    availability: Optional[str] = Field(default=None, max_length=255)
    preferred_format: Optional[str] = Field(default=None, max_length=50)
    designation: Optional[str] = Field(default=None, max_length=120)
    expertise: Optional[str] = Field(default=None, max_length=255)
