import logging
import smtplib
import uuid
from email.message import EmailMessage
from typing import Optional
import boto3
import httpx
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.models.governance import Notification

logger = logging.getLogger("skillswap.notifications")
settings = get_settings()


def send_email_notification(
    to_email: str,
    subject: str,
    body_text: str,
    raise_on_error: bool = False,
) -> None:
    sender = settings.SMTP_FROM_EMAIL or settings.SES_SENDER_EMAIL or settings.SMTP_USER
    if settings.EMAIL_MODE == "brevo" and settings.BREVO_API_KEY:
        try:
            resp = httpx.post(
                "https://api.brevo.com/v3/smtp/email",
                headers={
                    "api-key": settings.BREVO_API_KEY,
                    "Content-Type": "application/json",
                },
                json={
                    "sender": {"name": "SkillSwap", "email": sender},
                    "to": [{"email": to_email}],
                    "subject": subject,
                    "textContent": body_text,
                },
                timeout=10.0,
            )
            resp.raise_for_status()
            return
        except Exception as exc:
            logger.warning("Brevo email failed for %s: %s", to_email, exc)
            if raise_on_error:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Failed to send verification email via Brevo: {exc}",
                ) from exc
            return
    if settings.EMAIL_MODE == "resend" and settings.RESEND_API_KEY:
        try:
            resp = httpx.post(
                "https://api.resend.com/emails",
                headers={
                    "Authorization": f"Bearer {settings.RESEND_API_KEY}",
                    "Content-Type": "application/json",
                },
                json={
                    "from": sender,
                    "to": [to_email],
                    "subject": subject,
                    "text": body_text,
                },
                timeout=10.0,
            )
            resp.raise_for_status()
            return
        except Exception as exc:
            logger.warning("Resend email failed for %s: %s", to_email, exc)
            if raise_on_error:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Failed to send verification email via Resend: {exc}",
                ) from exc
            return
    if settings.EMAIL_MODE == "smtp" and settings.SMTP_HOST and settings.SMTP_USER and settings.SMTP_PASSWORD:
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.SMTP_FROM_EMAIL or settings.SMTP_USER
            msg["To"] = to_email
            msg.set_content(body_text)
            if settings.SMTP_PORT == 465:
                with smtplib.SMTP_SSL(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    server.send_message(msg)
            else:
                with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                    server.starttls()
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                    server.send_message(msg)
            return
        except Exception as exc:
            logger.warning("SMTP email failed for %s: %s", to_email, exc)
            if raise_on_error:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Failed to send email via SMTP: {exc}",
                ) from exc
            return
    if settings.EMAIL_MODE == "ses":
        try:
            session_kwargs = {"region_name": settings.AWS_REGION}
            if settings.AWS_PROFILE:
                session_kwargs["profile_name"] = settings.AWS_PROFILE
            ses = boto3.Session(**session_kwargs).client("ses")
            ses.send_email(
                Source=settings.SES_SENDER_EMAIL,
                Destination={"ToAddresses": [to_email]},
                Message={
                    "Subject": {"Data": subject, "Charset": "UTF-8"},
                    "Body": {"Text": {"Data": body_text, "Charset": "UTF-8"}},
                },
            )
            return
        except (BotoCoreError, ClientError) as exc:
            logger.warning("SES email failed for %s: %s", to_email, exc)
            if raise_on_error:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Failed to send email via SES: {exc}",
                ) from exc
            return
    print(f"[EMAIL:{to_email}] {subject} -> {body_text}", flush=True)
    logger.info("[EMAIL:%s] %s -> %s", to_email, subject, body_text)


def create_notification(
    db: Session,
    user_id: uuid.UUID,
    notif_type: str,
    title: str,
    message: str,
    link: Optional[str] = None,
    email_to: Optional[str] = None,
) -> Notification:
    notif = Notification(
        user_id=user_id,
        type=notif_type,
        title=title,
        message=message,
        link=link,
        is_read=False,
    )
    db.add(notif)
    if email_to:
        send_email_notification(email_to, f"[SkillSwap] {title}", message)
    return notif
