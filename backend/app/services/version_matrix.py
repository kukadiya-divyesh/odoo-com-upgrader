import json
from pathlib import Path
from typing import Any

from app.config import settings

SUPPORTED_VERSIONS = ["10", "11", "12", "13", "14", "15", "16", "17", "18", "19", "20"]

VERSION_RUNTIME = {
    "10": {"python": "2.7", "postgres": "9.6", "openupgrade": "OCA/OpenUpgrade 10.0"},
    "11": {"python": "3.5", "postgres": "10", "openupgrade": "OCA/OpenUpgrade 11.0"},
    "12": {"python": "3.6", "postgres": "10", "openupgrade": "OCA/OpenUpgrade 12.0"},
    "13": {"python": "3.7", "postgres": "11", "openupgrade": "OCA/OpenUpgrade 13.0"},
    "14": {"python": "3.8", "postgres": "12", "openupgrade": "OCA/OpenUpgrade 14.0"},
    "15": {"python": "3.8", "postgres": "13", "openupgrade": "OCA/OpenUpgrade 15.0"},
    "16": {"python": "3.10", "postgres": "14", "openupgrade": "OCA/OpenUpgrade 16.0"},
    "17": {"python": "3.10", "postgres": "15", "openupgrade": "OCA/OpenUpgrade 17.0"},
    "18": {"python": "3.11", "postgres": "16", "openupgrade": "OCA/OpenUpgrade 18.0"},
    "19": {"python": "3.12", "postgres": "16", "openupgrade": "OCA/OpenUpgrade 19.0 / upgrade-util"},
    "20": {"python": "3.12", "postgres": "17", "openupgrade": "Custom AST + upgrade-util + pre-startup SQL"},
}


def normalize_major(version: str) -> str:
    clean = str(version).strip().lstrip("v")
    return clean.split(".")[0]


def build_hop_chain(source_version: str, target_version: str) -> list[str]:
    src = int(normalize_major(source_version))
    dst = int(normalize_major(target_version))
    if src < 10 or dst > 20 or src >= dst:
        raise ValueError(f"Invalid migration path: {source_version} -> {target_version}. Supported: 10..20 ascending.")
    return [f"{v}.0->{v + 1}.0" for v in range(src, dst)]


def get_valid_targets(source_version: str) -> list[str]:
    try:
        src = int(normalize_major(source_version))
    except ValueError:
        return [f"{v}.0" for v in range(11, 21)]
    return [f"{v}.0" for v in range(max(10, src + 1), 21)]


def load_hop_manifest(src: int, dst: int) -> dict[str, Any]:
    hop_dir = settings.MIGRATION_ENGINE_DIR / "hops" / f"v{src}_to_v{dst}"
    manifest_path = hop_dir / "manifest.json"
    if manifest_path.exists():
        data = json.loads(manifest_path.read_text(encoding="utf-8"))
    else:
        data = {
            "hop": f"{src}.0->{dst}.0",
            "source_version": f"{src}.0",
            "target_version": f"{dst}.0",
            "status": "planned",
            "engine": "openupgrade",
            "hand_written_steps": 0,
            "removed_modules": [],
            "pre_startup_sql": [],
            "notes": "",
        }
    data["runtime"] = VERSION_RUNTIME.get(str(dst), {})
    data["source_runtime"] = VERSION_RUNTIME.get(str(src), {})
    data["has_scripts"] = {
        "pre_startup_sql": (hop_dir / "pre_startup.sql").exists(),
        "pre_migration": (hop_dir / "pre_migration.py").exists(),
        "post_migration": (hop_dir / "post_migration.py").exists(),
        "end_migration": (hop_dir / "end_migration.py").exists(),
    }
    return data


def get_full_matrix() -> list[dict[str, Any]]:
    return [load_hop_manifest(v, v + 1) for v in range(10, 20)]


def get_hop_scripts(src: int, dst: int) -> dict[str, Any]:
    hop_dir: Path = settings.MIGRATION_ENGINE_DIR / "hops" / f"v{src}_to_v{dst}"
    manifest = load_hop_manifest(src, dst)
    files: dict[str, str] = {}
    for name in ("pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"):
        fpath = hop_dir / name
        if fpath.exists():
            files[name] = fpath.read_text(encoding="utf-8")
    return {"manifest": manifest, "files": files}
