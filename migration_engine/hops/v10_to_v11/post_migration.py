"""Post-migration hook for Odoo 10.0 -> 11.0."""


def migrate(cr, version):
    warnings = []
    # Check legacy Odoo 10 workflow tables for review/archival
    cr.execute(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'wkf')"
    )
    if cr.fetchone()[0]:
        cr.execute("SELECT count(*) FROM wkf")
        warnings.append(f"Legacy workflow table wkf retained ({cr.fetchone()[0]} row(s)).")
    return warnings
