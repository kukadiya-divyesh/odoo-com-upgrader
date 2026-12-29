-- Odoo 15.0 -> 16.0 Pre-Startup SQL
SET session_replication_role = replica;

UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('web_kanban_gauge')
  AND state IN ('installed', 'to upgrade', 'to remove');

-- Snapshot check on ir_translation before JSONB migration
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ir_translation') THEN
        PERFORM count(*) FROM ir_translation;
    END IF;
END $$;
