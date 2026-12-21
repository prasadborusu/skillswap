# SkillSwap — Architecture Document

**Tagline:** *"Share What You Know. Learn What You Don't."*

## 1. System Overview

SkillSwap is a student-to-student knowledge exchange platform designed for a class-first launch with clean scalability to 1,000+ active students. It follows a **modular monolith** architecture to keep operational complexity and AWS cost low while maintaining strict domain boundaries.

### Primary & Supporting Modules
1. **Skill Exchange (Primary):** Dual skill lists (`TEACH` / `LEARN`), rule-based mutual & partial matching via PostgreSQL queries, and a full 5-state exchange request workflow (`PENDING`, `ACCEPTED`, `REJECTED`, `CANCELLED`, `COMPLETED`).
2. **Learning Hubs (Supporting):** Admin-created communities with assigned teachers (student mentors/coordinators), student memberships, announcements, Q&A ("Ask a Doubt"), learning resources, study session scheduling, and student-initiated hub creation requests.
3. **Campus Events (Supporting):** Admin-published official college events with categories, statuses (`DRAFT`, `PUBLISHED`, `CANCELLED`, `COMPLETED`), S3-backed posters, saved events, and external registration links.
4. **Platform Governance & Notifications:** In-app notification center, Amazon SES email delivery for critical events, content reporting & user blocking, and immutable admin audit logs.

---

## 2. High-Level Architecture

```mermaid
flowchart TB
    User["Student / Teacher / Admin Browser"] --> CF["Amazon CloudFront + WAF"]
    CF --> FE["Next.js App Router (Amplify / S3 Static)"]
    User --> APIGW["Amazon API Gateway (HTTP API)"]
    APIGW --> Lambda["AWS Lambda (FastAPI + Mangum)"]
    Lambda --> Cognito["Amazon Cognito (JWT / JWKS)"]
    Lambda --> RDS["Amazon RDS PostgreSQL (Private Subnet)"]
    Lambda --> S3["Amazon S3 (Presigned URLs)"]
    Lambda --> SES["Amazon SES (Email Notifications)"]
    Lambda --> SM["AWS Secrets Manager"]
    Lambda --> CW["Amazon CloudWatch (Logs & Alarms)"]
```

---

## 3. Technology Stack

| Layer | Technology | Rationale |
|---|---|---|
| **Frontend** | Next.js (App Router), React, TypeScript, Tailwind CSS, shadcn-style UI, React Hook Form, Zod, TanStack Query | Type-safe, accessible, fast SSR/CSR with clean form validation and server-state caching |
| **Backend** | Python 3.12+, FastAPI, Pydantic v2, SQLAlchemy 2.0, Alembic, Mangum | High-performance async/sync REST API, automatic OpenAPI docs, strict schema validation, Lambda-ready |
| **Database** | Amazon RDS PostgreSQL (Local: PostgreSQL 16 via Docker) | Relational integrity, UUID PKs, composite indexes, transactional guarantees |
| **Auth** | Amazon Cognito (JWT RS256 via JWKS) + Local Dev HS256 JWT mode | Zero plain-text passwords in PostgreSQL; seamless local dev without AWS lock-in |
| **Storage** | Amazon S3 with Presigned PUT/GET URLs | Private buckets only; MIME, extension, and size validation enforced before issuing URLs |
| **Email** | Amazon SES (Local: console/SMTP logger) | Cost-effective transactional email for high-signal notifications |
| **IaC & CI/CD** | AWS SAM (`template.yaml`) + GitHub Actions | Reproducible dev/prod environments, least-privilege IAM, CloudWatch & AWS Budgets |

---

## 4. Security & Privacy Architecture

- **Zero Trust Backend:** Every endpoint enforces authentication and role-based permissions (`STUDENT`, `TEACHER`, `ADMIN`) via FastAPI dependencies. Teachers are additionally scoped to their assigned `hub_teachers` rows.
- **No Public S3 Buckets:** All buckets block public access. Uploads and downloads use short-lived presigned URLs.
- **Input & Query Safety:** Pydantic v2 validates all payloads; SQLAlchemy parameterized queries prevent SQL injection.
- **Auditability:** All admin actions (hub creation, teacher assignment, hub request approval/rejection, user status changes, report resolution) write to `audit_logs`.
- **Privacy Controls:** Users can export their personal data (`/api/v1/users/me/export`) and soft-delete/anonymize their account (`/api/v1/users/me`).
