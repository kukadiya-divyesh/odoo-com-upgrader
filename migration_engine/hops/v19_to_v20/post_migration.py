"""Post-migration hook for Odoo 19.0 -> 20.0."""


REMOVED_FOLLOWUP_TOKENS = (
    "_get_followup_responsible",
    "_show_pay_now_button",
    "total_overdue_followup",
)


def migrate(cr, version):
    """Executed AFTER Odoo 20 updates module schemas."""
    # 1. Flag email/QWeb templates referencing removed res.partner followup methods/fields
    warnings = []
    cr.execute("SELECT id, name, body_html FROM mail_template WHERE body_html IS NOT NULL")
    for tpl_id, name, body in cr.fetchall():
        matched = [tok for tok in REMOVED_FOLLOWUP_TOKENS if tok in (body or "")]
        if matched:
            warnings.append(
                f"Template '{name}' (id {tpl_id}) references removed tokens: {', '.join(matched)}"
            )

    # 2. Check preserved removed model tables (e.g. res_bank)
    cr.execute(
        "SELECT EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'res_bank')"
    )
    if cr.fetchone()[0]:
        cr.execute("SELECT count(*) FROM res_bank")
        count = cr.fetchone()[0]
        warnings.append(f"Preserved removed model table res_bank ({count} row(s)).")

    return warnings
