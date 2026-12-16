-- Custom SQL migration file, put your code below! --

-- Account balance (spec 3.2): after every insert, update or delete of a
-- movement, adjust accounts.current_balance by the difference. An update
-- reverts the old movement in its old account and applies the new one in its
-- new account. Only this trigger writes current_balance.
CREATE FUNCTION finances_update_account_balance() RETURNS trigger
  LANGUAGE plpgsql
  AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') THEN
    UPDATE accounts
      SET current_balance = current_balance
        - CASE OLD.type WHEN 'credit' THEN OLD.amount ELSE -OLD.amount END
      WHERE id = OLD.account_id;
  END IF;
  IF TG_OP IN ('INSERT', 'UPDATE') THEN
    UPDATE accounts
      SET current_balance = current_balance
        + CASE NEW.type WHEN 'credit' THEN NEW.amount ELSE -NEW.amount END
      WHERE id = NEW.account_id;
  END IF;
  RETURN NULL;
END;
$$;
--> statement-breakpoint
CREATE TRIGGER movements_update_account_balance
  AFTER INSERT OR UPDATE OF account_id, amount, type OR DELETE ON movements
  FOR EACH ROW
  EXECUTE FUNCTION finances_update_account_balance();
--> statement-breakpoint

-- System movement types (spec 2.8). Their ids are a contract with the code
-- (FINANCES_SYSTEM_TYPE_IDS in @repo/shared).
INSERT INTO movement_types (id, name, description, color, exclude_from_expense_charts) VALUES
  ('e7f1b48a-be01-48a5-9982-5a4d4025493c', 'Transferencia', 'Traspaso entre cuentas propias', '#6B7280', false),
  ('b3c1d2e4-5f60-4a71-8b92-c3d4e5f60718', 'Rendimientos de inversiones', 'Intereses de CDAs y ajustes de valor de fondos', '#10B981', true)
ON CONFLICT (id) DO NOTHING;
