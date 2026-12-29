-- Odoo 16.0 -> 17.0 Pre-Startup SQL
SET session_replication_role = replica;

UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('note')
  AND state IN ('installed', 'to upgrade', 'to remove');
