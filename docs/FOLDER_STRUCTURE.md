# SkillSwap — Folder Structure

```text
skillswapz/
├── backend/
│   ├── alembic/
│   │   ├── env.py
│   │   └── versions/
│   ├── app/
│   │   ├── api/
│   │   │   └── v1/
│   │   │       ├── admin.py
│   │   │       ├── auth.py
│   │   │       ├── events.py
│   │   │       ├── exchange.py
│   │   │       ├── hub_requests.py
│   │   │       ├── hubs.py
│   │   │       ├── notifications.py
│   │   │       ├── router.py
│   │   │       ├── skills.py
│   │   │       ├── teacher.py
│   │   │       ├── uploads.py
│   │   │       └── users.py
│   │   ├── core/
│   │   │   ├── config.py
│   │   │   ├── database.py
│   │   │   ├── exceptions.py
│   │   │   ├── notifications.py
│   │   │   ├── security.py
│   │   │   └── storage.py
│   │   ├── models/
│   │   │   ├── __init__.py
│   │   │   ├── base.py
│   │   │   ├── event.py
│   │   │   ├── governance.py
│   │   │   ├── hub.py
│   │   │   ├── skill.py
│   │   │   └── user.py
│   │   ├── schemas/
│   │   │   ├── __init__.py
│   │   │   ├── admin.py
│   │   │   ├── auth.py
│   │   │   ├── common.py
│   │   │   ├── event.py
│   │   │   ├── hub.py
│   │   │   ├── skill.py
│   │   │   └── user.py
│   │   ├── services/
│   │   │   ├── audit_service.py
│   │   │   ├── matching_service.py
│   │   │   └── notification_service.py
│   │   └── main.py
│   ├── tests/
│   │   ├── conftest.py
│   │   ├── test_admin_security.py
│   │   ├── test_auth_rbac.py
│   │   ├── test_events.py
│   │   ├── test_hub_requests.py
│   │   ├── test_hubs_teacher.py
│   │   └── test_skills_exchange.py
│   ├── alembic.ini
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── app/
│   │   │   ├── admin/page.tsx
│   │   │   ├── dashboard/page.tsx
│   │   │   ├── events/page.tsx
│   │   │   ├── exchange/page.tsx
│   │   │   ├── hubs/
│   │   │   │   ├── [id]/page.tsx
│   │   │   │   └── page.tsx
│   │   │   ├── login/page.tsx
│   │   │   ├── notifications/page.tsx
│   │   │   ├── profile/page.tsx
│   │   │   ├── register/page.tsx
│   │   │   ├── skills/page.tsx
│   │   │   ├── teacher/page.tsx
│   │   │   ├── globals.css
│   │   │   ├── layout.tsx
│   │   │   └── page.tsx
│   │   ├── components/
│   │   │   ├── layout/
│   │   │   │   ├── AppShell.tsx
│   │   │   │   └── RoleGuard.tsx
│   │   │   └── ui/
│   │   │       ├── Badge.tsx
│   │   │       ├── Button.tsx
│   │   │       ├── Card.tsx
│   │   │       ├── Input.tsx
│   │   │       └── StateFeedback.tsx
│   │   ├── lib/
│   │   │   ├── api.ts
│   │   │   ├── auth-context.tsx
│   │   │   └── utils.ts
│   │   └── types/
│   │       └── index.ts
│   ├── __tests__/
│   ├── Dockerfile
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
├── infra/
│   ├── DEPLOYMENT.md
│   ├── samconfig.toml
│   └── template.yaml
├── docs/
│   ├── API_SPECIFICATION.md
│   ├── ARCHITECTURE.md
│   ├── DATABASE_ER.md
│   ├── FOLDER_STRUCTURE.md
│   └── TASK_BREAKDOWN.md
├── .github/
│   └── workflows/
│       └── ci-cd.yml
├── .env.example
├── docker-compose.yml
└── README.md
```
