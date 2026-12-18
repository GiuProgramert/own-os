// Drizzle tables: export every table from this file. After changing it, run
// `pnpm db:generate` and `pnpm db:migrate` (see "Database" in the README).
import { sql } from "drizzle-orm";
import {
  bigint,
  boolean,
  check,
  date,
  index,
  integer,
  numeric,
  pgTable,
  text,
  timestamp,
  unique,
  uniqueIndex,
  uuid,
  varchar,
} from "drizzle-orm/pg-core";

export const users = pgTable("users", {
  id: integer().primaryKey().generatedAlwaysAsIdentity(),
  /** Always lowercase (UsersService normalizes it), so it's unique ignoring case. */
  email: text().notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;

export const sessions = pgTable(
  "sessions",
  {
    /** SHA-256 of the token in the user's cookie: the token itself is never stored. */
    tokenHash: text("token_hash").primaryKey(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;

/**
 * A browser (usually the installed app on a phone) that accepted push
 * notifications: the Web Push subscription it gave us, see the README's
 * "Notifications". One user can have several, one per browser.
 */
export const pushSubscriptions = pgTable(
  "push_subscriptions",
  {
    id: integer().primaryKey().generatedAlwaysAsIdentity(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** URL on the browser's push service (Google, Apple, Mozilla...) that we POST to. */
    endpoint: text().notNull().unique(),
    /** The browser's public key, to encrypt the messages (base64url). */
    p256dh: text().notNull(),
    /** Secret shared with the browser, also used by the encryption (base64url). */
    auth: text().notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index("push_subscriptions_user_id_idx").on(table.userId)],
);

export type PushSubscription = typeof pushSubscriptions.$inferSelect;
export type NewPushSubscription = typeof pushSubscriptions.$inferInsert;

// ---------------------------------------------------------------------------
// Finances (docs/financial-app-specification.md, section 2). Ids are UUIDs, as
// in the original app, so its data can be migrated with its ids. Amounts are
// whole guaraníes. The balance trigger and the system movement types are in
// the custom migration `finances_balance_trigger_and_system_types`.
// ---------------------------------------------------------------------------

const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();
const updatedAt = () =>
  timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow()
    .$onUpdate(() => new Date());
/** Whole guaraníes. Up to 9.999.999.999.999, which fits a JavaScript number. */
const amount = (name: string) => bigint(name, { mode: "number" });
const colorCheck = (table: { color: unknown }, name: string) =>
  check(name, sql`${table.color} ~ '^#[0-9A-Fa-f]{6}$'`);

/** A place where money is held: a bank account or wallet, or an investment. */
export const accounts = pgTable(
  "accounts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: varchar({ length: 200 }).notNull(),
    /** Σ credits − Σ debits of its movements. Only the trigger on `movements` writes it. */
    currentBalance: amount("current_balance").notNull().default(0),
    color: varchar({ length: 7 }).notNull().default("#6B7280"),
    /** Preselected in filters and forms. Several can be marked: the first by name wins. */
    isPrimary: boolean("is_primary").notNull().default(false),
    /** `bank`, `cda` or `mutual_fund`. Only changes from bank to an investment. */
    kind: text().notNull().default("bank"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("accounts_user_id_idx").on(table.userId),
    colorCheck(table, "accounts_color_check"),
    check("accounts_kind_check", sql`${table.kind} in ('bank', 'cda', 'mutual_fund')`),
  ],
);

export type Account = typeof accounts.$inferSelect;
export type NewAccount = typeof accounts.$inferInsert;

/** Global catalogue of movement categories; only the app owner manages it. */
export const movementTypes = pgTable(
  "movement_types",
  {
    id: uuid().primaryKey().defaultRandom(),
    name: varchar({ length: 100 }).notNull().unique(),
    description: text(),
    color: varchar({ length: 7 }).notNull().default("#6B7280"),
    /** Hidden from the «Gastos por tipo» and «Gastos diarios por tipo» charts only. */
    excludeFromExpenseCharts: boolean("exclude_from_expense_charts").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [colorCheck(table, "movement_types_color_check")],
);

export type MovementType = typeof movementTypes.$inferSelect;
export type NewMovementType = typeof movementTypes.$inferInsert;

/** Monthly spending cap of a movement type. What was spent is computed, never stored. */
export const budgets = pgTable(
  "budgets",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    movementTypeId: uuid("movement_type_id")
      .notNull()
      .references(() => movementTypes.id, { onDelete: "cascade" }),
    /** Current cap: applies to months without their own `budget_periods` row. */
    amount: amount("amount").notNull(),
    isActive: boolean("is_active").notNull().default(true),
    /** Also the budget's first month. */
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique("budgets_user_movement_type_key").on(table.userId, table.movementTypeId),
    check("budgets_amount_check", sql`${table.amount} > 0`),
  ],
);

export type Budget = typeof budgets.$inferSelect;
export type NewBudget = typeof budgets.$inferInsert;

/** The cap that applied to a budget in each month, so changing it doesn't rewrite the past. */
export const budgetPeriods = pgTable(
  "budget_periods",
  {
    id: uuid().primaryKey().defaultRandom(),
    budgetId: uuid("budget_id")
      .notNull()
      .references(() => budgets.id, { onDelete: "cascade" }),
    /** Always day 1 of the month. */
    periodMonth: date("period_month", { mode: "string" }).notNull(),
    amount: amount("amount").notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    unique("budget_periods_budget_month_key").on(table.budgetId, table.periodMonth),
    index("budget_periods_month_idx").on(table.periodMonth),
    check("budget_periods_amount_check", sql`${table.amount} > 0`),
    check(
      "budget_periods_month_check",
      sql`${table.periodMonth} = date_trunc('month', ${table.periodMonth})::date`,
    ),
  ],
);

export type BudgetPeriod = typeof budgetPeriods.$inferSelect;
export type NewBudgetPeriod = typeof budgetPeriods.$inferInsert;

/** A service (no end) or an installment purchase. Payments are movements with `debt_id`. */
export const debts = pgTable(
  "debts",
  {
    id: uuid().primaryKey().defaultRandom(),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    name: text().notNull(),
    /** `service` or `installments`. */
    kind: text().notNull(),
    /** `fixed` or `variable` (then `amount` is an estimate). */
    amountMode: text("amount_mode").notNull(),
    amount: amount("amount").notNull(),
    movementTypeId: uuid("movement_type_id")
      .notNull()
      .references(() => movementTypes.id, { onDelete: "restrict" }),
    /** Due date of the first payment recorded in the app; payment k is due k months later. */
    firstDueDate: date("first_due_date", { mode: "string" }).notNull(),
    totalInstallments: integer("total_installments"),
    /** Installments paid before using the app. */
    initialPaidInstallments: integer("initial_paid_installments").notNull().default(0),
    isFinished: boolean("is_finished").notNull().default(false),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("debts_user_id_idx").on(table.userId),
    check("debts_amount_check", sql`${table.amount} > 0`),
    check("debts_kind_check", sql`${table.kind} in ('service', 'installments')`),
    check("debts_amount_mode_check", sql`${table.amountMode} in ('fixed', 'variable')`),
    check(
      "debts_installments_check",
      sql`(${table.kind} = 'service' and ${table.totalInstallments} is null and ${table.initialPaidInstallments} = 0)
        or (${table.kind} = 'installments' and ${table.totalInstallments} > 0
          and ${table.initialPaidInstallments} >= 0
          and ${table.initialPaidInstallments} < ${table.totalInstallments})`,
    ),
  ],
);

export type Debt = typeof debts.$inferSelect;
export type NewDebt = typeof debts.$inferInsert;

/** Terms of a CDA account (one row per account of kind `cda`). */
export const cdaTerms = pgTable(
  "cda_terms",
  {
    accountId: uuid("account_id")
      .primaryKey()
      .references(() => accounts.id, { onDelete: "cascade" }),
    userId: integer("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    institution: text(),
    principal: amount("principal").notNull(),
    /** Nominal annual rate, as a percentage. */
    annualRate: numeric("annual_rate", { precision: 7, scale: 4 }).notNull(),
    startDate: date("start_date", { mode: "string" }).notNull(),
    maturityDate: date("maturity_date", { mode: "string" }).notNull(),
    /** `monthly`, `quarterly`, `semiannual`, `annual` or `at_maturity`. */
    interestFrequency: text("interest_frequency").notNull(),
    /** Bank account that collects the interest and, at maturity, the principal. */
    payoutAccountId: uuid("payout_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("cda_terms_user_id_idx").on(table.userId),
    check("cda_terms_principal_check", sql`${table.principal} > 0`),
    check(
      "cda_terms_annual_rate_check",
      sql`${table.annualRate} > 0 and ${table.annualRate} <= 100`,
    ),
    check("cda_terms_dates_check", sql`${table.maturityDate} > ${table.startDate}`),
    check(
      "cda_terms_frequency_check",
      sql`${table.interestFrequency} in ('monthly', 'quarterly', 'semiannual', 'annual', 'at_maturity')`,
    ),
  ],
);

export type CdaTerms = typeof cdaTerms.$inferSelect;
export type NewCdaTerms = typeof cdaTerms.$inferInsert;

/** Every inflow or outflow of money of an account. It belongs to the account's owner. */
export const movements = pgTable(
  "movements",
  {
    id: uuid().primaryKey().defaultRandom(),
    accountId: uuid("account_id")
      .notNull()
      .references(() => accounts.id, { onDelete: "cascade" }),
    movementTypeId: uuid("movement_type_id")
      .notNull()
      .references(() => movementTypes.id, { onDelete: "restrict" }),
    /**
     * Paraguay local date and time, without a time zone ('2026-12-15 09:12:00').
     * 00:00 means "no time". No default: the database's clock isn't Paraguay's.
     */
    date: timestamp({ mode: "string" }).notNull(),
    description: text().notNull(),
    /** Always positive: the sign comes from `type`. */
    amount: amount("amount").notNull(),
    /** `credit` (money in) or `debit` (money out). */
    type: varchar({ length: 10 }).notNull(),
    /** Identifier in the imported bank statement; unique per account. */
    externalId: text("external_id"),
    /** Shared by the two legs of a transfer between own accounts. */
    transferId: uuid("transfer_id"),
    debtId: uuid("debt_id").references(() => debts.id, { onDelete: "set null" }),
    /** Investment this movement is a return of (CDA interest, fund value adjustment). */
    investmentAccountId: uuid("investment_account_id").references(() => accounts.id, {
      onDelete: "set null",
    }),
    fundUnitValue: numeric("fund_unit_value", { precision: 20, scale: 6 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (table) => [
    index("movements_account_id_idx").on(table.accountId),
    index("movements_date_idx").on(table.date),
    index("movements_debt_id_idx").on(table.debtId),
    index("movements_investment_account_id_idx").on(table.investmentAccountId),
    index("movements_transfer_id_idx").on(table.transferId),
    index("movements_movement_type_id_idx").on(table.movementTypeId),
    uniqueIndex("movements_account_external_id_key").on(table.accountId, table.externalId),
    check("movements_amount_check", sql`${table.amount} > 0`),
    check("movements_type_check", sql`${table.type} in ('credit', 'debit')`),
    check(
      "movements_debt_or_transfer_check",
      sql`${table.debtId} is null or ${table.transferId} is null`,
    ),
    check(
      "movements_investment_exclusive_check",
      sql`${table.investmentAccountId} is null or (${table.transferId} is null and ${table.debtId} is null)`,
    ),
    check(
      "movements_fund_unit_value_check",
      sql`${table.fundUnitValue} is null or ${table.fundUnitValue} > 0`,
    ),
  ],
);

export type Movement = typeof movements.$inferSelect;
export type NewMovement = typeof movements.$inferInsert;
