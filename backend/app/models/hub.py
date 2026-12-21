import enum
import uuid
from datetime import date, datetime, time
from typing import Optional
from sqlalchemy import Boolean, Date, DateTime, Enum, ForeignKey, Index, Integer, String, Text, Time, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column
from app.models.base import Base, TimestampUUIDMixin


class HubStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    INACTIVE = "INACTIVE"
    ARCHIVED = "ARCHIVED"


class HubMemberStatus(str, enum.Enum):
    ACTIVE = "ACTIVE"
    LEFT = "LEFT"


class HubRequestStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class Hub(TimestampUUIDMixin, Base):
    __tablename__ = "hubs"

    name: Mapped[str] = mapped_column(String(150), unique=True, nullable=False, index=True)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    cover_image_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[HubStatus] = mapped_column(Enum(HubStatus, name="hub_status_enum"), nullable=False, default=HubStatus.ACTIVE, index=True)
    max_capacity: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    created_by: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)


class HubTeacher(TimestampUUIDMixin, Base):
    __tablename__ = "hub_teachers"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    teacher_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    assigned_by: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="RESTRICT"), nullable=False)

    __table_args__ = (UniqueConstraint("hub_id", "teacher_id", name="uq_hub_teacher"),)


class HubMember(TimestampUUIDMixin, Base):
    __tablename__ = "hub_members"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    student_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    status: Mapped[HubMemberStatus] = mapped_column(
        Enum(HubMemberStatus, name="hub_member_status_enum"), nullable=False, default=HubMemberStatus.ACTIVE
    )

    __table_args__ = (
        UniqueConstraint("hub_id", "student_id", name="uq_hub_member"),
        Index("ix_hub_members_hub_status", "hub_id", "status"),
    )


class HubRequest(TimestampUUIDMixin, Base):
    __tablename__ = "hub_requests"

    requester_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    proposed_name: Mapped[str] = mapped_column(String(150), nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    justification: Mapped[str] = mapped_column(Text, nullable=False)
    expected_interest: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[HubRequestStatus] = mapped_column(
        Enum(HubRequestStatus, name="hub_request_status_enum"), nullable=False, default=HubRequestStatus.PENDING, index=True
    )
    admin_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_hub_id: Mapped[Optional[uuid.UUID]] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="SET NULL"), nullable=True)


class HubAnnouncement(TimestampUUIDMixin, Base):
    __tablename__ = "hub_announcements"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    content: Mapped[str] = mapped_column(Text, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class HubQuestion(TimestampUUIDMixin, Base):
    __tablename__ = "hub_questions"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    author_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(220), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_resolved: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    is_locked: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class HubAnswer(TimestampUUIDMixin, Base):
    __tablename__ = "hub_answers"

    question_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("hub_questions.id", ondelete="CASCADE"), nullable=False, index=True
    )
    author_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    is_accepted: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class HubResource(TimestampUUIDMixin, Base):
    __tablename__ = "hub_resources"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    uploader_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    file_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    file_name: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    mime_type: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    file_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    external_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)


class StudySession(TimestampUUIDMixin, Base):
    __tablename__ = "study_sessions"

    hub_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("hubs.id", ondelete="CASCADE"), nullable=False, index=True)
    organizer_id: Mapped[uuid.UUID] = mapped_column(Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    session_date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    start_time: Mapped[time] = mapped_column(Time, nullable=False)
    end_time: Mapped[time] = mapped_column(Time, nullable=False)
    location_or_link: Mapped[str] = mapped_column(String(500), nullable=False)
