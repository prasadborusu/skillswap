import os
import tempfile
from collections.abc import Generator
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import Session, sessionmaker

# Force isolated test configuration before importing app
_TEST_DIR = tempfile.mkdtemp(prefix="skillswap_test_")
os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DIR}/test.db"
os.environ["DB_SECRET_ARN"] = ""
os.environ["DB_HOST"] = ""
os.environ["AUTH_MODE"] = "local"
os.environ["STORAGE_MODE"] = "local"
os.environ["LOCAL_UPLOAD_DIR"] = f"{_TEST_DIR}/uploads"
os.environ["LOCAL_AUTH_STORE"] = f"{_TEST_DIR}/auth_creds.json"
os.environ["EMAIL_MODE"] = "console"

from app.core.database import get_db  # noqa: E402
from app.core.security import create_local_token, save_local_credential  # noqa: E402
from app.main import app  # noqa: E402
from app.models import Base  # noqa: E402
from app.models.user import StudentProfile, TeacherProfile, User, UserRole, UserStatus  # noqa: E402

engine = create_engine(os.environ["DATABASE_URL"], connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


@pytest.fixture(autouse=True)
def setup_database() -> Generator[None, None, None]:
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    yield


@pytest.fixture()
def db_session() -> Generator[Session, None, None]:
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


@pytest.fixture()
def client(db_session: Session) -> Generator[TestClient, None, None]:
    def override_get_db():
        try:
            yield db_session
        finally:
            pass

    app.dependency_overrides[get_db] = override_get_db
    with TestClient(app) as c:
        yield c
    app.dependency_overrides.clear()


def create_test_user(
    db: Session, email: str, full_name: str, role: UserRole, department: str = "Computer Science"
) -> tuple[User, dict[str, str]]:
    sub = f"local-test-{email}"
    user = User(
        cognito_sub=sub,
        email=email,
        full_name=full_name,
        role=role,
        status=UserStatus.ACTIVE,
    )
    db.add(user)
    db.flush()
    if role == UserRole.STUDENT:
        db.add(StudentProfile(user_id=user.id, department=department, year_of_study=2))
    elif role == UserRole.TEACHER:
        db.add(TeacherProfile(user_id=user.id, department=department, designation="Mentor"))
    save_local_credential(email, "Password123!")
    db.commit()
    db.refresh(user)
    token = create_local_token(sub, role.value, email, "access")
    return user, {"Authorization": f"Bearer {token}"}
