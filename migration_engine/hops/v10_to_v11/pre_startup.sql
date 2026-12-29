-- Odoo 10.0 -> 11.0 Pre-Startup SQL
-- Runs BEFORE Odoo 11 / OpenUpgrade 11.0 loader starts.
SET session_replication_role = replica;

-- Mark deprecated core modules merged into base/stock so loader skips missing manifests
UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('base_action_rule', 'report', 'procurement')
  AND state IN ('installed', 'to upgrade', 'to remove');

-- Ensure ir_translation has no NULL value rows breaking Python 3 UTF-8 encoding
UPDATE ir_translation SET value = '' WHERE value IS NULL;
