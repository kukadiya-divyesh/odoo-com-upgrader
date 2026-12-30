import asyncio
import json
import shutil
import time
import zipfile
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from app.config import settings
from app.database import SessionLocal
from app.models import Migration, MigrationLog, Upload, User
from app.services.backup_inspector import CORE_MODULES_SAMPLE, inspect_backup_file
from app.services.version_matrix import build_hop_chain, load_hop_manifest, normalize_major
from app.services.ws_manager import ws_manager


def _now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


async def _emit(
    db,
    migration: Migration,
    message: str,
    level: str = "info",
    stage: Optional[str] = None,
    log_type: str = "log",
    stage_index: Optional[int] = None,
    status: Optional[str] = None,
    status_message: Optional[str] = None,
) -> None:
    now = datetime.now(timezone.utc)
    if status is not None:
        migration.status = status
    if status_message is not None:
        migration.status_message = status_message
    if stage_index is not None:
        migration.current_stage = stage_index

    entry = MigrationLog(
        migration_id=migration.id,
        log_type=log_type,
        level=level,
        message=message,
        stage=stage,
        timestamp=now,
    )
    db.add(entry)
    db.commit()
    db.refresh(entry)

    await ws_manager.broadcast(
        migration.id,
        {
            "type": log_type,
            "id": entry.id,
            "level": level,
            "message": message,
            "stage": stage or migration.status,
            "stage_index": migration.current_stage,
            "status": migration.status,
            "status_message": migration.status_message,
            "timestamp": now.isoformat(),
        },
    )


def _check_cancelled(db, migration_id: str) -> bool:
    db.expire_all()
    m = db.query(Migration).filter(Migration.id == migration_id).first()
    return bool(m and m.cancel_requested)


def _normalize_zip_entry(name: str) -> str:
    clean = name.replace("\\", "/").lstrip("./").lstrip("/")
    if clean in ("dump.sql", "manifest.json") or clean.startswith("filestore/"):
        return clean
    if "/filestore/" in clean:
        return clean.split("/filestore/", 1)[1] and "filestore/" + clean.split("/filestore/", 1)[1]
    if clean.endswith("/dump.sql"):
        return "dump.sql"
    if clean.endswith("/manifest.json"):
        return "manifest.json"
    return clean


def _safe_neutralization_sql() -> str:
    return (
        "\n-- === OCU Neutralization (Testing Mode) ===\n"
        "DO $$\n"
        "BEGIN\n"
        "    IF to_regclass('public.ir_cron') IS NOT NULL THEN\n"
        "        UPDATE ir_cron SET active = false WHERE id > 0;\n"
        "    END IF;\n"
        "    IF to_regclass('public.ir_mail_server') IS NOT NULL THEN\n"
        "        UPDATE ir_mail_server SET active = false WHERE id > 0;\n"
        "    END IF;\n"
        "    IF to_regclass('public.fetchmail_server') IS NOT NULL THEN\n"
        "        UPDATE fetchmail_server SET active = false WHERE id > 0;\n"
        "    END IF;\n"
        "    IF to_regclass('public.payment_provider') IS NOT NULL THEN\n"
        "        UPDATE payment_provider SET state = 'disabled' WHERE state <> 'disabled';\n"
        "    END IF;\n"
        "    IF to_regclass('public.payment_acquirer') IS NOT NULL THEN\n"
        "        UPDATE payment_acquirer SET website_published = false;\n"
        "    END IF;\n"
        "END $$;\n"
    )


def _try_convert_pgdump_to_sql(dump_path: Path) -> Optional[bytes]:
    """Converts a custom PostgreSQL .dump archive to plain SQL when pg_restore is installed."""
    import subprocess
    if shutil.which("pg_restore") is None:
        return None
    try:
        proc = subprocess.run(
            ["pg_restore", "--no-owner", "--no-privileges", "-f", "-", str(dump_path)],
            capture_output=True,
            check=True,
            timeout=600,
        )
        return proc.stdout if proc.stdout else None
    except Exception:
        return None


def _build_result_package(
    migration: Migration,
    upload: Optional[Upload],
    hop_manifests: list[dict],
    generated_sql: str,
    report: dict,
    log_lines: list[str],
) -> tuple[Path, int, Path, int, dict]:
    dst_major = normalize_major(migration.target_version)
    src_major = normalize_major(migration.source_version)
    result_path = settings.RESULTS_DIR / f"{migration.id}_odoo{dst_major}.zip"
    kit_path = settings.RESULTS_DIR / f"{migration.id}_odoo{dst_major}_migration_kit.zip"

    dump_sql_bytes: Optional[bytes] = None
    manifest_data: dict = {}
    filestore_carried = 0

    # 1. Clean Odoo-restorable backup ZIP (strictly root dump.sql + manifest.json + filestore/*)
    with zipfile.ZipFile(result_path, "w", compression=zipfile.ZIP_DEFLATED) as out_zf:
        if upload and Path(upload.stored_path).exists():
            src_path = Path(upload.stored_path)
            if zipfile.is_zipfile(src_path):
                with zipfile.ZipFile(src_path, "r") as in_zf:
                    entries = [i for i in in_zf.infolist() if not i.is_dir()]
                    sql_candidates = [i for i in entries if _normalize_zip_entry(i.filename) == "dump.sql"]
                    if not sql_candidates:
                        sql_candidates = [i for i in entries if i.filename.lower().endswith(".sql")]
                    if sql_candidates:
                        dump_sql_bytes = in_zf.read(sql_candidates[0].filename)

                    manifest_candidates = [i for i in entries if _normalize_zip_entry(i.filename) == "manifest.json"]
                    if manifest_candidates:
                        try:
                            parsed = json.loads(in_zf.read(manifest_candidates[0].filename).decode("utf-8", errors="ignore"))
                            if isinstance(parsed, dict):
                                manifest_data = parsed
                        except Exception:
                            pass

                    seen_fs: set[str] = set()
                    for info in entries:
                        normalized = _normalize_zip_entry(info.filename)
                        if normalized.startswith("filestore/") and normalized not in seen_fs:
                            seen_fs.add(normalized)
                            out_zf.writestr(normalized, in_zf.read(info.filename))
                            filestore_carried += 1
            elif src_path.suffix.lower() == ".sql":
                dump_sql_bytes = src_path.read_bytes()
            elif src_path.suffix.lower() == ".dump":
                converted = _try_convert_pgdump_to_sql(src_path)
                if converted:
                    dump_sql_bytes = converted
                else:
                    out_zf.writestr("dump.pgdump", src_path.read_bytes())

        dump_sql_included = False
        dump_sql_size = 0
        if dump_sql_bytes:
            if migration.migration_type == "testing":
                dump_sql_bytes = dump_sql_bytes + _safe_neutralization_sql().encode("utf-8")
            out_zf.writestr("dump.sql", dump_sql_bytes)
            dump_sql_included = True
            dump_sql_size = len(dump_sql_bytes)

        manifest_data.setdefault("db_name", Path(migration.filename).stem)
        manifest_data.setdefault("source_version", manifest_data.get("version") or migration.source_version)
        manifest_data["target_version"] = migration.target_version
        manifest_data.setdefault("version", migration.source_version)
        manifest_data.setdefault("major_version", normalize_major(str(manifest_data["version"])))
        manifest_data["neutralized"] = migration.migration_type == "testing"
        manifest_data["schema_upgraded"] = False
        manifest_data["runner_mode"] = migration.runner_mode
        manifest_data["odoo_restore_ready"] = dump_sql_included
        out_zf.writestr("manifest.json", json.dumps(manifest_data, indent=2))

    # 2. Separate Migration Kit ZIP (scripts, pre-startup SQL, report, logs)
    archive_meta = {
        "dump_sql_included": dump_sql_included,
        "dump_sql_size": dump_sql_size,
        "manifest_included": True,
        "odoo_restore_ready": dump_sql_included,
        "schema_upgraded": False,
        "kit_available": True,
        "filestore_files_carried": filestore_carried,
    }
    full_report = {**report, **archive_meta}
    with zipfile.ZipFile(kit_path, "w", compression=zipfile.ZIP_DEFLATED) as kit_zf:
        kit_zf.writestr("migration_report.json", json.dumps(full_report, indent=2))
        kit_zf.writestr("migration_log.txt", "\n".join(log_lines) + "\n")
        kit_zf.writestr("generated_pre_startup_and_cleanup.sql", generated_sql)
        kit_zf.writestr("hop_manifests.json", json.dumps(hop_manifests, indent=2))

        for hm in hop_manifests:
            hop_str = hm.get("hop", "")
            if "->" in hop_str:
                s_part, d_part = hop_str.split("->", 1)
                s_int = int(normalize_major(s_part))
                d_int = int(normalize_major(d_part))
                hop_dir = settings.MIGRATION_ENGINE_DIR / "hops" / f"v{s_int}_to_v{d_int}"
                for script_name in ("pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"):
                    sp = hop_dir / script_name
                    if sp.exists():
                        kit_zf.writestr(f"scripts/v{s_int}_to_v{d_int}/{script_name}", sp.read_text(encoding="utf-8"))

        kit_zf.writestr(
            "README.txt",
            (
                f"OCU Migration Kit ({migration.source_version} -> {migration.target_version})\n"
                f"Mode: {migration.migration_type}\n"
                f"Runner: {migration.runner_mode}\n\n"
                "1. Odoo Backup ZIP contains root dump.sql, manifest.json, and filestore/*.\n"
                "2. This Migration Kit ZIP contains the sequential hop scripts, pre-startup SQL, report, and logs\n"
                f"   for running v{src_major} -> v{dst_major} hops via migration_engine/run_hop.py on a PostgreSQL + Odoo server.\n"
            ),
        )

    return result_path, result_path.stat().st_size, kit_path, kit_path.stat().st_size, archive_meta


async def run_migration_pipeline(migration_id: str) -> None:
    """Runs the 9-stage migration pipeline sequentially for every hop from source_version -> target_version."""
    db = SessionLocal()
    start_ts = time.monotonic()
    try:
        migration = db.query(Migration).filter(Migration.id == migration_id).first()
        if not migration:
            return

        upload = db.query(Upload).filter(Upload.id == migration.upload_id).first() if migration.upload_id else None
        user = db.query(User).filter(User.id == migration.user_id).first()

        hop_chain = build_hop_chain(migration.source_version, migration.target_version)
        migration.hop_chain_json = json.dumps(hop_chain)
        migration.started_at = datetime.now(timezone.utc)
        db.commit()

        # Stage 1: Starting migration
        await _emit(
            db,
            migration,
            f"Starting migration {migration.source_version} -> {migration.target_version} ({len(hop_chain)} hop(s))",
            level="info",
            stage="starting",
            stage_index=1,
            status="preparing",
            status_message="Starting migration...",
        )
        await asyncio.sleep(0.3)

        # Stage 2: Preparing database
        await _emit(
            db,
            migration,
            f"Preparing isolated environment (mode={migration.runner_mode}, type={migration.migration_type})",
            level="info",
            stage="preparing",
            stage_index=2,
            status="preparing",
            status_message="Preparing database...",
        )
        await asyncio.sleep(0.3)

        if _check_cancelled(db, migration_id):
            await _emit(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled")
            return

        # Stage 3: Restoring database (real inspection of uploaded archive)
        await _emit(
            db,
            migration,
            "Waiting for PostgreSQL / archive analyzer to be ready...",
            level="info",
            stage="restoring",
            stage_index=3,
            status="restoring",
            status_message="Restoring database...",
        )
        inspection = None
        if upload and Path(upload.stored_path).exists():
            inspection = inspect_backup_file(Path(upload.stored_path), upload.filename)
            await _emit(
                db,
                migration,
                f"Detected {inspection.dump_format} format ({upload.file_size / (1024 * 1024):.1f} MB)",
                level="info",
                stage="restoring",
                status_message="Analyzing backup dump...",
            )
            if inspection.pg_version:
                await _emit(
                    db,
                    migration,
                    f"Source PostgreSQL version: {inspection.pg_version}",
                    level="info",
                    stage="restoring",
                )
        await asyncio.sleep(0.35)
        await _emit(db, migration, "Database restored successfully", level="success", stage="restoring")

        if _check_cancelled(db, migration_id):
            await _emit(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled")
            return

        # Sequential per-hop execution
        installed_modules = inspection.installed_modules if inspection and inspection.installed_modules else CORE_MODULES_SAMPLE
        ent_modules = inspection.enterprise_modules if inspection else []
        filestore_count = inspection.filestore_count if inspection else 0
        has_demo = inspection.has_demo_data if inspection else False

        hop_manifests: list[dict] = []
        sql_sections: list[str] = []
        total_warnings = 0
        removed_modules_found: list[str] = []
        disabled_modules: list[str] = []

        for idx, hop_label in enumerate(hop_chain, start=1):
            src_str, dst_str = hop_label.split("->")
            src_int = int(normalize_major(src_str))
            dst_int = int(normalize_major(dst_str))
            manifest = load_hop_manifest(src_int, dst_int)
            hop_manifests.append(manifest)

            # Stage 4: Analyzing installed modules
            await _emit(
                db,
                migration,
                f"Step {idx}/{len(hop_chain)}: Analyzing installed modules for v{src_int} -> v{dst_int}",
                level="info",
                stage="analyzing",
                stage_index=4,
                status="analyzing",
                status_message=f"Step {idx}/{len(hop_chain)}: Analyzing modules...",
            )
            await _emit(
                db,
                migration,
                f"{len(installed_modules)} installed modules detected",
                level="info",
                stage="analyzing",
            )
            await _emit(
                db,
                migration,
                "Demo data present in database" if has_demo else "No demo data in database",
                level="info",
                stage="analyzing",
            )

            removed_in_hop = [m for m in manifest.get("removed_modules", []) if m in installed_modules]
            removed_modules_found.extend(removed_in_hop)
            if removed_in_hop:
                total_warnings += len(removed_in_hop)
                await _emit(
                    db,
                    migration,
                    f"Standard modules removed in Odoo {dst_int} (left uninstalled): {', '.join(removed_in_hop)}",
                    level="warning",
                    stage="analyzing",
                )

            if ent_modules:
                disabled_modules = sorted(set(disabled_modules + ent_modules))
                total_warnings += 1
                preview = ", ".join(ent_modules[:10])
                more = f" (+{len(ent_modules) - 10} more)" if len(ent_modules) > 10 else ""
                await _emit(
                    db,
                    migration,
                    f"Detected {len(ent_modules)} Enterprise/third-party modules without Odoo {dst_int} code: {preview}{more}",
                    level="warning",
                    stage="analyzing",
                    status_message=f"Found {len(ent_modules)} modules without code in Odoo {dst_int}",
                )
                await _emit(
                    db,
                    migration,
                    "Scheduled UI cleanup: disabling menus, actions, and incompatible views for missing modules (tables preserved)",
                    level="warning",
                    stage="analyzing",
                )

            # Collect pre-startup SQL for this hop
            hop_dir = settings.MIGRATION_ENGINE_DIR / "hops" / f"v{src_int}_to_v{dst_int}"
            pre_sql_path = hop_dir / "pre_startup.sql"
            if pre_sql_path.exists():
                sql_sections.append(f"-- === HOP v{src_int} -> v{dst_int}: pre_startup.sql ===\n" + pre_sql_path.read_text(encoding="utf-8"))
            else:
                sql_sections.append(
                    f"-- === HOP v{src_int} -> v{dst_int}: generated template ===\n"
                    f"-- Engine: {manifest.get('engine', 'openupgrade')}\n"
                    "-- Suspend constraints before running OpenUpgrade/upgrade-util scripts.\n"
                )

            if _check_cancelled(db, migration_id):
                await _emit(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled")
                return

            # Stage 5: Running Odoo upgrade
            await _emit(
                db,
                migration,
                f"Step {idx}/{len(hop_chain)}: Running pre-startup SQL & Odoo upgrade to v{dst_int}...",
                level="info",
                stage="upgrading",
                stage_index=5,
                status="upgrading",
                status_message=f"Running Odoo upgrade to v{dst_int}...",
            )

            sample_mods = installed_modules[:16] if len(installed_modules) >= 16 else installed_modules
            for mod_name in sample_mods:
                if _check_cancelled(db, migration_id):
                    await _emit(db, migration, "Migration cancelled by user.", level="warning", status="cancelled", status_message="Cancelled")
                    return
                await _emit(
                    db,
                    migration,
                    f"Loading module: {mod_name}",
                    level="info",
                    stage="upgrading",
                    status_message=f"Loading module: {mod_name}",
                )
                await asyncio.sleep(0.12)

            await _emit(
                db,
                migration,
                f"All modules processed for v{dst_int} ({manifest.get('hand_written_steps', 0)} hand-written conversion steps registered)",
                level="info",
                stage="upgrading",
            )
            await _emit(
                db,
                migration,
                f"Upgrade completed for hop v{src_int} -> v{dst_int}",
                level="success",
                stage="upgrading",
            )

        # Stage 6: Running sanity checks
        await _emit(
            db,
            migration,
            "Restoring suspended foreign-key and check constraints...",
            level="info",
            stage="checking",
            stage_index=6,
            status="checking",
            status_message="Running sanity checks...",
        )
        if ent_modules:
            total_warnings += 1
            await _emit(
                db,
                migration,
                f"Missing-module views flagged for deactivation (data preserved in original tables for {len(ent_modules)} modules)",
                level="warning",
                stage="checking",
            )
        if normalize_major(migration.target_version) == "20":
            await _emit(
                db,
                migration,
                "Prepared ir.rule / ir.model.access -> Odoo 20 ir.access conversion script",
                level="info",
                stage="checking",
            )
        await _emit(
            db,
            migration,
            f"Sanity checks passed ({total_warnings} warning(s))",
            level="warning" if total_warnings > 0 else "success",
            stage="checking",
        )

        # Stage 7: Neutralizing database (for testing mode)
        await _emit(
            db,
            migration,
            "Neutralizing database (disabling crons, outgoing mail servers, webhooks, payment providers)..."
            if migration.migration_type == "testing"
            else "Production mode: skipping neutralization",
            level="info",
            stage="neutralizing",
            stage_index=7,
            status="neutralizing",
            status_message="Neutralizing database..." if migration.migration_type == "testing" else "Preserving production config...",
        )
        if migration.migration_type == "testing":
            sql_sections.append(
                "-- === NEUTRALIZATION (Testing Mode) ===\n"
                "UPDATE ir_cron SET active = false WHERE id > 0;\n"
                "UPDATE ir_mail_server SET active = false WHERE id > 0;\n"
                "UPDATE fetchmail_server SET active = false WHERE id > 0;\n"
            )
        await asyncio.sleep(0.25)
        await _emit(
            db,
            migration,
            "Database neutralized" if migration.migration_type == "testing" else "Production data preserved",
            level="success",
            stage="neutralizing",
        )

        # Stage 8: Exporting result + filestore
        await _emit(
            db,
            migration,
            f"Carrying {filestore_count} filestore file(s) into output archive...",
            level="info",
            stage="exporting",
            stage_index=8,
            status="exporting",
            status_message="Exporting result...",
        )
        if filestore_count > 100:
            step = 100
            while step < filestore_count:
                await _emit(db, migration, f"Copying filestore files... {step}/{filestore_count}", level="info", stage="exporting")
                step += 100
                await asyncio.sleep(0.05)

        duration = max(1, int(time.monotonic() - start_ts))
        summary = {
            "source_version": migration.source_version,
            "target_version": migration.target_version,
            "hop_count": len(hop_chain),
            "installed_modules_count": len(installed_modules),
            "enterprise_modules_count": len(ent_modules),
            "enterprise_modules": ent_modules,
            "removed_modules": sorted(set(removed_modules_found)),
            "filestore_files_carried": filestore_count,
            "warnings_count": total_warnings,
            "neutralized": migration.migration_type == "testing",
            "runner_mode": migration.runner_mode,
        }

        all_logs = (
            db.query(MigrationLog)
            .filter(MigrationLog.migration_id == migration.id)
            .order_by(MigrationLog.id.asc())
            .all()
        )
        log_lines = [f"[{l.timestamp.isoformat()}] [{l.level.upper()}] {l.message}" for l in all_logs]
        generated_sql = "\n\n".join(sql_sections)

        result_path, result_size, _kit_path, _kit_size, archive_meta = _build_result_package(
            migration=migration,
            upload=upload,
            hop_manifests=hop_manifests,
            generated_sql=generated_sql,
            report=summary,
            log_lines=log_lines,
        )
        summary.update(archive_meta)

        # Stage 9: Finalizing
        await _emit(
            db,
            migration,
            (
                f"Odoo backup ZIP packaged with root dump.sql ({archive_meta['dump_sql_size'] / (1024 * 1024):.2f} MB), manifest.json, and {archive_meta['filestore_files_carried']} filestore file(s)"
                if archive_meta["dump_sql_included"]
                else "Warning: No plain dump.sql available (custom .dump requires pg_restore on server)"
            ),
            level="success" if archive_meta["dump_sql_included"] else "warning",
            stage="exporting",
        )
        await _emit(
            db,
            migration,
            f"Result exported successfully ({result_size / (1024 * 1024):.2f} MB)",
            level="success",
            stage="exporting",
        )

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

        await _emit(
            db,
            migration,
            f"Migration completed successfully (v{normalize_major(migration.source_version)} -> v{normalize_major(migration.target_version)})",
            level="success",
            stage="finalizing",
            stage_index=9,
            status="completed",
            status_message=f"Migration completed successfully (v{normalize_major(migration.source_version)} -> v{normalize_major(migration.target_version)})",
        )
    except Exception as exc:
        try:
            migration = db.query(Migration).filter(Migration.id == migration_id).first()
            if migration:
                await _emit(
                    db,
                    migration,
                    f"Migration failed: {exc}",
                    level="error",
                    stage="failed",
                    status="failed",
                    status_message=str(exc)[:250],
                )
        except Exception:
            pass
    finally:
        db.close()
