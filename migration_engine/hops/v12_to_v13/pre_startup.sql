-- Odoo 12.0 -> 13.0 Pre-Startup SQL
SET session_replication_role = replica;

UPDATE ir_module_module
SET state = 'uninstalled'
WHERE name IN ('account_cancel', 'account_voucher')
  AND state IN ('installed', 'to upgrade', 'to remove');

-- Keep a lightweight safety count check for account_invoice before unification into account_move
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM information_schema.tables WHERE table_name = 'account_invoice') THEN
        PERFORM count(*) FROM account_invoice;
    END IF;
END $$;
