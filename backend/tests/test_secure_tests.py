from app.models.user import UserRole
from tests.conftest import create_test_user


def test_secure_tests_passkey_and_submission_workflow(client, db_session):
    _, teacher_h = create_test_user(db_session, "teacher@mbu.asia", "Prof Rao", UserRole.TEACHER)
    _, student_h = create_test_user(db_session, "s1@mbu.asia", "Student One", UserRole.STUDENT)

    # Student cannot create a test
    assert client.post(
        "/api/v1/tests",
        json={
            "title": "Unauthorized Test",
            "duration_minutes": 15,
            "questions": [
                {
                    "question_text": "1+1?",
                    "option_a": "1",
                    "option_b": "2",
                    "option_c": "3",
                    "option_d": "4",
                    "correct_option": "B",
                }
            ],
        },
        headers=student_h,
    ).status_code == 403

    # Teacher creates test -> auto-generates 4-digit pass key
    created = client.post(
        "/api/v1/tests",
        json={
            "title": "Python Basics Quiz",
            "description": "Closed-book 15 min assessment",
            "duration_minutes": 15,
            "max_warnings": 5,
            "questions": [
                {
                    "question_text": "Which keyword defines a function in Python?",
                    "option_a": "func",
                    "option_b": "def",
                    "option_c": "function",
                    "option_d": "lambda",
                    "correct_option": "B",
                }
            ],
        },
        headers=teacher_h,
    )
    assert created.status_code == 201
    test_data = created.json()
    test_id = test_data["id"]
    pass_key = test_data["pass_key"]
    assert len(pass_key) == 4
    assert pass_key.isdigit()
    assert test_data["max_warnings"] == 5

    # Wrong pass key rejected
    assert client.post(f"/api/v1/tests/{test_id}/start", json={"pass_key": "0000"}, headers=student_h).status_code == 403

    # Valid pass key starts test and hides correct_option
    started = client.post(f"/api/v1/tests/{test_id}/start", json={"pass_key": pass_key}, headers=student_h)
    assert started.status_code == 200
    assert started.json()["max_warnings"] == 5
    q_id = started.json()["questions"][0]["id"]
    assert "correct_option" not in started.json()["questions"][0]

    # Student submits answer + violation count
    submitted = client.post(
        f"/api/v1/tests/{test_id}/submit",
        json={"pass_key": pass_key, "answers": {q_id: "B"}, "violations_count": 1},
        headers=student_h,
    )
    assert submitted.status_code == 200
    assert submitted.json()["score"] == 1
    assert submitted.json()["violations_count"] == 1

    # Duplicate submission blocked
    assert client.post(
        f"/api/v1/tests/{test_id}/submit",
        json={"pass_key": pass_key, "answers": {q_id: "B"}, "violations_count": 0},
        headers=student_h,
    ).status_code == 409

    # Teacher views submissions
    subs = client.get(f"/api/v1/tests/{test_id}/submissions", headers=teacher_h)
    assert subs.status_code == 200
    assert len(subs.json()) == 1
    assert subs.json()[0]["score"] == 1
