"""Post-migration hook for Odoo 17.0 -> 18.0."""


def migrate(cr, version):
    warnings = []
    cr.execute(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ir_property')"
    )
    if cr.fetchone()[0]:
        cr.execute("SELECT count(*) FROM ir_property")
        warnings.append(f"ir_property holds {cr.fetchone()[0]} row(s); confirm company-dependent fields moved to JSONB.")
    return warnings
