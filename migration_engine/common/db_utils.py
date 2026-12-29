"""Reusable PostgreSQL helpers executed around each Odoo major-version hop."""


def suspend_constraints_sql() -> str:
    return """
-- Temporarily disable user triggers / FK checks during schema upgrade
SET session_replication_role = replica;
""".strip()


def restore_constraints_sql() -> str:
    return """
-- Restore FK / check constraint enforcement after upgrade
SET session_replication_role = DEFAULT;
""".strip()


def disable_missing_modules_ui_sql(module_names: list[str]) -> str:
    """Generates SQL that hides menus/actions and deactivates views for modules without target code."""
    if not module_names:
        return "-- No missing modules to disable.\n"
    quoted = ", ".join("'" + m.replace("'", "''") + "'" for m in sorted(set(module_names)))
    return f"""
-- Preserve all database tables/rows for missing modules, only disable UI bindings.
-- Re-installing the target-version module later restores these from XML data files.

UPDATE ir_ui_menu m
SET active = false
FROM ir_model_data d
WHERE d.model = 'ir.ui.menu'
  AND d.res_id = m.id
  AND d.module IN ({quoted});

UPDATE ir_act_window a
SET binding_model_id = NULL
FROM ir_model_data d
WHERE d.model = 'ir.actions.act_window'
  AND d.res_id = a.id
  AND d.module IN ({quoted});

UPDATE ir_ui_view v
SET active = false
FROM ir_model_data d
WHERE d.model = 'ir.ui.view'
  AND d.res_id = v.id
  AND d.module IN ({quoted});
""".strip()


def neutralize_database_sql() -> str:
    """Neutralizes a database for Testing mode (safe to inspect without side effects)."""
    return """
UPDATE ir_cron SET active = false WHERE id > 0;
UPDATE ir_mail_server SET active = false WHERE id > 0;
UPDATE fetchmail_server SET active = false WHERE id > 0;
UPDATE payment_provider SET state = 'disabled' WHERE state != 'disabled';
""".strip()
