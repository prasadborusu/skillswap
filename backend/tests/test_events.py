from datetime import date, timedelta
from app.models.user import UserRole
from tests.conftest import create_test_user


def test_events_publishing_visibility_and_uploads(client, db_session):
    _, admin_h = create_test_user(db_session, "admin@edu.test", "Admin", UserRole.ADMIN)
    _, student_h = create_test_user(db_session, "s1@edu.test", "Student", UserRole.STUDENT)

    # Student cannot create official event
    assert client.post(
        "/api/v1/admin/events",
        json={
            "title": "Unauthorized Event",
            "description": "Should fail with 403",
            "organizer": "Student",
            "category": "Workshops",
            "event_date": str(date.today() + timedelta(days=5)),
            "start_time": "10:00:00",
            "end_time": "12:00:00",
            "venue": "Hall A",
        },
        headers=student_h,
    ).status_code == 403

    # Admin creates DRAFT and PUBLISHED events
    draft = client.post(
        "/api/v1/admin/events",
        json={
            "title": "Secret Draft Event",
            "description": "Not published yet",
            "organizer": "Dean Office",
            "category": "Seminars",
            "event_date": str(date.today() + timedelta(days=10)),
            "start_time": "14:00:00",
            "end_time": "16:00:00",
            "venue": "Room 101",
            "status": "DRAFT",
        },
        headers=admin_h,
    )
    assert draft.status_code == 201

    pub = client.post(
        "/api/v1/admin/events",
        json={
            "title": "AI Workshop",
            "description": "Intro to neural networks",
            "organizer": "AI Club",
            "category": "Workshops",
            "event_date": str(date.today() + timedelta(days=7)),
            "start_time": "11:00:00",
            "end_time": "13:00:00",
            "venue": "Lab 3",
            "status": "PUBLISHED",
        },
        headers=admin_h,
    )
    assert pub.status_code == 201
    pub_id = pub.json()["id"]

    # Student sees only PUBLISHED event
    ev_list = client.get("/api/v1/events", headers=student_h).json()["items"]
    assert len(ev_list) == 1
    assert ev_list[0]["title"] == "AI Workshop"

    # Student saves event
    assert client.post(f"/api/v1/events/{pub_id}/save", headers=student_h).status_code == 200
    saved = client.get("/api/v1/events/saved/mine", headers=student_h).json()
    assert len(saved) == 1

    # Presigned upload validation
    bad_upload = client.post(
        "/api/v1/uploads/presign",
        json={"prefix": "events", "file_name": "malware.exe", "mime_type": "application/x-msdownload", "file_size": 100},
        headers=admin_h,
    )
    assert bad_upload.status_code == 400

    good_upload = client.post(
        "/api/v1/uploads/presign",
        json={"prefix": "events", "file_name": "poster.png", "mime_type": "image/png", "file_size": 2048},
        headers=admin_h,
    )
    assert good_upload.status_code == 200
    assert good_upload.json()["object_key"].startswith("events/")
