from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import settings
from app.database import Base, engine
from app.routers import auth, matrix, migrations, uploads
from app.services.docker_runner import is_docker_runner_available


def _ensure_bigint_columns() -> None:
    if not str(engine.url).startswith("postgresql"):
        return
    stmts = [
        "ALTER TABLE upload_sessions ALTER COLUMN file_size TYPE BIGINT",
        "ALTER TABLE uploads ALTER COLUMN file_size TYPE BIGINT",
        "ALTER TABLE migrations ALTER COLUMN file_size TYPE BIGINT",
        "ALTER TABLE migrations ALTER COLUMN result_size TYPE BIGINT",
    ]
    with engine.begin() as conn:
        for stmt in stmts:
            try:
                conn.execute(text(stmt))
            except Exception:
                pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _ensure_bigint_columns()
    yield


app = FastAPI(title=settings.APP_NAME, version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(uploads.router)
app.include_router(migrations.router)
app.include_router(matrix.router)


@app.get("/api/health")
def health():
    docker_ready = is_docker_runner_available()
    return {
        "status": "ok",
        "service": settings.APP_NAME,
        "supported_versions": "10.0 -> 20.0",
        "runner_mode": "docker" if docker_ready else "analysis_pipeline",
        "docker_runner_ready": docker_ready,
        "live_max_target_version": settings.LIVE_MAX_TARGET_VERSION,
        "fast_pg_threshold_gb": round(settings.FAST_PG_THRESHOLD_BYTES / (1024 ** 3), 1),
        "backup_retention_days": settings.BACKUP_RETENTION_DAYS,
    }
