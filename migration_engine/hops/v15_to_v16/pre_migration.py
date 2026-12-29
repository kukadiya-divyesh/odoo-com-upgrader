"""Pre-migration hook for Odoo 15.0 -> 16.0."""
from migration_engine.common.db_utils import disable_missing_modules_ui_sql, suspend_constraints_sql


def migrate(cr, version, missing_modules: list[str] | None = None):
    cr.execute(suspend_constraints_sql())
    if missing_modules:
        cr.execute(disable_missing_modules_ui_sql(missing_modules))
