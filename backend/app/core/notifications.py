import logging
import uuid
from typing import Optional
import boto3
from botocore.exceptions import BotoCoreError, ClientError
from sqlalchemy.orm import Session
from app.core.config import get_settings
from app.models.governance import Notification

logger = logging.getLogger("skillswap.notifications")
settings = get_settings()


def send_email_notification(to_email: str, subject: str, body_text: str) -> None:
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
            return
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
