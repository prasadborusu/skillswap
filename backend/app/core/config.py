import json
from functools import lru_cache
from typing import List
from urllib.parse import quote_plus
import boto3
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "SkillSwap API"
    APP_ENV: str = "development"
    API_V1_PREFIX: str = "/api/v1"
    DEBUG: bool = True

    # Database (either DATABASE_URL directly or DB_SECRET_ARN + DB_HOST via AWS Secrets Manager)
    DATABASE_URL: str = "postgresql+psycopg://skillswap:skillswap@localhost:5432/skillswap"
    DB_SECRET_ARN: str = ""
    DB_HOST: str = ""
    DB_PORT: int = 5432
    DB_NAME: str = "skillswap"

    # Auth: "local" for local dev JWT, "cognito" for AWS Cognito JWKS
    AUTH_MODE: str = "local"
    JWT_SECRET_KEY: str = "dev-only-change-in-production-secret-key-min-32-chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # AWS Cognito
    AWS_REGION: str = "us-east-1"
    AWS_PROFILE: str = ""
    COGNITO_USER_POOL_ID: str = ""
    COGNITO_APP_CLIENT_ID: str = ""

    # AWS S3 & CloudFront
    STORAGE_MODE: str = "local"  # "local" or "s3"
    S3_BUCKET_NAME: str = ""
    CLOUDFRONT_DOMAIN: str = ""
    LOCAL_UPLOAD_DIR: str = "./uploads"
    MAX_UPLOAD_SIZE_BYTES: int = 10 * 1024 * 1024  # 10 MB
    MAX_VIDEO_UPLOAD_SIZE_BYTES: int = 30 * 1024 * 1024  # 30 MB (Free Tier friendly)

    # Email ("console", "smtp", "brevo", "resend", or "ses")
    EMAIL_MODE: str = "console"
    SES_SENDER_EMAIL: str = "noreply@skillswap.edu"
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    BREVO_API_KEY: str = ""
    RESEND_API_KEY: str = ""

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000,http://127.0.0.1:3000"

    @property
    def resolved_database_url(self) -> str:
        default_url = "postgresql+psycopg://skillswap:skillswap@localhost:5432/skillswap"
        if self.DATABASE_URL and self.DATABASE_URL != default_url:
            return self.DATABASE_URL
        if self.DB_SECRET_ARN and self.DB_HOST:
            session_kwargs = {"region_name": self.AWS_REGION}
            if self.AWS_PROFILE:
                session_kwargs["profile_name"] = self.AWS_PROFILE
            sm = boto3.Session(**session_kwargs).client("secretsmanager")
            secret = json.loads(sm.get_secret_value(SecretId=self.DB_SECRET_ARN)["SecretString"])
            user = quote_plus(secret["username"])
            pwd = quote_plus(secret["password"])
            return f"postgresql+psycopg://{user}:{pwd}@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?sslmode=require"
        return self.DATABASE_URL

    @property
    def cors_origins_list(self) -> List[str]:
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]


@lru_cache
def get_settings() -> Settings:
    return Settings()
