"""End-migration hook for Odoo 19.0 -> 20.0."""
from migration_engine.common.db_utils import restore_constraints_sql
from migration_engine.common.sanity_checks import run_sanity_checks


def migrate(cr, version):
    """Executed AFTER all modules complete pre- and post-migration."""
    cr.execute(restore_constraints_sql())
    return run_sanity_checks(cr)
