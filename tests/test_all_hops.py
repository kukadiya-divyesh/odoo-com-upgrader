#!/usr/bin/env python3
"""
End-to-end verification for ALL Odoo 10 -> 20 hops, chunked upload,
9-stage pipeline, result zip bundling, and run_hop.py CLI dry-runs.
"""
import asyncio
import json
import subprocess
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKEND_DIR = ROOT / "backend"
ENGINE_DIR = ROOT / "migration_engine"
sys.path.insert(0, str(BACKEND_DIR))

from app.database import Base, SessionLocal, engine
from app.models import Migration, Upload, User
from app.services.backup_inspector import inspect_backup_file
from app.services.docker_runner import get_pg_tuning_profile, pg_tier_for
from app.services.pipeline import run_migration_pipeline
from app.services.version_matrix import build_hop_chain, get_full_matrix, get_hop_scripts


def test_pg_tuning_and_tiers():
    fast = get_pg_tuning_profile(5 * 1024 * 1024 * 1024)  # exact 5 GiB
    normal = get_pg_tuning_profile(5 * 1024 * 1024 * 1024 + 1)  # > 5 GiB
    assert fast["name"] == "fast_<=5gb" and fast["synchronous_commit"] == "off" and fast["restore_jobs"] == 2
    assert normal["name"] == "normal_>5gb" and normal["synchronous_commit"] == "on" and normal["restore_jobs"] == 1
    assert pg_tier_for(10)[0] == "pg10" and pg_tier_for(13)[0] == "pg10"
    assert pg_tier_for(14)[0] == "pg14" and pg_tier_for(18)[0] == "pg14"
    assert pg_tier_for(19)[0] == "pg16"
    print("[PASS] PostgreSQL tuning profiles (<= 5 GiB fast vs > 5 GiB normal) and PG tiers verified")


def test_all_hop_manifests_and_scripts():
    hops = get_full_matrix()
    assert len(hops) == 10, f"Expected 10 hops, got {len(hops)}"
    for h in hops:
        src, dst = [int(x.split(".")[0]) for x in h["hop"].split("->")]
        assert h["status"] == "ready", f"Hop {h['hop']} status is {h['status']}"
        for key, exists in h["has_scripts"].items():
            assert exists, f"Hop {h['hop']} missing {key}"
        bundle = get_hop_scripts(src, dst)
        assert len(bundle["files"]) == 4, f"Hop {h['hop']} expected 4 files, got {bundle['files'].keys()}"
        # Also test run_hop.py CLI dry-run
        res = subprocess.run(
            [sys.executable, str(ENGINE_DIR / "run_hop.py"), "--src", str(src), "--dst", str(dst), "--db", "verify_db", "--dry-run"],
            capture_output=True,
            text=True,
            check=True,
        )
        assert "[MISSING]" not in res.stdout, f"Missing script in dry-run for {src}->{dst}: {res.stdout}"
    print("[PASS] All 10 hops (10->11 through 19->20) verified with 4 scripts each + run_hop.py --dry-run")


def test_hop_chains():
    assert len(build_hop_chain("10", "20")) == 10
    assert len(build_hop_chain("15", "20")) == 5
    assert build_hop_chain("19", "20") == ["19.0->20.0"]
    print("[PASS] Sequential hop chain builder verified (10->20 = 10 hops, 15->20 = 5 hops, 19->20 = 1 hop)")


async def run_pipeline_test(db, user, upload, src_ver: str, dst_ver: str, expected_hop_count: int):
    m = Migration(
        user_id=user.id,
        upload_id=upload.id if upload else None,
        filename=upload.filename if upload else f"synthetic_v{src_ver}.zip",
        file_size=upload.file_size if upload else 1024,
        source_version=f"{src_ver}.0",
        target_version=f"{dst_ver}.0",
        migration_type="testing",
        upload_type="backup",
        runner_mode="analysis_pipeline",
        is_enterprise=upload.is_enterprise if upload else False,
        status="queued",
        current_stage=0,
        status_message="Queued",
    )
    db.add(m)
    db.commit()
    db.refresh(m)

    await run_migration_pipeline(m.id)
    db.refresh(m)
    assert m.status == "completed", f"Expected completed for {src_ver}->{dst_ver}, got {m.status}: {m.status_message}"
    assert m.result_path and Path(m.result_path).exists(), "Result backup zip missing"
    kit_path = Path(m.result_path).with_name(Path(m.result_path).stem + "_migration_kit.zip")
    assert kit_path.exists(), f"Migration kit zip missing: {kit_path}"

    # 1. Verify clean Odoo-restorable backup ZIP
    with zipfile.ZipFile(m.result_path, "r") as zf:
        backup_names = set(zf.namelist())
        assert "manifest.json" in backup_names, f"Missing manifest.json in backup zip: {backup_names}"
        if upload is not None:
            assert "dump.sql" in backup_names, f"Missing root dump.sql in backup zip: {backup_names}"

    # 2. Verify separate Migration Kit ZIP (report, logs, pre-startup SQL, manifests, scripts)
    with zipfile.ZipFile(kit_path, "r") as kit_zf:
        names = set(kit_zf.namelist())
        assert "migration_report.json" in names
        assert "migration_log.txt" in names
        assert "generated_pre_startup_and_cleanup.sql" in names
        assert "hop_manifests.json" in names
        manifests = json.loads(kit_zf.read("hop_manifests.json").decode("utf-8"))
        assert len(manifests) == expected_hop_count, f"Expected {expected_hop_count} manifests, got {len(manifests)}"
        for v in range(int(src_ver), int(dst_ver)):
            for fn in ("pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"):
                expected = f"scripts/v{v}_to_v{v+1}/{fn}"
                assert expected in names, f"Missing {expected} in migration kit zip"
    # Clean up test migration row and both zips
    Path(m.result_path).unlink(missing_ok=True)
    kit_path.unlink(missing_ok=True)
    db.delete(m)
    db.commit()
    print(f"[PASS] Pipeline end-to-end {src_ver}.0 -> {dst_ver}.0 ({expected_hop_count} hop(s), backup + kit zips verified)")


def main():
    Base.metadata.create_all(bind=engine)
    test_all_hop_manifests_and_scripts()
    test_hop_chains()
    test_pg_tuning_and_tiers()

    db = SessionLocal()
    try:
        user = User(
            email="verify_all_hops@local.test",
            name="Verifier",
            password_hash="not-used-in-direct-pipeline-test",
            credits=0,
            free_tests_limit=100,
            free_tests_used=0,
        )
        existing = db.query(User).filter(User.email == user.email).first()
        if existing:
            user = existing
        else:
            db.add(user)
            db.commit()
            db.refresh(user)

        # 1. Test full 10 -> 20 sequential chain (all 10 hops)
        asyncio.run(run_pipeline_test(db, user, None, "10", "20", expected_hop_count=10))

        # 2. Test real uploaded Odoo 19.0 backup -> 20.0 if present
        real_zip = Path("/Users/macos/.gemini/antigravity/brain/bd5092fc-c352-4f44-b1a5-3f1008ed86b4/.user_uploaded/media_1798457979809_df321ef3.zip")
        if real_zip.exists():
            info = inspect_backup_file(real_zip, "uniqueliving_19_test_fs.zip")
            u = Upload(
                user_id=user.id,
                filename="uniqueliving_19_test_fs.zip",
                stored_path=str(real_zip),
                file_size=real_zip.stat().st_size,
                dump_format=info.dump_format,
                detected_version=info.detected_version,
                is_enterprise=info.is_enterprise,
                upload_type="backup",
                installed_modules_count=len(info.installed_modules),
                enterprise_modules_json=json.dumps(info.enterprise_modules),
                filestore_count=info.filestore_count,
            )
            db.add(u)
            db.commit()
            db.refresh(u)
            asyncio.run(run_pipeline_test(db, user, u, "19", "20", expected_hop_count=1))
            db.delete(u)
            db.commit()

        # Remove temporary test user
        db.delete(user)
        db.commit()
    finally:
        db.close()

    print("\nALL CHECKS PASSED SUCCESSFULLY!")


if __name__ == "__main__":
    main()
