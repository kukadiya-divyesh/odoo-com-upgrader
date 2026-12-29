"""End-migration hook for Odoo 12.0 -> 13.0."""
from migration_engine.common.db_utils import restore_constraints_sql
from migration_engine.common.sanity_checks import run_sanity_checks


def migrate(cr, version):
    cr.execute(restore_constraints_sql())
    return run_sanity_checks(cr)
