"""Post-migration hook for Odoo 15.0 -> 16.0."""


def migrate(cr, version):
    warnings = []
    cr.execute(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ir_translation')"
    )
    if cr.fetchone()[0]:
        cr.execute("SELECT count(*) FROM ir_translation")
        warnings.append(f"ir_translation table still holds {cr.fetchone()[0]} row(s); verify JSONB migration completed.")
    return warnings
