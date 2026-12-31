import uuid
from datetime import datetime, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    Column,
    DateTime,
    ForeignKey,
    Integer,
    String,
    Text,
)
from sqlalchemy.orm import relationship

from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_id() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_id)
    email = Column(String(255), unique=True, index=True, nullable=False)
    name = Column(String(255), nullable=False)
    password_hash = Column(String(255), nullable=False)
    credits = Column(Integer, default=0, nullable=False)
    free_tests_limit = Column(Integer, default=100, nullable=False)
    free_tests_used = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    uploads = relationship("Upload", back_populates="user", cascade="all, delete-orphan")
    migrations = relationship("Migration", back_populates="user", cascade="all, delete-orphan")


class UploadSession(Base):
    __tablename__ = "upload_sessions"

    id = Column(String(36), primary_key=True, default=new_id)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(512), nullable=False)
    file_size = Column(BigInteger, nullable=False)
    chunk_size = Column(Integer, nullable=False)
    total_chunks = Column(Integer, nullable=False)
    received_chunks = Column(Integer, default=0, nullable=False)
    status = Column(String(32), default="in_progress", nullable=False)  # in_progress | completed
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Upload(Base):
    __tablename__ = "uploads"

    id = Column(String(36), primary_key=True, default=new_id)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    filename = Column(String(512), nullable=False)
    stored_path = Column(String(1024), nullable=False)
    file_size = Column(BigInteger, nullable=False)
    dump_format = Column(String(64), default="unknown", nullable=False)  # zip | plain | custom | unknown
    detected_version = Column(String(16), nullable=True)  # e.g. "19"
    is_enterprise = Column(Boolean, default=False, nullable=False)
    upload_type = Column(String(32), default="backup", nullable=False)
    installed_modules_count = Column(Integer, default=0, nullable=False)
    enterprise_modules_json = Column(Text, default="[]", nullable=False)
    filestore_count = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="uploads")


class Migration(Base):
    __tablename__ = "migrations"

    id = Column(String(36), primary_key=True, default=new_id)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False, index=True)
    upload_id = Column(String(36), ForeignKey("uploads.id"), nullable=True)
    filename = Column(String(512), nullable=False)
    file_size = Column(BigInteger, default=0, nullable=False)
    source_version = Column(String(16), nullable=False)  # e.g. "19.0"
    target_version = Column(String(16), nullable=False)  # e.g. "20.0"
    migration_type = Column(String(32), default="testing", nullable=False)  # testing | production
    upload_type = Column(String(32), default="backup", nullable=False)
    runner_mode = Column(String(64), default="analysis_pipeline", nullable=False)
    is_enterprise = Column(Boolean, default=False, nullable=False)

    status = Column(String(32), default="queued", nullable=False, index=True)
    # queued | preparing | restoring | analyzing | upgrading | checking | neutralizing | exporting | finalizing | completed | failed | cancelled
    current_stage = Column(Integer, default=0, nullable=False)  # 0..9
    status_message = Column(String(512), default="Position #1", nullable=False)
    hop_chain_json = Column(Text, default="[]", nullable=False)
    summary_json = Column(Text, default="{}", nullable=False)

    result_path = Column(String(1024), nullable=True)
    result_size = Column(BigInteger, nullable=True)
    duration_seconds = Column(Integer, nullable=True)
    cancel_requested = Column(Boolean, default=False, nullable=False)

    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    started_at = Column(DateTime(timezone=True), nullable=True)
    completed_at = Column(DateTime(timezone=True), nullable=True)
    expires_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="migrations")
    logs = relationship("MigrationLog", back_populates="migration", cascade="all, delete-orphan")


class MigrationLog(Base):
    __tablename__ = "migration_logs"

    id = Column(Integer, primary_key=True, autoincrement=True)
    migration_id = Column(String(36), ForeignKey("migrations.id"), nullable=False, index=True)
    log_type = Column(String(32), default="log", nullable=False)  # log | stage | progress
    level = Column(String(16), default="info", nullable=False)  # info | warning | error | success
    message = Column(Text, nullable=False)
    stage = Column(String(64), nullable=True)
    timestamp = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    migration = relationship("Migration", back_populates="logs")
