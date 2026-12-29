"""Post-migration hook for Odoo 12.0 -> 13.0."""


def migrate(cr, version):
    warnings = []
    cr.execute(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'account_invoice')"
    )
    if cr.fetchone()[0]:
        cr.execute("SELECT count(*) FROM account_invoice")
        warnings.append(f"Legacy account_invoice table preserved ({cr.fetchone()[0]} row(s)) for reconciliation.")
    return warnings
