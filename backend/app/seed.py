"""Idempotent seed script for local development."""
from datetime import date, time, timedelta
import uuid
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.database import SessionLocal
from app.core.security import save_local_credential
from app.models.event import Event, EventCategory, EventStatus
from app.models.hub import Hub, HubStatus, HubTeacher
from app.models.skill import LearningFormat, ProficiencyLevel, Skill, SkillCategory, SkillType, StudentSkill
from app.models.user import StudentProfile, TeacherProfile, User, UserRole, UserStatus


def run_seed(db: Session) -> None:
    if db.scalar(select(User).where(User.email == "admin@skillswap.edu")):
        return

    admin = User(
        cognito_sub=f"local-{uuid.uuid4()}",
        email="admin@skillswap.edu",
        full_name="Dr. Elena Vance",
        role=UserRole.ADMIN,
        status=UserStatus.ACTIVE,
    )
    teacher1 = User(
        cognito_sub=f"local-{uuid.uuid4()}",
        email="teacher1@skillswap.edu",
        full_name="Prof. Marcus Chen",
        role=UserRole.TEACHER,
        status=UserStatus.ACTIVE,
    )
    teacher2 = User(
        cognito_sub=f"local-{uuid.uuid4()}",
        email="teacher2@skillswap.edu",
        full_name="Ananya Rao",
        role=UserRole.TEACHER,
        status=UserStatus.ACTIVE,
    )
    student1 = User(
        cognito_sub=f"local-{uuid.uuid4()}",
        email="alice@skillswap.edu",
        full_name="Alice Johnson",
        role=UserRole.STUDENT,
        status=UserStatus.ACTIVE,
    )
    student2 = User(
        cognito_sub=f"local-{uuid.uuid4()}",
        email="bob@skillswap.edu",
        full_name="Bob Patel",
        role=UserRole.STUDENT,
        status=UserStatus.ACTIVE,
    )
    db.add_all([admin, teacher1, teacher2, student1, student2])
    db.flush()

    db.add_all([
        TeacherProfile(user_id=teacher1.id, department="Computer Science", designation="Senior Mentor", expertise="Java, Distributed Systems"),
        TeacherProfile(user_id=teacher2.id, department="Design & Media", designation="Lead Coordinator", expertise="UI/UX, Product Design"),
        StudentProfile(user_id=student1.id, department="Computer Science", year_of_study=3, bio="Java & backend enthusiast looking to learn UI/UX."),
        StudentProfile(user_id=student2.id, department="Design", year_of_study=2, bio="UI/UX designer eager to learn Java."),
    ])

    for email in [admin.email, teacher1.email, teacher2.email, student1.email, student2.email]:
        save_local_credential(email, "SkillSwap123!")

    cat_prog = SkillCategory(name="Programming", description="Software engineering and languages")
    cat_design = SkillCategory(name="Design", description="UI/UX and visual design")
    db.add_all([cat_prog, cat_design])
    db.flush()

    sk_java = Skill(category_id=cat_prog.id, name="Java")
    sk_uiux = Skill(category_id=cat_design.id, name="UI/UX Design")
    db.add_all([sk_java, sk_uiux])
    db.flush()

    db.add_all([
        StudentSkill(user_id=student1.id, skill_id=sk_java.id, skill_type=SkillType.TEACH, proficiency_level=ProficiencyLevel.ADVANCED, preferred_format=LearningFormat.HYBRID, availability="Tue/Thu 4-6 PM"),
        StudentSkill(user_id=student1.id, skill_id=sk_uiux.id, skill_type=SkillType.LEARN, proficiency_level=ProficiencyLevel.BEGINNER, preferred_format=LearningFormat.ONLINE),
        StudentSkill(user_id=student2.id, skill_id=sk_uiux.id, skill_type=SkillType.TEACH, proficiency_level=ProficiencyLevel.EXPERT, preferred_format=LearningFormat.ONLINE, availability="Mon/Wed 5-7 PM"),
        StudentSkill(user_id=student2.id, skill_id=sk_java.id, skill_type=SkillType.LEARN, proficiency_level=ProficiencyLevel.BEGINNER, preferred_format=LearningFormat.HYBRID),
    ])

    hub1 = Hub(name="Java Learning Hub", description="Peer mentoring, OOP practice, and data structures in Java.", category="Programming", status=HubStatus.ACTIVE, max_capacity=100, created_by=admin.id)
    hub2 = Hub(name="AI & Machine Learning Hub", description="Collaborative study group for ML fundamentals and applied projects.", category="AI & Data", status=HubStatus.ACTIVE, max_capacity=120, created_by=admin.id)
    db.add_all([hub1, hub2])
    db.flush()

    db.add_all([
        HubTeacher(hub_id=hub1.id, teacher_id=teacher1.id, assigned_by=admin.id),
        HubTeacher(hub_id=hub2.id, teacher_id=teacher2.id, assigned_by=admin.id),
    ])

    db.add(
        Event(
            title="Annual Campus Hackathon 2027",
            description="48-hour student hackathon building campus productivity and sustainability tools.",
            organizer="ACM Student Chapter",
            category=EventCategory.HACKATHONS,
            event_date=date.today() + timedelta(days=14),
            start_time=time(9, 0),
            end_time=time(18, 0),
            venue="Main Auditorium",
            registration_url="https://example.edu/hackathon",
            status=EventStatus.PUBLISHED,
            created_by=admin.id,
        )
    )
    db.commit()


if __name__ == "__main__":
    with SessionLocal() as session:
        run_seed(session)
        print("Seeded SkillSwap database.")
