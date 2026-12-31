import asyncio
import json
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.responses import FileResponse, PlainTextResponse
from sqlalchemy.orm import Session

from app.auth import decode_token, get_current_user, get_download_user
from app.config import settings
from app.database import SessionLocal, get_db
from app.models import Migration, MigrationLog, Upload, User
from app.schemas import CreateMigrationRequest, MigrationLogsResponse, MigrationResponse
from app.services.docker_runner import is_docker_runner_available
from app.services.pipeline import run_migration_pipeline
from app.services.version_matrix import build_hop_chain, normalize_major

router = APIRouter(tags=["migrations"])


def _migration_to_dict(m: Migration) -> dict:
    try:
        hop_chain = json.loads(m.hop_chain_json)
    except Exception:
        hop_chain = []
    try:
        summary = json.loads(m.summary_json)
    except Exception:
        summary = {}
    return {
        "id": m.id,
        "upload_id": m.upload_id,
        "filename": m.filename,
        "file_size": m.file_size,
        "source_version": m.source_version,
        "target_version": m.target_version,
        "migration_type": m.migration_type,
        "upload_type": m.upload_type,
        "runner_mode": m.runner_mode,
        "is_enterprise": m.is_enterprise,
        "status": m.status,
        "current_stage": m.current_stage,
        "status_message": m.status_message,
        "hop_chain": hop_chain,
        "summary": summary,
        "result_available": bool(m.result_path and Path(m.result_path).exists()),
        "result_size": m.result_size,
        "kit_available": (settings.RESULTS_DIR / f"{m.id}_odoo{normalize_major(m.target_version)}_migration_kit.zip").exists(),
        "duration_seconds": m.duration_seconds,
        "created_at": m.created_at,
        "started_at": m.started_at,
        "completed_at": m.completed_at,
        "expires_at": m.expires_at,
    }


@router.post("/api/migrations", response_model=MigrationResponse)
async def create_migration(
    payload: CreateMigrationRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    upload = (
        db.query(Upload)
        .filter(Upload.id == payload.upload_id, Upload.user_id == current_user.id)
        .first()
    )
    if not upload:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Uploaded backup not found")

    src_major = normalize_major(payload.source_version or upload.detected_version or "19")
    dst_major = normalize_major(payload.target_version)

    try:
        hop_chain = build_hop_chain(src_major, dst_major)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc)) from exc

    if settings.REQUIRE_CREDITS and payload.migration_type == "production" and current_user.credits < 1:
        raise HTTPException(status_code=status.HTTP_402_PAYMENT_REQUIRED, detail="Production migration requires 1 credit")
    if settings.REQUIRE_CREDITS and payload.migration_type == "testing" and current_user.free_tests_used >= current_user.free_tests_limit:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Free test migration limit reached")

    runner_mode = (payload.runner_mode or "").strip()
    if not runner_mode or runner_mode == "auto":
        runner_mode = "docker" if is_docker_runner_available() else "analysis_pipeline"

    if runner_mode == "docker":
        if not is_docker_runner_available():
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Docker OpenUpgrade runner is not enabled on this server.",
            )
        if int(dst_major) > settings.LIVE_MAX_TARGET_VERSION:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=(
                    f"Live Odoo {dst_major}.0 upgrade is currently blocked upstream "
                    f"(OCA/OpenUpgrade {dst_major}.0 core PRs are unmerged). "
                    f"Select Odoo {settings.LIVE_MAX_TARGET_VERSION}.0 for a real database upgrade."
                ),
            )

    migration = Migration(
        user_id=current_user.id,
        upload_id=upload.id,
        filename=upload.filename,
        file_size=upload.file_size,
        source_version=f"{src_major}.0",
        target_version=f"{dst_major}.0",
        migration_type=payload.migration_type,
        upload_type=upload.upload_type,
        runner_mode=runner_mode,
        is_enterprise=upload.is_enterprise,
        status="queued",
        current_stage=0,
        status_message=(
            "Queued for live OpenUpgrade worker..."
            if runner_mode == "docker"
            else "Position #1"
        ),
        hop_chain_json=json.dumps(hop_chain),
    )
    db.add(migration)
    db.commit()
    db.refresh(migration)

    if runner_mode == "analysis_pipeline":
        asyncio.create_task(run_migration_pipeline(migration.id))
    return _migration_to_dict(migration)


@router.get("/api/migrations")
def list_migrations(
    limit: int = Query(10, ge=1, le=100),
    offset: int = Query(0, ge=0),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Migration).filter(Migration.user_id == current_user.id)
    total = query.count()
    rows = query.order_by(Migration.created_at.desc()).offset(offset).limit(limit).all()
    return {
        "migrations": [_migration_to_dict(m) for m in rows],
        "total": total,
        "limit": limit,
        "offset": offset,
    }


@router.get("/api/migrations/{migration_id}", response_model=MigrationResponse)
def get_migration(
    migration_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    return _migration_to_dict(m)


@router.get("/api/migrations/{migration_id}/logs", response_model=MigrationLogsResponse)
def get_migration_logs(
    migration_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    logs = (
        db.query(MigrationLog)
        .filter(MigrationLog.migration_id == migration_id)
        .order_by(MigrationLog.id.asc())
        .all()
    )
    return {
        "logs": [
            {
                "id": l.id,
                "type": l.log_type,
                "level": l.level,
                "message": l.message,
                "stage": l.stage,
                "timestamp": l.timestamp,
            }
            for l in logs
        ],
        "total": len(logs),
    }


@router.get("/api/migrations/{migration_id}/logs/download")
def download_migration_logs(
    migration_id: str,
    current_user: User = Depends(get_download_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    full_log = settings.LOGS_DIR / f"{migration_id}_full.log"
    if full_log.exists():
        return FileResponse(
            path=str(full_log),
            filename=f"migration_{migration_id}_logs.txt",
            media_type="text/plain; charset=utf-8",
        )
    logs = (
        db.query(MigrationLog)
        .filter(MigrationLog.migration_id == migration_id)
        .order_by(MigrationLog.id.asc())
        .all()
    )
    text = "\n".join(f"[{l.timestamp.isoformat()}] [{l.level.upper()}] {l.message}" for l in logs) + "\n"
    return PlainTextResponse(
        content=text,
        headers={"Content-Disposition": f'attachment; filename="migration_{migration_id}_logs.txt"'},
    )


@router.get("/api/migrations/{migration_id}/download")
def download_migration_result(
    migration_id: str,
    current_user: User = Depends(get_download_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m or not m.result_path or not Path(m.result_path).exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Result package not available")
    out_name = f"migrated_{normalize_major(m.target_version)}_{Path(m.filename).stem}.zip"
    return FileResponse(path=m.result_path, filename=out_name, media_type="application/zip")


@router.get("/api/migrations/{migration_id}/kit")
def download_migration_kit(
    migration_id: str,
    current_user: User = Depends(get_download_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    kit_path = settings.RESULTS_DIR / f"{m.id}_odoo{normalize_major(m.target_version)}_migration_kit.zip"
    if not kit_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration kit not available")
    out_name = f"migration_kit_{normalize_major(m.source_version)}_to_{normalize_major(m.target_version)}_{Path(m.filename).stem}.zip"
    return FileResponse(path=str(kit_path), filename=out_name, media_type="application/zip")


@router.post("/api/migrations/{migration_id}/cancel")
def cancel_migration(
    migration_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    m.cancel_requested = True
    db.commit()
    return {"id": m.id, "cancel_requested": True}


@router.delete("/api/migrations/{migration_id}")
def delete_migration(
    migration_id: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    m = (
        db.query(Migration)
        .filter(Migration.id == migration_id, Migration.user_id == current_user.id)
        .first()
    )
    if not m:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Migration not found")
    if m.result_path and Path(m.result_path).exists():
        Path(m.result_path).unlink(missing_ok=True)
    kit_path = settings.RESULTS_DIR / f"{m.id}_odoo{normalize_major(m.target_version)}_migration_kit.zip"
    if kit_path.exists():
        kit_path.unlink(missing_ok=True)
    full_log = settings.LOGS_DIR / f"{m.id}_full.log"
    if full_log.exists():
        full_log.unlink(missing_ok=True)
    db.delete(m)
    db.commit()
    return {"deleted": True, "id": migration_id}


@router.websocket("/ws/migrations/{migration_id}")
async def migration_websocket(websocket: WebSocket, migration_id: str, token: str = Query(...)):
    """Streams real log lines directly from PostgreSQL so all uvicorn workers stay in sync."""
    try:
        payload = decode_token(token, expected_type="ws")
        user_id = payload.get("sub")
    except Exception:
        await websocket.close(code=4401)
        return

    db = SessionLocal()
    try:
        m = db.query(Migration).filter(Migration.id == migration_id, Migration.user_id == user_id).first()
        if not m:
            await websocket.close(code=4404)
            return
    finally:
        db.close()

    await ws_accept_and_stream(websocket, migration_id)


async def ws_accept_and_stream(websocket: WebSocket, migration_id: str) -> None:
    await websocket.accept()
    last_id = 0
    try:
        while True:
            db = SessionLocal()
            try:
                m = db.query(Migration).filter(Migration.id == migration_id).first()
                if not m:
                    break
                new_logs = (
                    db.query(MigrationLog)
                    .filter(MigrationLog.migration_id == migration_id, MigrationLog.id > last_id)
                    .order_by(MigrationLog.id.asc())
                    .limit(100)
                    .all()
                )
                status_val = m.status
                stage_idx = m.current_stage
                status_msg = m.status_message
            finally:
                db.close()

            for entry in new_logs:
                last_id = entry.id
                await websocket.send_json(
                    {
                        "type": entry.log_type,
                        "id": entry.id,
                        "level": entry.level,
                        "message": entry.message,
                        "stage": entry.stage or status_val,
                        "stage_index": stage_idx,
                        "status": status_val,
                        "status_message": status_msg,
                        "timestamp": entry.timestamp.isoformat(),
                    }
                )

            if status_val in ("completed", "failed", "cancelled") and len(new_logs) == 0:
                await websocket.send_json(
                    {
                        "type": "stage",
                        "id": last_id,
                        "level": "success" if status_val == "completed" else "error",
                        "message": status_msg,
                        "stage": status_val,
                        "stage_index": stage_idx,
                        "status": status_val,
                        "status_message": status_msg,
                        "timestamp": "",
                    }
                )
                break

            await asyncio.sleep(0.5 if not new_logs else 0.1)
    except WebSocketDisconnect:
        return
    except Exception:
        return
