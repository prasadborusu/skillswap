# SkillSwap — Development Task Breakdown

## Stage 1: Project Structure, DB Schema & UI Design System
- Initialize backend (`FastAPI`, `SQLAlchemy`, `Alembic`, `Pydantic`) and frontend (`Next.js App Router`, `Tailwind CSS`, `TanStack Query`).
- Implement all 21 PostgreSQL tables with UUID PKs, FKs, indexes, timestamps, and initial Alembic migration.
- Configure `docker-compose.yml` for local PostgreSQL + backend + frontend.
- Build clean university UI design system (white/light surface, navy blue `#0f294a` & subtle blue accents, accessible typography, loading/empty/error states).

## Stage 2: Cognito Authentication & Role-Based Access Control
- Implement Cognito JWKS JWT validation + Local Dev JWT mode (`auth_mode=local|cognito`).
- Implement access & refresh tokens, `/auth/register`, `/auth/login`, `/auth/refresh`.
- Enforce `STUDENT`, `TEACHER`, and `ADMIN` dependencies in FastAPI, plus teacher-to-hub ownership checks.

## Stage 3: Student Profiles & Skill Exchange
- Build student/teacher profile management, data export, and account deletion.
- Build `Skills I Can Teach` and `Skills I Want to Learn` CRUD.
- Build PostgreSQL rule-based matching engine (mutual matches prioritized, partial matches included, department & proficiency filters).
- Implement full 5-state Skill Exchange Request workflow (`PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED`, `COMPLETED`).

## Stage 4: Learning Hubs, Memberships & Teacher Assignments
- Admin hub creation, editing, deactivation, and multi-teacher assignment.
- Student hub browsing, joining (with capacity checks), and leaving.
- Hub interior: Announcements, Q&A ("Ask a Doubt"), Learning Resources, Study Sessions, Member List, Assigned Teachers.
- Teacher-scoped endpoints and moderation controls.

## Stage 5: Hub Creation Requests & Admin Approval
- Student hub request form (`proposed_name`, `category`, `description`, `justification`, `expected_interest`).
- Admin review queue with Approve (auto-creates hub) and Reject (with remarks).

## Stage 6: Campus Events
- Admin event creation, editing, status management (`DRAFT`, `PUBLISHED`, `CANCELLED`, `COMPLETED`), and S3 poster upload.
- Student event browsing, category filtering, search, bookmarking/saving, and external registration links.

## Stage 7: Dashboards, Notifications & Analytics
- Student, Teacher, and Admin role-specific dashboards with live backend data.
- In-app notifications stored in PostgreSQL + Amazon SES email service abstraction.
- Content reporting, moderation, and admin audit logs.

## Stage 8: S3 Storage, Security, Monitoring & AWS Deployment
- Presigned S3 upload/download service with MIME, extension, and size validation (`profiles/`, `events/`, `hubs/`, `resources/`).
- AWS SAM `template.yaml` (API Gateway HTTP API, Lambda, RDS PostgreSQL, S3, Cognito, SES, CloudWatch, WAF, AWS Budgets).
- GitHub Actions CI/CD workflow and deployment/backup runbook.

## Stage 9: Testing & Production Readiness
- Backend unit & integration tests covering all 9 required RBAC & workflow scenarios.
- Frontend component tests and production build verification.
- End-to-end verification against live API.
