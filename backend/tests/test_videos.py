from app.models.user import UserRole
from tests.conftest import create_test_user


def test_skill_video_upload_and_admin_moderation(client, db_session):
    _, admin_h = create_test_user(db_session, "admin@gmail.com", "Admin", UserRole.ADMIN)
    _, s1_h = create_test_user(db_session, "s1@mbu.asia", "Student One", UserRole.STUDENT, "CSE")
    _, s2_h = create_test_user(db_session, "s2@mbu.asia", "Student Two", UserRole.STUDENT, "AIML")

    # Student presigns video upload
    presign = client.post(
        "/api/v1/uploads/presign",
        json={"prefix": "videos", "file_name": "intro.mp4", "mime_type": "video/mp4", "file_size": 4096},
        headers=s1_h,
    )
    assert presign.status_code == 200
    video_key = presign.json()["object_key"]

    # Student submits video -> starts PENDING
    vid = client.post(
        "/api/v1/videos",
        json={
            "title": "Java Streams in 5 Minutes",
            "description": "Quick walkthrough of map, filter, and collect.",
            "skill_name": "Java",
            "category": "Programming",
            "video_key": video_key,
        },
        headers=s1_h,
    )
    assert vid.status_code == 201
    vid_id = vid.json()["id"]
    assert vid.json()["status"] == "PENDING"

    # Other students CANNOT see pending video in public feed
    feed_before = client.get("/api/v1/videos", headers=s2_h).json()["items"]
    assert len(feed_before) == 0

    # Student cannot approve own video
    assert client.post(f"/api/v1/admin/videos/{vid_id}/approve", json={}, headers=s1_h).status_code == 403

    # Admin approves video -> becomes public
    approved = client.post(
        f"/api/v1/admin/videos/{vid_id}/approve",
        json={"admin_remarks": "Clear and helpful tutorial!"},
        headers=admin_h,
    )
    assert approved.status_code == 200
    assert approved.json()["status"] == "APPROVED"

    # Other student now sees it in public feed
    feed_after = client.get("/api/v1/videos", headers=s2_h).json()["items"]
    assert len(feed_after) == 1
    assert feed_after[0]["title"] == "Java Streams in 5 Minutes"

    # Google Drive link video submission + embed URL conversion
    drive_vid = client.post(
        "/api/v1/videos",
        json={
            "title": "Python FastAPI Crash Course",
            "skill_name": "FastAPI",
            "category": "Programming",
            "external_url": "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/view?usp=sharing",
        },
        headers=s1_h,
    )
    assert drive_vid.status_code == 201
    assert drive_vid.json()["is_embed"] is True
    assert drive_vid.json()["video_url"] == "https://drive.google.com/file/d/1AbCdEfGhIjKlMnOpQrStUvWxYz/preview"
    drive_id = drive_vid.json()["id"]

    # Another student CANNOT delete s1's video
    assert client.delete(f"/api/v1/videos/{drive_id}", headers=s2_h).status_code == 403

    # Uploader CAN delete own video
    assert client.delete(f"/api/v1/videos/{drive_id}", headers=s1_h).status_code == 200

    # Admin CAN delete any video
    assert client.delete(f"/api/v1/videos/{vid_id}", headers=admin_h).status_code == 200
