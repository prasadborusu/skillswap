import json
import os
import time
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional
import httpx
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from jose import JWTError, jwt
from passlib.context import CryptContext
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.database import get_db
from app.models.hub import HubTeacher
from app.models.user import User, UserRole, UserStatus

settings = get_settings()
security_scheme = HTTPBearer(auto_error=False)
pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

_JWKS_CACHE: dict[str, Any] = {"keys": None, "fetched_at": 0.0}
LOCAL_CRED_FILE = Path(os.getenv("LOCAL_AUTH_STORE", "./.local_auth_credentials.json"))


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return pwd_context.verify(plain_password, hashed_password)


def save_local_credential(email: str, password: str) -> None:
    """Dev-only credential store outside PostgreSQL so passwords are never stored in DB."""
    creds: dict[str, str] = {}
    if LOCAL_CRED_FILE.exists():
        creds = json.loads(LOCAL_CRED_FILE.read_text(encoding="utf-8"))
    creds[email.lower()] = hash_password(password)
    LOCAL_CRED_FILE.write_text(json.dumps(creds, indent=2), encoding="utf-8")


def verify_local_credential(email: str, password: str) -> bool:
    if not LOCAL_CRED_FILE.exists():
        return False
    creds = json.loads(LOCAL_CRED_FILE.read_text(encoding="utf-8"))
    hashed = creds.get(email.lower())
    if not hashed:
        return False
    return verify_password(password, hashed)


def create_local_token(subject: str, role: str, email: str, token_type: str = "access") -> str:
    now = datetime.now(timezone.utc)
    if token_type == "refresh":
        exp = now + timedelta(days=settings.REFRESH_TOKEN_EXPIRE_DAYS)
    else:
        exp = now + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    payload = {
        "sub": subject,
        "email": email,
        "role": role,
        "token_type": token_type,
        "iat": int(now.timestamp()),
        "exp": int(exp.timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def _get_cognito_jwks() -> list[dict[str, Any]]:
    now = time.time()
    if _JWKS_CACHE["keys"] and (now - _JWKS_CACHE["fetched_at"] < 3600):
        return _JWKS_CACHE["keys"]
    url = (
        f"https://cognito-idp.{settings.AWS_REGION}.amazonaws.com/"
        f"{settings.COGNITO_USER_POOL_ID}/.well-known/jwks.json"
    )
    resp = httpx.get(url, timeout=5.0)
    resp.raise_for_status()
    keys = resp.json().get("keys", [])
    _JWKS_CACHE["keys"] = keys
    _JWKS_CACHE["fetched_at"] = now
    return keys


def decode_token(token: str) -> dict[str, Any]:
    if settings.AUTH_MODE == "cognito":
        try:
            headers = jwt.get_unverified_header(token)
            kid = headers.get("kid")
            jwks = _get_cognito_jwks()
            key = next((k for k in jwks if k.get("kid") == kid), None)
            if not key:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token key ID")
            issuer = (
                f"https://cognito-idp.{settings.AWS_REGION}.amazonaws.com/{settings.COGNITO_USER_POOL_ID}"
            )
            unverified_claims = jwt.get_unverified_claims(token)
            token_use = unverified_claims.get("token_use")
            if token_use == "access":
                claims = jwt.decode(
                    token,
                    key,
                    algorithms=["RS256"],
                    issuer=issuer,
                    options={"verify_aud": False},
                )
                if claims.get("client_id") != settings.COGNITO_APP_CLIENT_ID:
                    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid client ID")
                return claims
            return jwt.decode(
                token,
                key,
                algorithms=["RS256"],
                audience=settings.COGNITO_APP_CLIENT_ID,
                issuer=issuer,
            )
        except JWTError as exc:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Cognito token") from exc

    try:
        return jwt.decode(token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM])
    except JWTError as exc:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired token") from exc


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication credentials were not provided",
        )
    payload = decode_token(credentials.credentials)
    if payload.get("token_type") == "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Refresh token cannot be used here")

    sub = payload.get("sub")
    if not sub:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token missing subject")

    user = db.scalar(select(User).where(User.cognito_sub == sub))
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not registered")
    if user.status != UserStatus.ACTIVE or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended or deleted")
    return user


def require_roles(*allowed_roles: UserRole):
    def _dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to perform this action",
            )
        return current_user

    return _dependency


def verify_teacher_hub_access(db: Session, user: User, hub_id: uuid.UUID) -> None:
    if user.role == UserRole.ADMIN:
        return
    if user.role != UserRole.TEACHER:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Teacher or admin access required")
    assignment = db.scalar(
        select(HubTeacher).where(HubTeacher.hub_id == hub_id, HubTeacher.teacher_id == user.id)
    )
    if not assignment:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You are not assigned to this hub")
