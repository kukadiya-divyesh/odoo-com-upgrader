-- Odoo 18.0 -> 19.0 Pre-Startup SQL
-- Runs BEFORE Odoo 19's loader reads ir_model_fields.translate.
SET session_replication_role = replica;

DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'ir_model_fields'
          AND column_name = 'translate'
          AND data_type = 'boolean'
    ) THEN
        ALTER TABLE ir_model_fields
            ALTER COLUMN translate TYPE varchar USING CASE WHEN translate THEN 'standard' ELSE NULL END;
    END IF;
END $$;
