-- Esquema completo de own-monetary-app, SIN datos.
-- Ensamblado el 2026-12-14 a partir de supabase/schemas/** (no es un pg_dump de la base remota).
-- Pensado para un proyecto de Supabase nuevo y vacío (Postgres 17): necesita los roles anon,
-- authenticated y service_role, los esquemas auth y extensions, auth.users y auth.uid().
-- No correr contra la base existente: los objetos ya están creados.

BEGIN;

CREATE SCHEMA IF NOT EXISTS "extensions";

-- ---------- _cluster/extensions/pgcrypto.sql ----------

CREATE EXTENSION IF NOT EXISTS "pgcrypto" SCHEMA "extensions";

COMMENT ON EXTENSION "pgcrypto" IS 'cryptographic functions';

-- ---------- _cluster/extensions/uuid-ossp.sql ----------

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" SCHEMA "extensions";

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';

-- ---------- public/functions/update_updated_at.sql ----------

CREATE OR REPLACE FUNCTION public.update_updated_at()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  AS $function$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$function$;

GRANT EXECUTE ON FUNCTION "public"."update_updated_at"() TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/update_account_balance.sql ----------

CREATE OR REPLACE FUNCTION public.update_account_balance()
  RETURNS TRIGGER
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
BEGIN
  -- If INSERT or UPDATE, calculate new balance
  IF (TG_OP = 'INSERT') THEN
    UPDATE public.accounts
    SET current_balance = current_balance + 
      CASE 
        WHEN NEW.type = 'credit' THEN NEW.amount
        WHEN NEW.type = 'debit' THEN -NEW.amount
      END
    WHERE id = NEW.account_id;
    
  ELSIF (TG_OP = 'UPDATE') THEN
    -- Revert previous movement
    UPDATE public.accounts
    SET current_balance = current_balance - 
      CASE 
        WHEN OLD.type = 'credit' THEN OLD.amount
        WHEN OLD.type = 'debit' THEN -OLD.amount
      END
    WHERE id = OLD.account_id;
    
    -- Apply new movement
    UPDATE public.accounts
    SET current_balance = current_balance + 
      CASE 
        WHEN NEW.type = 'credit' THEN NEW.amount
        WHEN NEW.type = 'debit' THEN -NEW.amount
      END
    WHERE id = NEW.account_id;
    
  ELSIF (TG_OP = 'DELETE') THEN
    -- Revert deleted movement
    UPDATE public.accounts
    SET current_balance = current_balance - 
      CASE 
        WHEN OLD.type = 'credit' THEN OLD.amount
        WHEN OLD.type = 'debit' THEN -OLD.amount
      END
    WHERE id = OLD.account_id;
    
    RETURN OLD;
  END IF;
  
  RETURN NEW;
END;
$function$;

GRANT EXECUTE ON FUNCTION "public"."update_account_balance"() TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/tables/accounts.sql ----------

CREATE TABLE "public"."accounts" (
  "id"              uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"            character varying(200)   NOT NULL,
  "current_balance" numeric(15,2)            DEFAULT 0.00,
  "created_at"      timestamp with time zone DEFAULT now(),
  "updated_at"      timestamp with time zone DEFAULT now(),
  "color"           character varying(7)     NOT NULL DEFAULT '#6B7280'::character varying,
  "is_primary"      boolean                  NOT NULL DEFAULT false,
  "kind"            text                     NOT NULL DEFAULT 'bank'::text,
  CONSTRAINT "accounts_kind_check" CHECK ((kind = ANY (ARRAY['bank'::text, 'cda'::text, 'mutual_fund'::text]))),
  CONSTRAINT "accounts_pkey" PRIMARY KEY (id),
  CONSTRAINT "check_color_format" CHECK (((color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
  "user_id"         uuid                     DEFAULT auth.uid(),
  CONSTRAINT "accounts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id)
);

ALTER TABLE "public"."accounts"
  ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trigger_accounts_updated_at
  BEFORE UPDATE ON public.accounts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."accounts" TO "anon", "authenticated", "postgres", "service_role";

CREATE POLICY "Users can create in own accounts" ON "public"."accounts"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can delete own accounts" ON "public"."accounts"
  FOR DELETE
  TO PUBLIC
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can update own accounts" ON "public"."accounts"
  FOR UPDATE
  TO PUBLIC
  USING ((auth.uid() = user_id));

CREATE POLICY "Users can view own accounts" ON "public"."accounts"
  FOR SELECT
  TO PUBLIC
  USING ((auth.uid() = user_id));

COMMENT ON COLUMN "public"."accounts"."is_primary" IS 'Cuenta preseleccionada en filtros y formularios. Puede haber más de una por usuario; la app usa la primera por nombre.';

COMMENT ON COLUMN "public"."accounts"."kind" IS 'Tipo de cuenta: bank (cuenta bancaria), cda (certificado de depósito de ahorro; sus datos están en cda_terms) o mutual_fund (fondo mutuo, por cuotapartes).';

-- ---------- public/tables/movement_types.sql ----------

CREATE TABLE "public"."movement_types" (
  "id"                          uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"                        character varying(100)   NOT NULL,
  "description"                 text,
  "created_at"                  timestamp with time zone DEFAULT now(),
  "updated_at"                  timestamp with time zone DEFAULT now(),
  "color"                       character varying(7)     NOT NULL DEFAULT '#6B7280'::character varying,
  "exclude_from_expense_charts" boolean                  NOT NULL DEFAULT false,
  CONSTRAINT "check_color_format" CHECK (((color)::text ~ '^#[0-9A-Fa-f]{6}$'::text)),
  CONSTRAINT "movement_types_name_key" UNIQUE (name),
  CONSTRAINT "movement_types_pkey" PRIMARY KEY (id)
);

ALTER TABLE "public"."movement_types"
  ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trigger_movement_types_updated_at
  BEFORE UPDATE ON public.movement_types
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

CREATE POLICY "movement_types_delete" ON "public"."movement_types"
  FOR DELETE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = 'd70b4515-6934-4111-b329-fbc57df0ce15'::uuid));

CREATE POLICY "movement_types_insert" ON "public"."movement_types"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((( SELECT auth.uid() AS uid) = 'd70b4515-6934-4111-b329-fbc57df0ce15'::uuid));

CREATE POLICY "movement_types_read" ON "public"."movement_types"
  FOR SELECT
  TO "authenticated"
  USING (true);

CREATE POLICY "movement_types_update" ON "public"."movement_types"
  FOR UPDATE
  TO "authenticated"
  USING ((( SELECT auth.uid() AS uid) = 'd70b4515-6934-4111-b329-fbc57df0ce15'::uuid));

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."movement_types" TO "anon", "authenticated", "postgres", "service_role";

COMMENT ON COLUMN "public"."movement_types"."exclude_from_expense_charts" IS 'Si es true, el tipo no aparece en los cards "Gastos por tipo" y "Gastos diarios por tipo" del dashboard. No afecta a saldos, totales ("Egresos"), flujo mensual ni presupuestos.';

-- ---------- public/tables/budgets.sql ----------

CREATE TABLE "public"."budgets" (
  "id"               uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "movement_type_id" uuid                     NOT NULL,
  "amount"           numeric(15,2)            NOT NULL,
  "is_active"        boolean                  NOT NULL DEFAULT true,
  "created_at"       timestamp with time zone DEFAULT now(),
  "updated_at"       timestamp with time zone DEFAULT now(),
  CONSTRAINT "budgets_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "budgets_pkey" PRIMARY KEY (id),
  CONSTRAINT "budgets_movement_type_id_fkey" FOREIGN KEY (movement_type_id) REFERENCES public.movement_types(id) ON DELETE CASCADE,
  "user_id"          uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "budgets_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id),
  CONSTRAINT "budgets_user_movement_type_key" UNIQUE (user_id, movement_type_id)
);

ALTER TABLE "public"."budgets"
  ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trigger_budgets_updated_at
  BEFORE UPDATE ON public.budgets
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."budgets" TO "anon", "authenticated", "postgres", "service_role";

CREATE INDEX idx_budgets_user ON public.budgets USING btree (user_id);

CREATE POLICY "Users can create own budgets" ON "public"."budgets"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can delete own budgets" ON "public"."budgets"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can update own budgets" ON "public"."budgets"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can view own budgets" ON "public"."budgets"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

-- ---------- public/tables/budget_periods.sql ----------

CREATE TABLE "public"."budget_periods" (
  "id"           uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "budget_id"    uuid                     NOT NULL,
  "period_month" date                     NOT NULL,
  "amount"       numeric(15,2)            NOT NULL,
  "created_at"   timestamp with time zone DEFAULT now(),
  "updated_at"   timestamp with time zone DEFAULT now(),
  CONSTRAINT "budget_periods_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "budget_periods_budget_month_key" UNIQUE (budget_id, period_month),
  CONSTRAINT "budget_periods_month_check" CHECK ((period_month = (date_trunc('month'::text, (period_month)::timestamp without time zone))::date)),
  CONSTRAINT "budget_periods_pkey" PRIMARY KEY (id),
  CONSTRAINT "budget_periods_budget_id_fkey" FOREIGN KEY (budget_id) REFERENCES public.budgets(id) ON DELETE CASCADE
);

ALTER TABLE "public"."budget_periods"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_budget_periods_month ON public.budget_periods USING btree (period_month);

CREATE TRIGGER trigger_budget_periods_updated_at
  BEFORE UPDATE ON public.budget_periods
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."budget_periods" TO "anon", "authenticated", "postgres", "service_role";

CREATE POLICY "Users can create periods of own budgets" ON "public"."budget_periods"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_periods.budget_id) AND (b.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "Users can delete periods of own budgets" ON "public"."budget_periods"
  FOR DELETE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_periods.budget_id) AND (b.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "Users can update periods of own budgets" ON "public"."budget_periods"
  FOR UPDATE
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_periods.budget_id) AND (b.user_id = ( SELECT auth.uid() AS uid))))));

CREATE POLICY "Users can view periods of own budgets" ON "public"."budget_periods"
  FOR SELECT
  TO "authenticated"
  USING ((EXISTS ( SELECT 1
   FROM public.budgets b
  WHERE ((b.id = budget_periods.budget_id) AND (b.user_id = ( SELECT auth.uid() AS uid))))));

-- ---------- public/tables/debts.sql ----------

CREATE TABLE "public"."debts" (
  "id"                        uuid                     NOT NULL DEFAULT gen_random_uuid(),
  "name"                      text                     NOT NULL,
  "kind"                      text                     NOT NULL,
  "amount_mode"               text                     NOT NULL,
  "amount"                    numeric(15,2)            NOT NULL,
  "movement_type_id"          uuid                     NOT NULL,
  "first_due_date"            date                     NOT NULL,
  "total_installments"        integer,
  "initial_paid_installments" integer                  NOT NULL DEFAULT 0,
  "is_finished"               boolean                  NOT NULL DEFAULT false,
  "created_at"                timestamp with time zone DEFAULT now(),
  "updated_at"                timestamp with time zone DEFAULT now(),
  CONSTRAINT "debts_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "debts_amount_mode_check" CHECK ((amount_mode = ANY (ARRAY['fixed'::text, 'variable'::text]))),
  CONSTRAINT "debts_installments_check"
    CHECK
    ((((kind = 'service'::text) AND (total_installments IS NULL) AND (initial_paid_installments = 0)) OR ((kind = 'installments'::text) AND (total_installments > 0) AND
    (initial_paid_installments >= 0) AND (initial_paid_installments < total_installments)))),
  CONSTRAINT "debts_kind_check" CHECK ((kind = ANY (ARRAY['service'::text, 'installments'::text]))),
  CONSTRAINT "debts_pkey" PRIMARY KEY (id),
  CONSTRAINT "debts_movement_type_id_fkey" FOREIGN KEY (movement_type_id) REFERENCES public.movement_types(id) ON DELETE RESTRICT,
  "user_id"                   uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "debts_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id)
);

ALTER TABLE "public"."debts"
  ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trigger_debts_updated_at
  BEFORE UPDATE ON public.debts
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."debts" TO "anon", "authenticated", "postgres", "service_role";

CREATE INDEX idx_debts_user ON public.debts USING btree (user_id);

CREATE POLICY "Users can create own debts" ON "public"."debts"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can delete own debts" ON "public"."debts"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can update own debts" ON "public"."debts"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can view own debts" ON "public"."debts"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

-- ---------- public/tables/cda_terms.sql ----------

CREATE TABLE "public"."cda_terms" (
  "account_id"         uuid                     NOT NULL,
  "institution"        text,
  "principal"          numeric(15,2)            NOT NULL,
  "annual_rate"        numeric(7,4)             NOT NULL,
  "start_date"         date                     NOT NULL,
  "maturity_date"      date                     NOT NULL,
  "interest_frequency" text                     NOT NULL,
  "payout_account_id"  uuid,
  "created_at"         timestamp with time zone DEFAULT now(),
  "updated_at"         timestamp with time zone DEFAULT now(),
  CONSTRAINT "cda_terms_account_id_fkey" FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE,
  CONSTRAINT "cda_terms_annual_rate_check" CHECK (((annual_rate > (0)::numeric) AND (annual_rate <= (100)::numeric))),
  CONSTRAINT "cda_terms_dates_check" CHECK ((maturity_date > start_date)),
  CONSTRAINT "cda_terms_frequency_check" CHECK ((interest_frequency = ANY (ARRAY['monthly'::text, 'quarterly'::text, 'semiannual'::text, 'annual'::text, 'at_maturity'::text]))),
  CONSTRAINT "cda_terms_payout_account_id_fkey" FOREIGN KEY (payout_account_id) REFERENCES public.accounts(id) ON DELETE SET NULL,
  CONSTRAINT "cda_terms_pkey" PRIMARY KEY (account_id),
  CONSTRAINT "cda_terms_principal_check" CHECK ((principal > (0)::numeric)),
  "user_id"            uuid                     NOT NULL DEFAULT auth.uid(),
  CONSTRAINT "cda_terms_user_id_fkey" FOREIGN KEY (user_id) REFERENCES auth.users(id)
);

ALTER TABLE "public"."cda_terms"
  ENABLE ROW LEVEL SECURITY;

CREATE TRIGGER trigger_cda_terms_updated_at
  BEFORE UPDATE ON public.cda_terms
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."cda_terms" TO "anon", "authenticated", "postgres", "service_role";

CREATE INDEX idx_cda_terms_user ON public.cda_terms USING btree (user_id);

CREATE POLICY "Users can create own cda_terms" ON "public"."cda_terms"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can delete own cda_terms" ON "public"."cda_terms"
  FOR DELETE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can update own cda_terms" ON "public"."cda_terms"
  FOR UPDATE
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

CREATE POLICY "Users can view own cda_terms" ON "public"."cda_terms"
  FOR SELECT
  TO "authenticated"
  USING ((user_id = ( SELECT auth.uid() AS uid)));

-- ---------- public/tables/movements.sql ----------

CREATE TABLE "public"."movements" (
  "id"                    uuid                        NOT NULL DEFAULT gen_random_uuid(),
  "account_id"            uuid                        NOT NULL,
  "movement_type_id"      uuid                        NOT NULL,
  "date"                  timestamp without time zone NOT NULL DEFAULT LOCALTIMESTAMP,
  "description"           text                        NOT NULL,
  "amount"                numeric(15,2)               NOT NULL,
  "type"                  character varying(10)       NOT NULL,
  "created_at"            timestamp with time zone    DEFAULT now(),
  "updated_at"            timestamp with time zone    DEFAULT now(),
  "external_id"           text,
  "transfer_id"           uuid,
  "debt_id"               uuid,
  "investment_account_id" uuid,
  "fund_unit_value"       numeric(20,6),
  CONSTRAINT "movements_account_id_fkey" FOREIGN KEY (account_id) REFERENCES public.accounts(id) ON DELETE CASCADE,
  CONSTRAINT "movements_amount_check" CHECK ((amount > (0)::numeric)),
  CONSTRAINT "movements_debt_id_fkey" FOREIGN KEY (debt_id) REFERENCES public.debts(id) ON DELETE SET NULL,
  CONSTRAINT "movements_debt_or_transfer_check" CHECK (((debt_id IS NULL) OR (transfer_id IS NULL))),
  CONSTRAINT "movements_fund_unit_value_check" CHECK (((fund_unit_value IS NULL) OR (fund_unit_value > (0)::numeric))),
  CONSTRAINT "movements_investment_account_id_fkey" FOREIGN KEY (investment_account_id) REFERENCES public.accounts(id) ON DELETE SET NULL,
  CONSTRAINT "movements_investment_exclusive_check" CHECK (((investment_account_id IS NULL) OR ((transfer_id IS NULL) AND (debt_id IS NULL)))),
  CONSTRAINT "movements_movement_type_id_fkey" FOREIGN KEY (movement_type_id) REFERENCES public.movement_types(id) ON DELETE RESTRICT,
  CONSTRAINT "movements_pkey" PRIMARY KEY (id),
  CONSTRAINT "movements_type_check" CHECK (((type)::text = ANY ((ARRAY['credit'::character varying, 'debit'::character varying])::text[])))
);

ALTER TABLE "public"."movements"
  ENABLE ROW LEVEL SECURITY;

CREATE INDEX idx_movements_account ON public.movements USING btree (account_id);

CREATE INDEX idx_movements_date ON public.movements USING btree (date);

CREATE INDEX idx_movements_debt ON public.movements USING btree (debt_id);

CREATE INDEX idx_movements_investment_account ON public.movements USING btree (investment_account_id);

CREATE INDEX idx_movements_transfer ON public.movements USING btree (transfer_id);

CREATE INDEX idx_movements_type ON public.movements USING btree (movement_type_id);

CREATE UNIQUE INDEX movements_account_external_id_key ON public.movements USING btree (account_id, external_id);

CREATE TRIGGER trigger_movements_updated_at
  BEFORE UPDATE ON public.movements
  FOR EACH ROW
  EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER trigger_update_account_balance
  AFTER INSERT OR DELETE OR UPDATE ON public.movements
  FOR EACH ROW
  EXECUTE FUNCTION public.update_account_balance();

GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLE "public"."movements" TO "anon", "authenticated", "postgres", "service_role";

CREATE POLICY "Users can delete movements from own accounts" ON "public"."movements"
  FOR DELETE
  TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM public.accounts
  WHERE ((accounts.id = movements.account_id) AND (accounts.user_id = auth.uid())))));

CREATE POLICY "Users can insert movements to own accounts" ON "public"."movements"
  FOR INSERT
  TO "authenticated"
  WITH CHECK ((EXISTS ( SELECT 1
   FROM public.accounts
  WHERE ((accounts.id = movements.account_id) AND (accounts.user_id = auth.uid())))));

CREATE POLICY "Users can update movements from own accounts" ON "public"."movements"
  FOR UPDATE
  TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM public.accounts
  WHERE ((accounts.id = movements.account_id) AND (accounts.user_id = auth.uid())))));

CREATE POLICY "Users can view movements from own accounts" ON "public"."movements"
  FOR SELECT
  TO PUBLIC
  USING ((EXISTS ( SELECT 1
   FROM public.accounts
  WHERE ((accounts.id = movements.account_id) AND (accounts.user_id = auth.uid())))));

COMMENT ON COLUMN "public"."movements"."date" IS 'Fecha y hora local del movimiento (sin zona: la app asume hora de Paraguay). Las filas previas al cambio de tipo quedaron a las 00:00.';

COMMENT ON COLUMN "public"."movements"."fund_unit_value" IS 'Valor cuota del fondo mutuo en este aporte, retiro o ajuste. Las cuotapartes se calculan, no se guardan.';

COMMENT ON COLUMN "public"."movements"."investment_account_id" IS 'Inversión (CDA o fondo mutuo) a la que pertenece este rendimiento: interés de CDA o ajuste de valor de un fondo. Solo se escribe por RPC.';

-- ---------- public/functions/create_cda_interest_payment.sql ----------

CREATE OR REPLACE FUNCTION public.create_cda_interest_payment (
  p_cda_account_id uuid,
  p_account_id     uuid,
  p_amount         numeric,
  p_date           timestamp without time zone,
  p_description    text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_movement_id uuid;
  -- UUID fijo del tipo "Rendimientos de inversiones". Es contrato con lib/constants.ts (investmentReturnMovementTypeId).
  v_type_id     uuid := 'b3c1d2e4-5f60-4a71-8b92-c3d4e5f60718';
begin
  if (select count(*) from public.accounts
      where id = p_cda_account_id
        and user_id = (select auth.uid())
        and kind = 'cda') <> 1 then
    raise exception 'El CDA no existe o no te pertenece';
  end if;

  if (select count(*) from public.accounts
      where id = p_account_id
        and user_id = (select auth.uid())
        and kind = 'bank') <> 1 then
    raise exception 'La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  insert into public.movements (account_id, movement_type_id, date, description, amount, type, investment_account_id)
  values (p_account_id, v_type_id, p_date, p_description, p_amount, 'credit', p_cda_account_id)
  returning id into v_movement_id;

  return v_movement_id;
end;
$function$;

GRANT EXECUTE
  ON FUNCTION "public"."create_cda_interest_payment"(uuid, uuid, numeric, timestamp WITHOUT time zone, text)
  TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/create_debt_payment.sql ----------

CREATE OR REPLACE FUNCTION public.create_debt_payment (
  p_debt_id     uuid,
  p_account_id  uuid,
  p_amount      numeric,
  p_date        timestamp without time zone,
  p_description text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_movement_id uuid;
  v_debt public.debts;
  v_payments_count bigint;
begin
  select * into v_debt
  from public.debts
  where id = p_debt_id and user_id = (select auth.uid());

  if v_debt.id is null then
    raise exception 'La deuda no existe o no te pertenece';
  end if;

  if (select count(*) from public.accounts
      where id = p_account_id
        and user_id = (select auth.uid())) <> 1 then
    raise exception 'La cuenta no existe o no te pertenece';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  select count(*) into v_payments_count
  from public.movements m
  join public.accounts a on a.id = m.account_id
  where m.debt_id = v_debt.id
    and a.user_id = (select auth.uid())
    and m.transfer_id is null;

  if v_debt.is_finished
    or (
      v_debt.kind = 'installments'
      and (v_debt.initial_paid_installments + v_payments_count::int) >= v_debt.total_installments
    )
  then
    raise exception 'La deuda ya está finalizada';
  end if;

  insert into public.movements (account_id, movement_type_id, date, description, amount, type, debt_id)
  values (p_account_id, v_debt.movement_type_id, p_date, p_description, p_amount, 'debit', v_debt.id)
  returning id into v_movement_id;

  return v_movement_id;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."create_debt_payment"(uuid, uuid, numeric, timestamp WITHOUT time zone, text) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/create_fund_operation.sql ----------

CREATE OR REPLACE FUNCTION public.create_fund_operation (
  p_fund_account_id uuid,
  p_bank_account_id uuid,
  p_direction       text,
  p_amount          numeric,
  p_unit_value      numeric,
  p_date            timestamp without time zone,
  p_description     text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_transfer_id uuid;
  v_units       numeric;
begin
  if (select count(*) from public.accounts
      where id = p_fund_account_id
        and user_id = (select auth.uid())
        and kind = 'mutual_fund') <> 1 then
    raise exception 'El fondo no existe o no te pertenece';
  end if;

  if (select count(*) from public.accounts
      where id = p_bank_account_id
        and user_id = (select auth.uid())
        and kind = 'bank') <> 1 then
    raise exception 'La cuenta no existe, no te pertenece o no es una cuenta bancaria';
  end if;

  if p_direction is null or p_direction not in ('in', 'out') then
    raise exception 'La dirección debe ser aporte o retiro';
  end if;

  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;

  if p_unit_value is null or p_unit_value <= 0 then
    raise exception 'El valor cuota debe ser mayor a cero';
  end if;

  if p_direction = 'out' then
    select coalesce(sum(
      case when m.type = 'credit' then m.amount else -m.amount end / m.fund_unit_value
    ), 0)
    into v_units
    from public.movements m
    where m.account_id = p_fund_account_id
      and m.investment_account_id is null
      and m.fund_unit_value is not null;

    if p_amount / p_unit_value > v_units then
      raise exception 'El retiro supera las cuotapartes del fondo';
    end if;
  end if;

  if p_direction = 'in' then
    v_transfer_id := public.create_transfer(p_bank_account_id, p_fund_account_id, p_amount, p_date, p_description);
  else
    v_transfer_id := public.create_transfer(p_fund_account_id, p_bank_account_id, p_amount, p_date, p_description);
  end if;

  update public.movements
  set fund_unit_value = p_unit_value
  where transfer_id = v_transfer_id
    and account_id = p_fund_account_id;

  return v_transfer_id;
end;
$function$;

GRANT EXECUTE
  ON FUNCTION "public"."create_fund_operation"(uuid, uuid, text, numeric, numeric, timestamp WITHOUT time zone, text)
  TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/create_investment.sql ----------

CREATE OR REPLACE FUNCTION public.create_investment (
  p_account_id         uuid,
  p_name               text,
  p_color              text,
  p_kind               text,
  p_institution        text,
  p_principal          numeric,
  p_annual_rate        numeric,
  p_start_date         date,
  p_maturity_date      date,
  p_interest_frequency text,
  p_payout_account_id  uuid,
  p_funding_account_id uuid
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_account_id uuid;
  v_is_new     boolean := p_account_id is null;
begin
  if p_kind is null or p_kind not in ('cda', 'mutual_fund') then
    raise exception 'El tipo de inversión debe ser CDA o fondo mutuo';
  end if;

  if p_kind = 'cda' then
    if p_principal is null or p_principal <= 0 then
      raise exception 'El capital debe ser mayor a cero';
    end if;
    if p_annual_rate is null or p_annual_rate <= 0 or p_annual_rate > 100 then
      raise exception 'La tasa debe estar entre 0 y 100';
    end if;
    if p_start_date is null or p_maturity_date is null or p_maturity_date <= p_start_date then
      raise exception 'El vencimiento debe ser posterior al inicio';
    end if;
    if p_interest_frequency is null
       or p_interest_frequency not in ('monthly', 'quarterly', 'semiannual', 'annual', 'at_maturity') then
      raise exception 'Frecuencia de pago inválida';
    end if;
    if p_payout_account_id is null
       or (select count(*) from public.accounts
           where id = p_payout_account_id
             and user_id = (select auth.uid())
             and kind = 'bank') <> 1 then
      raise exception 'La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria';
    end if;
    if v_is_new and (p_funding_account_id is null
       or (select count(*) from public.accounts
           where id = p_funding_account_id
             and user_id = (select auth.uid())
             and kind = 'bank') <> 1) then
      raise exception 'La cuenta de origen no existe, no te pertenece o no es una cuenta bancaria';
    end if;
  end if;

  if v_is_new then
    insert into public.accounts (name, color, kind, is_primary)
    values (p_name, p_color, p_kind, false)
    returning id into v_account_id;
  else
    update public.accounts
    set name = p_name, color = p_color, kind = p_kind, is_primary = false
    where id = p_account_id
      and user_id = (select auth.uid())
      and kind = 'bank'
    returning id into v_account_id;

    if v_account_id is null then
      raise exception 'La cuenta no existe, no te pertenece o ya es una inversión';
    end if;
  end if;

  if p_kind = 'cda' then
    insert into public.cda_terms (
      account_id, institution, principal, annual_rate, start_date, maturity_date,
      interest_frequency, payout_account_id
    )
    values (
      v_account_id, nullif(trim(p_institution), ''), p_principal, p_annual_rate, p_start_date,
      p_maturity_date, p_interest_frequency, p_payout_account_id
    );

    if v_is_new then
      perform public.create_transfer(
        p_funding_account_id, v_account_id, p_principal, p_start_date::timestamp, 'Capital CDA ' || p_name
      );
    end if;
  end if;

  return v_account_id;
end;
$function$;

GRANT EXECUTE
  ON FUNCTION "public"."create_investment"(uuid, text, text, text, text, numeric, numeric, date, date, text, uuid, uuid)
  TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/create_transfer.sql ----------

CREATE OR REPLACE FUNCTION public.create_transfer (
  p_from_account_id uuid,
  p_to_account_id   uuid,
  p_amount          numeric,
  p_date            timestamp without time zone,
  p_description     text
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_transfer_id uuid := gen_random_uuid();
  -- UUID con el id fijo de movement_types para transferencias. Ver docs/plans/transfers-implementation.md.
  v_type_id     uuid := 'e7f1b48a-be01-48a5-9982-5a4d4025493c';
begin
  if p_from_account_id = p_to_account_id then
    raise exception 'La cuenta de destino debe ser distinta a la de origen';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;
  if (select count(*) from public.accounts
      where id in (p_from_account_id, p_to_account_id)
        and user_id = (select auth.uid())) <> 2 then
    raise exception 'Cuenta de origen o destino inválida';
  end if;

  insert into public.movements (account_id, movement_type_id, date, description, amount, type, transfer_id)
  values (p_from_account_id, v_type_id, p_date, p_description, p_amount, 'debit', v_transfer_id),
         (p_to_account_id,   v_type_id, p_date, p_description, p_amount, 'credit', v_transfer_id);

  return v_transfer_id;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."create_transfer"(uuid, uuid, numeric, timestamp WITHOUT time zone, text) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/delete_transfer.sql ----------

CREATE OR REPLACE FUNCTION public.delete_transfer (
  p_transfer_id uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_rows integer;
begin
  delete from public.movements where transfer_id = p_transfer_id;
  get diagnostics v_rows = row_count;
  if v_rows = 0 then
    raise exception 'Transferencia no encontrada';
  end if;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."delete_transfer"(uuid) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/ensure_budget_periods.sql ----------

CREATE OR REPLACE FUNCTION public.ensure_budget_periods (
  p_month date DEFAULT NULL::date
)
  RETURNS integer
  LANGUAGE sql
  SET search_path TO ''
  AS $function$
  with target as (
    select least(
      date_trunc('month', coalesce(p_month, current_date)::timestamp)::date,
      date_trunc('month', current_date::timestamp)::date
    ) as month_end
  ),
  inserted as (
    insert into public.budget_periods (budget_id, period_month, amount)
    select b.id, m.month::date, b.amount
    from public.budgets b
    cross join target t
    cross join lateral generate_series(
      date_trunc('month', b.created_at)::date,
      t.month_end,
      interval '1 month'
    ) as m(month)
    where b.user_id = (select auth.uid())
      and b.is_active
    on conflict (budget_id, period_month) do nothing
    returning 1
  )
  select count(*)::integer from inserted;
$function$;

GRANT EXECUTE ON FUNCTION "public"."ensure_budget_periods"(date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_budget_history.sql ----------

CREATE OR REPLACE FUNCTION public.get_budget_history (
  p_budget_id uuid,
  p_months    integer DEFAULT 12
)
  RETURNS TABLE (
    period_month date,
    amount_limit bigint,
    spent        bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select
    bp.period_month,
    bp.amount::bigint             as amount_limit,
    coalesce(s.spent, 0)::bigint  as spent
  from public.budget_periods bp
  join public.budgets b on b.id = bp.budget_id
  left join lateral (
    select sum(m.amount) as spent
    from public.movements m
    join public.accounts a on a.id = m.account_id
    where m.movement_type_id = b.movement_type_id
      and a.user_id = (select auth.uid())
      and m.type = 'debit'
      and m.transfer_id is null
      and m.date >= bp.period_month
      and m.date <  (bp.period_month + interval '1 month')::date
  ) s on true
  where bp.budget_id = p_budget_id
    and b.user_id = (select auth.uid())
  order by bp.period_month desc
  limit p_months;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_budget_history"(uuid, integer) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_budget_status.sql ----------

CREATE OR REPLACE FUNCTION public.get_budget_status (
  p_month date DEFAULT NULL::date
)
  RETURNS TABLE (
    budget_id        uuid,
    movement_type_id uuid,
    name             text,
    color            text,
    amount_limit     bigint,
    spent            bigint,
    is_active        boolean
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  with target as (
    select date_trunc('month', coalesce(p_month, current_date)::timestamp)::date as month_start
  )
  select
    b.id,
    b.movement_type_id,
    mt.name,
    mt.color,
    coalesce(bp.amount, b.amount)::bigint as amount_limit,
    coalesce(s.spent, 0)::bigint          as spent,
    b.is_active
  from public.budgets b
  cross join target t
  join public.movement_types mt on mt.id = b.movement_type_id
  left join public.budget_periods bp
    on bp.budget_id = b.id and bp.period_month = t.month_start
  left join lateral (
    select sum(m.amount) as spent
    from public.movements m
    join public.accounts a on a.id = m.account_id
    where m.movement_type_id = b.movement_type_id
      and a.user_id = (select auth.uid())
      and m.type = 'debit'
      and m.transfer_id is null
      and m.date >= t.month_start
      and m.date <  (t.month_start + interval '1 month')::date
  ) s on true
  where b.user_id = (select auth.uid())
  order by mt.name;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_budget_status"(date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_daily_expenses_by_movement_type.sql ----------

CREATE OR REPLACE FUNCTION public.get_daily_expenses_by_movement_type (
  p_start_date date,
  p_end_date   date,
  p_account_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    movement_type_id uuid,
    name             text,
    color            text,
    total            bigint,
    days             date[],
    amounts          bigint[]
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  with by_day as (
    select
      mt.id                                as movement_type_id,
      mt.name                               as name,
      mt.color                              as color,
      date_trunc('day', m.date)::date       as day,
      sum(m.amount)::bigint                 as amount
    from public.movements m
    join public.accounts a on a.id = m.account_id
    join public.movement_types mt on mt.id = m.movement_type_id
    where m.type = 'debit'
      and m.transfer_id is null
      and not mt.exclude_from_expense_charts
      and a.user_id = (select auth.uid())
      and (p_account_id is null or m.account_id = p_account_id)
      and m.date >= p_start_date
      and m.date < (p_end_date + interval '1 day')
    group by mt.id, mt.name, mt.color, date_trunc('day', m.date)::date
  )
  select
    movement_type_id,
    name,
    color,
    sum(amount)::bigint                            as total,
    array_agg(day    order by day)                 as days,
    array_agg(amount order by day)                  as amounts
  from by_day
  group by movement_type_id, name, color
  order by total desc;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_daily_expenses_by_movement_type"(date, date, uuid) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_debts_status.sql ----------

CREATE OR REPLACE FUNCTION public.get_debts_status (
  p_debt_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    id                        uuid,
    user_id                   uuid,
    name                      text,
    kind                      text,
    amount_mode               text,
    amount                    numeric,
    movement_type_id          uuid,
    movement_type_name        text,
    movement_type_color       text,
    first_due_date            date,
    total_installments        integer,
    initial_paid_installments integer,
    is_finished               boolean,
    created_at                timestamp with time zone,
    updated_at                timestamp with time zone,
    payments_count            bigint,
    paid_amount               bigint,
    paid_installments         integer,
    remaining_installments    integer,
    remaining_amount          bigint,
    finished                  boolean,
    next_due_date             date
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select
    d.id,
    d.user_id,
    d.name,
    d.kind,
    d.amount_mode,
    d.amount,
    d.movement_type_id,
    mt.name as movement_type_name,
    mt.color as movement_type_color,
    d.first_due_date,
    d.total_installments,
    d.initial_paid_installments,
    d.is_finished,
    d.created_at,
    d.updated_at,
    coalesce(s.payments_count, 0) as payments_count,
    coalesce(s.paid_amount, 0) as paid_amount,
    case when d.kind = 'installments'
      then d.initial_paid_installments + coalesce(s.payments_count, 0)::int
      else null
    end as paid_installments,
    case when d.kind = 'installments'
      then greatest(
        d.total_installments - (d.initial_paid_installments + coalesce(s.payments_count, 0)::int),
        0
      )
      else null
    end as remaining_installments,
    case when d.kind = 'installments'
      then greatest(
        d.total_installments - (d.initial_paid_installments + coalesce(s.payments_count, 0)::int),
        0
      ) * d.amount::bigint
      else null
    end as remaining_amount,
    (
      d.is_finished
      or (
        d.kind = 'installments'
        and (d.initial_paid_installments + coalesce(s.payments_count, 0)::int) >= d.total_installments
      )
    ) as finished,
    case when (
      d.is_finished
      or (
        d.kind = 'installments'
        and (d.initial_paid_installments + coalesce(s.payments_count, 0)::int) >= d.total_installments
      )
    )
      then null
      -- Siempre desde first_due_date, nunca encadenado mes a mes (ver plan, 1.3).
      else (d.first_due_date + make_interval(months => coalesce(s.payments_count, 0)::int))::date
    end as next_due_date
  from public.debts d
  join public.movement_types mt on mt.id = d.movement_type_id
  left join lateral (
    select
      count(*) as payments_count,
      coalesce(sum(m.amount), 0) as paid_amount
    from public.movements m
    join public.accounts a on a.id = m.account_id
    where m.debt_id = d.id
      and a.user_id = (select auth.uid())
      and m.transfer_id is null
  ) s on true
  where d.user_id = (select auth.uid())
    and (p_debt_id is null or d.id = p_debt_id)
  order by
    (
      d.is_finished
      or (
        d.kind = 'installments'
        and (d.initial_paid_installments + coalesce(s.payments_count, 0)::int) >= d.total_installments
      )
    ) asc,
    case when (
      d.is_finished
      or (
        d.kind = 'installments'
        and (d.initial_paid_installments + coalesce(s.payments_count, 0)::int) >= d.total_installments
      )
    )
      then null
      else (d.first_due_date + make_interval(months => coalesce(s.payments_count, 0)::int))::date
    end asc,
    d.name asc;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_debts_status"(uuid) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_expenses_by_movement_type.sql ----------

CREATE OR REPLACE FUNCTION public.get_expenses_by_movement_type (
  p_account_id uuid DEFAULT NULL::uuid,
  p_start_date date DEFAULT NULL::date,
  p_end_date   date DEFAULT NULL::date
)
  RETURNS TABLE (
    movement_type_id uuid,
    name             text,
    color            text,
    total            bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select mt.id, mt.name, mt.color, sum(m.amount)::bigint as total
  from public.movements m
  join public.accounts a on a.id = m.account_id
  join public.movement_types mt on mt.id = m.movement_type_id
  where m.type = 'debit'
    and m.transfer_id is null
    and not mt.exclude_from_expense_charts
    and a.user_id = (select auth.uid())
    and (p_account_id is null or m.account_id = p_account_id)
    and (p_start_date is null or m.date >= p_start_date)
    and (p_end_date   is null or m.date < (p_end_date + interval '1 day'))
  group by mt.id, mt.name, mt.color
  order by total desc;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_expenses_by_movement_type"(uuid, date, date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_investments_status.sql ----------

CREATE OR REPLACE FUNCTION public.get_investments_status (
  p_account_id uuid DEFAULT NULL::uuid
)
  RETURNS TABLE (
    account_id                uuid,
    name                      text,
    color                     text,
    kind                      text,
    current_balance           bigint,
    institution               text,
    principal                 bigint,
    annual_rate               numeric,
    start_date                date,
    maturity_date             date,
    interest_frequency        text,
    payout_account_id         uuid,
    payout_account_name       text,
    returns_total             bigint,
    interest_payments_count   integer,
    next_interest_date        date,
    fund_units                numeric,
    fund_net_invested         bigint,
    fund_missing_unit_values  integer,
    fund_last_unit_value      numeric,
    fund_last_unit_value_date timestamp without time zone
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select
    a.id as account_id,
    a.name::text,
    a.color::text,
    a.kind,
    coalesce(a.current_balance, 0)::bigint as current_balance,
    t.institution,
    t.principal::bigint,
    t.annual_rate,
    t.start_date,
    t.maturity_date,
    t.interest_frequency,
    t.payout_account_id,
    pa.name::text as payout_account_name,
    coalesce(r.returns_total, 0)::bigint as returns_total,
    coalesce(r.payments_count, 0)::int as interest_payments_count,
    case
      when a.kind <> 'cda' then null
      when t.interest_frequency = 'at_maturity' then
        case when coalesce(r.payments_count, 0) = 0 then t.maturity_date else null end
      else
        case
          -- Siempre desde start_date, nunca encadenado mes a mes (31/01 + 1 mes = 28/02).
          when (t.start_date + make_interval(
            months => (coalesce(r.payments_count, 0)::int + 1) * (
              case t.interest_frequency
                when 'monthly' then 1
                when 'quarterly' then 3
                when 'semiannual' then 6
                else 12
              end)
          ))::date > t.maturity_date then null
          else (t.start_date + make_interval(
            months => (coalesce(r.payments_count, 0)::int + 1) * (
              case t.interest_frequency
                when 'monthly' then 1
                when 'quarterly' then 3
                when 'semiannual' then 6
                else 12
              end)
          ))::date
        end
    end as next_interest_date,
    case when a.kind = 'mutual_fund' then coalesce(f.units, 0) else null end as fund_units,
    case when a.kind = 'mutual_fund' then coalesce(f.net_invested, 0)::bigint else null end as fund_net_invested,
    case when a.kind = 'mutual_fund' then coalesce(f.missing, 0)::int else null end as fund_missing_unit_values,
    case when a.kind = 'mutual_fund' then lv.fund_unit_value else null end as fund_last_unit_value,
    case when a.kind = 'mutual_fund' then lv.date else null end as fund_last_unit_value_date
  from public.accounts a
  left join public.cda_terms t on t.account_id = a.id
  left join public.accounts pa on pa.id = t.payout_account_id
  left join lateral (
    select
      sum(case when m.type = 'credit' then m.amount else -m.amount end) as returns_total,
      count(*) as payments_count
    from public.movements m
    where m.investment_account_id = a.id
  ) r on true
  left join lateral (
    select
      sum(
        case when m.type = 'credit' then m.amount else -m.amount end / m.fund_unit_value
      ) filter (where m.fund_unit_value is not null) as units,
      sum(case when m.type = 'credit' then m.amount else -m.amount end) as net_invested,
      count(*) filter (where m.fund_unit_value is null) as missing
    from public.movements m
    where m.account_id = a.id
      and m.investment_account_id is null
  ) f on true
  left join lateral (
    select m.fund_unit_value, m.date
    from public.movements m
    where m.account_id = a.id
      and m.fund_unit_value is not null
    order by m.date desc, m.created_at desc
    limit 1
  ) lv on true
  where a.user_id = (select auth.uid())
    and a.kind <> 'bank'
    and (p_account_id is null or a.id = p_account_id)
  order by a.name asc;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_investments_status"(uuid) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_monthly_flow.sql ----------

CREATE OR REPLACE FUNCTION public.get_monthly_flow (
  p_account_id uuid DEFAULT NULL::uuid,
  p_start_date date DEFAULT NULL::date,
  p_end_date   date DEFAULT NULL::date
)
  RETURNS TABLE (
    month   date,
    income  bigint,
    expense bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select
    date_trunc('month', m.date)::date as month,
    coalesce(sum(m.amount) filter (where m.type = 'credit'), 0)::bigint as income,
    coalesce(sum(m.amount) filter (where m.type = 'debit'),  0)::bigint as expense
  from public.movements m
  join public.accounts a on a.id = m.account_id
  where a.user_id = (select auth.uid())
    and m.transfer_id is null
    and (p_account_id is null or m.account_id = p_account_id)
    and (p_start_date is null or m.date >= p_start_date)
    and (p_end_date   is null or m.date < (p_end_date + interval '1 day'))
  group by 1
  order by 1;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_monthly_flow"(uuid, date, date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_movements_totals.sql ----------

CREATE OR REPLACE FUNCTION public.get_movements_totals (
  p_account_id       uuid DEFAULT NULL::uuid,
  p_movement_type_id uuid DEFAULT NULL::uuid,
  p_start_date       date DEFAULT NULL::date,
  p_end_date         date DEFAULT NULL::date
)
  RETURNS TABLE (
    income  bigint,
    expense bigint
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  select
    coalesce(sum(m.amount) filter (where m.type = 'credit'), 0)::bigint as income,
    coalesce(sum(m.amount) filter (where m.type = 'debit'),  0)::bigint as expense
  from public.movements m
  join public.accounts a on a.id = m.account_id
  where a.user_id = (select auth.uid())
    and (m.transfer_id is null or p_account_id is not null)
    and (p_account_id       is null or m.account_id       = p_account_id)
    and (p_movement_type_id is null or m.movement_type_id = p_movement_type_id)
    and (p_start_date is null or m.date >= p_start_date)
    and (p_end_date   is null or m.date < (p_end_date + interval '1 day'));
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_movements_totals"(uuid, uuid, date, date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/register_fund_valuation.sql ----------

CREATE OR REPLACE FUNCTION public.register_fund_valuation (
  p_account_id uuid,
  p_unit_value numeric,
  p_date       timestamp without time zone
)
  RETURNS uuid
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_movement_id uuid;
  v_balance     numeric;
  v_missing     integer;
  v_last_date   timestamp without time zone;
  v_units       numeric;
  v_target      numeric;
  v_diff        numeric;
  -- UUID fijo del tipo "Rendimientos de inversiones". Es contrato con lib/constants.ts (investmentReturnMovementTypeId).
  v_type_id     uuid := 'b3c1d2e4-5f60-4a71-8b92-c3d4e5f60718';
begin
  select current_balance into v_balance
  from public.accounts
  where id = p_account_id
    and user_id = (select auth.uid())
    and kind = 'mutual_fund';

  if not found then
    raise exception 'El fondo no existe o no te pertenece';
  end if;

  if p_unit_value is null or p_unit_value <= 0 then
    raise exception 'El valor cuota debe ser mayor a cero';
  end if;

  -- Aportes y retiros del fondo (incluye transferencias: ver docs/database.md, Inversiones).
  select
    count(*) filter (where m.fund_unit_value is null),
    max(m.date),
    coalesce(sum(
      case when m.type = 'credit' then m.amount else -m.amount end / m.fund_unit_value
    ) filter (where m.fund_unit_value is not null), 0)
  into v_missing, v_last_date, v_units
  from public.movements m
  where m.account_id = p_account_id
    and m.investment_account_id is null;

  if v_missing > 0 then
    raise exception 'Hay aportes o retiros sin valor cuota';
  end if;

  if v_last_date is not null and p_date < v_last_date then
    raise exception 'La fecha no puede ser anterior al último aporte o retiro';
  end if;

  v_target := round(v_units * p_unit_value, 0);
  v_diff := v_target - coalesce(v_balance, 0);

  if v_diff = 0 then
    raise exception 'El valor del fondo no cambió';
  end if;

  insert into public.movements (
    account_id, movement_type_id, date, description, amount, type, investment_account_id, fund_unit_value
  )
  values (
    p_account_id, v_type_id, p_date, 'Actualización de valor cuota', abs(v_diff),
    case when v_diff > 0 then 'credit' else 'debit' end,
    p_account_id, p_unit_value
  )
  returning id into v_movement_id;

  return v_movement_id;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."register_fund_valuation"(uuid, numeric, timestamp WITHOUT time zone) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/update_investment.sql ----------

CREATE OR REPLACE FUNCTION public.update_investment (
  p_account_id         uuid,
  p_name               text,
  p_color              text,
  p_institution        text,
  p_principal          numeric,
  p_annual_rate        numeric,
  p_start_date         date,
  p_maturity_date      date,
  p_interest_frequency text,
  p_payout_account_id  uuid
)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_kind text;
begin
  select kind into v_kind
  from public.accounts
  where id = p_account_id
    and user_id = (select auth.uid())
    and kind <> 'bank';

  if v_kind is null then
    raise exception 'La inversión no existe o no te pertenece';
  end if;

  if v_kind = 'cda' then
    if p_principal is null or p_principal <= 0 then
      raise exception 'El capital debe ser mayor a cero';
    end if;
    if p_annual_rate is null or p_annual_rate <= 0 or p_annual_rate > 100 then
      raise exception 'La tasa debe estar entre 0 y 100';
    end if;
    if p_start_date is null or p_maturity_date is null or p_maturity_date <= p_start_date then
      raise exception 'El vencimiento debe ser posterior al inicio';
    end if;
    if p_interest_frequency is null
       or p_interest_frequency not in ('monthly', 'quarterly', 'semiannual', 'annual', 'at_maturity') then
      raise exception 'Frecuencia de pago inválida';
    end if;
    if p_payout_account_id is null
       or (select count(*) from public.accounts
           where id = p_payout_account_id
             and user_id = (select auth.uid())
             and kind = 'bank') <> 1 then
      raise exception 'La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria';
    end if;
  end if;

  update public.accounts
  set name = p_name, color = p_color
  where id = p_account_id;

  if v_kind = 'cda' then
    update public.cda_terms
    set institution = nullif(trim(p_institution), ''),
        principal = p_principal,
        annual_rate = p_annual_rate,
        start_date = p_start_date,
        maturity_date = p_maturity_date,
        interest_frequency = p_interest_frequency,
        payout_account_id = p_payout_account_id
    where account_id = p_account_id;
  end if;
end;
$function$;

GRANT EXECUTE
  ON FUNCTION "public"."update_investment"(uuid, text, text, text, numeric, numeric, date, date, text, uuid)
  TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/update_transfer.sql ----------

CREATE OR REPLACE FUNCTION public.update_transfer (
  p_transfer_id     uuid,
  p_from_account_id uuid,
  p_to_account_id   uuid,
  p_amount          numeric,
  p_date            timestamp without time zone,
  p_description     text
)
  RETURNS void
  LANGUAGE plpgsql
  SET search_path TO ''
  AS $function$
declare
  v_rows integer;
begin
  if p_from_account_id = p_to_account_id then
    raise exception 'La cuenta de destino debe ser distinta a la de origen';
  end if;
  if p_amount is null or p_amount <= 0 then
    raise exception 'El monto debe ser mayor a cero';
  end if;
  if (select count(*) from public.accounts
      where id in (p_from_account_id, p_to_account_id)
        and user_id = (select auth.uid())) <> 2 then
    raise exception 'Cuenta de origen o destino inválida';
  end if;

  update public.movements
  set account_id = p_from_account_id, amount = p_amount, date = p_date, description = p_description
  where transfer_id = p_transfer_id and type = 'debit';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Transferencia no encontrada';
  end if;

  update public.movements
  set account_id = p_to_account_id, amount = p_amount, date = p_date, description = p_description
  where transfer_id = p_transfer_id and type = 'credit';
  get diagnostics v_rows = row_count;
  if v_rows <> 1 then
    raise exception 'Transferencia no encontrada';
  end if;
end;
$function$;

GRANT EXECUTE ON FUNCTION "public"."update_transfer"(uuid, uuid, uuid, numeric, timestamp WITHOUT time zone, text) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/functions/get_debts_month_status.sql ----------

CREATE OR REPLACE FUNCTION public.get_debts_month_status (
  p_month date
)
  RETURNS TABLE (
    debt_id                uuid,
    name                   text,
    kind                   text,
    amount_mode            text,
    amount                 numeric,
    movement_type_color    text,
    total_installments     integer,
    finished               boolean,
    due_date               date,
    due_installment_number integer,
    due_paid               boolean,
    overdue_count          integer,
    month_paid_amount      bigint,
    month_payments_count   bigint,
    next_due_date          date
  )
  LANGUAGE sql
  STABLE
  SET search_path TO ''
  AS $function$
  with bounds as (
    select
      date_trunc('month', p_month)::date as m_start,
      (date_trunc('month', p_month) + interval '1 month')::date as m_end
  ),
  base as (
    select
      d.id,
      d.name,
      d.kind,
      d.amount_mode,
      d.amount,
      mt.color as movement_type_color,
      d.first_due_date,
      d.total_installments,
      d.initial_paid_installments,
      coalesce(s.payments_count, 0)::int as payments_count,
      coalesce(mp.month_paid_amount, 0)::bigint as month_paid_amount,
      coalesce(mp.month_payments_count, 0)::bigint as month_payments_count,
      (
        (extract(year from b.m_start)::int - extract(year from d.first_due_date)::int) * 12
        + (extract(month from b.m_start)::int - extract(month from d.first_due_date)::int)
      ) as k_m,
      case when d.kind = 'installments'
        then d.total_installments - d.initial_paid_installments
        else null
      end as n,
      (
        d.is_finished
        or (
          d.kind = 'installments'
          and (d.initial_paid_installments + coalesce(s.payments_count, 0)::int) >= d.total_installments
        )
      ) as finished
    from public.debts d
    cross join bounds b
    join public.movement_types mt on mt.id = d.movement_type_id
    left join lateral (
      select count(*) as payments_count
      from public.movements m
      join public.accounts a on a.id = m.account_id
      where m.debt_id = d.id
        and a.user_id = (select auth.uid())
        and m.transfer_id is null
    ) s on true
    left join lateral (
      select
        count(*) as month_payments_count,
        coalesce(sum(m.amount), 0) as month_paid_amount
      from public.movements m
      join public.accounts a on a.id = m.account_id
      where m.debt_id = d.id
        and a.user_id = (select auth.uid())
        and m.transfer_id is null
        and m.date >= b.m_start
        and m.date < b.m_end
    ) mp on true
    where d.user_id = (select auth.uid())
  ),
  computed as (
    select
      c.*,
      -- Una deuda finalizada a mano no tiene vencimiento pendiente en el mes (sí uno cubierto).
      (
        c.k_m >= 0
        and (c.n is null or c.k_m < c.n)
        and (not c.finished or c.k_m < c.payments_count)
      ) as has_due,
      case when c.finished
        then 0
        else greatest(coalesce(least(c.k_m, c.n), c.k_m) - c.payments_count, 0)
      end as overdue
    from base c
  )
  select
    c.id as debt_id,
    c.name,
    c.kind,
    c.amount_mode,
    c.amount,
    c.movement_type_color,
    c.total_installments,
    c.finished,
    case when c.has_due
      then (c.first_due_date + make_interval(months => c.k_m))::date
      else null
    end as due_date,
    case when c.has_due and c.kind = 'installments'
      then c.initial_paid_installments + c.k_m + 1
      else null
    end as due_installment_number,
    (c.has_due and c.k_m < c.payments_count) as due_paid,
    c.overdue::int as overdue_count,
    c.month_paid_amount,
    c.month_payments_count,
    case when c.finished
      then null
      else (c.first_due_date + make_interval(months => c.payments_count))::date
    end as next_due_date
  from computed c
  where c.month_payments_count > 0
    or c.has_due
    or c.overdue > 0
  order by
    ((c.has_due and c.k_m >= c.payments_count) or c.overdue > 0) desc,
    case when c.has_due
      then (c.first_due_date + make_interval(months => c.k_m))::date
      else null
    end asc nulls last,
    c.name asc;
$function$;

GRANT EXECUTE ON FUNCTION "public"."get_debts_month_status"(date) TO PUBLIC, "anon", "authenticated", "postgres", "service_role";

-- ---------- public/default_privileges.sql ----------

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT SELECT, UPDATE, USAGE ON SEQUENCES TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" REVOKE ALL ON FUNCTIONS FROM PUBLIC;

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT EXECUTE ON FUNCTIONS TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT EXECUTE ON FUNCTIONS TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT EXECUTE ON FUNCTIONS TO "service_role";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLES TO "anon";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLES TO "authenticated";

ALTER DEFAULT PRIVILEGES FOR ROLE "postgres" IN SCHEMA "public" GRANT DELETE, INSERT, MAINTAIN, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE ON TABLES TO "service_role";

-- ---------- public/schema.sql ----------

COMMENT ON SCHEMA "public" IS 'standard public schema';

REVOKE ALL ON SCHEMA "public" FROM PUBLIC;

GRANT USAGE ON SCHEMA "public" TO PUBLIC;

REVOKE ALL ON SCHEMA "public" FROM "anon";

GRANT USAGE ON SCHEMA "public" TO "anon";

REVOKE ALL ON SCHEMA "public" FROM "authenticated";

GRANT USAGE ON SCHEMA "public" TO "authenticated";

REVOKE ALL ON SCHEMA "public" FROM "pg_database_owner";

GRANT CREATE, USAGE ON SCHEMA "public" TO "pg_database_owner";

REVOKE ALL ON SCHEMA "public" FROM "postgres";

GRANT USAGE ON SCHEMA "public" TO "postgres";

REVOKE ALL ON SCHEMA "public" FROM "service_role";

GRANT USAGE ON SCHEMA "public" TO "service_role";

COMMIT;
