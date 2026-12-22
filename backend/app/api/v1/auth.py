import secrets
import uuid
from datetime import datetime, timedelta, timezone
import boto3
from botocore import UNSIGNED
from botocore.config import Config
from botocore.exceptions import ClientError
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.core.database import get_db
from app.core.notifications import send_email_notification
from app.core.security import (
    create_local_token,
    decode_token,
    hash_password,
    verify_password,
)
from app.models.user import StudentProfile, User, UserRole, UserStatus
from app.schemas.auth import (
    ConfirmSignUpRequest,
    ForgotPasswordRequest,
    LoginRequest,
    RefreshRequest,
    RegisterRequest,
    RegisterResponse,
    ResendCodeRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from app.schemas.common import MessageResponse

router = APIRouter(prefix="/auth", tags=["Authentication"])
settings = get_settings()


def _generate_otp() -> tuple[str, datetime]:
    code = f"{secrets.randbelow(900000) + 100000}"
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    return code, expires_at


def _verify_user_otp(user: User, code: str) -> None:
    if not user.verification_code or user.verification_code != code.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid verification code")
    expires_at = user.verification_expires_at
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    if not expires_at or expires_at < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Verification code has expired")


def _cognito_client():
    # Public Cognito User Pool Auth APIs (sign_up, confirm_sign_up, initiate_auth)
    # do not require IAM credentials; UNSIGNED avoids failing on expired local AWS_PROFILE.
    return boto3.client(
        "cognito-idp",
        region_name=settings.AWS_REGION,
        config=Config(signature_version=UNSIGNED),
    )


@router.post("/register", response_model=RegisterResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    if payload.role != UserRole.STUDENT:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Public registration is restricted to STUDENT accounts",
        )

    email = payload.email.lower()
    if not email.endswith("@mbu.asia"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Student accounts must use an @mbu.asia email address",
        )
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        if settings.AUTH_MODE == "cognito" and existing.cognito_sub.startswith("local-"):
            # Upgrade pre-Cognito local dev account cleanly
            db.delete(existing)
            db.flush()
        elif settings.AUTH_MODE != "cognito" and not existing.is_verified and existing.deleted_at is None:
            # Allow unverified accounts to re-register cleanly with updated details and a fresh OTP
            db.delete(existing)
            db.flush()
        else:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered")

    if settings.AUTH_MODE == "cognito":
        client = _cognito_client()
        try:
            resp = client.sign_up(
                ClientId=settings.COGNITO_APP_CLIENT_ID,
                Username=email,
                Password=payload.password,
                UserAttributes=[
                    {"Name": "email", "Value": email},
                    {"Name": "name", "Value": payload.full_name.strip()},
                    {"Name": "custom:role", "Value": UserRole.STUDENT.value},
                ],
            )
        except ClientError as exc:
            code = exc.response["Error"].get("Code", "")
            msg = exc.response["Error"].get("Message", "Cognito sign-up failed")
            if code == "UsernameExistsException":
                raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email is already registered in Cognito") from exc
            if code in ("InvalidPasswordException", "InvalidParameterException"):
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=msg) from exc

        cognito_sub = resp["UserSub"]
        user = User(
            cognito_sub=cognito_sub,
            email=email,
            full_name=payload.full_name.strip(),
            role=UserRole.STUDENT,
            status=UserStatus.ACTIVE,
        )
        db.add(user)
        db.flush()
        db.add(
            StudentProfile(
                user_id=user.id,
                department=payload.department,
                year_of_study=payload.year_of_study,
            )
        )
        db.commit()
        return RegisterResponse(
            requires_confirmation=True,
            message="Verification code sent to your email. Please confirm your account.",
            role=UserRole.STUDENT,
        )

    # Database + bcrypt + JWT mode with 6-digit email verification
    cognito_sub = f"local-{uuid.uuid4()}"
    otp, expires_at = _generate_otp()
    user = User(
        cognito_sub=cognito_sub,
        email=email,
        full_name=payload.full_name.strip(),
        password_hash=hash_password(payload.password),
        is_verified=False,
        verification_code=otp,
        verification_expires_at=expires_at,
        role=UserRole.STUDENT,
        status=UserStatus.ACTIVE,
    )
    db.add(user)
    db.flush()
    db.add(
        StudentProfile(
            user_id=user.id,
            department=payload.department,
            year_of_study=payload.year_of_study,
        )
    )
    db.commit()
    send_email_notification(
        email,
        "Verify your SkillSwap account",
        f"Hi {user.full_name},\n\nYour SkillSwap verification code is: {otp}\nThis code expires in 15 minutes.",
        raise_on_error=True,
    )

    return RegisterResponse(
        requires_confirmation=True,
        message="Verification code sent to your email. Please confirm your account.",
        role=user.role,
    )


@router.post("/confirm", response_model=MessageResponse)
def confirm_signup(payload: ConfirmSignUpRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if settings.AUTH_MODE != "cognito":
        user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found")
        if user.is_verified:
            return MessageResponse(message="Email is already verified. You can sign in.")
        _verify_user_otp(user, payload.code)
        user.is_verified = True
        user.verification_code = None
        user.verification_expires_at = None
        db.commit()
        return MessageResponse(message="Email verified successfully! You can now sign in.")
    client = _cognito_client()
    try:
        client.confirm_sign_up(
            ClientId=settings.COGNITO_APP_CLIENT_ID,
            Username=email,
            ConfirmationCode=payload.code.strip(),
        )
    except ClientError as exc:
        msg = exc.response["Error"].get("Message", "Invalid verification code")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc
    return MessageResponse(message="Email verified successfully! You can now sign in.")


@router.post("/resend-code", response_model=MessageResponse)
def resend_confirmation_code(payload: ResendCodeRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if settings.AUTH_MODE != "cognito":
        user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
        if not user:
            return MessageResponse(message="If an account exists, a new verification code has been sent.")
        if user.is_verified:
            return MessageResponse(message="Email is already verified.")
        if user.verification_expires_at is not None:
            expires_at = user.verification_expires_at
            if expires_at.tzinfo is None:
                expires_at = expires_at.replace(tzinfo=timezone.utc)
            if (expires_at - datetime.now(timezone.utc)) > timedelta(minutes=13):
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Please wait 2 minutes before requesting another verification code.",
                )
        otp, expires_at = _generate_otp()
        user.verification_code = otp
        user.verification_expires_at = expires_at
        db.commit()
        send_email_notification(
            email,
            "Your new SkillSwap verification code",
            f"Your SkillSwap verification code is: {otp}\nThis code expires in 15 minutes.",
            raise_on_error=True,
        )
        return MessageResponse(message="Verification code resent to your email.")
    client = _cognito_client()
    try:
        client.resend_confirmation_code(
            ClientId=settings.COGNITO_APP_CLIENT_ID,
            Username=email,
        )
    except ClientError as exc:
        msg = exc.response["Error"].get("Message", "Failed to resend code")
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc
    return MessageResponse(message="Verification code resent to your email.")


@router.post("/forgot-password", response_model=MessageResponse)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if settings.AUTH_MODE == "cognito":
        client = _cognito_client()
        try:
            client.forgot_password(
                ClientId=settings.COGNITO_APP_CLIENT_ID,
                Username=email,
            )
        except ClientError as exc:
            code = exc.response["Error"].get("Code", "")
            msg = exc.response["Error"].get("Message", "Failed to send reset code")
            if code == "UserNotFoundException":
                # Avoid leaking account existence
                return MessageResponse(message="If an account exists for this email, a reset code has been sent.")
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc
        return MessageResponse(message="If an account exists for this email, a reset code has been sent.")

    user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
    if user:
        otp, expires_at = _generate_otp()
        user.verification_code = otp
        user.verification_expires_at = expires_at
        db.commit()
        send_email_notification(
            email,
            "SkillSwap Password Reset Code",
            f"Your SkillSwap password reset code is: {otp}\nThis code expires in 15 minutes.",
            raise_on_error=True,
        )
    return MessageResponse(message="If an account exists for this email, a reset code has been sent.")


@router.post("/reset-password", response_model=MessageResponse)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()
    if settings.AUTH_MODE == "cognito":
        client = _cognito_client()
        try:
            client.confirm_forgot_password(
                ClientId=settings.COGNITO_APP_CLIENT_ID,
                Username=email,
                ConfirmationCode=payload.code.strip(),
                Password=payload.new_password,
            )
        except ClientError as exc:
            msg = exc.response["Error"].get("Message", "Failed to reset password")
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc
        return MessageResponse(message="Password reset successfully! You can now sign in.")

    user = db.scalar(select(User).where(User.email == email, User.deleted_at.is_(None)))
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    _verify_user_otp(user, payload.code)
    user.password_hash = hash_password(payload.new_password)
    user.is_verified = True
    user.verification_code = None
    user.verification_expires_at = None
    db.commit()
    return MessageResponse(message="Password reset successfully! You can now sign in.")


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    email = payload.email.lower()

    if settings.AUTH_MODE == "cognito":
        client = _cognito_client()
        try:
            auth_resp = client.initiate_auth(
                ClientId=settings.COGNITO_APP_CLIENT_ID,
                AuthFlow="USER_PASSWORD_AUTH",
                AuthParameters={"USERNAME": email, "PASSWORD": payload.password},
            )
        except ClientError as exc:
            code = exc.response["Error"].get("Code", "")
            msg = exc.response["Error"].get("Message", "Authentication failed")
            if code == "UserNotConfirmedException":
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="EMAIL_NOT_VERIFIED",
                ) from exc
            if code in ("NotAuthorizedException", "UserNotFoundException"):
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password") from exc
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg) from exc

        result = auth_resp.get("AuthenticationResult", {})
        id_token = result.get("IdToken")
        refresh_tok = result.get("RefreshToken", "")
        if not id_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Cognito did not return an ID token")

        claims = decode_token(id_token)
        sub = claims["sub"]
        user = db.scalar(select(User).where(User.cognito_sub == sub))
        if user and user.deleted_at is not None:
            user.cognito_sub = f"deleted-{user.id}"
            db.flush()
            user = None
        if not user:
            existing_email = db.scalar(select(User).where(User.email == email))
            if existing_email:
                if existing_email.deleted_at is not None:
                    existing_email.email = f"deleted-{existing_email.id}@anonymized.local"
                    existing_email.cognito_sub = f"deleted-{existing_email.id}"
                    db.flush()
                else:
                    existing_email.cognito_sub = sub
                    db.commit()
                    db.refresh(existing_email)
                    user = existing_email
        if not user:
            # Sync user created directly in Cognito
            raw_role = claims.get("custom:role", "STUDENT")
            role = UserRole(raw_role) if raw_role in UserRole.__members__ else UserRole.STUDENT
            user = User(
                cognito_sub=sub,
                email=email,
                full_name=claims.get("name", email.split("@")[0]),
                role=role,
                status=UserStatus.ACTIVE,
            )
            db.add(user)
            db.flush()
            if role == UserRole.STUDENT:
                db.add(StudentProfile(user_id=user.id))
            db.commit()
            db.refresh(user)

        if user.status != UserStatus.ACTIVE or user.deleted_at is not None:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended or deleted")

        return TokenResponse(access_token=id_token, refresh_token=refresh_tok, role=user.role)

    # Database + bcrypt + JWT mode
    user = db.scalar(select(User).where(User.email == email))
    if not user or not user.password_hash or not verify_password(payload.password, user.password_hash):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid email or password")
    if not user.is_verified:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="EMAIL_NOT_VERIFIED")
    if user.status != UserStatus.ACTIVE or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is suspended or deleted")

    return TokenResponse(
        access_token=create_local_token(user.cognito_sub, user.role.value, user.email, "access"),
        refresh_token=create_local_token(user.cognito_sub, user.role.value, user.email, "refresh"),
        role=user.role,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_token(payload: RefreshRequest, db: Session = Depends(get_db)):
    if settings.AUTH_MODE == "cognito":
        client = _cognito_client()
        try:
            auth_resp = client.initiate_auth(
                ClientId=settings.COGNITO_APP_CLIENT_ID,
                AuthFlow="REFRESH_TOKEN_AUTH",
                AuthParameters={"REFRESH_TOKEN": payload.refresh_token},
            )
        except ClientError as exc:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid or expired refresh token") from exc
        result = auth_resp.get("AuthenticationResult", {})
        id_token = result.get("IdToken")
        if not id_token:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Token refresh failed")
        claims = decode_token(id_token)
        user = db.scalar(select(User).where(User.cognito_sub == claims["sub"]))
        if not user or user.status != UserStatus.ACTIVE or user.deleted_at is not None:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User unavailable")
        return TokenResponse(
            access_token=id_token,
            refresh_token=payload.refresh_token,
            role=user.role,
        )

    claims = decode_token(payload.refresh_token)
    if claims.get("token_type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token")
    sub = claims.get("sub")
    user = db.scalar(select(User).where(User.cognito_sub == sub))
    if not user or user.status != UserStatus.ACTIVE or user.deleted_at is not None:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User unavailable")

    return TokenResponse(
        access_token=create_local_token(user.cognito_sub, user.role.value, user.email, "access"),
        refresh_token=create_local_token(user.cognito_sub, user.role.value, user.email, "refresh"),
        role=user.role,
    )
