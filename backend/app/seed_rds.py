"""Seed initial MBU Learning Hubs and Campus Events into RDS PostgreSQL."""
from datetime import date, time, timedelta
from sqlalchemy import select
from app.core.database import SessionLocal
from app.models.event import Event, EventCategory, EventStatus
from app.models.hub import Hub, HubStatus
from app.models.user import User, UserRole


def main() -> None:
    with SessionLocal() as db:
        creator = db.scalar(select(User).order_by(User.created_at.asc()))
        if not creator:
            print("No users in RDS yet; skipping seed.")
            return

        hubs_data = [
            ("Programming Help Hub", "Programming", "Peer mentoring for Python, Java, C++, and problem-solving."),
            ("AI & Machine Learning Hub", "AI & ML", "Collaborate on ML projects, Kaggle competitions, and deep learning."),
            ("Web Development Hub", "Web Dev", "Build full-stack React, Next.js, and FastAPI applications together."),
            ("Communication & Career Hub", "Career", "Mock interviews, resume reviews, and presentation skills."),
        ]
        for name, cat, desc in hubs_data:
            if not db.scalar(select(Hub).where(Hub.name == name)):
                db.add(Hub(name=name, category=cat, description=desc, status=HubStatus.ACTIVE, max_capacity=150, created_by=creator.id))

        events_data = [
            ("MBU Campus Hackathon 2027", "MBU Tech Club", EventCategory.HACKATHONS, 10, "Main Auditorium"),
            ("Cloud & AWS Serverless Workshop", "AWS Cloud Club MBU", EventCategory.WORKSHOPS, 5, "CSE Seminar Hall"),
            ("UI/UX & Product Design Sprint", "Design Collective", EventCategory.WORKSHOPS, 18, "Innovation Lab"),
        ]
        for title, org, cat, offset, venue in events_data:
            if not db.scalar(select(Event).where(Event.title == title)):
                db.add(
                    Event(
                        title=title,
                        description=f"Official campus event hosted by {org}. Open to all MBU students.",
                        organizer=org,
                        category=cat,
                        event_date=date.today() + timedelta(days=offset),
                        start_time=time(10, 0),
                        end_time=time(16, 0),
                        venue=venue,
                        registration_url="https://mbu.asia",
                        status=EventStatus.PUBLISHED,
                        created_by=creator.id,
                    )
                )
        db.commit()
        print("Seeded MBU Hubs and Campus Events into RDS.")


if __name__ == "__main__":
    main()
