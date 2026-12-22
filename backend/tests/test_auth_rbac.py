from sqlalchemy import select
from app.models.user import User, UserRole
from tests.conftest import create_test_user


def test_unauthenticated_access_blocked(client):
    assert client.get("/api/v1/users/me").status_code == 401
    assert client.get("/api/v1/hubs").status_code == 401
    assert client.get("/api/v1/admin/dashboard").status_code == 401


def test_student_cannot_access_admin_apis(client, db_session):
    _, student_headers = create_test_user(db_session, "s1@edu.test", "Student One", UserRole.STUDENT)
    assert client.get("/api/v1/admin/dashboard", headers=student_headers).status_code == 403
    assert client.get("/api/v1/admin/students", headers=student_headers).status_code == 403
    assert client.post(
        "/api/v1/admin/hubs",
        json={"name": "Rogue Hub", "description": "Should fail", "category": "Tech"},
        headers=student_headers,
    ).status_code == 403


def test_register_login_refresh_and_privacy_controls(client, db_session):
    # Cannot self-register as ADMIN
    bad_reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "evil@skillswap.edu",
            "password": "Password123!",
            "full_name": "Evil User",
            "role": "ADMIN",
        },
    )
    assert bad_reg.status_code == 403

    # Student without @mbu.asia is rejected
    non_mbu = client.post(
        "/api/v1/auth/register",
        json={
            "email": "outsider@gmail.com",
            "password": "Password123!",
            "full_name": "Outsider",
        },
    )
    assert non_mbu.status_code == 400

    # Valid student registration (@mbu.asia)
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "email": "newstudent@mbu.asia",
            "password": "Password123!",
            "full_name": "New Student",
            "department": "Data Science",
            "year_of_study": 2,
        },
    )
    assert reg.status_code == 201
    assert reg.json()["requires_confirmation"] is True

    # Cannot login before email verification
    unverified_login = client.post(
        "/api/v1/auth/login", json={"email": "newstudent@mbu.asia", "password": "Password123!"}
    )
    assert unverified_login.status_code == 403
    assert "EMAIL_NOT_VERIFIED" in unverified_login.text

    # Resend immediately is blocked by 2-minute cooldown
    resend_blocked = client.post("/api/v1/auth/resend-code", json={"email": "newstudent@mbu.asia"})
    assert resend_blocked.status_code == 429

    # Confirm with OTP stored on user
    user_row = db_session.scalar(select(User).where(User.email == "newstudent@mbu.asia"))
    assert user_row is not None and user_row.verification_code is not None
    confirm_resp = client.post(
        "/api/v1/auth/confirm",
        json={"email": "newstudent@mbu.asia", "code": user_row.verification_code},
    )
    assert confirm_resp.status_code == 200

    # Login & refresh
    login = client.post(
        "/api/v1/auth/login", json={"email": "newstudent@mbu.asia", "password": "Password123!"}
    )
    assert login.status_code == 200
    tokens = login.json()
    headers = {"Authorization": f"Bearer {tokens['access_token']}"}

    me = client.get("/api/v1/users/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "newstudent@mbu.asia"

    refreshed = client.post(
        "/api/v1/auth/refresh", json={"refresh_token": tokens["refresh_token"]}
    )
    assert refreshed.status_code == 200

    # Forgot & reset password
    forgot = client.post("/api/v1/auth/forgot-password", json={"email": "newstudent@mbu.asia"})
    assert forgot.status_code == 200
    db_session.refresh(user_row)
    assert user_row.verification_code is not None
    reset = client.post(
        "/api/v1/auth/reset-password",
        json={
            "email": "newstudent@mbu.asia",
            "code": user_row.verification_code,
            "new_password": "NewPassword123!",
        },
    )
    assert reset.status_code == 200
    new_login = client.post(
        "/api/v1/auth/login", json={"email": "newstudent@mbu.asia", "password": "NewPassword123!"}
    )
    assert new_login.status_code == 200

    # Export & delete account
    export_resp = client.get("/api/v1/users/me/export", headers=headers)
    assert export_resp.status_code == 200
    del_resp = client.delete("/api/v1/users/me", headers=headers)
    assert del_resp.status_code == 200
    assert client.get("/api/v1/users/me", headers=headers).status_code == 403


def test_admin_can_remove_user(client, db_session):
    admin, admin_headers = create_test_user(db_session, "admin_del@mbu.asia", "Admin", UserRole.ADMIN)
    student, student_headers = create_test_user(db_session, "rem_s@mbu.asia", "Remove Me", UserRole.STUDENT)

    # Non-admin cannot delete users
    assert client.delete(f"/api/v1/admin/users/{student.id}", headers=student_headers).status_code == 403

    # Admin cannot delete self
    assert client.delete(f"/api/v1/admin/users/{admin.id}", headers=admin_headers).status_code == 400

    # Admin removes student
    res = client.delete(f"/api/v1/admin/users/{student.id}", headers=admin_headers)
    assert res.status_code == 200

    # Student no longer appears in active list and token is rejected
    students = client.get("/api/v1/admin/students", headers=admin_headers).json()
    assert all(item["id"] != str(student.id) for item in students["items"])
    assert client.get("/api/v1/users/me", headers=student_headers).status_code in (401, 403)
