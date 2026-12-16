"""
Backups: make, list, download, upload, restore and delete backups of all the
shop's data (database + product photos). Admins only.
"""

import shutil
import tempfile
from datetime import datetime
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse
from pydantic import BaseModel

from app.api.deps import get_current_user
from app.core.config import BACKUP_EVERY_HOURS, BACKUP_KEEP
from app.core.permissions import is_admin
from app.models.user import User
from app.services import backup_service
from app.services.backup_service import BackupError

router = APIRouter(prefix="/backups", tags=["Backups"])

MAX_UPLOAD_BYTES = 2 * 1024 * 1024 * 1024  # 2 GB


def require_admin(current_user: User = Depends(get_current_user)) -> User:
    if not is_admin(current_user):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Only admins can manage backups")
    return current_user


class BackupItem(BaseModel):
    name: str
    kind: str
    created_at: datetime
    size_bytes: int
    created_by: str | None
    schema_revision: str | None


class BackupOverview(BaseModel):
    folder: str
    every_hours: float
    keep: int
    next_auto_at: datetime | None
    backups: list[BackupItem]


class RestoreResult(BaseModel):
    restored: str
    safety_backup: str
    warning: str | None


def _bad(e: BackupError) -> HTTPException:
    return HTTPException(status.HTTP_400_BAD_REQUEST, str(e))


@router.get("/", response_model=BackupOverview)
def overview(current_user: User = Depends(require_admin)):
    return BackupOverview(
        folder=str(backup_service.backup_dir()),
        every_hours=BACKUP_EVERY_HOURS,
        keep=BACKUP_KEEP,
        next_auto_at=backup_service.next_auto_at(),
        backups=[BackupItem(**vars(b)) for b in backup_service.list_backups()],
    )


@router.post("/", response_model=BackupItem, status_code=status.HTTP_201_CREATED)
async def create(current_user: User = Depends(require_admin)):
    try:
        b = await run_in_threadpool(backup_service.create_backup, "manual", current_user.username)
    except BackupError as e:
        raise _bad(e)
    return BackupItem(**vars(b))


@router.get("/{name}/download")
def download(name: str, current_user: User = Depends(require_admin)):
    try:
        path = backup_service.backup_path(name)
    except BackupError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))
    return FileResponse(path, media_type="application/zip", filename=name)


@router.post("/upload", response_model=BackupItem, status_code=status.HTTP_201_CREATED)
async def upload(file: UploadFile = File(...), current_user: User = Depends(require_admin)):
    with tempfile.NamedTemporaryFile(delete=False, suffix=".zip") as tmp:
        tmp_path = Path(tmp.name)
        size = 0
        while chunk := await file.read(1024 * 1024):
            size += len(chunk)
            if size > MAX_UPLOAD_BYTES:
                tmp.close()
                tmp_path.unlink(missing_ok=True)
                raise HTTPException(status.HTTP_400_BAD_REQUEST, "The file is too big.")
            tmp.write(chunk)
    try:
        b = await run_in_threadpool(backup_service.save_uploaded, tmp_path)
    except BackupError as e:
        raise _bad(e)
    finally:
        tmp_path.unlink(missing_ok=True)
    return BackupItem(**vars(b))


@router.post("/{name}/restore", response_model=RestoreResult)
async def restore(name: str, current_user: User = Depends(require_admin)):
    try:
        return await run_in_threadpool(backup_service.restore_backup, name, current_user.username)
    except BackupError as e:
        raise _bad(e)


@router.delete("/{name}", status_code=status.HTTP_204_NO_CONTENT)
def delete(name: str, current_user: User = Depends(require_admin)):
    try:
        backup_service.delete_backup(name)
    except BackupError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))
