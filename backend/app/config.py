from pathlib import Path
from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    APP_NAME: str = "OCU Local — Odoo Community Upgrader"
    BASE_DIR: Path = Path(__file__).resolve().parent.parent.parent
    DATA_DIR: Path = BASE_DIR / "data"
    UPLOAD_TMP_DIR: Path = DATA_DIR / "uploads_tmp"
    UPLOADS_DIR: Path = DATA_DIR / "uploads"
    RESULTS_DIR: Path = DATA_DIR / "results"
    LOGS_DIR: Path = DATA_DIR / "logs"
    MIGRATION_ENGINE_DIR: Path = BASE_DIR / "migration_engine"

    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'data' / 'ocu.db').as_posix()}"

    SECRET_KEY: str = "ocu-local-dev-secret-change-in-production-32chars"
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7
    WS_TOKEN_EXPIRE_MINUTES: int = 10

    CHUNK_SIZE: int = 5 * 1024 * 1024  # 5 MiB (matches OCU)
    MAX_UPLOAD_BYTES: int = 10 * 1024 * 1024 * 1024  # 10 GB
    FREE_TESTS_LIMIT: int = 100
    REQUIRE_CREDITS: bool = False  # Set True in production when credit billing is enabled
    BACKUP_RETENTION_DAYS: int = 7

    # Real Docker / OpenUpgrade runner integration
    RUNNER_MODE: str = "auto"  # "auto" | "docker" | "simulate_with_analysis"
    DOCKER_NETWORK: str = "odoo-mig-net"
    DOCKER_IMAGE_PREFIX: str = "ocu-openupgrade"
    PG10_CONTAINER: str = "odoo-mig-pg10"
    PG14_CONTAINER: str = "odoo-mig-pg14"
    PG16_CONTAINER: str = "odoo-mig-pg16"
    PG_MIG_USER: str = "odoo"
    PG_MIG_PASSWORD: str = ""
    PRE_POST_SCRIPTS_DIR: Path = Path("/opt/odoo-migration/pre_post_scripts")
    NEUTRALIZE_SQL_PATH: Path = Path("/opt/odoo-migration/scripts/neutralize.sql")
    MIGRATION_WORK_DIR: Path = DATA_DIR / "runner_work"
    FAST_PG_THRESHOLD_BYTES: int = 5 * 1024 * 1024 * 1024  # <= 5 GiB uses fast PG tuning
    LIVE_MAX_TARGET_VERSION: int = 19  # 20.0 blocked until OCA/OpenUpgrade merges core PRs

    # Host / fallback Postgres settings
    PG_HOST: str = "127.0.0.1"
    PG_PORT: int = 5432
    PG_USER: str = "odoo"
    PG_PASSWORD: str = "odoo"

    CORS_ORIGINS: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    class Config:
        env_file = ".env"
        extra = "ignore"


settings = Settings()

for directory in (
    settings.DATA_DIR,
    settings.UPLOAD_TMP_DIR,
    settings.UPLOADS_DIR,
    settings.RESULTS_DIR,
    settings.LOGS_DIR,
):
    directory.mkdir(parents=True, exist_ok=True)
