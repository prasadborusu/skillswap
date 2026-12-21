"""CLI helper to assign ADMIN or TEACHER role to a registered user in RDS."""
import sys
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models.user import TeacherProfile, User, UserRole


def main() -> None:
    if len(sys.argv) != 3 or sys.argv[2].upper() not in ("STUDENT", "TEACHER", "ADMIN"):
        print("Usage: python -m app.promote_user <email> <STUDENT|TEACHER|ADMIN>")
        sys.exit(1)

    email = sys.argv[1].lower()
    target_role = UserRole(sys.argv[2].upper())

    with SessionLocal() as db:
        user = db.scalar(select(User).where(User.email == email))
        if not user:
            print(f"User not found: {email}. Register and verify the account first.")
            sys.exit(1)
        user.role = target_role
        if target_role == UserRole.TEACHER:
            existing_tp = db.scalar(select(TeacherProfile).where(TeacherProfile.user_id == user.id))
            if not existing_tp:
                db.add(TeacherProfile(user_id=user.id, designation="Mentor"))
        db.commit()
        print(f"Updated {email} -> role={target_role.value}")


if __name__ == "__main__":
    main()
