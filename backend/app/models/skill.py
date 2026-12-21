import enum
import uuid
from typing import Optional
from sqlalchemy import Enum, ForeignKey, Index, String, Text, UniqueConstraint, Uuid
from sqlalchemy.orm import Mapped, mapped_column, relationship
from app.models.base import Base, TimestampUUIDMixin


class SkillType(str, enum.Enum):
    TEACH = "TEACH"
    LEARN = "LEARN"


class ProficiencyLevel(str, enum.Enum):
    BEGINNER = "BEGINNER"
    INTERMEDIATE = "INTERMEDIATE"
    ADVANCED = "ADVANCED"
    EXPERT = "EXPERT"


class LearningFormat(str, enum.Enum):
    ONLINE = "ONLINE"
    IN_PERSON = "IN_PERSON"
    HYBRID = "HYBRID"


class ExchangeRequestStatus(str, enum.Enum):
    PENDING = "PENDING"
    ACCEPTED = "ACCEPTED"
    REJECTED = "REJECTED"
    CANCELLED = "CANCELLED"
    COMPLETED = "COMPLETED"


class VideoStatus(str, enum.Enum):
    PENDING = "PENDING"
    APPROVED = "APPROVED"
    REJECTED = "REJECTED"


class SkillCategory(TimestampUUIDMixin, Base):
    __tablename__ = "skill_categories"

    name: Mapped[str] = mapped_column(String(100), unique=True, nullable=False)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    skills: Mapped[list["Skill"]] = relationship(back_populates="category")


class Skill(TimestampUUIDMixin, Base):
    __tablename__ = "skills"

    category_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skill_categories.id", ondelete="RESTRICT"), nullable=False, index=True
    )
    name: Mapped[str] = mapped_column(String(120), unique=True, nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    category: Mapped["SkillCategory"] = relationship(back_populates="skills")


class StudentSkill(TimestampUUIDMixin, Base):
    __tablename__ = "student_skills"

    user_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_type: Mapped[SkillType] = mapped_column(Enum(SkillType, name="skill_type_enum"), nullable=False)
    proficiency_level: Mapped[ProficiencyLevel] = mapped_column(
        Enum(ProficiencyLevel, name="proficiency_level_enum"), nullable=False, default=ProficiencyLevel.INTERMEDIATE
    )
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    preferred_format: Mapped[LearningFormat] = mapped_column(
        Enum(LearningFormat, name="learning_format_enum"), nullable=False, default=LearningFormat.HYBRID
    )
    availability: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)

    skill: Mapped["Skill"] = relationship()

    __table_args__ = (
        UniqueConstraint("user_id", "skill_id", "skill_type", name="uq_student_skill_type"),
        Index("ix_student_skills_lookup", "skill_id", "skill_type", "proficiency_level"),
    )


class SkillExchangeRequest(TimestampUUIDMixin, Base):
    __tablename__ = "skill_exchange_requests"

    sender_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    receiver_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    skill_offered_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="RESTRICT"), nullable=False
    )
    skill_requested_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("skills.id", ondelete="RESTRICT"), nullable=False
    )
    message: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    proposed_schedule: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[ExchangeRequestStatus] = mapped_column(
        Enum(ExchangeRequestStatus, name="exchange_request_status_enum"),
        nullable=False,
        default=ExchangeRequestStatus.PENDING,
        index=True,
    )

    __table_args__ = (Index("ix_exchange_sender_receiver_status", "sender_id", "receiver_id", "status"),)


class SkillVideo(TimestampUUIDMixin, Base):
    __tablename__ = "skill_videos"

    uploader_id: Mapped[uuid.UUID] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    title: Mapped[str] = mapped_column(String(200), nullable=False, index=True)
    description: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    skill_name: Mapped[str] = mapped_column(String(120), nullable=False, index=True)
    category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)
    video_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    external_url: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    thumbnail_key: Mapped[Optional[str]] = mapped_column(String(500), nullable=True)
    status: Mapped[VideoStatus] = mapped_column(
        Enum(VideoStatus, name="video_status_enum"), nullable=False, default=VideoStatus.PENDING, index=True
    )
    admin_remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reviewed_by: Mapped[Optional[uuid.UUID]] = mapped_column(
        Uuid(as_uuid=True), ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    views_count: Mapped[int] = mapped_column(default=0, nullable=False)
