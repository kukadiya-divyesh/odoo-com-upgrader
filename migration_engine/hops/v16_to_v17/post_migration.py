"""Post-migration hook for Odoo 16.0 -> 17.0."""


def migrate(cr, version):
    warnings = []
    # Flag custom views still using deprecated attrs= or states= syntax
    cr.execute(
        """
        SELECT id, name, model
        FROM ir_ui_view
        WHERE active = true
          AND (arch_db::text LIKE '%attrs=%' OR arch_db::text LIKE '%states=%')
        LIMIT 50
        """
    )
    for vid, name, model in cr.fetchall():
        warnings.append(f"View '{name}' (id {vid}, model {model}) still contains legacy attrs=/states=.")
    return warnings
