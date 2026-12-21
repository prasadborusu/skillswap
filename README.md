# SkillSwap

> *"Share What You Know. Learn What You Don't."*

SkillSwap is a production-minded, full-stack student-to-student knowledge exchange platform built with **Next.js (App Router, TypeScript, Tailwind CSS, TanStack Query)**, **FastAPI (Python, SQLAlchemy, Alembic)**, **PostgreSQL**, and **AWS** (Cognito, API Gateway, Lambda, RDS, S3, SES, CloudWatch, Budgets).

## Documentation
- [Architecture Document](docs/ARCHITECTURE.md)
- [Folder Structure](docs/FOLDER_STRUCTURE.md)
- [Database ER Diagram](docs/DATABASE_ER.md)
- [API Specification](docs/API_SPECIFICATION.md)
- [Task Breakdown](docs/TASK_BREAKDOWN.md)
- [AWS Deployment & Backup Guide](infra/DEPLOYMENT.md)

## Quick Start (Local Development)

### Option A: Docker Compose
```bash
cp .env.example .env
docker compose up --build -d
docker compose exec backend python -m app.seed
```

### Option B: Direct Local Run
1. **Backend:**
   ```bash
   cd backend
   .venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
   ```
   OpenAPI docs: `http://localhost:8000/docs`
2. **Frontend:**
   ```bash
   cd frontend
   npm run dev
   ```
   App URL: `http://localhost:3000`
