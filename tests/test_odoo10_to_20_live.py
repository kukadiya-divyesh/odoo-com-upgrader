#!/usr/bin/env python3
"""
Creates a realistic synthetic Odoo 10.0 backup zip and tests the full live API flow
against http://127.0.0.1:8000 (chunked upload -> inspect -> 10->20 migration -> download & verify).
"""
import io
import json
import time
import urllib.request
import zipfile
from pathlib import Path

BASE_URL = "http://127.0.0.1:8000"
FIXTURE_PATH = Path(__file__).resolve().parent / "odoo10_sample_backup.zip"

MODULES = [
    ("base", "installed", "10.0.1.3", "f"),
    ("web", "installed", "10.0.1.0", "f"),
    ("mail", "installed", "10.0.1.0", "f"),
    ("contacts", "installed", "10.0.1.0", "f"),
    ("sale", "installed", "10.0.1.0", "f"),
    ("purchase", "installed", "10.0.1.0", "f"),
    ("stock", "installed", "10.0.1.0", "f"),
    ("account", "installed", "10.0.1.0", "f"),
    ("crm", "installed", "10.0.1.0", "f"),
    ("hr", "installed", "10.0.1.0", "f"),
    ("project", "installed", "10.0.1.0", "f"),
    ("website", "installed", "10.0.1.0", "f"),
    # Deprecated modules removed in later versions
    ("base_action_rule", "installed", "10.0.1.0", "f"),
    ("report", "installed", "10.0.1.0", "f"),
    ("procurement", "installed", "10.0.1.0", "f"),
    ("account_cancel", "installed", "10.0.1.0", "f"),
    ("account_voucher", "installed", "10.0.1.0", "f"),
    ("product_email_template", "installed", "10.0.1.0", "f"),
    ("web_kanban_gauge", "installed", "10.0.1.0", "f"),
    ("note", "installed", "10.0.1.0", "f"),
    ("iot_base", "installed", "10.0.1.0", "f"),
    # Enterprise module sample
    ("web_studio", "installed", "10.0.1.0", "f"),
    ("account_reports", "installed", "10.0.1.0", "f"),
]


def build_odoo10_zip(out_path: Path) -> None:
    manifest = {
        "db_name": "odoo10_sample_db",
        "version": "10.0",
        "server_version": "10.0",
        "pg_version": "9.6.24",
        "modules": {name: ver for name, _, ver, _ in MODULES},
    }
    copy_rows = "\n".join(f"{name}\t{state}\t{ver}\t{demo}" for name, state, ver, demo in MODULES)
    dump_sql = (
        "-- PostgreSQL database dump\n"
        "-- Dumped from database version 9.6.24\n"
        "COPY public.ir_module_module (name, state, latest_version, demo) FROM stdin;\n"
        f"{copy_rows}\n"
        "\\.\n"
    )
    with zipfile.ZipFile(out_path, "w", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.writestr("manifest.json", json.dumps(manifest, indent=2))
        zf.writestr("dump.sql", dump_sql)
        for i in range(5):
            zf.writestr(f"filestore/aa/sample_attachment_{i}.txt", f"Odoo 10 filestore file {i}\n")
    print(f"[OK] Built fixture: {out_path.name} ({out_path.stat().st_size} bytes)")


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
    boundary = "----OCUBoundary7MA4YWxkTrZu0gW"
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
    build_odoo10_zip(FIXTURE_PATH)

    # 1. Login with existing local admin account
    auth = http_json("POST", "/api/auth/login", {"email": "admin@local.test", "password": "password123"})
    token = auth["access_token"]
    print(f"[PASS] Logged in as {auth['user']['email']}")

    # 2. Chunked upload
    raw_zip = FIXTURE_PATH.read_bytes()
    init = http_json("POST", "/api/upload/init", {"filename": FIXTURE_PATH.name, "file_size": len(raw_zip), "upload_type": "backup"}, token)
    upload_id = init["upload_id"]
    upload_chunk(upload_id, raw_zip, token)
    completed = http_json("POST", f"/api/upload/complete/{upload_id}", token=token)
    print(
        f"[PASS] Uploaded & inspected: version={completed['detected_version']}, "
        f"enterprise={completed['is_enterprise']}, modules={completed['installed_modules_count']}, "
        f"filestore={completed['filestore_count']}"
    )
    assert completed["detected_version"] == "10"
    assert completed["is_enterprise"] is True
    assert completed["installed_modules_count"] == len(MODULES)
    assert completed["filestore_count"] == 5

    # 3. Start 10.0 -> 20.0 Production migration
    mig = http_json(
        "POST",
        "/api/migrations",
        {
            "upload_id": upload_id,
            "source_version": "10.0",
            "target_version": "20.0",
            "migration_type": "production",
        },
        token,
    )
    mig_id = mig["id"]
    print(f"[PASS] Started 10.0 -> 20.0 Production migration id={mig_id} ({len(mig['hop_chain'])} hops)")

    # 4. Poll until completed
    for _ in range(60):
        state = http_json("GET", f"/api/migrations/{mig_id}", token=token)
        if state["status"] in ("completed", "failed", "cancelled"):
            break
        time.sleep(1.5)
    assert state["status"] == "completed", f"Expected completed, got {state['status']}: {state['status_message']}"
    print(f"[PASS] Migration completed in {state['duration_seconds']}s — {state['status_message']}")

    # 5. Check logs & download result zip
    logs = http_json("GET", f"/api/migrations/{mig_id}/logs", token=token)
    print(f"[PASS] Retrieved {logs['total']} log entries")

    req = urllib.request.Request(f"{BASE_URL}/api/migrations/{mig_id}/download", headers={"Authorization": f"Bearer {token}"})
    with urllib.request.urlopen(req, timeout=30) as resp:
        zip_data = resp.read()
    with zipfile.ZipFile(io.BytesIO(zip_data), "r") as zf:
        names = set(zf.namelist())
        report = json.loads(zf.read("migration_report.json").decode("utf-8"))
        script_files = [n for n in names if n.startswith("scripts/")]
        fs_files = [n for n in names if n.startswith("filestore/")]
        assert report["hop_count"] == 10
        assert report["neutralized"] is False
        assert len(script_files) == 40
        assert len(fs_files) == 5
        print(
            f"[PASS] Verified output zip: {len(zip_data)} bytes, "
            f"hops={report['hop_count']}, scripts={len(script_files)}, "
            f"filestore={len(fs_files)}, removed_modules={report['removed_modules']}, "
            f"enterprise_modules={report['enterprise_modules']}"
        )

    print("\nALL LIVE 10.0 -> 20.0 API TESTS PASSED!")


if __name__ == "__main__":
    main()
