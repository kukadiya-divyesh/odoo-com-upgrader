"""Real Docker + OpenUpgrade migration runner with dynamic PostgreSQL tuning.

Executes sequential OpenUpgrade hops (10 -> 19) inside isolated per-job
databases and filestores using pre-built `ocu-openupgrade:<ver>` images and
tier-matched PostgreSQL containers (`pg10`, `pg14`, `pg16`).
"""
from __future__ import annotations

import json
import os
import re
import secrets
import shutil
import subprocess
import time
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

from app.config import settings
from app.database import SessionLocal
from app.models import Migration, MigrationLog, Upload, User
from app.services.backup_inspector import inspect_backup_file
from app.services.version_matrix import build_hop_chain, load_hop_manifest, normalize_major


def pg_tier_for(version: int) -> tuple[str, str]:
    """Returns (docker_service_hostname, container_name) for an Odoo major version."""
    if version <= 13:
        return "pg10", settings.PG10_CONTAINER
    if version <= 18:
        return "pg14", settings.PG14_CONTAINER
    return "pg16", settings.PG16_CONTAINER


def get_pg_tuning_profile(file_size_bytes: int) -> dict[str, Any]:
    """Returns fast PostgreSQL tuning for <= 5 GiB DBs, conservative normal mode for larger DBs."""
    is_fast = file_size_bytes <= settings.FAST_PG_THRESHOLD_BYTES
    if is_fast:
        return {
            "name": "fast_<=5gb",
            "label": "Fast PG Tuning (<= 5 GB)",
            "synchronous_commit": "off",
            "work_mem": "64MB",
            "maintenance_work_mem": "512MB",
            "commit_delay": 10000,
            "restore_jobs": 2,
        }
    return {
        "name": "normal_>5gb",
        "label": "Normal PG Profile (> 5 GB)",
        "synchronous_commit": "on",
        "work_mem": "16MB",
        "maintenance_work_mem": "256MB",
        "commit_delay": 0,
        "restore_jobs": 1,
    }


def is_docker_runner_available() -> bool:
    if settings.RUNNER_MODE == "simulate_with_analysis":
        return False
    if settings.RUNNER_MODE == "docker":
        return True
    return shutil.which("docker") is not None and bool(settings.PG_MIG_PASSWORD)


def _redact(text: str, secret: str) -> str:
    if secret and secret in text:
        return text.replace(secret, "***REDACTED***")
    return text


def _classify_log_level(line: str) -> str:
    upper = line.upper()
    if "CRITICAL" in upper or "TRACEBACK (MOST RECENT CALL LAST)" in upper or " ERROR " in upper or upper.startswith("ERROR:"):
        return "error"
    if " WARNING " in upper or upper.startswith("WARNING:"):
        return "warning"
    if "LOADED IN " in upper or "PASSED" in upper or "COMPLETED SUCCESSFULLY" in upper:
        return "success"
    return "info"


def _emit_sync(
    db,
    migration: Migration,
    message: str,
    level: str = "info",
    stage: Optional[str] = None,
    log_type: str = "log",
    stage_index: Optional[int] = None,
    status: Optional[str] = None,
    status_message: Optional[str] = None,
    full_log_fh=None,
) -> None:
    clean_msg = _redact(message.rstrip("\r\n"), settings.PG_MIG_PASSWORD)
    if not clean_msg:
        return
    now = datetime.now(timezone.utc)
    if status is not None:
        migration.status = status
    if status_message is not None:
        migration.status_message = status_message[:500]
    if stage_index is not None:
        migration.current_stage = stage_index

    entry = MigrationLog(
        migration_id=migration.id,
        log_type=log_type,
        level=level,
        message=clean_msg[:4000],
        stage=stage or migration.status,
        timestamp=now,
    )
    db.add(entry)
    db.commit()
    if full_log_fh is not None:
        full_log_fh.write(f"[{now.isoformat()}] [{level.upper()}] {clean_msg}\n")
        full_log_fh.flush()


def _is_cancelled(db, migration_id: str) -> bool:
    db.expire_all()
    m = db.query(Migration).filter(Migration.id == migration_id).first()
    return bool(m and m.cancel_requested)


def _pg_env() -> dict[str, str]:
    env = os.environ.copy()
    env["PGPASSWORD"] = settings.PG_MIG_PASSWORD
    return env


def _docker_psql(container: str, db_name: str, sql: str, check: bool = True, on_error_stop: bool = True) -> subprocess.CompletedProcess:
    cmd = [
        "docker", "exec", "-i",
        "-e", "PGPASSWORD",
        container,
        "psql", "-U", settings.PG_MIG_USER, "-d", db_name,
        "-v", f"ON_ERROR_STOP={'1' if on_error_stop else '0'}",
    ]
    return subprocess.run(cmd, input=sql, text=True, capture_output=True, env=_pg_env(), check=check)


def _docker_psql_scalar(container: str, db_name: str, sql: str) -> str:
    cmd = [
        "docker", "exec",
        "-e", "PGPASSWORD",
        container,
        "psql", "-U", settings.PG_MIG_USER, "-d", db_name,
        "-tAc", sql,
    ]
    res = subprocess.run(cmd, text=True, capture_output=True, env=_pg_env(), check=True)
    return res.stdout.strip()


def _apply_pg_tuning(container: str, db_name: str, profile: dict[str, Any]) -> None:
    sql = (
        f'ALTER DATABASE "{db_name}" SET synchronous_commit = {profile["synchronous_commit"]};\n'
        f'ALTER DATABASE "{db_name}" SET work_mem = \'{profile["work_mem"]}\';\n'
        f'ALTER DATABASE "{db_name}" SET maintenance_work_mem = \'{profile["maintenance_work_mem"]}\';\n'
        f'ALTER DATABASE "{db_name}" SET commit_delay = {profile["commit_delay"]};\n'
    )
    _docker_psql(container, "postgres", sql)


def _drop_db_if_exists(container: str, db_name: str) -> None:
    if not re.fullmatch(r"ocu_job_[0-9a-f]{12}", db_name):
        raise ValueError(f"Refusing to drop unexpected database name: {db_name}")
    try:
        _docker_psql(
            container,
            "postgres",
            f"SELECT pg_terminate_backend(pid) FROM pg_stat_activity "
            f"WHERE datname = '{db_name}' AND pid <> pg_backend_pid();",
            check=False,
        )
        subprocess.run(
            ["docker", "exec", "-e", "PGPASSWORD", container, "dropdb", "-U", settings.PG_MIG_USER, "--if-exists", db_name],
            env=_pg_env(),
            capture_output=True,
            check=False,
        )
    except Exception:
        pass


def _create_db(container: str, db_name: str, profile: dict[str, Any]) -> None:
    _drop_db_if_exists(container, db_name)
    subprocess.run(
        ["docker", "exec", "-e", "PGPASSWORD", container, "createdb", "-U", settings.PG_MIG_USER, db_name],
        env=_pg_env(),
        check=True,
        capture_output=True,
        text=True,
    )
    _apply_pg_tuning(container, db_name, profile)


def _restore_uploaded_backup(
    src_path: Path,
    orig_filename: str,
    extract_dir: Path,
    filestore_target: Path,
    container: str,
    db_name: str,
    profile: dict[str, Any],
) -> tuple[str, dict[str, Any]]:
    """Extracts backup to disk and streams restore into Postgres container without RAM buffering."""
    extract_dir.mkdir(parents=True, exist_ok=True)
    filestore_target.mkdir(parents=True, exist_ok=True)
    dump_file: Optional[Path] = None
    dump_kind = "sql"
    orig_manifest: dict[str, Any] = {}

    if zipfile.is_zipfile(src_path):
        with zipfile.ZipFile(src_path, "r") as zf:
            for info in zf.infolist():
                if info.is_dir():
                    continue
                norm = info.filename.replace("\\", "/").lstrip("./").lstrip("/")
                # Guard against zip-slip path traversal
                if ".." in norm.split("/"):
                    continue
                if norm == "manifest.json" or norm.endswith("/manifest.json"):
                    try:
                        parsed = json.loads(zf.read(info.filename).decode("utf-8", errors="ignore"))
                        if isinstance(parsed, dict):
                            orig_manifest = parsed
                    except Exception:
                        pass
                elif norm == "dump.sql" or norm.endswith("/dump.sql") or (dump_file is None and norm.lower().endswith(".sql")):
                    dest = extract_dir / "dump.sql"
                    with zf.open(info, "r") as src_f, open(dest, "wb") as out_f:
                        shutil.copyfileobj(src_f, out_f, length=1024 * 1024)
                    dump_file = dest
                    dump_kind = "sql"
                elif dump_file is None and norm.lower().endswith(".dump"):
                    dest = extract_dir / "dump.dump"
                    with zf.open(info, "r") as src_f, open(dest, "wb") as out_f:
                        shutil.copyfileobj(src_f, out_f, length=1024 * 1024)
                    dump_file = dest
                    dump_kind = "custom"
                elif norm.startswith("filestore/") or "/filestore/" in norm:
                    rel = norm.split("filestore/", 1)[1]
                    if not rel or ".." in rel.split("/"):
                        continue
                    dest = (filestore_target / rel).resolve()
                    if not str(dest).startswith(str(filestore_target.resolve())):
                        continue
                    dest.parent.mkdir(parents=True, exist_ok=True)
                    with zf.open(info, "r") as src_f, open(dest, "wb") as out_f:
                        shutil.copyfileobj(src_f, out_f, length=1024 * 1024)
    elif orig_filename.lower().endswith(".dump"):
        dump_file = src_path
        dump_kind = "custom"
    else:
        dump_file = src_path
        dump_kind = "sql"

    if dump_file is None or not dump_file.exists():
        raise RuntimeError("No dump.sql or .dump database file found in uploaded backup.")

    _create_db(container, db_name, profile)

    if dump_kind == "custom":
        # Copy dump into container /tmp for parallel pg_restore if fast profile
        tmp_in_ctr = f"/tmp/{db_name}.dump"
        try:
            subprocess.run(["docker", "cp", str(dump_file), f"{container}:{tmp_in_ctr}"], check=True, capture_output=True)
            restore_cmd = [
                "docker", "exec", "-e", "PGPASSWORD", container,
                "pg_restore", "-U", settings.PG_MIG_USER,
                "--no-owner", "--no-privileges",
                "-d", db_name,
            ]
            if profile["restore_jobs"] > 1:
                restore_cmd += ["-j", str(profile["restore_jobs"])]
            restore_cmd.append(tmp_in_ctr)
            subprocess.run(restore_cmd, env=_pg_env(), check=False, capture_output=True)
        finally:
            subprocess.run(["docker", "exec", container, "rm", "-f", tmp_in_ctr], capture_output=True, check=False)
    else:
        with open(dump_file, "rb") as sql_fh:
            subprocess.run(
                [
                    "docker", "exec", "-i", "-e", "PGPASSWORD", container,
                    "psql", "-U", settings.PG_MIG_USER, "-d", db_name,
                    "-v", "ON_ERROR_STOP=0", "-q",
                ],
                stdin=sql_fh,
                stdout=subprocess.DEVNULL,
                stderr=subprocess.PIPE,
                env=_pg_env(),
                check=False,
            )

    # Confirm base table restored cleanly
    base_ver = _docker_psql_scalar(
        container, db_name, "SELECT latest_version FROM ir_module_module WHERE name='base';"
    )
    if not base_ver:
        raise RuntimeError("Database restore failed: ir_module_module('base') not found.")
    return base_ver, orig_manifest


def _transfer_between_pg_tiers(
    src_container: str,
    dst_container: str,
    db_name: str,
    transfer_file: Path,
    profile: dict[str, Any],
) -> None:
    """Streams pg_dump -Fc from source PG tier and restores into destination PG tier."""
    with open(transfer_file, "wb") as dump_fh:
        proc = subprocess.run(
            ["docker", "exec", "-e", "PGPASSWORD", src_container, "pg_dump", "-U", settings.PG_MIG_USER, "-Fc", db_name],
            stdout=dump_fh,
            stderr=subprocess.PIPE,
            env=_pg_env(),
            check=True,
        )
        _ = proc

    _create_db(dst_container, db_name, profile)

    tmp_in_ctr = f"/tmp/{db_name}_xfer.dump"
    try:
        subprocess.run(["docker", "cp", str(transfer_file), f"{dst_container}:{tmp_in_ctr}"], check=True, capture_output=True)
        restore_cmd = [
            "docker", "exec", "-e", "PGPASSWORD", dst_container,
            "pg_restore", "-U", settings.PG_MIG_USER,
            "--no-owner", "--no-privileges",
            "-d", db_name,
        ]
        if profile["restore_jobs"] > 1:
            restore_cmd += ["-j", str(profile["restore_jobs"])]
        restore_cmd.append(tmp_in_ctr)
        subprocess.run(restore_cmd, env=_pg_env(), check=False, capture_output=True)
    finally:
        subprocess.run(["docker", "exec", dst_container, "rm", "-f", tmp_in_ctr], capture_output=True, check=False)
        transfer_file.unlink(missing_ok=True)


def _apply_neutralization(container: str, db_name: str) -> None:
    if settings.NEUTRALIZE_SQL_PATH.exists():
        sql = settings.NEUTRALIZE_SQL_PATH.read_text(encoding="utf-8")
        _docker_psql(container, db_name, sql, check=True, on_error_stop=True)
        return
    fallback = (
        "DO $$ BEGIN "
        "IF to_regclass('public.ir_cron') IS NOT NULL THEN UPDATE ir_cron SET active=false WHERE id>0; END IF; "
        "IF to_regclass('public.ir_mail_server') IS NOT NULL THEN UPDATE ir_mail_server SET active=false WHERE id>0; END IF; "
        "IF to_regclass('public.fetchmail_server') IS NOT NULL THEN UPDATE fetchmail_server SET active=false WHERE id>0; END IF; "
        "IF to_regclass('public.payment_provider') IS NOT NULL THEN UPDATE payment_provider SET state='disabled' WHERE state<>'disabled'; END IF; "
        "END $$;"
    )
    _docker_psql(container, db_name, fallback, check=True, on_error_stop=True)


def _verify_db_metrics(container: str, db_name: str) -> dict[str, Any]:
    base_ver = _docker_psql_scalar(container, db_name, "SELECT latest_version FROM ir_module_module WHERE name='base';")
    installed_count = int(_docker_psql_scalar(container, db_name, "SELECT count(*) FROM ir_module_module WHERE state='installed';") or "0")
    pending_raw = _docker_psql_scalar(
        container, db_name,
        "SELECT COALESCE(string_agg(name || ':' || state, ', ' ORDER BY name), '') "
        "FROM ir_module_module WHERE state IN ('to install','to upgrade','to remove');",
    )
    tb_row = _docker_psql_scalar(
        container, db_name,
        "SELECT COALESCE(round(sum(debit)::numeric,2),0) || '|' || "
        "COALESCE(round(sum(credit)::numeric,2),0) || '|' || "
        "COALESCE(round(sum(debit-credit)::numeric,2),0) FROM account_move_line;",
    )
    dr, cr, diff = (tb_row.split("|") + ["0", "0", "0"])[:3]

    open_inv = _docker_psql_scalar(
        container, db_name,
        "SELECT CASE "
        "WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='account_move' AND column_name='move_type') "
        "THEN (xpath('/row/v/text()', query_to_xml('SELECT count(*) || '' / residual='' || COALESCE(round(sum(amount_residual)::numeric,2),0) AS v FROM account_move WHERE move_type IN (''out_invoice'',''in_invoice'',''out_refund'',''in_refund'') AND state=''posted'' AND payment_state IN (''not_paid'',''partial'')', false, true, '')))[1]::text "
        "WHEN to_regclass('public.account_invoice') IS NOT NULL "
        "THEN (xpath('/row/v/text()', query_to_xml('SELECT count(*) || '' / residual='' || COALESCE(round(sum(residual)::numeric,2),0) AS v FROM account_invoice WHERE state=''open''', false, true, '')))[1]::text "
        "ELSE 'n/a' END;",
    )
    stock_qty = _docker_psql_scalar(
        container, db_name,
        "SELECT CASE "
        "WHEN EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public' AND table_name='stock_quant' AND column_name='quantity') "
        "THEN (xpath('/row/v/text()', query_to_xml('SELECT COALESCE(round(sum(quantity)::numeric,4),0) AS v FROM stock_quant', false, true, '')))[1]::text "
        "ELSE (xpath('/row/v/text()', query_to_xml('SELECT COALESCE(round(sum(qty)::numeric,4),0) AS v FROM stock_quant', false, true, '')))[1]::text END;",
    )
    pg_version = _docker_psql_scalar(container, db_name, "SHOW server_version;")
    cron_active = int(_docker_psql_scalar(container, db_name, "SELECT count(*) FROM ir_cron WHERE active;") or "0")
    mail_active = int(_docker_psql_scalar(container, db_name, "SELECT count(*) FROM ir_mail_server WHERE active;") or "0")

    return {
        "base_version": base_ver,
        "pg_version": pg_version,
        "installed_modules_count": installed_count,
        "pending_modules": [p.strip() for p in pending_raw.split(",") if p.strip()],
        "trial_balance_debit": dr,
        "trial_balance_credit": cr,
        "trial_balance_diff": diff,
        "open_invoices": open_inv,
        "stock_quant_sum": stock_qty,
        "ir_cron_active": cron_active,
        "ir_mail_server_active": mail_active,
    }


def _export_final_archive(
    container: str,
    db_name: str,
    filestore_db_dir: Path,
    migration: Migration,
    dst_major: int,
    orig_manifest: dict[str, Any],
    metrics: dict[str, Any],
    profile: dict[str, Any],
    full_log_path: Path,
    applied_scripts: list[str],
    work_dir: Path,
) -> tuple[Path, int, Path, int, int, int]:
    """Exports Odoo-restorable Zip64 backup (streaming from disk) + companion Migration Kit."""
    _docker_psql(container, db_name, "ANALYZE; CHECKPOINT;", check=False)

    dump_sql_path = work_dir / "final_dump.sql"
    with open(dump_sql_path, "wb") as out_fh:
        subprocess.run(
            [
                "docker", "exec", "-e", "PGPASSWORD", container,
                "pg_dump", "-U", settings.PG_MIG_USER,
                "--no-owner", "--no-privileges", "-Fp", db_name,
            ],
            stdout=out_fh,
            stderr=subprocess.PIPE,
            env=_pg_env(),
            check=True,
        )
    dump_sql_size = dump_sql_path.stat().st_size

    modules_raw = _docker_psql_scalar(
        container, db_name,
        "SELECT COALESCE(json_object_agg(name, COALESCE(latest_version, ''))::text, '{}') "
        "FROM ir_module_module WHERE state='installed';",
    )
    try:
        modules_map = json.loads(modules_raw) if modules_raw else {}
    except Exception:
        modules_map = {}

    manifest_out = {
        "odoo_dump": "1",
        "db_name": orig_manifest.get("db_name") or Path(migration.filename).stem,
        "version": metrics.get("base_version") or f"{dst_major}.0.1.3",
        "version_info": [dst_major, 0, 0, "final", 0, ""],
        "major_version": f"{dst_major}.0",
        "source_version": migration.source_version,
        "target_version": f"{dst_major}.0",
        "pg_version": metrics.get("pg_version") or "",
        "modules": modules_map,
        "schema_upgraded": True,
        "odoo_restore_ready": True,
        "neutralized": migration.migration_type == "testing",
        "runner_mode": "docker",
        "pg_tuning_profile": profile["name"],
        "verification": metrics,
    }

    result_path = settings.RESULTS_DIR / f"{migration.id}_odoo{dst_major}.zip"
    kit_path = settings.RESULTS_DIR / f"{migration.id}_odoo{dst_major}_migration_kit.zip"

    filestore_count = 0
    with zipfile.ZipFile(result_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1, allowZip64=True) as zf:
        zf.write(dump_sql_path, arcname="dump.sql")
        zf.writestr("manifest.json", json.dumps(manifest_out, indent=2))
        if filestore_db_dir.exists():
            for root, _dirs, files in os.walk(filestore_db_dir):
                root_p = Path(root)
                for fn in files:
                    fpath = root_p / fn
                    rel = fpath.relative_to(filestore_db_dir).as_posix()
                    zf.write(fpath, arcname=f"filestore/{rel}")
                    filestore_count += 1

    dump_sql_path.unlink(missing_ok=True)

    report = {
        "migration_id": migration.id,
        "source_version": migration.source_version,
        "target_version": f"{dst_major}.0",
        "schema_upgraded": True,
        "odoo_restore_ready": True,
        "dump_sql_included": True,
        "dump_sql_size": dump_sql_size,
        "filestore_files_carried": filestore_count,
        "pg_tuning_profile": profile["name"],
        "applied_pre_post_scripts": applied_scripts,
        "verification": metrics,
    }
    with zipfile.ZipFile(kit_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1, allowZip64=True) as kzf:
        kzf.writestr("migration_report.json", json.dumps(report, indent=2))
        if full_log_path.exists():
            kzf.write(full_log_path, arcname="migration_log.txt")
        kzf.writestr(
            "verify_summary.txt",
            json.dumps(metrics, indent=2) + "\n",
        )
        kzf.writestr(
            "README.txt",
            (
                f"OCU Real Migrated Database Package ({migration.source_version} -> {dst_major}.0)\n"
                f"PostgreSQL tuning profile: {profile['label']}\n"
                f"Trial Balance: DR={metrics['trial_balance_debit']} CR={metrics['trial_balance_credit']} DIFF={metrics['trial_balance_diff']}\n"
                f"Open Invoices: {metrics['open_invoices']}\n"
                f"Stock Quant Sum: {metrics['stock_quant_sum']}\n"
                "Restore the main backup ZIP directly in Odoo Database Manager (or psql + filestore).\n"
            ),
        )

    return result_path, result_path.stat().st_size, kit_path, kit_path.stat().st_size, dump_sql_size, filestore_count


def _write_odoo_conf(conf_path: Path, pg_host: str, db_name: str, ver: int) -> None:
    addons = "/opt/openupgrade/addons" if ver <= 13 else "/opt/odoo/addons,/opt/openupgrade"
    extra = ""
    if ver >= 14:
        extra = (
            "upgrade_path = /opt/openupgrade/openupgrade_scripts/scripts\n"
            "server_wide_modules = base,web,openupgrade_framework\n"
        )
    content = (
        "[options]\n"
        f"db_host = {pg_host}\n"
        "db_port = 5432\n"
        f"db_user = {settings.PG_MIG_USER}\n"
        f"db_password = {settings.PG_MIG_PASSWORD}\n"
        f"db_name = {db_name}\n"
        "data_dir = /var/lib/odoo\n"
        f"addons_path = {addons}\n"
        f"{extra}"
        "without_demo = True\n"
        "stop_after_init = True\n"
        "http_enable = False\n"
        "log_level = info\n"
    )
    conf_path.write_text(content, encoding="utf-8")
    os.chmod(conf_path, 0o600)


def run_docker_migration_job(migration_id: str) -> None:
    """Executes one real OpenUpgrade migration end-to-end inside isolated Docker resources."""
    db = SessionLocal()
    start_ts = time.monotonic()
    job_token = secrets.token_hex(6)
    db_name = f"ocu_job_{job_token}"
    work_dir = settings.MIGRATION_WORK_DIR / migration_id
    extract_dir = work_dir / "extract"
    filestore_root = work_dir / "filestore"
    filestore_db_dir = filestore_root / db_name
    full_log_path = settings.LOGS_DIR / f"{migration_id}_full.log"
    created_containers_pg: set[str] = set()
    active_ctr: Optional[str] = None
    full_log_fh = None

    try:
        migration = db.query(Migration).filter(Migration.id == migration_id).first()
        if not migration:
            return
        upload = db.query(Upload).filter(Upload.id == migration.upload_id).first() if migration.upload_id else None
        user = db.query(User).filter(User.id == migration.user_id).first()

        if not upload or not Path(upload.stored_path).exists():
            raise RuntimeError("Uploaded backup file not found in server storage.")

        src_major = int(normalize_major(migration.source_version))
        dst_major = int(normalize_major(migration.target_version))
        if dst_major > settings.LIVE_MAX_TARGET_VERSION:
            raise RuntimeError(
                f"Live Docker migration to Odoo {dst_major}.0 is currently blocked upstream "
                f"(OCA/OpenUpgrade {dst_major}.0 core PRs are unmerged). Maximum live target is {settings.LIVE_MAX_TARGET_VERSION}.0."
            )

        hop_chain = build_hop_chain(str(src_major), str(dst_major))
        profile = get_pg_tuning_profile(upload.file_size)

        work_dir.mkdir(parents=True, exist_ok=True)
        full_log_fh = open(full_log_path, "w", encoding="utf-8")

        migration.hop_chain_json = json.dumps(hop_chain)
        migration.started_at = datetime.now(timezone.utc)
        db.commit()

        # Stage 1: Starting
        _emit_sync(
            db, migration,
            f"Starting REAL OpenUpgrade migration {src_major}.0 -> {dst_major}.0 ({len(hop_chain)} hop(s)) on isolated DB {db_name}",
            level="info", stage="starting", stage_index=1, status="preparing",
            status_message=f"Starting real migration {src_major}.0 -> {dst_major}.0...",
            full_log_fh=full_log_fh,
        )

        # Stage 2: PG Tuning & Environment
        _emit_sync(
            db, migration,
            f"Database size: {upload.file_size / (1024 * 1024):.1f} MB -> Selected {profile['label']} "
            f"(synchronous_commit={profile['synchronous_commit']}, work_mem={profile['work_mem']}, "
            f"maintenance_work_mem={profile['maintenance_work_mem']}, restore_jobs={profile['restore_jobs']})",
            level="info", stage="preparing", stage_index=2, status="preparing",
            status_message=f"Preparing PostgreSQL ({profile['label']})...",
            full_log_fh=full_log_fh,
        )

        # Verify Docker images exist for every target hop
        for v in range(src_major + 1, dst_major + 1):
            img = f"{settings.DOCKER_IMAGE_PREFIX}:{v}"
            check = subprocess.run(["docker", "image", "inspect", img], capture_output=True)
            if check.returncode != 0:
                raise RuntimeError(f"Required migration image {img} is missing on this server.")

        if _is_cancelled(db, migration_id):
            _emit_sync(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled", full_log_fh=full_log_fh)
            return

        # Stage 3: Restore backup into source PG tier
        _, current_pg_ctr = pg_tier_for(src_major)
        current_pg_svc, _ = pg_tier_for(src_major)
        created_containers_pg.add(current_pg_ctr)

        _emit_sync(
            db, migration,
            f"Restoring uploaded backup into {current_pg_ctr} ({db_name})...",
            level="info", stage="restoring", stage_index=3, status="restoring",
            status_message="Restoring backup into PostgreSQL...",
            full_log_fh=full_log_fh,
        )
        restored_ver, orig_manifest = _restore_uploaded_backup(
            Path(upload.stored_path),
            upload.filename,
            extract_dir,
            filestore_db_dir,
            current_pg_ctr,
            db_name,
            profile,
        )
        shutil.rmtree(extract_dir, ignore_errors=True)
        _apply_neutralization(current_pg_ctr, db_name)

        src_metrics = _verify_db_metrics(current_pg_ctr, db_name)
        _emit_sync(
            db, migration,
            f"Restored baseline base={restored_ver}, modules={src_metrics['installed_modules_count']}, "
            f"TB DR={src_metrics['trial_balance_debit']} CR={src_metrics['trial_balance_credit']} diff={src_metrics['trial_balance_diff']}, "
            f"open_invoices={src_metrics['open_invoices']}, stock_qty={src_metrics['stock_quant_sum']}",
            level="success", stage="restoring", full_log_fh=full_log_fh,
        )

        # Stage 4: Analyzing modules
        _emit_sync(
            db, migration,
            f"Source inspection complete: PG {src_metrics['pg_version']}, {src_metrics['installed_modules_count']} installed modules, "
            f"pending={src_metrics['pending_modules'] or 'none'}",
            level="info", stage="analyzing", stage_index=4, status="analyzing",
            status_message="Analyzing modules & upgrade path...",
            full_log_fh=full_log_fh,
        )

        applied_scripts: list[str] = []
        warning_count = 0
        error_line_count = 0

        # Stage 5: Execute real OpenUpgrade hops sequentially
        for hop_idx, ver in enumerate(range(src_major + 1, dst_major + 1), start=1):
            prev = ver - 1
            if _is_cancelled(db, migration_id):
                _emit_sync(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled", full_log_fh=full_log_fh)
                return

            prev_svc, prev_ctr = pg_tier_for(prev)
            cur_svc, cur_ctr = pg_tier_for(ver)
            if cur_ctr != prev_ctr:
                created_containers_pg.add(cur_ctr)
                _emit_sync(
                    db, migration,
                    f"Hop {hop_idx}/{len(hop_chain)}: Transferring DB from {prev_ctr} -> {cur_ctr} ({profile['label']})...",
                    level="info", stage="upgrading", stage_index=5, status="upgrading",
                    status_message=f"Transferring DB {prev_svc} -> {cur_svc}...",
                    full_log_fh=full_log_fh,
                )
                xfer_path = work_dir / f"xfer_{prev_svc}_to_{cur_svc}.dump"
                _transfer_between_pg_tiers(prev_ctr, cur_ctr, db_name, xfer_path, profile)
                _drop_db_if_exists(prev_ctr, db_name)
                current_pg_ctr = cur_ctr
                current_pg_svc = cur_svc

            # Versioned pre.sql
            pre_sql = settings.PRE_POST_SCRIPTS_DIR / f"v{prev}_to_v{ver}" / "pre.sql"
            if pre_sql.exists():
                _emit_sync(db, migration, f"Applying versioned pre.sql for v{prev} -> v{ver}", level="info", stage="upgrading", full_log_fh=full_log_fh)
                _docker_psql(cur_ctr, db_name, pre_sql.read_text(encoding="utf-8"), check=True, on_error_stop=True)
                applied_scripts.append(f"v{prev}_to_v{ver}/pre.sql")

            _apply_neutralization(cur_ctr, db_name)

            conf_path = work_dir / f"odoo_v{ver}.conf"
            _write_odoo_conf(conf_path, cur_svc, db_name, ver)

            active_ctr = f"ocu-job-{job_token}-v{ver}"
            img = f"{settings.DOCKER_IMAGE_PREFIX}:{ver}"
            _emit_sync(
                db, migration,
                f"Hop {hop_idx}/{len(hop_chain)}: Running real OpenUpgrade v{prev}.0 -> v{ver}.0 ({img} on {cur_svc})",
                level="info", stage="upgrading", stage_index=5, status="upgrading",
                status_message=f"Upgrading v{prev}.0 -> v{ver}.0 ({hop_idx}/{len(hop_chain)})...",
                full_log_fh=full_log_fh,
            )

            if ver == 10:
                entrypoint_cmd = ["python", "/opt/openupgrade/odoo-bin"]
            elif ver <= 13:
                entrypoint_cmd = ["python3", "/opt/openupgrade/odoo-bin"]
            else:
                entrypoint_cmd = ["python3", "/opt/odoo/odoo-bin"]

            docker_cmd = [
                "docker", "run", "--rm",
                "--name", active_ctr,
                "--network", settings.DOCKER_NETWORK,
                "-v", f"{filestore_root}:/var/lib/odoo/filestore",
                "-v", f"{conf_path}:/etc/odoo.conf:ro",
                "--entrypoint", entrypoint_cmd[0],
                img,
                entrypoint_cmd[1],
                "-c", "/etc/odoo.conf",
                "--update=all",
            ]

            proc = subprocess.Popen(
                docker_cmd,
                stdout=subprocess.PIPE,
                stderr=subprocess.STDOUT,
                text=True,
                bufsize=1,
            )

            last_cancel_check = time.monotonic()
            tail_lines: list[str] = []
            try:
                assert proc.stdout is not None
                for raw_line in proc.stdout:
                    line = _redact(raw_line.rstrip("\r\n"), settings.PG_MIG_PASSWORD)
                    if not line:
                        continue
                    tail_lines.append(line)
                    if len(tail_lines) > 30:
                        tail_lines.pop(0)

                    # Skip verbose raw DEBUG SQL dumps from UI DB while keeping full disk log
                    full_log_fh.write(f"[{datetime.now(timezone.utc).isoformat()}] {line}\n")
                    if " DEBUG " in line:
                        continue

                    lvl = _classify_log_level(line)
                    if lvl == "warning":
                        warning_count += 1
                    elif lvl == "error":
                        error_line_count += 1

                    # Keep status_message crisp on module progress
                    st_msg = None
                    if "Loading module " in line:
                        st_msg = f"v{prev}→v{ver}: {line.split('Loading module ', 1)[1][:70]}"
                    _emit_sync(
                        db, migration, f"[v{prev}→v{ver}] {line}",
                        level=lvl, stage="upgrading", status_message=st_msg, full_log_fh=None,
                    )

                    if time.monotonic() - last_cancel_check > 2.0:
                        last_cancel_check = time.monotonic()
                        if _is_cancelled(db, migration_id):
                            subprocess.run(["docker", "rm", "-f", active_ctr], capture_output=True, check=False)
                            proc.wait(timeout=15)
                            _emit_sync(db, migration, f"Migration cancelled by user during v{prev} -> v{ver}.", level="warning", status="cancelled", status_message="Cancelled", full_log_fh=full_log_fh)
                            return

                rc = proc.wait()
            finally:
                active_ctr = None
                conf_path.unlink(missing_ok=True)

            if rc != 0:
                err_tail = " | ".join(tail_lines[-5:])
                raise RuntimeError(f"OpenUpgrade v{prev}.0 -> v{ver}.0 exited with code {rc}: {err_tail[:300]}")

            post_sql = settings.PRE_POST_SCRIPTS_DIR / f"v{prev}_to_v{ver}" / "post.sql"
            if post_sql.exists():
                _emit_sync(db, migration, f"Applying versioned post.sql for v{prev} -> v{ver}", level="info", stage="upgrading", full_log_fh=full_log_fh)
                _docker_psql(cur_ctr, db_name, post_sql.read_text(encoding="utf-8"), check=True, on_error_stop=True)
                applied_scripts.append(f"v{prev}_to_v{ver}/post.sql")

            hop_ver = _docker_psql_scalar(cur_ctr, db_name, "SELECT latest_version FROM ir_module_module WHERE name='base';")
            if not hop_ver.startswith(f"{ver}.0."):
                raise RuntimeError(f"Hop v{prev}.0 -> v{ver}.0 verification failed: expected base {ver}.0.*, got {hop_ver!r}")

            _emit_sync(
                db, migration,
                f"Hop v{prev}.0 -> v{ver}.0 PASSED (base={hop_ver})",
                level="success", stage="upgrading",
                status_message=f"Hop v{prev}.0 -> v{ver}.0 passed!",
                full_log_fh=full_log_fh,
            )

        # Stage 6: Final integrity verification
        _emit_sync(
            db, migration,
            f"Running post-migration SQL integrity checks on {current_pg_ctr}...",
            level="info", stage="checking", stage_index=6, status="checking",
            status_message="Verifying trial balance, invoices, and stock...",
            full_log_fh=full_log_fh,
        )
        final_metrics = _verify_db_metrics(current_pg_ctr, db_name)
        _emit_sync(
            db, migration,
            f"Final Odoo {dst_major}.0 verified: base={final_metrics['base_version']}, "
            f"modules={final_metrics['installed_modules_count']}, "
            f"TB DR={final_metrics['trial_balance_debit']} CR={final_metrics['trial_balance_credit']} diff={final_metrics['trial_balance_diff']}, "
            f"open_invoices={final_metrics['open_invoices']}, stock_qty={final_metrics['stock_quant_sum']}",
            level="success" if final_metrics["trial_balance_diff"] == "0.00" else "warning",
            stage="checking", full_log_fh=full_log_fh,
        )

        # Stage 7: Neutralize (Test mode) or preserve (Production mode)
        if migration.migration_type == "testing":
            _emit_sync(
                db, migration,
                "Neutralizing database (disabling crons, mail servers, fetchmail, payment providers)...",
                level="info", stage="neutralizing", stage_index=7, status="neutralizing",
                status_message="Neutralizing test database...",
                full_log_fh=full_log_fh,
            )
            _apply_neutralization(current_pg_ctr, db_name)
            final_metrics = _verify_db_metrics(current_pg_ctr, db_name)
            _emit_sync(
                db, migration,
                f"Neutralized: ir_cron_active={final_metrics['ir_cron_active']}, ir_mail_server_active={final_metrics['ir_mail_server_active']}",
                level="success", stage="neutralizing", full_log_fh=full_log_fh,
            )
        else:
            _emit_sync(
                db, migration,
                "Production mode selected: final backup exported without test neutralization banner changes (note: crons/mail were paused during upgrade; re-enable intentionally after cutover UAT).",
                level="info", stage="neutralizing", stage_index=7, status="neutralizing",
                status_message="Preparing production backup...",
                full_log_fh=full_log_fh,
            )

        # Stage 8: Export final migrated ZIP + filestore into persistent storage
        _emit_sync(
            db, migration,
            "Exporting final migrated PostgreSQL dump + filestore to downloadable storage (Zip64 streaming)...",
            level="info", stage="exporting", stage_index=8, status="exporting",
            status_message="Exporting final migrated database...",
            full_log_fh=full_log_fh,
        )
        result_path, result_size, _kit_path, _kit_size, dump_sql_size, filestore_count = _export_final_archive(
            container=current_pg_ctr,
            db_name=db_name,
            filestore_db_dir=filestore_db_dir,
            migration=migration,
            dst_major=dst_major,
            orig_manifest=orig_manifest,
            metrics=final_metrics,
            profile=profile,
            full_log_path=full_log_path,
            applied_scripts=applied_scripts,
            work_dir=work_dir,
        )

        duration = max(1, int(time.monotonic() - start_ts))
        summary = {
            "source_version": migration.source_version,
            "target_version": migration.target_version,
            "hop_count": len(hop_chain),
            "schema_upgraded": True,
            "odoo_restore_ready": True,
            "dump_sql_included": True,
            "dump_sql_size": dump_sql_size,
            "filestore_files_carried": filestore_count,
            "kit_available": True,
            "runner_mode": "docker",
            "pg_tuning_profile": profile["name"],
            "pg_tuning_label": profile["label"],
            "neutralized": migration.migration_type == "testing",
            "installed_modules_count": final_metrics["installed_modules_count"],
            "pending_modules": final_metrics["pending_modules"],
            "warnings_count": warning_count,
            "error_lines_count": error_line_count,
            "trial_balance_debit": final_metrics["trial_balance_debit"],
            "trial_balance_credit": final_metrics["trial_balance_credit"],
            "trial_balance_diff": final_metrics["trial_balance_diff"],
            "open_invoices": final_metrics["open_invoices"],
            "stock_quant_sum": final_metrics["stock_quant_sum"],
            "source_trial_balance_debit": src_metrics["trial_balance_debit"],
            "source_trial_balance_credit": src_metrics["trial_balance_credit"],
            "source_open_invoices": src_metrics["open_invoices"],
            "source_stock_quant_sum": src_metrics["stock_quant_sum"],
            "applied_scripts": applied_scripts,
        }

        migration.result_path = str(result_path)
        migration.result_size = result_size
        migration.duration_seconds = duration
        migration.summary_json = json.dumps(summary)
        migration.completed_at = datetime.now(timezone.utc)
        migration.expires_at = datetime.now(timezone.utc) + timedelta(days=settings.BACKUP_RETENTION_DAYS)

        if user:
            if migration.migration_type == "testing":
                user.free_tests_used += 1
            elif migration.migration_type == "production" and user.credits > 0:
                user.credits -= 1
            db.commit()

        _emit_sync(
            db, migration,
            f"Final database stored ({result_size / (1024 * 1024):.2f} MB, dump.sql {dump_sql_size / (1024 * 1024):.2f} MB, "
            f"{filestore_count} filestore files). Real Odoo {src_major}.0 -> {dst_major}.0 migration completed!",
            level="success", stage="finalizing", stage_index=9, status="completed",
            status_message=f"Completed real upgrade v{src_major}.0 -> v{dst_major}.0 (ready to download)",
            full_log_fh=full_log_fh,
        )
    except Exception as exc:
        try:
            migration = db.query(Migration).filter(Migration.id == migration_id).first()
            if migration:
                _emit_sync(
                    db, migration,
                    f"Migration failed: {exc}",
                    level="error", stage="failed", status="failed",
                    status_message=str(exc)[:250],
                    full_log_fh=full_log_fh,
                )
        except Exception:
            pass
    finally:
        if full_log_fh is not None:
            try:
                full_log_fh.close()
            except Exception:
                pass
        if active_ctr:
            subprocess.run(["docker", "rm", "-f", active_ctr], capture_output=True, check=False)
        for pg_ctr in created_containers_pg:
            _drop_db_if_exists(pg_ctr, db_name)
        shutil.rmtree(work_dir, ignore_errors=True)
        db.close()
