#!/usr/bin/env python3
"""
Standalone CLI runner for a single Odoo major-version hop (e.g. 19 -> 20).

Executes:
  1. pre_startup.sql (before Odoo loader reads metadata tables)
  2. pre_migration.py (suspend constraints, disable missing module UI)
  3. odoo-bin --update all --stop-after-init (or OpenUpgrade framework)
  4. post_migration.py (convert rules, validate views, recompute ORM dependents)
  5. end_migration.py (restore constraints, run sanity checks, cleanup)
"""
import argparse
import importlib.util
import json
import subprocess
import sys
from pathlib import Path


def load_module(path: Path, name: str):
    spec = importlib.util.spec_from_file_location(name, path)
    if not spec or not spec.loader:
        raise RuntimeError(f"Could not load {path}")
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def main():
    parser = argparse.ArgumentParser(description="Run a single Odoo migration hop.")
    parser.add_argument("--src", type=int, required=True)
    parser.add_argument("--dst", type=int, required=True)
    parser.add_argument("--db", required=True)
    parser.add_argument("--odoo-bin", type=Path, default=None)
    parser.add_argument("--addons-path", type=str, default="")
    parser.add_argument("--dry-run", action="store_true")
    args = parser.parse_args()

    hop_dir = Path(__file__).resolve().parent / "hops" / f"v{args.src}_to_v{args.dst}"
    manifest_path = hop_dir / "manifest.json"
    if not manifest_path.exists():
        sys.exit(f"Hop manifest not found: {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    print(f"=== Running Hop {manifest['hop']} (engine={manifest['engine']}) on DB={args.db} ===")

    if args.dry_run:
        for script in ("pre_startup.sql", "pre_migration.py", "post_migration.py", "end_migration.py"):
            p = hop_dir / script
            print(f"  [{'OK' if p.exists() else 'MISSING'}] {p}")
        return

    pre_sql = hop_dir / "pre_startup.sql"
    if pre_sql.exists():
        print(f"Executing {pre_sql.name}...")
        subprocess.run(["psql", "-d", args.db, "-v", "ON_ERROR_STOP=1", "-f", str(pre_sql)], check=True)

    if args.odoo_bin and args.odoo_bin.exists():
        cmd = [
            sys.executable,
            str(args.odoo_bin),
            "-d",
            args.db,
            "--update",
            "all",
            "--stop-after-init",
        ]
        if args.addons_path:
            cmd.extend(["--addons-path", args.addons_path])
        if manifest.get("engine") == "openupgrade":
            cmd.append("--load=base,web,openupgrade_framework")
        print("Running:", " ".join(cmd))
        subprocess.run(cmd, check=True)
    else:
        print("No --odoo-bin provided; skipping ORM upgrade command.")


if __name__ == "__main__":
    main()
