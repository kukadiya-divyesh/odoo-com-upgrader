-- Odoo 11.0 -> 12.0 Pre-Startup SQL
SET session_replication_role = replica;

UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('product_extended')
  AND state IN ('installed', 'to upgrade', 'to remove');
