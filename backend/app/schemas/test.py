import uuid
from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, Field


class TestQuestionCreate(BaseModel):
    question_text: str = Field(min_length=3, max_length=2000)
    option_a: str = Field(min_length=1, max_length=500)
    option_b: str = Field(min_length=1, max_length=500)
    option_c: str = Field(min_length=1, max_length=500)
    option_d: str = Field(min_length=1, max_length=500)
    correct_option: Literal["A", "B", "C", "D"]


class TestCreate(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: Optional[str] = Field(default=None, max_length=2000)
    duration_minutes: int = Field(default=30, ge=1, le=240)
    max_warnings: int = Field(default=3, ge=1, le=20)
    questions: list[TestQuestionCreate] = Field(min_length=1, max_length=100)


class TestQuestionStudentOut(BaseModel):
    id: uuid.UUID
    question_text: str
    option_a: str
    option_b: str
    option_c: str
    option_d: str
    order_index: int


class TestSummaryStudentOut(BaseModel):
    id: uuid.UUID
    title: str
    description: Optional[str] = None
    creator_name: str
    duration_minutes: int
    max_warnings: int
    question_count: int
    already_submitted: bool = False
    my_score: Optional[int] = None
    created_at: datetime


class TestManageOut(BaseModel):
    id: uuid.UUID
    title: str
    description: Optional[str] = None
    pass_key: str
    duration_minutes: int
    max_warnings: int
    is_active: bool
    question_count: int
    submission_count: int
    created_at: datetime


class TestStartRequest(BaseModel):
    pass_key: str = Field(min_length=4, max_length=4)


class TestStartResponse(BaseModel):
    id: uuid.UUID
    title: str
    description: Optional[str] = None
    duration_minutes: int
    max_warnings: int
    questions: list[TestQuestionStudentOut]


class TestSubmitRequest(BaseModel):
    pass_key: str = Field(min_length=4, max_length=4)
    answers: dict[str, str] = Field(default_factory=dict)
    violations_count: int = Field(default=0, ge=0)


class TestSubmissionOut(BaseModel):
    id: uuid.UUID
    test_id: uuid.UUID
    student_id: uuid.UUID
    student_name: str
    student_email: str
    score: int
    total_questions: int
    violations_count: int
    submitted_at: datetime
