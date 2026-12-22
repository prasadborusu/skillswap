import uuid
from pathlib import Path
import boto3
from botocore.exceptions import BotoCoreError, ClientError
from fastapi import HTTPException, status
from app.core.config import get_settings

settings = get_settings()

ALLOWED_PREFIXES = {"profiles", "events", "hubs", "resources", "videos"}
ALLOWED_MIME_TYPES = {
    "image/jpeg": {".jpg", ".jpeg"},
    "image/png": {".png"},
    "image/webp": {".webp"},
    "application/pdf": {".pdf"},
    "text/plain": {".txt", ".md"},
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": {".docx"},
    "application/vnd.openxmlformats-officedocument.presentationml.presentation": {".pptx"},
    "video/mp4": {".mp4"},
    "video/webm": {".webm"},
    "video/quicktime": {".mov"},
}


def _s3_client():
    session_kwargs = {"region_name": settings.AWS_REGION}
    if settings.AWS_PROFILE:
        session_kwargs["profile_name"] = settings.AWS_PROFILE
    return boto3.Session(**session_kwargs).client("s3")


def validate_upload_request(prefix: str, file_name: str, mime_type: str, file_size: int) -> str:
    if prefix not in ALLOWED_PREFIXES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid upload prefix")
    max_bytes = settings.MAX_VIDEO_UPLOAD_SIZE_BYTES if prefix == "videos" else settings.MAX_UPLOAD_SIZE_BYTES
    if file_size <= 0 or file_size > max_bytes:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"File size must be between 1 byte and {max_bytes} bytes",
        )
    allowed_exts = ALLOWED_MIME_TYPES.get(mime_type)
    if not allowed_exts:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Unsupported MIME type")
    ext = Path(file_name).suffix.lower()
    if ext not in allowed_exts:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File extension does not match MIME type")
    return ext


def create_presigned_upload(prefix: str, file_name: str, mime_type: str, file_size: int) -> dict[str, str]:
    ext = validate_upload_request(prefix, file_name, mime_type, file_size)
    object_key = f"{prefix}/{uuid.uuid4()}{ext}"

    if settings.STORAGE_MODE == "s3" and settings.S3_BUCKET_NAME:
        try:
            s3 = _s3_client()
            upload_url = s3.generate_presigned_url(
                ClientMethod="put_object",
                Params={
                    "Bucket": settings.S3_BUCKET_NAME,
                    "Key": object_key,
                    "ContentType": mime_type,
                },
                ExpiresIn=600,
            )
            return {"object_key": object_key, "upload_url": upload_url, "method": "PUT"}
        except (BotoCoreError, ClientError) as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Failed to generate upload URL") from exc

    return {
        "object_key": object_key,
        "upload_url": f"/api/v1/uploads/local/{object_key}",
        "method": "PUT",
    }


def create_presigned_download(object_key: str) -> str:
    if settings.STORAGE_MODE == "s3" and settings.CLOUDFRONT_DOMAIN:
        return f"https://{settings.CLOUDFRONT_DOMAIN}/{object_key}"
    if settings.STORAGE_MODE == "s3" and settings.S3_BUCKET_NAME:
        s3 = _s3_client()
        return s3.generate_presigned_url(
            ClientMethod="get_object",
            Params={"Bucket": settings.S3_BUCKET_NAME, "Key": object_key},
            ExpiresIn=3600,
        )
    return f"/api/v1/uploads/local/{object_key}"


def upload_bytes_direct(prefix: str, file_name: str, mime_type: str, data: bytes) -> str:
    ext = validate_upload_request(prefix, file_name, mime_type, len(data))
    object_key = f"{prefix}/{uuid.uuid4()}{ext}"
    if settings.STORAGE_MODE == "s3" and settings.S3_BUCKET_NAME:
        try:
            s3 = _s3_client()
            s3.put_object(
                Bucket=settings.S3_BUCKET_NAME,
                Key=object_key,
                Body=data,
                ContentType=mime_type,
            )
            return object_key
        except (BotoCoreError, ClientError) as exc:
            raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail="Failed to upload file to S3") from exc

    base_dir = Path(settings.LOCAL_UPLOAD_DIR).resolve()
    target = (base_dir / object_key).resolve()
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return object_key
