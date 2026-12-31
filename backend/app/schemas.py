from datetime import datetime
from typing import Any, Optional

from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=6, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(min_length=3, max_length=255)
    password: str


class UserResponse(BaseModel):
    id: str
    email: str
    name: str
    credits: int
    free_tests_limit: int
    free_tests_used: int
    free_tests_remaining: int
    created_at: datetime


class AuthResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class WsTokenResponse(BaseModel):
    token: str
    expires_in: int


class UploadInitRequest(BaseModel):
    filename: str
    file_size: int = Field(gt=0)
    upload_type: str = "backup"


class UploadInitResponse(BaseModel):
    upload_id: str
    total_chunks: int
    chunk_size: int


class UploadResponse(BaseModel):
    id: str
    filename: str
    file_size: int
    dump_format: str
    detected_version: Optional[str]
    is_enterprise: bool
    upload_type: str
    installed_modules_count: int
    enterprise_modules: list[str]
    filestore_count: int
    created_at: datetime
    expires_at: Optional[datetime]


class CreateMigrationRequest(BaseModel):
    upload_id: str
    source_version: Optional[str] = None
    target_version: str
    migration_type: str = "testing"  # testing | production
    runner_mode: Optional[str] = None


class MigrationResponse(BaseModel):
    id: str
    upload_id: Optional[str]
    filename: str
    file_size: int
    source_version: str
    target_version: str
    migration_type: str
    upload_type: str
    runner_mode: str
    is_enterprise: bool
    status: str
    current_stage: int
    status_message: str
    hop_chain: list[str]
    summary: dict[str, Any]
    result_available: bool
    result_size: Optional[int]
    kit_available: bool = False
    duration_seconds: Optional[int]
    created_at: datetime
    started_at: Optional[datetime]
    completed_at: Optional[datetime]
    expires_at: Optional[datetime]


class MigrationLogItem(BaseModel):
    id: int
    type: str
    level: str
    message: str
    stage: Optional[str]
    timestamp: datetime


class MigrationLogsResponse(BaseModel):
    logs: list[MigrationLogItem]
    total: int
