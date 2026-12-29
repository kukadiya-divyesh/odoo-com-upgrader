"""Post-migration hook for Odoo 11.0 -> 12.0."""


def migrate(cr, version):
    warnings = []
    cr.execute("SELECT count(*) FROM ir_ui_view WHERE active = false")
    inactive = cr.fetchone()[0]
    if inactive:
        warnings.append(f"{inactive} inactive view(s) detected after 11->12 migration.")
    return warnings
