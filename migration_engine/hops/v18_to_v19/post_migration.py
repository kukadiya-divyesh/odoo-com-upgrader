"""Post-migration hook for Odoo 18.0 -> 19.0."""


def migrate(cr, version):
    warnings = []
    # Check for legacy invisible/column_invisible review items
    cr.execute(
        """
        SELECT count(*) FROM ir_ui_view
        WHERE active = true AND arch_db::text LIKE '%<tree%'
        """
    )
    tree_views = cr.fetchone()[0]
    if tree_views:
        warnings.append(f"{tree_views} active view(s) still contain legacy <tree> tag (Odoo 19 uses <list>).")
    return warnings
