from app.models.user import UserRole
from tests.conftest import create_test_user


def test_student_hub_request_and_admin_approval(client, db_session):
    _, admin_h = create_test_user(db_session, "admin@edu.test", "Admin", UserRole.ADMIN)
    _, student_h = create_test_user(db_session, "s1@edu.test", "Student", UserRole.STUDENT)

    req = client.post(
        "/api/v1/hub-requests",
        json={
            "proposed_name": "Cloud & AWS Hub",
            "category": "Cloud Computing",
            "description": "Hands-on AWS architecture and serverless study group.",
            "justification": "Many students are preparing for AWS certifications.",
            "expected_interest": "45+ students",
        },
        headers=student_h,
    )
    assert req.status_code == 201
    req_id = req.json()["id"]
    assert req.json()["status"] == "PENDING"

    # Admin lists pending requests and approves
    pending = client.get("/api/v1/admin/hub-requests?status=PENDING", headers=admin_h)
    assert pending.status_code == 200
    assert len(pending.json()) == 1

    approved = client.post(
        f"/api/v1/admin/hub-requests/{req_id}/approve",
        json={"admin_remarks": "Great initiative!"},
        headers=admin_h,
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "APPROVED"
    assert approved.json()["created_hub_id"] is not None

    # Hub is now visible in public hub list
    hubs = client.get("/api/v1/hubs", headers=student_h).json()["items"]
    assert any(h["name"] == "Cloud & AWS Hub" for h in hubs)
