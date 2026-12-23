import secrets
import uuid
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload
from app.core.database import get_db
from app.core.security import get_current_user, require_roles
from app.models.test import Test, TestQuestion, TestSubmission
from app.models.user import User, UserRole
from app.schemas.common import MessageResponse
from app.schemas.test import (
    TestCreate,
    TestManageOut,
    TestQuestionStudentOut,
    TestStartRequest,
    TestStartResponse,
    TestSubmissionOut,
    TestSubmitRequest,
    TestSummaryStudentOut,
)

router = APIRouter(prefix="/tests", tags=["Secure Tests"])


@router.get("", response_model=list[TestSummaryStudentOut])
def list_active_tests(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    tests = db.scalars(
        select(Test)
        .options(joinedload(Test.questions))
        .where(Test.is_active.is_(True))
        .order_by(Test.created_at.desc())
    ).unique().all()
    if not tests:
        return []

    test_ids = [t.id for t in tests]
    creator_ids = list({t.created_by for t in tests})
    creators = {
        u.id: u.full_name
        for u in db.scalars(select(User).where(User.id.in_(creator_ids))).all()
    }
    my_subs = {
        s.test_id: s
        for s in db.scalars(
            select(TestSubmission).where(
                TestSubmission.test_id.in_(test_ids),
                TestSubmission.student_id == current_user.id,
            )
        ).all()
    }

    return [
        TestSummaryStudentOut(
            id=t.id,
            title=t.title,
            description=t.description,
            creator_name=creators.get(t.created_by, "Instructor"),
            duration_minutes=t.duration_minutes,
            max_warnings=t.max_warnings,
            question_count=len(t.questions),
            already_submitted=t.id in my_subs,
            my_score=my_subs[t.id].score if t.id in my_subs else None,
            created_at=t.created_at,
        )
        for t in tests
    ]


@router.get("/manage", response_model=list[TestManageOut])
def manage_tests(
    current_user: User = Depends(require_roles(UserRole.TEACHER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    stmt = select(Test).options(joinedload(Test.questions))
    if current_user.role != UserRole.ADMIN:
        stmt = stmt.where(Test.created_by == current_user.id)
    tests = db.scalars(stmt.order_by(Test.created_at.desc())).unique().all()
    if not tests:
        return []

    test_ids = [t.id for t in tests]
    sub_counts = dict(
        db.execute(
            select(TestSubmission.test_id, func.count(TestSubmission.id))
            .where(TestSubmission.test_id.in_(test_ids))
            .group_by(TestSubmission.test_id)
        ).all()
    )
    return [
        TestManageOut(
            id=t.id,
            title=t.title,
            description=t.description,
            pass_key=t.pass_key,
            duration_minutes=t.duration_minutes,
            max_warnings=t.max_warnings,
            is_active=t.is_active,
            question_count=len(t.questions),
            submission_count=sub_counts.get(t.id, 0),
            created_at=t.created_at,
        )
        for t in tests
    ]


@router.post("", response_model=TestManageOut, status_code=status.HTTP_201_CREATED)
def create_test(
    payload: TestCreate,
    current_user: User = Depends(require_roles(UserRole.TEACHER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    pass_key = f"{secrets.randbelow(9000) + 1000}"
    test = Test(
        created_by=current_user.id,
        title=payload.title.strip(),
        description=payload.description,
        pass_key=pass_key,
        duration_minutes=payload.duration_minutes,
        max_warnings=payload.max_warnings,
        is_active=True,
    )
    db.add(test)
    db.flush()

    for idx, q in enumerate(payload.questions):
        db.add(
            TestQuestion(
                test_id=test.id,
                question_text=q.question_text.strip(),
                option_a=q.option_a.strip(),
                option_b=q.option_b.strip(),
                option_c=q.option_c.strip(),
                option_d=q.option_d.strip(),
                correct_option=q.correct_option,
                order_index=idx,
            )
        )
    db.commit()
    db.refresh(test)
    return TestManageOut(
        id=test.id,
        title=test.title,
        description=test.description,
        pass_key=test.pass_key,
        duration_minutes=test.duration_minutes,
        max_warnings=test.max_warnings,
        is_active=test.is_active,
        question_count=len(payload.questions),
        submission_count=0,
        created_at=test.created_at,
    )


@router.post("/{test_id}/start", response_model=TestStartResponse)
def start_test(
    test_id: uuid.UUID,
    payload: TestStartRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    test = db.scalar(
        select(Test).options(joinedload(Test.questions)).where(Test.id == test_id, Test.is_active.is_(True))
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Active test not found")
    if test.pass_key != payload.pass_key.strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid 4-digit pass key")

    existing = db.scalar(
        select(TestSubmission).where(TestSubmission.test_id == test.id, TestSubmission.student_id == current_user.id)
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="You have already submitted this test")

    return TestStartResponse(
        id=test.id,
        title=test.title,
        description=test.description,
        duration_minutes=test.duration_minutes,
        max_warnings=test.max_warnings,
        questions=[
            TestQuestionStudentOut(
                id=q.id,
                question_text=q.question_text,
                option_a=q.option_a,
                option_b=q.option_b,
                option_c=q.option_c,
                option_d=q.option_d,
                order_index=q.order_index,
            )
            for q in test.questions
        ],
    )


@router.post("/{test_id}/submit", response_model=TestSubmissionOut)
def submit_test(
    test_id: uuid.UUID,
    payload: TestSubmitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    test = db.scalar(
        select(Test).options(joinedload(Test.questions)).where(Test.id == test_id, Test.is_active.is_(True))
    )
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    if test.pass_key != payload.pass_key.strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Invalid pass key")

    existing = db.scalar(
        select(TestSubmission).where(TestSubmission.test_id == test.id, TestSubmission.student_id == current_user.id)
    )
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Test already submitted")

    score = 0
    for q in test.questions:
        ans = payload.answers.get(str(q.id), "").upper()
        if ans == q.correct_option:
            score += 1

    sub = TestSubmission(
        test_id=test.id,
        student_id=current_user.id,
        answers=payload.answers,
        score=score,
        total_questions=len(test.questions),
        violations_count=payload.violations_count,
    )
    db.add(sub)
    db.commit()
    db.refresh(sub)
    return TestSubmissionOut(
        id=sub.id,
        test_id=sub.test_id,
        student_id=sub.student_id,
        student_name=current_user.full_name,
        student_email=current_user.email,
        score=sub.score,
        total_questions=sub.total_questions,
        violations_count=sub.violations_count,
        submitted_at=sub.submitted_at,
    )


@router.get("/{test_id}/submissions", response_model=list[TestSubmissionOut])
def list_test_submissions(
    test_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.TEACHER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    test = db.get(Test, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    if current_user.role != UserRole.ADMIN and test.created_by != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only view submissions for your own tests")

    rows = db.execute(
        select(TestSubmission, User)
        .join(User, TestSubmission.student_id == User.id)
        .where(TestSubmission.test_id == test_id)
        .order_by(TestSubmission.submitted_at.desc())
    ).all()
    return [
        TestSubmissionOut(
            id=sub.id,
            test_id=sub.test_id,
            student_id=sub.student_id,
            student_name=u.full_name,
            student_email=u.email,
            score=sub.score,
            total_questions=sub.total_questions,
            violations_count=sub.violations_count,
            submitted_at=sub.submitted_at,
        )
        for sub, u in rows
    ]


@router.delete("/{test_id}", response_model=MessageResponse)
def delete_test(
    test_id: uuid.UUID,
    current_user: User = Depends(require_roles(UserRole.TEACHER, UserRole.ADMIN)),
    db: Session = Depends(get_db),
):
    test = db.get(Test, test_id)
    if not test:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Test not found")
    if current_user.role != UserRole.ADMIN and test.created_by != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only delete your own tests")
    db.delete(test)
    db.commit()
    return MessageResponse(message="Test deleted")
