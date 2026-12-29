-- Odoo 19.0 -> 20.0 Pre-Startup SQL
-- Runs BEFORE Odoo 20's Python registry/loader reads database metadata.

-- 1. Leave removed standard modules in uninstalled state so loader does not fail
UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('iot_base', 'spreadsheet_dashboard_purchase_stock')
  AND state IN ('installed', 'to upgrade', 'to remove');

-- 2. Suspend user triggers / FK constraints during schema migration
SET session_replication_role = replica;

-- 3. Example safeguard: normalize any null/legacy translate values if table exists
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ir_model_fields' AND column_name = 'translate'
    ) THEN
        -- Placeholder for Odoo 20 column type normalization (adjust to target Odoo 20 schema)
        PERFORM 1;
    END IF;
END $$;
