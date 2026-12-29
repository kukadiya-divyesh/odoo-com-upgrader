-- Odoo 17.0 -> 18.0 Pre-Startup SQL
SET session_replication_role = replica;

-- Verify ir_property exists before JSONB company-dependent migration in post-migration
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'ir_property') THEN
        PERFORM count(*) FROM ir_property;
    END IF;
END $$;
