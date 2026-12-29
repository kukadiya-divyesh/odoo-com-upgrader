import json
import re
import zipfile
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional

# Common Odoo Enterprise-only modules to detect Enterprise databases
ENTERPRISE_MODULES = {
    "account_accountant",
    "account_reports",
    "account_asset",
    "account_budget",
    "account_consolidation",
    "account_disallowed_expenses",
    "account_followup",
    "account_online_synchronization",
    "account_sepa",
    "approvals",
    "documents",
    "helpdesk",
    "hr_appraisal",
    "hr_payroll",
    "hr_payroll_account",
    "industry_fsm",
    "knowledge",
    "l10n_in_reports",
    "marketing_automation",
    "mrp_plm",
    "mrp_workorder",
    "planning",
    "quality_control",
    "sale_subscription",
    "sign",
    "social",
    "spreadsheet_edition",
    "timesheet_grid",
    "voip",
    "web_enterprise",
    "web_mobile",
    "web_studio",
    "website_enterprise",
    "ai",
    "ai_app",
    "ai_server_actions",
    "ai_website",
}

CORE_MODULES_SAMPLE = [
    "base",
    "web",
    "mail",
    "contacts",
    "calendar",
    "crm",
    "sale",
    "sale_management",
    "purchase",
    "stock",
    "account",
    "hr",
    "project",
    "website",
    "point_of_sale",
]


@dataclass
class BackupInspection:
    dump_format: str = "unknown"  # zip | plain | custom | unknown
    detected_version: Optional[str] = None
    is_enterprise: bool = False
    installed_modules: list[str] = field(default_factory=list)
    enterprise_modules: list[str] = field(default_factory=list)
    filestore_count: int = 0
    has_demo_data: bool = False
    pg_version: Optional[str] = None


def _parse_version_string(raw: str) -> Optional[str]:
    match = re.search(r"\b(1[0-9]|20)\.\d+", raw)
    if match:
        return match.group(1)
    match = re.search(r"^(1[0-9]|20)$", raw.strip())
    if match:
        return match.group(1)
    return None


def _scan_sql_stream(lines) -> tuple[Optional[str], list[str], bool, Optional[str]]:
    """Lightweight streaming scan of a plain-format Odoo SQL dump."""
    detected_version: Optional[str] = None
    installed: set[str] = set()
    has_demo = False
    pg_version: Optional[str] = None
    in_module_copy = False
    module_name_idx: Optional[int] = None
    module_state_idx: Optional[int] = None
    module_version_idx: Optional[int] = None
    module_demo_idx: Optional[int] = None

    for raw_line in lines:
        line = raw_line.decode("utf-8", errors="ignore") if isinstance(raw_line, (bytes, bytearray)) else raw_line

        if pg_version is None and line.startswith("-- Dumped from database version"):
            pg_version = line.split("version", 1)[-1].strip()
            continue

        if in_module_copy:
            if line.startswith("\\.") or line.strip() == "\\.":
                in_module_copy = False
                continue
            parts = line.rstrip("\r\n").split("\t")
            if module_name_idx is not None and module_state_idx is not None and len(parts) > max(module_name_idx, module_state_idx):
                mod_name = parts[module_name_idx]
                mod_state = parts[module_state_idx]
                if mod_state in ("installed", "to upgrade", "to remove"):
                    installed.add(mod_name)
                    if mod_name == "base" and module_version_idx is not None and len(parts) > module_version_idx:
                        v = _parse_version_string(parts[module_version_idx])
                        if v:
                            detected_version = v
                    if module_demo_idx is not None and len(parts) > module_demo_idx:
                        if parts[module_demo_idx] in ("t", "true", "True"):
                            has_demo = True
            continue

        if line.startswith("COPY public.ir_module_module ") or line.startswith("COPY ir_module_module "):
            col_match = re.search(r"\(([^)]+)\)", line)
            if col_match:
                cols = [c.strip().strip('"') for c in col_match.group(1).split(",")]
                module_name_idx = cols.index("name") if "name" in cols else None
                module_state_idx = cols.index("state") if "state" in cols else None
                module_version_idx = cols.index("latest_version") if "latest_version" in cols else None
                module_demo_idx = cols.index("demo") if "demo" in cols else None
                in_module_copy = True
            continue

    return detected_version, sorted(installed), has_demo, pg_version


def inspect_backup_file(path: Path, original_filename: str) -> BackupInspection:
    result = BackupInspection()
    ext = original_filename.lower().rsplit(".", 1)[-1] if "." in original_filename else ""

    if ext == "zip" or zipfile.is_zipfile(path):
        result.dump_format = "plain"
        try:
            with zipfile.ZipFile(path, "r") as zf:
                names = zf.namelist()
                filestore_entries = [n for n in names if n.startswith("filestore/") and not n.endswith("/")]
                result.filestore_count = len(filestore_entries)

                # 1. Check manifest.json (standard Odoo backup zip)
                if "manifest.json" in names:
                    try:
                        manifest = json.loads(zf.read("manifest.json").decode("utf-8", errors="ignore"))
                        if isinstance(manifest, dict):
                            ver = manifest.get("version") or manifest.get("server_version")
                            if ver:
                                result.detected_version = _parse_version_string(str(ver))
                            if manifest.get("pg_version"):
                                result.pg_version = str(manifest["pg_version"])
                            modules = manifest.get("modules")
                            if isinstance(modules, dict):
                                result.installed_modules = sorted(modules.keys())
                                if not result.detected_version and "base" in modules:
                                    result.detected_version = _parse_version_string(str(modules["base"]))
                    except Exception:
                        pass

                # 2. Scan dump.sql for exact modules / version / demo flag
                sql_candidates = [n for n in names if n.endswith("dump.sql") or n.endswith(".sql")]
                if sql_candidates:
                    with zf.open(sql_candidates[0], "r") as sql_file:
                        ver, mods, has_demo, pg_ver = _scan_sql_stream(sql_file)
                        if ver:
                            result.detected_version = ver
                        if mods:
                            result.installed_modules = mods
                        result.has_demo_data = has_demo
                        if pg_ver and not result.pg_version:
                            result.pg_version = pg_ver
        except Exception:
            result.dump_format = "zip"
    elif ext == "sql":
        result.dump_format = "plain"
        try:
            with open(path, "rb") as f:
                ver, mods, has_demo, pg_ver = _scan_sql_stream(f)
                result.detected_version = ver
                result.installed_modules = mods
                result.has_demo_data = has_demo
                result.pg_version = pg_ver
        except Exception:
            pass
    elif ext == "dump":
        result.dump_format = "custom"
        with open(path, "rb") as f:
            head = f.read(256)
            if head.startswith(b"PGDMP"):
                result.dump_format = "custom"
    else:
        result.dump_format = "unknown"

    if result.installed_modules:
        ent = sorted(m for m in result.installed_modules if m in ENTERPRISE_MODULES or m.endswith("_enterprise"))
        result.enterprise_modules = ent
        result.is_enterprise = len(ent) > 0

    if not result.detected_version:
        # Fallback guess from filename if present (e.g. odoo19_backup.zip)
        match = re.search(r"odoo[\s_-]*(1[0-9]|20)", original_filename.lower())
        if match:
            result.detected_version = match.group(1)

    return result
