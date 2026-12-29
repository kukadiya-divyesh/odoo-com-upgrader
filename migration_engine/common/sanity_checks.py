"""Post-upgrade sanity & security checks matching OCU's verification stage."""
from typing import Any


def run_sanity_checks(cr) -> list[dict[str, Any]]:
    warnings: list[dict[str, Any]] = []

    # 1. Check for overly permissive public/portal ir.rule entries (no domain_force)
    cr.execute(
        """
        SELECT r.id, r.name, m.model
        FROM ir_rule r
        JOIN ir_model m ON m.id = r.model_id
        WHERE r.active = true
          AND (r.domain_force IS NULL OR trim(r.domain_force) = '')
          AND r.global = false
        LIMIT 50
        """
    )
    for rule_id, name, model in cr.fetchall():
        warnings.append(
            {
                "level": "warning",
                "code": "PERMISSIVE_RULE",
                "message": f"Rule id {rule_id} ({name}) on {model} has no domain filter.",
            }
        )

    # 2. Check for leftover inactive views from uninstalled/missing modules
    cr.execute("SELECT count(*) FROM ir_ui_view WHERE active = false")
    inactive_views = cr.fetchone()[0]
    if inactive_views:
        warnings.append(
            {
                "level": "info",
                "code": "INACTIVE_VIEWS",
                "message": f"{inactive_views} inactive view(s) retained for review.",
            }
        )

    return warnings
