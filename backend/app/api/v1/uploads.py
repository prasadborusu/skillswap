from pathlib import Path
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import FileResponse
from app.core.config import get_settings
from app.core.security import get_current_user
from app.core.storage import create_presigned_upload, upload_bytes_direct
from app.models.user import User
from app.schemas.admin import PresignUploadRequest, PresignUploadResponse
from app.schemas.common import MessageResponse

router = APIRouter(prefix="/uploads", tags=["File Storage"])
settings = get_settings()


@router.post("/presign", response_model=PresignUploadResponse)
def get_presigned_upload(
    payload: PresignUploadRequest,
    current_user: User = Depends(get_current_user),
):
    result = create_presigned_upload(
        prefix=payload.prefix,
        file_name=payload.file_name,
        mime_type=payload.mime_type,
        file_size=payload.file_size,
    )
    return PresignUploadResponse(**result)


@router.post("/direct")
async def direct_upload(
    request: Request,
    prefix: str = Query(...),
    file_name: str = Query(...),
    mime_type: str = Query(...),
    current_user: User = Depends(get_current_user),
):
    data = await request.body()
    object_key = upload_bytes_direct(prefix=prefix, file_name=file_name, mime_type=mime_type, data=data)
    return {"object_key": object_key}


@router.put("/local/{object_key:path}", response_model=MessageResponse)
async def local_upload_put(
    object_key: str,
    request: Request,
    current_user: User = Depends(get_current_user),
):
    if settings.STORAGE_MODE != "local":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Local upload disabled")
    base_dir = Path(settings.LOCAL_UPLOAD_DIR).resolve()
    target = (base_dir / object_key).resolve()
    if not str(target).startswith(str(base_dir)):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid object key")
    data = await request.body()
    if len(data) > settings.MAX_UPLOAD_SIZE_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File too large")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(data)
    return MessageResponse(message="Uploaded locally")


@router.get("/local/{object_key:path}")
def local_download_get(object_key: str):
    if settings.STORAGE_MODE != "local":
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Local storage disabled")
    base_dir = Path(settings.LOCAL_UPLOAD_DIR).resolve()
    target = (base_dir / object_key).resolve()
    if not str(target).startswith(str(base_dir)) or not target.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="File not found")
    return FileResponse(target)
