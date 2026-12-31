"""Dedicated single-process migration worker daemon.

Polls PostgreSQL for queued `runner_mode='docker'` migrations and runs strictly
one migration at a time so server RAM and PostgreSQL tuning stay predictable.
"""
from __future__ import annotations

import logging
import signal
import time

from app.config import settings
from app.database import Base, SessionLocal, engine
from app.models import Migration
from app.services.docker_runner import run_docker_migration_job

logging.basicConfig(level=logging.INFO, format="%(asctime)s [ocu-worker] %(levelname)s %(message)s")
logger = logging.getLogger("ocu-worker")

_RUNNING = True


def _handle_stop(signum, _frame):
    global _RUNNING
    logger.info("Received signal %s; shutting down after current job.", signum)
    _RUNNING = False


def _mark_orphaned_jobs_failed() -> None:
    db = SessionLocal()
    try:
        stale = (
            db.query(Migration)
            .filter(
                Migration.runner_mode == "docker",
                Migration.status.in_(("preparing", "restoring", "analyzing", "upgrading", "checking", "neutralizing", "exporting", "finalizing")),
            )
            .all()
        )
        for m in stale:
            m.status = "failed"
            m.status_message = "Worker restarted while migration was running. Please re-run from your backup."
            logger.warning("Marked orphaned migration %s as failed.", m.id)
        if stale:
            db.commit()
    finally:
        db.close()


def _claim_next_job() -> str | None:
    db = SessionLocal()
    try:
        job = (
            db.query(Migration)
            .filter(Migration.runner_mode == "docker", Migration.status == "queued")
            .order_by(Migration.created_at.asc())
            .first()
        )
        if not job:
            return None
        job.status = "preparing"
        job.status_message = "Claimed by migration worker..."
        db.commit()
        return job.id
    finally:
        db.close()


def main() -> None:
    signal.signal(signal.SIGTERM, _handle_stop)
    signal.signal(signal.SIGINT, _handle_stop)

    Base.metadata.create_all(bind=engine)
    _mark_orphaned_jobs_failed()
    logger.info(
        "Started single-job migration worker (fast_pg_threshold=%s GiB, live_max_target=%s.0, retention=%s days).",
        settings.FAST_PG_THRESHOLD_BYTES / (1024 ** 3),
        settings.LIVE_MAX_TARGET_VERSION,
        settings.BACKUP_RETENTION_DAYS,
    )

    while _RUNNING:
        try:
            job_id = _claim_next_job()
            if job_id:
                logger.info("Running Docker migration job %s", job_id)
                run_docker_migration_job(job_id)
                logger.info("Finished Docker migration job %s", job_id)
            else:
                time.sleep(2.0)
        except Exception:
            logger.exception("Worker loop error")
            time.sleep(5.0)


if __name__ == "__main__":
    main()
