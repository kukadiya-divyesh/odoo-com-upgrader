import shutil

from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel

from app.services.version_matrix import get_full_matrix, get_hop_scripts, get_valid_targets

router = APIRouter(prefix="/api/matrix", tags=["matrix"])


class AstDiffRequest(BaseModel):
    source_path: str
    target_path: str


@router.get("")
def list_matrix():
    return {"hops": get_full_matrix()}


@router.get("/runtime")
def runtime_capabilities():
    return {
        "psql_available": shutil.which("psql") is not None,
        "pg_restore_available": shutil.which("pg_restore") is not None,
        "docker_available": shutil.which("docker") is not None,
        "supported_hops": 10,
        "range": "10.0 -> 20.0",
    }


@router.get("/targets")
def targets(source: str = Query("19")):
    return {"source": source, "targets": get_valid_targets(source)}


@router.get("/hops/{src}/{dst}")
def hop_detail(src: int, dst: int):
    if src < 10 or dst > 20 or dst != src + 1:
        raise HTTPException(status_code=400, detail="Only consecutive hops from 10->11 through 19->20 are supported.")
    return get_hop_scripts(src, dst)
