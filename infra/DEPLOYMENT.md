# SkillSwap — AWS Deployment, Migrations, Backup & Recovery

## 1. Local Development Setup
```bash
cp .env.example .env
docker compose up --build -d
# Seed demo data:
docker compose exec backend python -m app.seed
```

## 2. Database Migrations (Alembic)
```bash
cd backend
alembic upgrade head
# To create a new migration after model changes:
alembic revision --autogenerate -m "describe_change"
```

## 3. AWS SAM Deployment (dev / prod)
Prerequisites: AWS CLI configured, AWS SAM CLI installed, Amazon RDS PostgreSQL instance provisioned in a private subnet, and its connection string stored in AWS Secrets Manager.

```bash
cd infra
sam build
sam deploy --config-env default \
  --parameter-overrides EnvironmentName=prod DatabaseUrlSecretArn=arn:aws:secretsmanager:... AllowedOrigins=https://skillswap.edu
```

## 4. Backup & Recovery
- **Amazon RDS PostgreSQL:** Enable automated daily snapshots (7–30 day retention) and Point-In-Time Recovery (PITR).
- **Manual Snapshot before Major Migrations:**
  ```bash
  aws rds create-db-snapshot --db-instance-identifier skillswap-prod-db --db-snapshot-identifier pre-migration-$(date +%Y%m%d%H%M)
  ```
- **Amazon S3:** Enable bucket versioning and lifecycle rules for `resources/`, `events/`, `hubs/`, and `profiles/`.
