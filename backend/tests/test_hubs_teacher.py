from app.models.user import UserRole
from tests.conftest import create_test_user


def test_teacher_hub_assignment_and_isolation(client, db_session):
    _, admin_h = create_test_user(db_session, "admin@edu.test", "Admin", UserRole.ADMIN)
    teacher1, t1_h = create_test_user(db_session, "t1@edu.test", "Teacher One", UserRole.TEACHER)
    _, t2_h = create_test_user(db_session, "t2@edu.test", "Teacher Two", UserRole.TEACHER)
    student, s_h = create_test_user(db_session, "s1@edu.test", "Student One", UserRole.STUDENT)

    # Admin creates hub
    hub_resp = client.post(
        "/api/v1/admin/hubs",
        json={"name": "Python Hub", "description": "Learn Python together", "category": "Programming"},
        headers=admin_h,
    )
    assert hub_resp.status_code == 201
    hub_id = hub_resp.json()["id"]

    # Admin assigns Teacher 1
    assign = client.post(f"/api/v1/admin/hubs/{hub_id}/teachers/{teacher1.id}", headers=admin_h)
    assert assign.status_code == 200

    # Student joins hub
    assert client.post(f"/api/v1/hubs/{hub_id}/join", headers=s_h).status_code == 200

    # Teacher 1 can view assigned hub members and post announcement
    members = client.get(f"/api/v1/teacher/hubs/{hub_id}/students", headers=t1_h)
    assert members.status_code == 200
    assert len(members.json()) == 1
    assert members.json()[0]["student_id"] == str(student.id)

    ann = client.post(
        f"/api/v1/hubs/{hub_id}/announcements",
        json={"title": "Welcome", "content": "First study session this Friday!", "is_pinned": True},
        headers=t1_h,
    )
    assert ann.status_code == 201

    # Teacher 2 (unassigned) CANNOT manage or view assigned-only endpoints for this hub
    assert client.get(f"/api/v1/teacher/hubs/{hub_id}/students", headers=t2_h).status_code == 403
    assert client.patch(
        f"/api/v1/teacher/hubs/{hub_id}",
        json={"description": "Hijacked description"},
        headers=t2_h,
    ).status_code == 403
    assert client.post(
        f"/api/v1/hubs/{hub_id}/announcements",
        json={"title": "Unassigned", "content": "Should be blocked"},
        headers=t2_h,
    ).status_code == 403

    # Student asks question and Teacher 1 answers
    q = client.post(
        f"/api/v1/hubs/{hub_id}/questions",
        json={"title": "How do decorators work?", "body": "Can someone explain @wraps?"},
        headers=s_h,
    )
    assert q.status_code == 201
    q_id = q.json()["id"]

    ans = client.post(
        f"/api/v1/hubs/{hub_id}/questions/{q_id}/answers",
        json={"body": "Decorators wrap a function to extend its behavior."},
        headers=t1_h,
    )
    assert ans.status_code == 201
