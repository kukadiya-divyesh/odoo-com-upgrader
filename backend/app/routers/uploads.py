import json
import math
import shutil
from datetime import datetime, timedelta, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from sqlalchemy.orm import Session

from app.auth import get_current_user
from app.config import settings
from app.database import get_db
from app.models import Upload, UploadSession, User
from app.schemas import UploadInitRequest, UploadInitResponse, UploadResponse
from app.services.backup_inspector import inspect_backup_file

router = APIRouter(tags=["uploads"])


def _upload_to_dict(u: Upload) -> dict:
    try:
        ent = json.loads(u.enterprise_modules_json)
    except Exception:
        ent = []
    return {
        "id": u.id,
        "filename": u.filename,
        "file_size": u.file_size,
        "dump_format": u.dump_format,
        "detected_version": u.detected_version,
        "is_enterprise": u.is_enterprise,
        "upload_type": u.upload_type,
        "installed_modules_count": u.installed_modules_count,
        "enterprise_modules": ent,
        "filestore_count": u.filestore_count,
        "created_at": u.created_at,
        "expires_at": u.expires_at,
    }


@router.post("/api/upload/init", response_model=UploadInitResponse)
def init_upload(
    payload: UploadInitRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.file_size > settings.MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="File exceeds 10 GB limit")

    safe_name = Path(payload.filename).name
    chunk_size = settings.CHUNK_SIZE
    total_chunks = max(1, math.ceil(payload.file_size / chunk_size))

    session = UploadSession(
        user_id=current_user.id,
        filename=safe_name,
        file_size=payload.file_size,
        chunk_size=chunk_size,
        total_chunks=total_chunks,
        received_chunks=0,
        status="in_progress",
    )
    db.add(session)
    db.commit()
    db.refresh(session)

    session_dir = settings.UPLOAD_TMP_DIR / session.id
    session_dir.mkdir(parents=True, exist_ok=True)

    return {
        "upload_id": session.id,
        "total_chunks": total_chunks,
        "chunk_size": chunk_size,
    }


@router.post("/api/upload/chunk/{upload_id}")
async def upload_chunk(
    upload_id: str,
    chunk_index: int = Query(..., ge=0),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(UploadSession)
        .filter(UploadSession.id == upload_id, UploadSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Upload session not found")
    if chunk_index >= session.total_chunks:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid chunk_index")

    chunk_dir = settings.UPLOAD_TMP_DIR / upload_id
    chunk_dir.mkdir(parents=True, exist_ok=True)
    chunk_path = chunk_dir / f"chunk_{chunk_index:06d}"

    with open(chunk_path, "wb") as out_f:
        while True:
            buf = await file.read(1024 * 1024)
            if not buf:
                break
            out_f.write(buf)

    received = len(list(chunk_dir.glob("chunk_*")))
    session.received_chunks = received
    db.commit()

    return {"upload_id": upload_id, "chunk_index": chunk_index, "received_chunks": received, "total_chunks": session.total_chunks}


@router.post("/api/upload/complete/{upload_id}", response_model=UploadResponse)
def complete_upload(
    upload_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = (
        db.query(UploadSession)
        .filter(UploadSession.id == upload_id, UploadSession.user_id == current_user.id)
        .first()
    )
    if not session:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Upload session not found")

    chunk_dir = settings.UPLOAD_TMP_DIR / upload_id
    chunk_paths = sorted(chunk_dir.glob("chunk_*"))
    if len(chunk_paths) < session.total_chunks:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Missing chunks: received {len(chunk_paths)} of {session.total_chunks}",
        )

    final_path = settings.UPLOADS_DIR / f"{upload_id}_{session.filename}"
    with open(final_path, "wb") as out_f:
        for cp in chunk_paths:
            with open(cp, "rb") as in_f:
                shutil.copyfileobj(in_f, out_f, length=1024 * 1024)

    shutil.rmtree(chunk_dir, ignore_errors=True)
    session.status = "completed"

    inspection = inspect_backup_file(final_path, session.filename)
    actual_size = final_path.stat().st_size

    upload = Upload(
        id=upload_id,
        user_id=current_user.id,
        filename=session.filename,
        stored_path=str(final_path),
        file_size=actual_size,
        dump_format=inspection.dump_format,
        detected_version=inspection.detected_version or "19",
        is_enterprise=inspection.is_enterprise,
        upload_type="backup",
        installed_modules_count=len(inspection.installed_modules),
        enterprise_modules_json=json.dumps(inspection.enterprise_modules),
        filestore_count=inspection.filestore_count,
        expires_at=datetime.now(timezone.utc) + timedelta(days=settings.BACKUP_RETENTION_DAYS),
    )
    db.add(upload)
    db.commit()
    db.refresh(upload)
    return _upload_to_dict(upload)


@router.get("/api/uploads")
def list_uploads(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    rows = (
        db.query(Upload)
        .filter(Upload.user_id == current_user.id)
        .order_by(Upload.created_at.desc())
        .limit(50)
        .all()
    )
    return {"uploads": [_upload_to_dict(u) for u in rows]}
