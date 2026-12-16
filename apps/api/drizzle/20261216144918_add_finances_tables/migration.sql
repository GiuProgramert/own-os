CREATE TABLE "accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" integer NOT NULL,
	"name" varchar(200) NOT NULL,
	"current_balance" bigint DEFAULT 0 NOT NULL,
	"color" varchar(7) DEFAULT '#6B7280' NOT NULL,
	"is_primary" boolean DEFAULT false NOT NULL,
	"kind" text DEFAULT 'bank' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "accounts_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$'),
	CONSTRAINT "accounts_kind_check" CHECK ("kind" in ('bank', 'cda', 'mutual_fund'))
);
--> statement-breakpoint
CREATE TABLE "budget_periods" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"budget_id" uuid NOT NULL,
	"period_month" date NOT NULL,
	"amount" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budget_periods_budget_month_key" UNIQUE("budget_id","period_month"),
	CONSTRAINT "budget_periods_amount_check" CHECK ("amount" > 0),
	CONSTRAINT "budget_periods_month_check" CHECK ("period_month" = date_trunc('month', "period_month")::date)
);
--> statement-breakpoint
CREATE TABLE "budgets" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" integer NOT NULL,
	"movement_type_id" uuid NOT NULL,
	"amount" bigint NOT NULL,
	"is_active" boolean DEFAULT true NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "budgets_user_movement_type_key" UNIQUE("user_id","movement_type_id"),
	CONSTRAINT "budgets_amount_check" CHECK ("amount" > 0)
);
--> statement-breakpoint
CREATE TABLE "cda_terms" (
	"account_id" uuid PRIMARY KEY,
	"user_id" integer NOT NULL,
	"institution" text,
	"principal" bigint NOT NULL,
	"annual_rate" numeric(7,4) NOT NULL,
	"start_date" date NOT NULL,
	"maturity_date" date NOT NULL,
	"interest_frequency" text NOT NULL,
	"payout_account_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "cda_terms_principal_check" CHECK ("principal" > 0),
	CONSTRAINT "cda_terms_annual_rate_check" CHECK ("annual_rate" > 0 and "annual_rate" <= 100),
	CONSTRAINT "cda_terms_dates_check" CHECK ("maturity_date" > "start_date"),
	CONSTRAINT "cda_terms_frequency_check" CHECK ("interest_frequency" in ('monthly', 'quarterly', 'semiannual', 'annual', 'at_maturity'))
);
--> statement-breakpoint
CREATE TABLE "debts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"user_id" integer NOT NULL,
	"name" text NOT NULL,
	"kind" text NOT NULL,
	"amount_mode" text NOT NULL,
	"amount" bigint NOT NULL,
	"movement_type_id" uuid NOT NULL,
	"first_due_date" date NOT NULL,
	"total_installments" integer,
	"initial_paid_installments" integer DEFAULT 0 NOT NULL,
	"is_finished" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "debts_amount_check" CHECK ("amount" > 0),
	CONSTRAINT "debts_kind_check" CHECK ("kind" in ('service', 'installments')),
	CONSTRAINT "debts_amount_mode_check" CHECK ("amount_mode" in ('fixed', 'variable')),
	CONSTRAINT "debts_installments_check" CHECK (("kind" = 'service' and "total_installments" is null and "initial_paid_installments" = 0)
        or ("kind" = 'installments' and "total_installments" > 0
          and "initial_paid_installments" >= 0
          and "initial_paid_installments" < "total_installments"))
);
--> statement-breakpoint
CREATE TABLE "movement_types" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"name" varchar(100) NOT NULL UNIQUE,
	"description" text,
	"color" varchar(7) DEFAULT '#6B7280' NOT NULL,
	"exclude_from_expense_charts" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movement_types_color_check" CHECK ("color" ~ '^#[0-9A-Fa-f]{6}$')
);
--> statement-breakpoint
CREATE TABLE "movements" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid(),
	"account_id" uuid NOT NULL,
	"movement_type_id" uuid NOT NULL,
	"date" timestamp NOT NULL,
	"description" text NOT NULL,
	"amount" bigint NOT NULL,
	"type" varchar(10) NOT NULL,
	"external_id" text,
	"transfer_id" uuid,
	"debt_id" uuid,
	"investment_account_id" uuid,
	"fund_unit_value" numeric(20,6),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "movements_amount_check" CHECK ("amount" > 0),
	CONSTRAINT "movements_type_check" CHECK ("type" in ('credit', 'debit')),
	CONSTRAINT "movements_debt_or_transfer_check" CHECK ("debt_id" is null or "transfer_id" is null),
	CONSTRAINT "movements_investment_exclusive_check" CHECK ("investment_account_id" is null or ("transfer_id" is null and "debt_id" is null)),
	CONSTRAINT "movements_fund_unit_value_check" CHECK ("fund_unit_value" is null or "fund_unit_value" > 0)
);
--> statement-breakpoint
CREATE INDEX "accounts_user_id_idx" ON "accounts" ("user_id");--> statement-breakpoint
CREATE INDEX "budget_periods_month_idx" ON "budget_periods" ("period_month");--> statement-breakpoint
CREATE INDEX "cda_terms_user_id_idx" ON "cda_terms" ("user_id");--> statement-breakpoint
CREATE INDEX "debts_user_id_idx" ON "debts" ("user_id");--> statement-breakpoint
CREATE INDEX "movements_account_id_idx" ON "movements" ("account_id");--> statement-breakpoint
CREATE INDEX "movements_date_idx" ON "movements" ("date");--> statement-breakpoint
CREATE INDEX "movements_debt_id_idx" ON "movements" ("debt_id");--> statement-breakpoint
CREATE INDEX "movements_investment_account_id_idx" ON "movements" ("investment_account_id");--> statement-breakpoint
CREATE INDEX "movements_transfer_id_idx" ON "movements" ("transfer_id");--> statement-breakpoint
CREATE INDEX "movements_movement_type_id_idx" ON "movements" ("movement_type_id");--> statement-breakpoint
CREATE UNIQUE INDEX "movements_account_external_id_key" ON "movements" ("account_id","external_id");--> statement-breakpoint
ALTER TABLE "accounts" ADD CONSTRAINT "accounts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "budget_periods" ADD CONSTRAINT "budget_periods_budget_id_budgets_id_fkey" FOREIGN KEY ("budget_id") REFERENCES "budgets"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "budgets" ADD CONSTRAINT "budgets_movement_type_id_movement_types_id_fkey" FOREIGN KEY ("movement_type_id") REFERENCES "movement_types"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cda_terms" ADD CONSTRAINT "cda_terms_account_id_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cda_terms" ADD CONSTRAINT "cda_terms_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "cda_terms" ADD CONSTRAINT "cda_terms_payout_account_id_accounts_id_fkey" FOREIGN KEY ("payout_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_user_id_users_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "debts" ADD CONSTRAINT "debts_movement_type_id_movement_types_id_fkey" FOREIGN KEY ("movement_type_id") REFERENCES "movement_types"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_account_id_accounts_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_movement_type_id_movement_types_id_fkey" FOREIGN KEY ("movement_type_id") REFERENCES "movement_types"("id") ON DELETE RESTRICT;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_debt_id_debts_id_fkey" FOREIGN KEY ("debt_id") REFERENCES "debts"("id") ON DELETE SET NULL;--> statement-breakpoint
ALTER TABLE "movements" ADD CONSTRAINT "movements_investment_account_id_accounts_id_fkey" FOREIGN KEY ("investment_account_id") REFERENCES "accounts"("id") ON DELETE SET NULL;