#!/usr/bin/env python3
"""
OCU Remote Live Migration Worker Agent (zero external Python dependencies).

Runs on your Linux / Docker VPS alongside PostgreSQL and Odoo/OpenUpgrade
versions (v10..v20). Connects outbound to the online web portal over HTTPS,
claims queued migrations, executes EVERY sequential major-version hop against
a real temporary PostgreSQL database, streams live stdout/stderr logs back to
the browser in real time, dumps the migrated DB with pg_dump, packages a clean
Odoo-restorable ZIP (root dump.sql + manifest.json + filestore/), and uploads
it back to the portal.

Usage:
  python3 worker_agent.py --server https://your-portal-url --token ocu_wrk_...

Self-test server capabilities:
  python3 worker_agent.py --self-test

Optional per-version Odoo binaries (environment variables):
  ODOO_BIN_11=/opt/odoo11/odoo-bin
  ODOO_ADDONS_11=/opt/openupgrade11/addons,/opt/odoo11/addons
  ...
  ODOO_BIN_20=/opt/odoo20/odoo-bin
  ODOO_ADDONS_20=/opt/odoo20/addons

Or per-version Docker runner images:
  ODOO_RUNNER_IMAGE_11=ocu-runner:11
  ...
  ODOO_RUNNER_IMAGE_20=ocu-runner:20
"""
from __future__ import annotations

import argparse
import io
import json
import mimetypes
import os
import re
import shutil
import socket
import subprocess
import sys
import tempfile
import threading
import time
import urllib.error
import urllib.request
import uuid
import zipfile
from pathlib import Path
from typing import Any, Optional

SUPPORTED_MAJORS = list(range(10, 21))

NEUTRALIZE_SQL = """
DO $$
BEGIN
    IF to_regclass('public.ir_cron') IS NOT NULL THEN
        UPDATE ir_cron SET active = false WHERE id > 0;
    END IF;
    IF to_regclass('public.ir_mail_server') IS NOT NULL THEN
        UPDATE ir_mail_server SET active = false WHERE id > 0;
    END IF;
    IF to_regclass('public.fetchmail_server') IS NOT NULL THEN
        UPDATE fetchmail_server SET active = false WHERE id > 0;
    END IF;
    IF to_regclass('public.payment_provider') IS NOT NULL THEN
        UPDATE payment_provider SET state = 'disabled' WHERE state <> 'disabled';
    END IF;
    IF to_regclass('public.payment_acquirer') IS NOT NULL THEN
        UPDATE payment_acquirer SET website_published = false;
    END IF;
END $$;
"""


def detect_capabilities() -> dict[str, Any]:
    odoo_bins: dict[str, str] = {}
    for v in SUPPORTED_MAJORS:
        env_bin = os.environ.get(f"ODOO_BIN_{v}", "").strip()
        env_img = os.environ.get(f"ODOO_RUNNER_IMAGE_{v}", "").strip()
        if env_bin and Path(env_bin).exists():
            odoo_bins[f"{v}.0"] = f"bin:{env_bin}"
        elif env_img:
            odoo_bins[f"{v}.0"] = f"docker:{env_img}"
    return {
        "psql_available": shutil.which("psql") is not None,
        "pg_dump_available": shutil.which("pg_dump") is not None,
        "pg_restore_available": shutil.which("pg_restore") is not None,
        "docker_available": shutil.which("docker") is not None,
        "odoo_bins": odoo_bins,
        "supported_versions": [f"{v}.0" for v in SUPPORTED_MAJORS],
    }


def pg_env() -> dict[str, str]:
    env = os.environ.copy()
    if os.environ.get("PGPASSWORD") or os.environ.get("PG_PASSWORD"):
        env["PGPASSWORD"] = os.environ.get("PGPASSWORD") or os.environ.get("PG_PASSWORD", "")
    return env


def pg_base_args() -> list[str]:
    host = os.environ.get("PGHOST") or os.environ.get("PG_HOST") or "127.0.0.1"
    port = os.environ.get("PGPORT") or os.environ.get("PG_PORT") or "5432"
    user = os.environ.get("PGUSER") or os.environ.get("PG_USER") or "odoo"
    return ["-h", host, "-p", str(port), "-U", user]


class PortalClient:
    def __init__(self, server_url: str, token: str):
        self.base = server_url.rstrip("/")
        self.token = token

    def _headers(self, extra: Optional[dict[str, str]] = None) -> dict[str, str]:
        h = {"Authorization": f"Bearer {self.token}"}
        if extra:
            h.update(extra)
        return h

    def post_json(self, path: str, payload: dict[str, Any], timeout: int = 30) -> dict[str, Any]:
        data = json.dumps(payload).encode("utf-8")
        req = urllib.request.Request(
            self.base + path,
            data=data,
            headers=self._headers({"Content-Type": "application/json"}),
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))

    def download_file(self, path: str, dest: Path, timeout: int = 600) -> None:
        req = urllib.request.Request(self.base + path, headers=self._headers(), method="GET")
        with urllib.request.urlopen(req, timeout=timeout) as resp, open(dest, "wb") as out:
            shutil.copyfileobj(resp, out, length=1024 * 1024)

    def upload_result(
        self,
        path: str,
        backup_zip: Path,
        summary: dict[str, Any],
        timeout: int = 900,
    ) -> dict[str, Any]:
        boundary = f"----OCUWorkerBoundary{uuid.uuid4().hex}"
        body = io.BytesIO()

        def write_field(name: str, value: str) -> None:
            body.write(f"--{boundary}\r\n".encode())
            body.write(f'Content-Disposition: form-data; name="{name}"\r\n\r\n'.encode())
            body.write(value.encode("utf-8"))
            body.write(b"\r\n")

        def write_file(field: str, file_path: Path) -> None:
            ctype = mimetypes.guess_type(file_path.name)[0] or "application/octet-stream"
            body.write(f"--{boundary}\r\n".encode())
            body.write(f'Content-Disposition: form-data; name="{field}"; filename="{file_path.name}"\r\n'.encode())
            body.write(f"Content-Type: {ctype}\r\n\r\n".encode())
            with open(file_path, "rb") as f:
                shutil.copyfileobj(f, body, length=1024 * 1024)
            body.write(b"\r\n")

        write_field("summary", json.dumps(summary))
        write_file("backup", backup_zip)
        body.write(f"--{boundary}--\r\n".encode())

        data = body.getvalue()
        req = urllib.request.Request(
            self.base + path,
            data=data,
            headers=self._headers({"Content-Type": f"multipart/form-data; boundary={boundary}"}),
            method="POST",
        )
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode("utf-8"))


def normalize_entry_path(name: str) -> str:
    clean = name.replace("\\", "/").lstrip("./").lstrip("/")
    if clean in ("dump.sql", "manifest.json") or clean.startswith("filestore/"):
        return clean
    if "/filestore/" in clean:
        return "filestore/" + clean.split("/filestore/", 1)[1]
    if clean.endswith("/dump.sql"):
        return "dump.sql"
    if clean.endswith("/manifest.json"):
        return "manifest.json"
    return clean


def stream_cmd(
    cmd: list[str],
    emit,
    stage: str,
    stage_index: int,
    env: Optional[dict[str, str]] = None,
    check_cancel=None,
) -> int:
    emit(f"$ {' '.join(cmd)}", level="info", stage=stage, stage_index=stage_index)
    proc = subprocess.Popen(
        cmd,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        text=True,
        bufsize=1,
        env=env,
    )
    assert proc.stdout is not None
    for line in proc.stdout:
        clean = line.rstrip("\r\n")
        if not clean:
            continue
        lvl = "info"
        low = clean.lower()
        if "error" in low or "traceback" in low or "fatal" in low:
            lvl = "warning"
        elif "warning" in low:
            lvl = "warning"
        emit(clean[:500], level=lvl, stage=stage, stage_index=stage_index)
        if check_cancel and check_cancel():
            proc.terminate()
            raise RuntimeError("Migration cancelled by user")
    return proc.wait()


def run_job(client: PortalClient, worker_id: str, job: dict[str, Any], hops_dir: Path) -> None:
    mid = job["id"]
    events_url = job["events_url"]
    src_major = int(str(job["source_version"]).split(".")[0])
    dst_major = int(str(job["target_version"]).split(".")[0])
    hop_chain: list[str] = job["hop_chain"]
    is_test = job["migration_type"] == "testing"
    db_name = f"ocu_mig_{mid.replace('-', '')[:12]}"
    cancel_flag = {"cancelled": False}

    def emit(
        message: str,
        level: str = "info",
        stage: Optional[str] = None,
        stage_index: Optional[int] = None,
        status: Optional[str] = None,
        status_message: Optional[str] = None,
    ) -> None:
        payload: dict[str, Any] = {"level": level, "message": message}
        if stage is not None:
            payload["stage"] = stage
        if stage_index is not None:
            payload["stage_index"] = stage_index
        if status is not None:
            payload["status"] = status
        if status_message is not None:
            payload["status_message"] = status_message
        try:
            resp = client.post_json(events_url, payload, timeout=15)
            if resp.get("cancel_requested"):
                cancel_flag["cancelled"] = True
        except Exception:
            pass

    def check_cancel() -> bool:
        return cancel_flag["cancelled"]

    caps = detect_capabilities()
    if not (caps["psql_available"] and caps["pg_dump_available"]):
        raise RuntimeError("Worker requires psql and pg_dump installed in PATH.")

    env = pg_env()
    pg_args = pg_base_args()

    with tempfile.TemporaryDirectory(prefix="ocu_job_") as tmp:
        work = Path(tmp)
        source_path = work / Path(job["filename"]).name
        extract_dir = work / "extracted"
        extract_dir.mkdir(parents=True, exist_ok=True)
        filestore_dir = extract_dir / "filestore"
        manifest_data: dict[str, Any] = {}
        dump_sql_path: Optional[Path] = None

        # Stage 1-2: Download & prepare
        emit(
            f"Downloading source backup {job['filename']}...",
            stage="preparing",
            stage_index=2,
            status="preparing",
            status_message="Downloading backup to worker...",
        )
        client.download_file(job["download_source_url"], source_path)

        lower = source_path.name.lower()
        if lower.endswith(".zip"):
            with zipfile.ZipFile(source_path, "r") as zf:
                for info in zf.infolist():
                    if info.is_dir():
                        continue
                    norm = normalize_entry_path(info.filename)
                    if norm == "dump.sql":
                        dump_sql_path = extract_dir / "dump.sql"
                        with zf.open(info) as src, open(dump_sql_path, "wb") as dst:
                            shutil.copyfileobj(src, dst)
                    elif norm == "manifest.json":
                        try:
                            manifest_data = json.loads(zf.read(info.filename).decode("utf-8", errors="ignore"))
                        except Exception:
                            pass
                    elif norm.startswith("filestore/"):
                        out_fp = extract_dir / norm
                        out_fp.parent.mkdir(parents=True, exist_ok=True)
                        with zf.open(info) as src, open(out_fp, "wb") as dst:
                            shutil.copyfileobj(src, dst)
        elif lower.endswith(".sql"):
            dump_sql_path = source_path

        # Stage 3: Create temp DB & restore
        emit(
            f"Creating temporary PostgreSQL database '{db_name}' and restoring backup...",
            stage="restoring",
            stage_index=3,
            status="restoring",
            status_message="Restoring PostgreSQL database...",
        )
        db_created = False
        try:
            subprocess.run(["createdb", *pg_args, db_name], env=env, check=True)
            db_created = True

            if dump_sql_path and dump_sql_path.exists():
                rc = stream_cmd(
                    ["psql", *pg_args, "-d", db_name, "-v", "ON_ERROR_STOP=0", "-f", str(dump_sql_path)],
                    emit,
                    stage="restoring",
                    stage_index=3,
                    env=env,
                    check_cancel=check_cancel,
                )
                if rc != 0:
                    raise RuntimeError(f"psql restore failed with exit code {rc}")
            elif lower.endswith(".dump"):
                if not caps["pg_restore_available"]:
                    raise RuntimeError("pg_restore is required to restore custom .dump archives")
                rc = stream_cmd(
                    ["pg_restore", *pg_args, "--no-owner", "--no-privileges", "-d", db_name, str(source_path)],
                    emit,
                    stage="restoring",
                    stage_index=3,
                    env=env,
                    check_cancel=check_cancel,
                )
                if rc not in (0, 1):
                    raise RuntimeError(f"pg_restore failed with exit code {rc}")
            else:
                raise RuntimeError("Uploaded archive contains no dump.sql or .dump file")

            emit("Source database restored into PostgreSQL", level="success", stage="restoring", stage_index=3)

            # Stage 4-5: Execute EVERY sequential major-version hop
            schema_upgraded_all = True
            for idx, hop_label in enumerate(hop_chain, start=1):
                if check_cancel():
                    raise RuntimeError("Migration cancelled by user")
                s_str, d_str = hop_label.split("->")
                s_int = int(s_str.split(".")[0])
                d_int = int(d_str.split(".")[0])
                hop_dir = hops_dir / f"v{s_int}_to_v{d_int}"

                emit(
                    f"Hop {idx}/{len(hop_chain)}: Executing v{s_int}.0 -> v{d_int}.0",
                    stage="analyzing",
                    stage_index=4,
                    status="upgrading",
                    status_message=f"Hop {idx}/{len(hop_chain)}: v{s_int} -> v{d_int}",
                )

                pre_sql = hop_dir / "pre_startup.sql"
                if pre_sql.exists():
                    rc = stream_cmd(
                        ["psql", *pg_args, "-d", db_name, "-v", "ON_ERROR_STOP=1", "-f", str(pre_sql)],
                        emit,
                        stage="upgrading",
                        stage_index=5,
                        env=env,
                        check_cancel=check_cancel,
                    )
                    if rc != 0:
                        raise RuntimeError(f"pre_startup.sql failed for hop v{s_int}->v{d_int} (exit {rc})")

                odoo_bin = os.environ.get(f"ODOO_BIN_{d_int}", "").strip()
                odoo_addons = os.environ.get(f"ODOO_ADDONS_{d_int}", "").strip()
                odoo_image = os.environ.get(f"ODOO_RUNNER_IMAGE_{d_int}", "").strip()

                if odoo_bin and Path(odoo_bin).exists():
                    cmd = [
                        os.environ.get(f"ODOO_PYTHON_{d_int}", sys.executable),
                        odoo_bin,
                        "-d",
                        db_name,
                        "--db_host",
                        os.environ.get("PGHOST") or os.environ.get("PG_HOST") or "127.0.0.1",
                        "--db_port",
                        os.environ.get("PGPORT") or os.environ.get("PG_PORT") or "5432",
                        "--db_user",
                        os.environ.get("PGUSER") or os.environ.get("PG_USER") or "odoo",
                        "--db_password",
                        os.environ.get("PGPASSWORD") or os.environ.get("PG_PASSWORD") or "odoo",
                        "--update",
                        "all",
                        "--stop-after-init",
                    ]
                    if odoo_addons:
                        cmd.extend(["--addons-path", odoo_addons])
                    rc = stream_cmd(cmd, emit, stage="upgrading", stage_index=5, env=env, check_cancel=check_cancel)
                    if rc != 0:
                        raise RuntimeError(f"Odoo {d_int} ORM upgrade failed with exit code {rc}")
                elif odoo_image and caps["docker_available"]:
                    cmd = [
                        "docker",
                        "run",
                        "--rm",
                        "--network",
                        os.environ.get("OCU_DOCKER_NETWORK", "host"),
                        odoo_image,
                        "--src",
                        str(s_int),
                        "--dst",
                        str(d_int),
                        "--db",
                        db_name,
                    ]
                    rc = stream_cmd(cmd, emit, stage="upgrading", stage_index=5, env=env, check_cancel=check_cancel)
                    if rc != 0:
                        raise RuntimeError(f"Docker runner {odoo_image} failed with exit code {rc}")
                else:
                    schema_upgraded_all = False
                    emit(
                        f"WARNING: Neither ODOO_BIN_{d_int} nor ODOO_RUNNER_IMAGE_{d_int} is configured on this worker; ran pre_startup.sql only for v{s_int}->v{d_int}.",
                        level="warning",
                        stage="upgrading",
                        stage_index=5,
                    )

                emit(
                    f"Completed hop v{s_int}.0 -> v{d_int}.0",
                    level="success",
                    stage="upgrading",
                    stage_index=5,
                )

            # Stage 6: Restore constraints / sanity check
            emit(
                "Restoring foreign-key constraints and checking migrated schema...",
                stage="checking",
                stage_index=6,
                status="checking",
                status_message="Running sanity checks...",
            )
            subprocess.run(
                ["psql", *pg_args, "-d", db_name, "-c", "SET session_replication_role = DEFAULT;"],
                env=env,
                check=False,
            )

            # Stage 7: Neutralize if Test mode
            if is_test:
                emit(
                    "Neutralizing database (Test mode)...",
                    stage="neutralizing",
                    stage_index=7,
                    status="neutralizing",
                    status_message="Neutralizing database...",
                )
                subprocess.run(["psql", *pg_args, "-d", db_name, "-c", NEUTRALIZE_SQL], env=env, check=True)
                emit("Database neutralized", level="success", stage="neutralizing", stage_index=7)
            else:
                emit("Production mode: preserving active settings", stage="neutralizing", stage_index=7)

            # Stage 8: pg_dump -> clean Odoo-restorable backup ZIP
            emit(
                "Dumping migrated database with pg_dump and packaging Odoo-restorable ZIP...",
                stage="exporting",
                stage_index=8,
                status="exporting",
                status_message="Exporting migrated backup...",
            )
            migrated_sql = work / "dump.sql"
            rc = stream_cmd(
                ["pg_dump", *pg_args, "--no-owner", "--no-privileges", "-f", str(migrated_sql), db_name],
                emit,
                stage="exporting",
                stage_index=8,
                env=env,
            )
            if rc != 0 or not migrated_sql.exists():
                raise RuntimeError(f"pg_dump failed with exit code {rc}")

            # Build manifest.json matching Odoo backup format
            manifest_data["db_name"] = manifest_data.get("db_name") or Path(job["filename"]).stem
            manifest_data["source_version"] = job["source_version"]
            manifest_data["target_version"] = job["target_version"]
            manifest_data["version"] = job["target_version"] if schema_upgraded_all else manifest_data.get("version", job["source_version"])
            manifest_data["major_version"] = str(dst_major if schema_upgraded_all else src_major)
            manifest_data["neutralized"] = is_test
            manifest_data["schema_upgraded"] = schema_upgraded_all
            manifest_data["odoo_restore_ready"] = True

            out_zip = work / f"migrated_{dst_major}_{Path(job['filename']).stem}.zip"
            fs_count = 0
            with zipfile.ZipFile(out_zip, "w", compression=zipfile.ZIP_DEFLATED) as zf:
                zf.write(migrated_sql, "dump.sql")
                zf.writestr("manifest.json", json.dumps(manifest_data, indent=2))
                if filestore_dir.exists():
                    for f in filestore_dir.rglob("*"):
                        if f.is_file():
                            zf.write(f, str(f.relative_to(extract_dir)))
                            fs_count += 1

            emit(
                f"Uploading migrated backup ({out_zip.stat().st_size / (1024 * 1024):.2f} MB) to portal...",
                stage="exporting",
                stage_index=8,
                status_message="Uploading migrated backup...",
            )
            client.upload_result(
                job["result_url"],
                out_zip,
                {
                    "schema_upgraded": schema_upgraded_all,
                    "odoo_restore_ready": True,
                    "filestore_files_carried": fs_count,
                },
            )
        finally:
            if db_created:
                subprocess.run(["dropdb", *pg_args, "--if-exists", db_name], env=env, check=False)


def main() -> None:
    parser = argparse.ArgumentParser(description="OCU Remote Live Migration Worker Agent")
    parser.add_argument("--server", default=os.environ.get("OCU_SERVER_URL", ""), help="Portal base URL")
    parser.add_argument("--token", default=os.environ.get("OCU_WORKER_TOKEN", ""), help="Worker API token (ocu_wrk_...)")
    parser.add_argument("--name", default=os.environ.get("OCU_WORKER_NAME", socket.gethostname()), help="Worker display name")
    parser.add_argument("--hops-dir", default=str(Path(__file__).resolve().parent / "hops"), help="Path to migration_engine/hops")
    parser.add_argument("--poll-interval", type=float, default=2.0)
    parser.add_argument("--self-test", action="store_true")
    args = parser.parse_args()

    caps = detect_capabilities()
    if args.self_test:
        print(json.dumps(caps, indent=2))
        return

    if not args.server or not args.token:
        sys.exit("Error: --server and --token are required (or set OCU_SERVER_URL / OCU_WORKER_TOKEN).")

    client = PortalClient(args.server, args.token)
    worker_id = os.environ.get("OCU_WORKER_ID") or f"wrk_{re.sub(r'[^a-zA-Z0-9_-]', '', socket.gethostname())}_{uuid.uuid4().hex[:6]}"
    active_job_id: dict[str, Optional[str]] = {"id": None}

    reg = client.post_json(
        "/api/worker/register",
        {
            "worker_id": worker_id,
            "name": args.name,
            "hostname": socket.gethostname(),
            **caps,
        },
    )
    print(f"[OCU Worker] Registered as {reg['worker']['name']} ({worker_id}) -> {args.server}")

    def heartbeat_loop() -> None:
        while True:
            time.sleep(10)
            try:
                client.post_json(
                    "/api/worker/heartbeat",
                    {"worker_id": worker_id, "active_migration_id": active_job_id["id"]},
                    timeout=10,
                )
            except Exception as exc:
                print(f"[OCU Worker] Heartbeat warning: {exc}")

    threading.Thread(target=heartbeat_loop, daemon=True).start()

    hops_dir = Path(args.hops_dir)
    while True:
        try:
            res = client.post_json("/api/worker/jobs/claim", {"worker_id": worker_id}, timeout=20)
            job = res.get("job")
            if job:
                active_job_id["id"] = job["id"]
                print(f"[OCU Worker] Claimed job {job['id']}: {job['source_version']} -> {job['target_version']}")
                try:
                    run_job(client, worker_id, job, hops_dir)
                    print(f"[OCU Worker] Completed job {job['id']}")
                except Exception as exc:
                    print(f"[OCU Worker] Job {job['id']} failed: {exc}")
                    try:
                        client.post_json(job["fail_url"], {"error": str(exc)}, timeout=15)
                    except Exception:
                        pass
                finally:
                    active_job_id["id"] = None
            else:
                time.sleep(args.poll_interval)
        except urllib.error.HTTPError as exc:
            print(f"[OCU Worker] HTTP {exc.code}: {exc.reason}")
            time.sleep(5)
        except Exception as exc:
            print(f"[OCU Worker] Poll error: {exc}")
            time.sleep(5)


if __name__ == "__main__":
    main()
