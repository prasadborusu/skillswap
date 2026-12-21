from app.models.user import UserRole
from tests.conftest import create_test_user


def test_mutual_skill_matching_and_exchange_workflow(client, db_session):
    student_a, headers_a = create_test_user(db_session, "alice@edu.test", "Alice", UserRole.STUDENT, "CS")
    student_b, headers_b = create_test_user(db_session, "bob@edu.test", "Bob", UserRole.STUDENT, "Design")

    # Alice teaches Java, wants UI/UX
    r1 = client.post(
        "/api/v1/skills/offered",
        json={"skill_name": "Java", "category_name": "Programming", "proficiency_level": "ADVANCED"},
        headers=headers_a,
    )
    assert r1.status_code == 201
    java_id = r1.json()["skill_id"]

    r2 = client.post(
        "/api/v1/skills/wanted",
        json={"skill_name": "UI/UX", "category_name": "Design", "proficiency_level": "BEGINNER"},
        headers=headers_a,
    )
    assert r2.status_code == 201
    uiux_id = r2.json()["skill_id"]

    # Bob teaches UI/UX, wants Java
    assert client.post(
        "/api/v1/skills/offered",
        json={"skill_name": "UI/UX", "category_name": "Design", "proficiency_level": "EXPERT"},
        headers=headers_b,
    ).status_code == 201
    assert client.post(
        "/api/v1/skills/wanted",
        json={"skill_name": "Java", "category_name": "Programming", "proficiency_level": "BEGINNER"},
        headers=headers_b,
    ).status_code == 201

    # Alice searches matches
    matches = client.get("/api/v1/skills/matches", headers=headers_a)
    assert matches.status_code == 200
    items = matches.json()["items"]
    assert len(items) == 1
    assert items[0]["student_id"] == str(student_b.id)
    assert items[0]["is_mutual_match"] is True
    assert "UI/UX" in items[0]["matched_teach_skills"]
    assert "Java" in items[0]["matched_learn_skills"]

    # Alice sends exchange request to Bob
    req_resp = client.post(
        "/api/v1/exchange/requests",
        json={
            "receiver_id": str(student_b.id),
            "skill_offered_id": java_id,
            "skill_requested_id": uiux_id,
            "message": "Let's swap Java for UI/UX!",
            "proposed_schedule": "Wednesdays 4 PM",
        },
        headers=headers_a,
    )
    assert req_resp.status_code == 201
    req_id = req_resp.json()["id"]
    assert req_resp.json()["status"] == "PENDING"

    # Bob accepts, then Alice marks completed
    acc = client.post(f"/api/v1/exchange/requests/{req_id}/accept", headers=headers_b)
    assert acc.status_code == 200
    assert acc.json()["status"] == "ACCEPTED"

    comp = client.post(f"/api/v1/exchange/requests/{req_id}/complete", headers=headers_a)
    assert comp.status_code == 200
    assert comp.json()["status"] == "COMPLETED"

    # Alice received acceptance notification
    notifs = client.get("/api/v1/notifications", headers=headers_a).json()
    assert any(n["type"] == "EXCHANGE_ACCEPTED" for n in notifs)
