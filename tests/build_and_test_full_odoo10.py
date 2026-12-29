#!/usr/bin/env python3
"""
Scans ALL real Odoo 10.0 Community modules from /Users/macos/workspace/odoo10/odoo/addons,
builds a full Odoo 10 backup zip (manifest.json + dump.sql + filestore),
and runs it end-to-end through the live http://127.0.0.1:8000 10.0 -> 20.0 pipeline.
"""
import ast
import io
import json
import time
import urllib.request
import zipfile
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"
ODOO10_ADDONS = Path("/Users/macos/workspace/odoo10/odoo/addons")
OUT_ZIP = Path(__file__).resolve().parent / "odoo10_all_community_modules.zip"


def scan_odoo10_addons(addons_dir: Path) -> list[tuple[str, str]]:
    modules: list[tuple[str, str]] = [("base", "10.0.1.3")]
    for child in sorted(addons_dir.iterdir()):
        if not child.is_dir():
            continue
        manifest_path = child / "__manifest__.py"
        if not manifest_path.exists():
            continue
        ver = "10.0.1.0"
        try:
            data = ast.literal_eval(manifest_path.read_text(encoding="utf-8", errors="ignore"))
            if isinstance(data, dict):
                raw_v = str(data.get("version") or "1.0")
                ver = raw_v if raw_v.startswith("10.0.") else f"10.0.{raw_v}"
        except Exception:
            pass
        modules.append((child.name, ver))
    return modules


def build_zip(modules: list[tuple[str, str]], out_path: Path) -> None:
    manifest = {
        "db_name": "odoo10_full_community",
        "version": "10.0",
        "server_version": "10.0",
        "pg_version": "9.6.24",
        "modules": {name: ver for name, ver in modules},
    }
    copy_rows = "\n".join(f"{name}\tinstalled\t{ver}\tf" for name, ver in modules)
    dump_sql = (
        "-- PostgreSQL database dump (generated from real Odoo 10 addons tree)\n"
        "-- Dumped from database version 9.6.24\n"
        "COPY public.ir_module_module (name, state, latest_version, demo) FROM stdin;\n"
        f"{copy_rows}\n"
        "\\.\n"
    )
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))
        zf.writestr("dump.sql", dump_sql)
        zf.writestr("filestore/00/odoo10_full_marker.txt", "Full Odoo 10 Community modules archive\n")
    print(f"[OK] Built {out_path.name} with {len(modules)} REAL Odoo 10 modules ({out_path.stat().st_size} bytes)")


def http_json(method: str, path: str, body=None, token: str | None = None):
    headers = {}
    data = None
    if token:
        headers["Authorization"] = f"Bearer {token}"
    if body is not None:
        headers["Content-Type"] = "application/json"
        data = json.dumps(body).encode("utf-8")
    req = urllib.request.Request(f"{BASE_URL}{path}", data=data, headers=headers, method=method)
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def upload_chunk(upload_id: str, chunk_bytes: bytes, token: str):
    boundary = "----OCUBoundaryFullOdoo10"
    body = (
        f"--{boundary}\r\n"
        f'Content-Disposition: form-data; name="file"; filename="chunk_0"\r\n'
        f"Content-Type: application/octet-stream\r\n\r\n"
    ).encode("utf-8") + chunk_bytes + f"\r\n--{boundary}--\r\n".encode("utf-8")
    headers = {
        "Authorization": f"Bearer {token}",
        "Content-Type": f"multipart/form-data; boundary={boundary}",
    }
    req = urllib.request.Request(
        f"{BASE_URL}/api/upload/chunk/{upload_id}?chunk_index=0",
        data=body,
        headers=headers,
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=30) as resp:
        return json.loads(resp.read().decode("utf-8"))


def main():
    modules = scan_odoo10_addons(ODOO10_ADDONS)
    build_zip(modules, OUT_ZIP)

    auth = http_json("POST", "/api/auth/login", {"email": "admin@local.test", "password": "password123"})
    token = auth["access_token"]

    raw_zip = OUT_ZIP.read_bytes()
    init = http_json("POST", "/api/upload/init", {"filename": OUT_ZIP.name, "file_size": len(raw_zip), "upload_type": "backup"}, token)
    upload_chunk(init["upload_id"], raw_zip, token)
    up = http_json("POST", f"/api/upload/complete/{init['upload_id']}", token=token)
    print(f"[PASS] Inspected: version={up['detected_version']}, modules={up['installed_modules_count']}, enterprise={up['is_enterprise']}, filestore={up['filestore_count']}")
    assert up["detected_version"] == "10"
    assert up["installed_modules_count"] == len(modules)

    mig = http_json(
        "POST",
        "/api/migrations",
        {"upload_id": init["upload_id"], "source_version": "10.0", "target_version": "20.0", "migration_type": "testing"},
        token,
    )
    mig_id = mig["id"]
    print(f"[PASS] Started 10.0 -> 20.0 migration id={mig_id}")

    for _ in range(60):
        state = http_json("GET", f"/api/migrations/{mig_id}", token=token)
        if state["status"] in ("completed", "failed", "cancelled"):
            break
        time.sleep(1.5)
    assert state["status"] == "completed", f"Unexpected status: {state['status']}"

    req = urllib.request.Request(f"{BASE_URL}/api/migrations/{mig_id}/download", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        zip_data = resp.read()
    with zipfile.ZipFile(io.BytesIO(zip_data), "r") as zf:
        report = json.loads(zf.read("migration_report.json").decode("utf-8"))
        scripts = [n for n in zf.namelist() if n.startswith("scripts/")]
        print(
            f"[PASS] Completed in {state['duration_seconds']}s | zip={len(zip_data)} bytes | "
            f"modules={report['installed_modules_count']} | hops={report['hop_count']} | "
            f"scripts={len(scripts)} | removed_modules={report['removed_modules']}"
        )


if __name__ == "__main__":
    main()
