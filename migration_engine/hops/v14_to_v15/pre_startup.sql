-- Odoo 14.0 -> 15.0 Pre-Startup SQL
SET session_replication_role = replica;

UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('account_facturx')
  AND state IN ('installed', 'to upgrade', 'to remove');
