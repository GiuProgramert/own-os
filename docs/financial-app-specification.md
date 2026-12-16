# Functional specification — OwnMonetaryApp

Described state: the code and the schema as of 15/12/2026. This document describes **what the app
does and why**, not how it is built. The reader also has the database schema dump (tables,
functions, triggers and policies); the SQL is not repeated here, only what it achieves.

Conventions:

- Names in `code` are objects from the database dump (tables, columns, functions, triggers,
  policies) or literal values the app stores.
- Text between «…» or "…" is a literal string the user sees today. **The app's interface is in
  Spanish, so these strings are kept in Spanish on purpose**: they are what the rebuilt app must
  show. Where the meaning is not obvious from context, an English gloss follows in parentheses.
- Amounts in examples are Paraguayan guaraníes written in the app's own format: dot as thousands
  separator, comma as decimal separator (`Gs. 1.234.567`, `592,3077`).
- "Today" always means the local date in Paraguay, unless stated otherwise.

---

## 1. What the app is

**OwnMonetaryApp** is a personal finance web app. Each registered person keeps their own accounts
(bank accounts and investments), the money movements of those accounts, monthly budgets per
category, debts (services and installment purchases) and investments (CDAs — Paraguayan fixed-term
deposit certificates — and mutual funds), and sees a dashboard with balances, spending and due
dates.

The problem it solves: knowing how much money there is and where, what it is spent on, how much is
left to pay on each debt and when it is due, whether the spending cap of each category is being
respected, and how much the investments yield; and also entering movements quickly (by hand, by
importing the bank statement, or by dragging them on a calendar) without duplicating them.

Who it is for: personal use, designed for someone who lives and operates in Paraguay. Sign-up is
open and every registered person has their data isolated (see section 4). The catalogue of
categories ("movement types") is single and shared, and only the app owner can modify it.

Language and formats:

| Aspect                | Rule                                                                                                                                                                                                                                                                                                                                                 |
| --------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Language              | Spanish (Rioplatense _voseo_ in help texts: «Elegí», «Completá»). The authentication screens are in English today (see 7.12).                                                                                                                                                                                                                        |
| Currency              | Paraguayan guaraní, **no decimals**. Every amount the user enters is a positive integer.                                                                                                                                                                                                                                                             |
| Amount format         | Prefix `Gs. ` and `.` as thousands separator (`es-PY` locale): `Gs. 1.234.567`. Negatives: `Gs. -150.000`. Chart axes abbreviate: `1,2 M` (millions, one decimal), `850 mil` (thousands, no decimals). With explicit sign (returns): `+Gs. 100.000` / `-Gs. 400.000` / `Gs. 0`. Approximate amounts (variable-amount debts): prefix `≈ `.            |
| Numbers with decimals | Only the fund unit value (_valor cuota_) and fund units (_cuotapartes_). `es-PY` format: `.` separates thousands, `,` separates decimals (`1.250,5`). Units: always 4 decimals (`592,3077`). Unit value: up to 6 decimals. Rates: number with `%` (`12%`). Distribution percentages: 1 decimal (`37,5%`, shown today with a dot: `37.5%`, see 7.27). |
| Time zone             | `America/Asuncion`. Movement dates and times are Paraguay local time, stored **without a time zone**.                                                                                                                                                                                                                                                |
| Dates                 | `dd/mm/yyyy` (`26/09/2026`). With time: `dd/mm/yyyy, HH:mm` (`26/09/2026, 14:30`). If the time is exactly 00:00 it is omitted (see 6.6). Months: «Diciembre 2026» (long) and «Dic 2026» (chart axes). Days in charts: `dd/mm`. Calendar: «Miércoles, 7 de enero»; week «2 – 8 nov 2026».                                                             |
| Theme                 | Light/dark following the operating system (no selector).                                                                                                                                                                                                                                                                                             |
| Installable           | Can be installed as an app (PWA) named «OwnMonetaryApp»; it opens on the dashboard.                                                                                                                                                                                                                                                                  |

---

## 2. Data model

Seven own tables plus the users table of the authentication service (`auth.users`).

Relationships, one line each:

- A user has many `accounts`, `budgets`, `debts` and `cda_terms` (all four have `user_id`).
- An account has many `movements` (`movements.account_id`).
- A (global) movement type classifies many `movements`, `budgets` and `debts`.
- A budget has one record per month in `budget_periods`.
- A CDA-kind account has exactly one row in `cda_terms`.
- A movement can be linked to a debt (`debt_id`), to another transfer leg (`transfer_id`, no
  foreign key) or to an investment (`investment_account_id`).

`created_at`/`updated_at` exist in every table; `updated_at` is always set by the database on each
modification (see 3.1) and the app never writes it.

### 2.1 `accounts` — accounts

A place where money is held: a bank account/wallet or an investment.

| Column            | Meaning                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ----------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`            | Display name. The database allows 200 characters; the interface limits it to 100.                                                                                                                                                                                                                                                                                                                                                                                                                    |
| `current_balance` | Current balance. **It is a derived value**: the database maintains it by adding and subtracting the account's movements (see 3.2). The app never writes it; it is shown but not edited. A new account starts at 0 (there is no "opening balance": it is entered as a credit movement).                                                                                                                                                                                                               |
| `color`           | Account color in lists and charts, `#RRGGBB` (the database requires exactly that format). Database default `#6B7280`; the form proposes `#000000`.                                                                                                                                                                                                                                                                                                                                                   |
| `is_primary`      | "Primary account": the one preselected in the movements and dashboard filters and when creating a movement or a debt payment. **Several can be marked, on purpose**; the first one in alphabetical order of name wins. Nothing unmarks the others. Investments are never primary.                                                                                                                                                                                                                    |
| `kind`            | Account class: `bank` (bank account or wallet, the default), `cda` (savings deposit certificate; its terms live in `cda_terms`) or `mutual_fund` (mutual fund, measured in units). An investment **is** an account: its balance is computed the same way and counts toward net worth. The «Cuentas» (Accounts) screen shows only `bank`; investments are shown in «Inversiones» (Investments), but the account selectors across the app show all of them, grouped under «Cuentas» and «Inversiones». |
| `user_id`         | Owner. Defaults to the authenticated user who inserts the row.                                                                                                                                                                                                                                                                                                                                                                                                                                       |

When an account is deleted (an operation available to the account's owner):

- **All its movements** are deleted (and with them their effect on that account's balance, which
  disappears anyway).
- Its CDA terms (`cda_terms`) are deleted, if it was a CDA.
- CDAs that used it as payout account are left without a payout account.
- Returns recorded in other accounts that pointed to it as investment
  (`movements.investment_account_id`) lose the link but are kept.
- The other leg of every transfer it took part in **is left orphaned** (see 7.8).

Rules: a user only sees and modifies their own accounts. The class (`kind`) only changes in one
direction: a `bank` account can be converted into an investment (see 5.12); an investment never
goes back to being a bank account nor changes class.

### 2.2 `movement_types` — movement types (categories)

**Global** catalogue: it has no owner; all users see the same types and use them to classify their
movements, budgets and debts.

| Column                        | Meaning                                                                                                                                                                                                                                                                                                                                                                          |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                        | Name, up to 100 characters, **unique across the whole database**.                                                                                                                                                                                                                                                                                                                |
| `description`                 | Description. The database allows it empty; the interface requires it (1–255 characters).                                                                                                                                                                                                                                                                                         |
| `color`                       | `#RRGGBB`. Used in lists, charts and the calendar. Default `#6B7280`.                                                                                                                                                                                                                                                                                                            |
| `exclude_from_expense_charts` | When true, the type does not appear in the «Gastos por tipo» (Expenses by type) and «Gastos diarios por tipo» (Daily expenses by type) dashboard charts (meant for things like «Prestado» — "Lent" — money that leaves but is not one's own spending). It does **not** affect balances, income/expense totals, the monthly flow, budgets or «Mayores gastos» (Largest expenses). |

When a type is deleted: it is blocked if any movement or debt uses it (restriction); if a budget
uses it, **the budget is deleted in cascade** together with its history.

Who can: read, any authenticated user; create, modify and delete, only the app owner (a specific
user, identified by their UUID written into the policies: see 4.2).

### 2.3 `budgets` — budgets

Monthly spending cap for one movement type.

| Column             | Meaning                                                                                                                |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------- |
| `movement_type_id` | Movement type whose spending is controlled. A user has **at most one budget per type** (unique per user and type).     |
| `amount`           | Current monthly cap (> 0). It applies to new months and to months that do not yet have their own record.               |
| `is_active`        | Active / paused. A paused budget is still shown (dimmed) but does not count in totals nor receive new monthly records. |
| `created_at`       | Besides auditing, marks the budget's **first month**: history starts in the creation month.                            |
| `user_id`          | Owner.                                                                                                                 |

What was spent **is not stored**: it is computed when reading, adding up the debit movements of the
type in the month (see 3.5). Deleting the budget deletes its whole monthly history. Deleting the
movement type deletes the budget.

### 2.4 `budget_periods` — cap of each month

History **of the cap**, not of the spending: one row per budget and month with the cap that applied
that month.

| Column         | Meaning                                                          |
| -------------- | ---------------------------------------------------------------- |
| `budget_id`    | Budget. Unique together with the month. Deleted with the budget. |
| `period_month` | Month, always stored as day 1 (the database enforces it).        |
| `amount`       | That month's cap (> 0).                                          |

It exists so that changing today's cap does not rewrite the past: if in September the cap was
1.000.000 and in December it is raised to 1.200.000, September still shows 1.000.000. It has no
`user_id`: it belongs to whoever owns the budget.

### 2.5 `debts` — debts

A recurring payment commitment: a **service** (no defined end: electricity, internet, rent) or an
**installment** purchase (fixed number of payments).

| Column                      | Meaning                                                                                                                                                                                                                            |
| --------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                      | Display name.                                                                                                                                                                                                                      |
| `kind`                      | `service` («Servicio») or `installments` («En cuotas»). Cannot be changed after creation.                                                                                                                                          |
| `amount_mode`               | `fixed` («Monto fijo»: each payment is exactly `amount`) or `variable` («Monto variable»: `amount` is an estimate and each payment can differ; derived amounts are shown with `≈`).                                                |
| `amount`                    | Amount of the installment or of the period (> 0).                                                                                                                                                                                  |
| `movement_type_id`          | Type each payment is recorded with. A type used by a debt cannot be deleted.                                                                                                                                                       |
| `first_due_date`            | Due date of the **first payment to be recorded in the app**. The whole schedule of the debt is computed from this date: payment _k_ (counting from 0) is due on `first_due_date + k months`.                                       |
| `total_installments`        | Total installments of the purchase. Empty for services; > 0 for installments.                                                                                                                                                      |
| `initial_paid_installments` | Installments already paid **before** starting to use the app. 0 for services; for installments, between 0 and `total_installments − 1`. The form does not ask for it directly: it asks for "pending installments" and computes it. |
| `is_finished`               | Manual "finished" mark (to cancel a service or close a debt early). An installment debt is also considered finished on its own once all installments are paid, without touching this column.                                       |
| `user_id`                   | Owner.                                                                                                                                                                                                                             |

The database enforces consistency: service ⇒ no total installments and 0 previously paid;
installments ⇒ total > 0 and previously paid between 0 and total − 1.

Payments are normal debit movements with `movements.debt_id` pointing to the debt. When the debt is
deleted, **the payments are not deleted**: they remain as movements without a debt (the money really
left; deleting them would change balances). Paid amount, paid installments, next due date and
"finished" are always computed when reading (see 3.6); they are never stored.

### 2.6 `cda_terms` — terms of a CDA

One row per account of class `cda` (the key is the account itself).

| Column                         | Meaning                                                                                                                                                          |
| ------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account_id`                   | The CDA account. Deleted with the account.                                                                                                                       |
| `institution`                  | Institution (optional).                                                                                                                                          |
| `principal`                    | Invested principal (> 0).                                                                                                                                        |
| `annual_rate`                  | Nominal annual rate as a percentage, greater than 0 and up to 100, with up to 4 decimals.                                                                        |
| `start_date` / `maturity_date` | Start and maturity (maturity strictly later).                                                                                                                    |
| `interest_frequency`           | How often it pays interest: `monthly` («Mensual»), `quarterly` («Trimestral»), `semiannual` («Semestral»), `annual` («Anual»), `at_maturity` («Al vencimiento»). |
| `payout_account_id`            | Bank account where interest is collected (and where the principal returns at maturity). If that account is deleted, it becomes empty.                            |
| `user_id`                      | Owner.                                                                                                                                                           |

The CDA's balance is the principal transferred into it; interest **does not** go into the CDA but
into the payout account (see 3.7).

### 2.7 `movements` — movements

Every inflow or outflow of money in an account.

| Column                  | Meaning                                                                                                                                                                                                                                                                     |
| ----------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `account_id`            | Affected account. Deleting the account deletes the movement.                                                                                                                                                                                                                |
| `movement_type_id`      | Type (category). A type in use cannot be deleted.                                                                                                                                                                                                                           |
| `date`                  | **Paraguay local date and time, without time zone.** Movements imported from statements and those older than the time component are at 00:00, which the interface treats as "no time".                                                                                      |
| `description`           | Mandatory text, up to 255 characters in the interface.                                                                                                                                                                                                                      |
| `amount`                | Amount, always **positive** (> 0). The sign comes from `type`.                                                                                                                                                                                                              |
| `type`                  | `credit` («Crédito»: money enters the account) or `debit` («Débito»: money leaves). The database only accepts those two values; they are the only ones the balance calculation understands.                                                                                 |
| `external_id`           | Identifier of the movement in the bank statement it was imported from; empty for manually entered ones. Unique per account: it is what prevents importing the same movement twice (see 5.8). Formats: `doc:<receipt number>`, `doc:<number>:<n>` or `fp:<fingerprint>:<n>`. |
| `transfer_id`           | Identifier shared by the two legs of a transfer between own accounts. Empty for normal movements. Not a foreign key: it is a value repeated in exactly two rows.                                                                                                            |
| `debt_id`               | Debt this movement is a payment of. Becomes empty if the debt is deleted.                                                                                                                                                                                                   |
| `investment_account_id` | Investment this movement is a return of: interest collected from a CDA or a value adjustment of a fund. Becomes empty if the investment is deleted.                                                                                                                         |
| `fund_unit_value`       | Mutual fund unit value in that contribution, withdrawal or adjustment (> 0, up to 6 decimals). Units are computed from it; they are not stored.                                                                                                                             |

Exclusion rules enforced by the database: a movement cannot be both a debt payment and a transfer
leg; an investment return cannot be either a transfer or a debt payment.

Movement classes that follow from those columns (useful for everything below):

| Class                        | How it is recognised                                                                                  | Who creates it                             |
| ---------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------ |
| Normal                       | No `transfer_id`, `debt_id` or `investment_account_id`                                                | Manual entry or import                     |
| Transfer leg                 | `transfer_id` (two rows: a debit in the source and a credit in the destination, type «Transferencia») | Only the transfer operation                |
| Fund contribution/withdrawal | Transfer leg whose leg in the fund has `fund_unit_value`                                              | Only the contribution/withdrawal operation |
| Debt payment                 | `debt_id` (debit)                                                                                     | Only the payment operation                 |
| CDA interest                 | `investment_account_id` = the CDA; lives in the payout bank account; credit                           | Only the collection operation              |
| Fund value adjustment        | `investment_account_id` = the fund itself; lives in the fund; has `fund_unit_value`                   | Only the update-value operation            |
| Imported                     | `external_id` has a value                                                                             | Statement import                           |

Ownership: a movement has no owner of its own; it belongs to whoever owns its account.

### 2.8 Rows the system needs to work

| Row                                                                                                                                                            | What for                                                                                                                                                                                             |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Movement type **«Transferencia»** (Transfer), id `e7f1b48a-be01-48a5-9982-5a4d4025493c`, description «Traspaso entre cuentas propias», color `#6B7280`         | Every transfer uses exactly this type. It is not offered in type selectors, cannot be edited or deleted, but does appear in the type list.                                                           |
| Movement type **«Rendimientos de inversiones»** (Investment returns), id `b3c1d2e4-5f60-4a71-8b92-c3d4e5f60718`, color `#10B981`, excluded from expense charts | CDA interest and fund value adjustments use this type. Cannot be edited or deleted, but **is** offered in type selectors.                                                                            |
| App owner user, id `d70b4515-6934-4111-b329-fbc57df0ce15`                                                                                                      | The only user who can create, edit and delete movement types. If the database is recreated and the owner's id changes, this identity must be updated or nobody will be able to manage the catalogue. |

The ids of the two types are a contract between the database and the interface: the database
operations use them and the interface uses them to hide/protect those types. In the current data the
type «Prestado» is also marked as excluded from the expense charts (that is data, not a rule).

### 2.9 Indexes and constraints (what they support)

- Unique: movement type name (global); one budget per user and type; one cap record per budget and
  month; `(account_id, external_id)` in movements. The latter is **not partial**: manually entered
  movements have an empty `external_id` and coexist without clashing (empty values are not
  considered equal to each other).
- Query indexes (no functional effect): movements by account, date, debt, investment, transfer and
  type; budgets, debts and CDA terms by user; monthly caps by month.
- Checks: those listed for each table (color formats, positive amounts, enumerations, debt
  consistency, CDA dates and rate, movement exclusions, month on day 1).

---

## 3. Logic that currently lives in the database

All functions run **with the caller's permissions**, so the row-level access rules (section 3.10)
still apply inside them: none of them can read or write another user's data. All the ones that
write do so atomically (all or nothing). Error messages are the literal texts the user sees today in
a notification (kept in Spanish, with an English gloss in the summary table 3.9).

### 3.1 Modification stamp (`update_updated_at` and seven triggers)

Problem: knowing when a row was modified without depending on the app remembering to do it.

Each table has a trigger that, before each modification, sets `updated_at` to the current instant:
`trigger_accounts_updated_at`, `trigger_movement_types_updated_at`, `trigger_budgets_updated_at`,
`trigger_budget_periods_updated_at`, `trigger_debts_updated_at`, `trigger_cda_terms_updated_at`,
`trigger_movements_updated_at`. All use the function `update_updated_at`.

Side effect to be aware of: since the account balance is updated with every movement (3.2),
**`accounts.updated_at` changes every time a movement of the account is created, edited or
deleted**, even if nobody edited the account. The «Actualizado» (Updated) column of the account
list reflects it.

### 3.2 Account balance (`update_account_balance`, trigger `trigger_update_account_balance`)

Problem: having each account's balance always available without adding up its whole history.

After each insert, update or delete of a movement, the database adjusts `current_balance` by
difference:

- Insert: adds the amount if credit, subtracts it if debit, in the movement's account.
- Delete: reverts the above.
- Update: reverts the old movement **in its old account** and applies the new one **in its new
  account**. That is why changing a movement's account, amount or nature balances itself.

Example: account A has `Gs. 1.000.000`.

1. A debit of 150.000 is entered → A = 850.000.
2. It is edited to 200.000 → 150.000 is given back (1.000.000) and 200.000 subtracted → A = 800.000.
3. It is moved to account B (balance 500.000) → A goes back to 1.000.000; B = 300.000.
4. It is changed to credit → B = 500.000 + 200.000 = 700.000.
5. It is deleted → B = 500.000.

Rules that follow:

- The balance is incremental: it is never recomputed from scratch. If it were written by hand, or
  movements were inserted without going through this adjustment, the difference would stay forever.
- If a `type` other than credit/debit ever got in, the adjustment would not know what to do and the
  balance would become empty; that is why the database rejects any other value.
- Inserting an imported movement that already existed does not touch the balance (the discarded row
  never gets inserted).

Equivalent formula (useful to verify): balance = Σ credits − Σ debits of all the account's
movements.

### 3.3 Transfers between own accounts

A transfer is **two movements** with the same `transfer_id`: a debit in the source account and a
credit in the destination, same amount, date and description, type «Transferencia». The balance
adjustment (3.2) moves both balances. They are only created, edited and deleted as a pair (half a
transfer would be a permanent imbalance).

**`create_transfer`** — input: source account, destination account, amount, date and time,
description. Result: the pair of movements; returns the transfer identifier. Accounts can be of any
class (bank or investment). Errors:

- «La cuenta de destino debe ser distinta a la de origen»
- «El monto debe ser mayor a cero»
- «Cuenta de origen o destino inválida» (one does not exist or does not belong to the user)

**`update_transfer`** — input: identifier, source, destination, amount, date, description. Updates
only account, amount, date and description of each leg (the debit takes the source, the credit the
destination); any other column of the legs (for example the unit value of a fund contribution) is
kept. Balances correct themselves. Errors: the three of creation, plus «Transferencia no encontrada»
if either leg does not exist or is not visible to the user.

**`delete_transfer`** — input: identifier. Deletes both legs. Error: «Transferencia no encontrada» if
it deleted nothing.

Example: A = 1.000.000, B = 0. Transfer of 300.000 from A to B → A = 700.000, B = 300.000. It is
edited to 250.000 from A to C → A = 750.000, B = 0, C = 250.000.

### 3.4 Movement aggregations (dashboard and totals)

Problem: showing correct sums no matter how many movements the user has. Sums are always computed
over the complete set of rows, never over a page or a truncated list.

Common rule: **transfers are neither income nor expenses**, so all these sums exclude them, with a
single exception (totals filtered by one account). Date ranges include the full start day and the
full end day (see 6.3). An empty parameter means "no filter". Only movements of the user's accounts
count.

**`get_movements_totals`** — input: account (optional), type (optional), from, to. Result: income
(Σ credits) and expense (Σ debits); the app computes net balance = income − expense. Exception:
**when filtering by account, transfers do count** (incoming as income, outgoing as expense), so that
the net balance reflects what happened to that account. Without an account filter they are excluded
(they would cancel out in the net but inflate both sides).

Example: in the month, account A received a transfer of 500.000 from B and had an expense of
200.000. Filtering by A: income 500.000, expense 200.000, net 300.000. All accounts: income 0,
expense 200.000, net −200.000. Filtering by B: income 0, expense 500.000.

**`get_expenses_by_movement_type`** — input: account, from, to (all optional). Result: for each
type, the sum of debits; ordered from largest to smallest. Excludes transfers **and the types marked
as excluded from expense charts** (before computing percentages and the "top", see 5.2).

**`get_monthly_flow`** — input: account, from, to. Result: one row per month **that has
movements**, with the month's income and expense. Excludes transfers (also when filtering by
account). Months without movements are filled with zeros by the interface.

**`get_daily_expenses_by_movement_type`** — input: from and to (mandatory), account (optional).
Result: **one row per type** with the period total and two aligned lists: the days with spending and
the amount of each day. Ordered by total descending. Excludes transfers and types excluded from the
charts. It returns one row per type (and not one per day and type) so as never to exceed the
per-response row limit of the current data server (92 days × 11 types would already be 1,012 rows).

All four return integer amounts.

### 3.5 Budgets

**`ensure_budget_periods`** — input: month (optional; if missing, the database's current month).
Result: creates the cap record (`budget_periods`) for every missing month, for each **active**
budget of the user, from the budget's creation month up to the requested month, **never beyond the
current month**. Each new record takes the budget's current cap. It does not touch existing records.
Returns how many it created. **It is the only read that writes**: the app calls it every time it is
about to show budget status, always before reading it (otherwise the current month would never get
recorded in the history). That read cannot be cached.

**`get_budget_status`** — input: month. Result: one row per budget of the user (active and paused),
ordered by type name, with: type (name, color), the month's cap (the one recorded for that month or,
if none, the current cap), spent and whether it is active. Spent = Σ debits of the type in that
calendar month, across all the user's accounts, excluding transfers. The interface computes
remaining = cap − spent (negative when exceeded) and percentage = spent / cap × 100 (can exceed 100).

**`get_budget_history`** — input: budget and number of months (12 by default). Result: the budget's
**recorded** months, from most recent to oldest, with that month's cap (not the current one) and the
amount spent.

Example: budget «Supermercado» created on 15/09/2026 with a cap of 1.000.000.

1. On 10/12/2026 the budgets screen is opened: records for September, October, November and December
   are created with 1.000.000.
2. The cap is edited to 1.200.000: the current cap is updated and **only** the December record (the
   current month); September to November stay at 1.000.000.
3. Debits of type «Supermercado» in December: 1.350.000 → remaining −150.000, percentage 112,5 %,
   shown as «Excedido Gs. 150.000» (Exceeded) in red.
4. January 2027 viewed in December 2026: no record is created (it is in the future); it is projected
   with the current cap 1.200.000.

Why the spent amount is neither stored nor deducted by a trigger: a stored value would force every
movement edit to be reverted and re-applied, even when it changes type (moves from one budget to
another) or date (from one month to another), and any gap would remain as a permanent imbalance.

### 3.6 Debts

Common definitions (all computed when reading, from the actual movements):

- _payments_ = number of movements linked to the debt (excluding transfers). **Each payment counts
  as one full installment/period, regardless of its amount.**
- _paid_ = Σ amounts of those payments.
- For installments: _paid installments_ = previously paid + payments; _remaining installments_ =
  max(total − paid installments, 0); _to pay_ = remaining installments × amount.
- _finished_ = manual mark, or (for installments) paid installments ≥ total.
- _next due date_ = `first_due_date` + _payments_ months; empty if finished.

**`create_debt_payment`** — input: debt, account, amount, date and time, description. Result: a
debit in that account, with the movement type **copied from the debt** and linked to it; returns its
id. The account can be of any class belonging to the user. Errors:

- «La deuda no existe o no te pertenece»
- «La cuenta no existe o no te pertenece»
- «El monto debe ser mayor a cero»
- «La deuda ya está finalizada» (manual mark or all installments paid)

**`get_debts_status`** — input: debt (optional). Result: one row per debt of the user with its data,
the type's name and color, and everything computed above. Order: unfinished first, by next due date
ascending, then by name.

Example: a 12-installment purchase of 500.000 each, of which 2 had been paid before using the app,
with the first due date to record on 31/01/2026.

- No payments: installments 2/12, to pay 10 × 500.000 = 5.000.000, next due date 31/01/2026.
- With 1 payment: 3/12, next due date **28/02/2026** (the 31st does not exist in February).
- With 2 payments: 4/12, next due date **31/03/2026** (computed again from 31/01, not from 28/02: see
  6.7).
- With 10 payments: 12/12 → finished, no next due date, no more payments accepted.

**`get_debts_month_status`** — input: a month. Result: the status of every debt relevant to that
month. Model: due date _k_ (k = 0, 1, 2…) falls on `first_due_date + k months`; for installments only
k < total − previously paid exist; services have no limit. Due date _k_ is **covered** if
k < payments (payments cover due dates in order, regardless of when they were made). For the
requested month, with _k_m_ = months between the month of the first due date and the requested
month:

- _month's due date_ (if any): date `first_due_date + k_m months`, installment number (previously
  paid + k_m + 1, installments only) and whether it is covered. A finished debt only has a month's
  due date if it was already covered.
- _overdue_: uncovered due dates of **earlier** months = max(min(k_m, limit) − payments, 0); 0 if
  finished.
- _paid in the month_: count and sum of payments dated within the month.
- _next due date_, as above.

Included are the debts with payments in the month, with a due date in the month or with overdue
items. Order: first those needing attention (month's due date not covered, or overdue items), then by
the month's due date (those without one last), then by name.

The interface completes the calculation (summing in the interface is correct here: rows already come
aggregated, one per debt):

- a debt's _pending_ = (amount if the month's due date is not covered) + overdue × amount, **but
  overdue items only count if the month shown is the current month** (in a past month they already
  appear in the month they fell due; in a future month it is not yet known).
- _status_: «Pagada» (Paid) if pending = 0; otherwise «Vencida» (Overdue) if there are (counted)
  overdue items or if the month's due date has already passed; otherwise «Pendiente» (Pending).
- Month totals: _Paid_ = Σ paid in the month; _Pending_ = Σ pending; _Total_ = Paid + Pending.

Example: a 6-installment debt of 500.000, nothing previously paid, first due date 10/10/2026, a
single payment made in October. Requested month: December 2026 (current month), today 15/12.

- k_m = 2; month's due date 10/12/2026, installment 3/6, not covered (2 is not < 1).
- overdue = min(2, 6) − 1 = 1 (November).
- pending = 500.000 + 1 × 500.000 = 1.000.000; status «Vencida».
- If a payment is recorded today, it covers **November** (payments cover in order): overdue 0,
  December still not covered; pending 500.000; status «Vencida» because 10/12 has passed. Paid in the
  month 500.000; month total 1.000.000.

Intended consequence: an advance payment (made in November for the December installment) leaves the
debt «Pagada» in December without adding to December's «Pagado», because the money left in
November.

### 3.7 Investments

**`create_investment`** — input: existing account (optional), name, color, class (`cda` or
`mutual_fund`), and for a CDA: institution, principal, rate, start, maturity, frequency, payout
account and source account of the principal. Result:

- Without an existing account: creates the investment account (never primary).
- With an existing account: **converts** that bank account into an investment (changes name, color
  and class, unmarks it as primary); its movements and balance are kept.
- If it is a CDA: stores its terms; and if it is a **new** CDA (not a conversion), also creates a
  transfer of the principal from the source account to the CDA, dated on the start day at 00:00,
  with description «Capital CDA <name>».
- Returns the account id.

Errors: «El tipo de inversión debe ser CDA o fondo mutuo», «El capital debe ser mayor a cero», «La
tasa debe estar entre 0 y 100», «El vencimiento debe ser posterior al inicio», «Frecuencia de pago
inválida», «La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria», «La cuenta de
origen no existe, no te pertenece o no es una cuenta bancaria», «La cuenta no existe, no te pertenece
o ya es una inversión», plus the transfer ones (3.3).

**`update_investment`** — input: investment, name, color and, for a CDA, the terms. Updates name and
color; for a CDA, the terms. It does not change the class nor move money (changing the principal here
transfers nothing). Errors: «La inversión no existe o no te pertenece» and the CDA validations above.

**`create_cda_interest_payment`** — input: CDA, payout account, amount, date and time, description.
Result: a credit in the payout account (which must be a bank account), type «Rendimientos de
inversiones», linked to the CDA. Errors: «El CDA no existe o no te pertenece», «La cuenta de cobro no
existe, no te pertenece o no es una cuenta bancaria», «El monto debe ser mayor a cero».

**`create_fund_operation`** — input: fund, bank account, direction (`in` contribution / `out`
withdrawal), amount, unit value, date and time, description. Result: a transfer (bank → fund for a
contribution, fund → bank for a withdrawal) and the unit value stored on the fund's leg; returns the
transfer id. For a withdrawal it first checks there are enough units: amount / unit value ≤ current
units (computed only from operations that have a unit value). Errors: «El fondo no existe o no te
pertenece», «La cuenta no existe, no te pertenece o no es una cuenta bancaria», «La dirección debe
ser aporte o retiro», «El monto debe ser mayor a cero», «El valor cuota debe ser mayor a cero», «El
retiro supera las cuotapartes del fondo», plus the transfer ones.

**`register_fund_valuation`** — input: fund, unit value, date and time. Problem it solves: bringing
the fund's balance to its market value. It computes the units (Σ ±amount / unit value of each
contribution or withdrawal), the target value = units × unit value rounded to an integer, and records
in the fund an adjustment for the **difference with the current balance** (credit if it goes up,
debit if it goes down), type «Rendimientos de inversiones», description «Actualización de valor
cuota», with the unit value stored and linked to the fund itself. It targets an absolute value, not a
delta: if the unit value of an old contribution is corrected later, the next update compensates on
its own. Errors:

- «El fondo no existe o no te pertenece»
- «El valor cuota debe ser mayor a cero»
- «Hay aportes o retiros sin valor cuota» (any fund movement that is not an adjustment and has no
  unit value blocks the valuation)
- «La fecha no puede ser anterior al último aporte o retiro»
- «El valor del fondo no cambió» (difference 0: a movement of amount 0 does not exist)

**`get_investments_status`** — input: investment (optional). Result: one row per investment of the
user (class other than `bank`), by name, with:

- account data and current balance (= «Valor actual», current value);
- for a CDA: terms, name of the payout account, _recorded collections_ (number of linked returns)
  and _next collection_;
- _accumulated return_ = Σ ±amount of the movements linked as returns (interest for CDAs,
  adjustments for funds);
- for funds: _units_ (Σ ±amount / unit value of the fund's movements that are not adjustments and
  have a unit value), _net invested_ (Σ ±amount of those movements; not shown on any screen today),
  _missing unit values_ (how many of those movements lack one), _last unit value_ and its date (the
  most recent fund movement, adjustments included, that has a unit value; ties broken by most recent
  creation).

Units **do count transfers** (contributions and withdrawals are transfers; without them they would
always be 0). This is the only exception to "transfers are neither income nor expenses" besides 3.4.

Next collection of a CDA, with _n_ = recorded collections and _p_ = months per period (1, 3, 6 or
12): `start_date + (n + 1) × p months`, always from the start date (never chained); empty if it falls
after maturity. With frequency «Al vencimiento» (at maturity): the maturity date if there were no
collections, otherwise empty. It does not depend on today: an overdue collection keeps showing as
next until it is recorded.

Examples:

- CDA of 100.000.000 at 12 % annual, monthly, start 31/01/2026, maturity 31/01/2027. Next collection
  with 0 collections: 28/02/2026; with 1: 31/03/2026; with 12 collections: empty (31/01/2027 + 1
  month is past maturity). Estimated interest for one period (computed by the interface): principal ×
  rate / 100 × months / 12, rounded = 100.000.000 × 12 / 100 × 1 / 12 = **1.000.000**. Quarterly:
  3.000.000.
- «Al vencimiento», start 15/01/2026, maturity 10/01/2027: period months = 12 calendar months, minus 1
  because day 10 < 15 → 11; estimate = 100.000.000 × 0,12 × 11 / 12 = 11.000.000. If the calculation
  gives less than 1 month, 1 is used.
- Fund: contribution of 1.000.000 at unit value 2.500 → 400 units; contribution of 500.000 at 2.600 →
  192,3077; total 592,3077, balance 1.500.000. Update value to 2.700: target = round(592,3077 × 2.700)
  = 1.599.231 → credit adjustment of 99.231; balance 1.599.231. Withdrawal of 270.000 at 2.700 → sells
  100 units (492,3077 left). Withdrawal of 2.000.000 at 2.700 = 740,74 units → «El retiro supera las
  cuotapartes del fondo».

Status of a CDA (computed by the interface with Paraguay's "today"): «Finalizado» (Closed) if its
balance ≤ 0; «Vencido» (Matured) if maturity ≤ today; otherwise active (no label). «Cobro pendiente»
(Collection due) if it is active and the next collection ≤ today.

Returns (interest and adjustments) **do count as income and expense** in the totals and the monthly
flow (they are not transfers); the type is excluded from the expense charts.

### 3.8 Movements of an investment's detail

Not a database function, but it relies on the columns above: an investment's "returns" are the
movements with `investment_account_id` = the investment; a fund's "operations" are its movements
that are not adjustments. Both lists go from most recent to oldest (ties broken by creation).

### 3.9 Summary of database error messages

| Message (literal)                                                          | English gloss                                                        | Origin                                              |
| -------------------------------------------------------------------------- | -------------------------------------------------------------------- | --------------------------------------------------- |
| La cuenta de destino debe ser distinta a la de origen                      | Destination must differ from source                                  | transfers                                           |
| El monto debe ser mayor a cero                                             | Amount must be greater than zero                                     | transfers, debt payments, interest, fund operations |
| Cuenta de origen o destino inválida                                        | Invalid source or destination account                                | transfers                                           |
| Transferencia no encontrada                                                | Transfer not found                                                   | edit/delete transfer                                |
| La deuda no existe o no te pertenece                                       | Debt does not exist or is not yours                                  | debt payment                                        |
| La cuenta no existe o no te pertenece                                      | Account does not exist or is not yours                               | debt payment                                        |
| La deuda ya está finalizada                                                | Debt is already finished                                             | debt payment                                        |
| El tipo de inversión debe ser CDA o fondo mutuo                            | Investment type must be CDA or mutual fund                           | create investment                                   |
| El capital debe ser mayor a cero                                           | Principal must be greater than zero                                  | create/edit CDA                                     |
| La tasa debe estar entre 0 y 100                                           | Rate must be between 0 and 100                                       | create/edit CDA                                     |
| El vencimiento debe ser posterior al inicio                                | Maturity must be after start                                         | create/edit CDA                                     |
| Frecuencia de pago inválida                                                | Invalid payment frequency                                            | create/edit CDA                                     |
| La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria  | Payout account does not exist, is not yours or is not a bank account | CDA, interest collection                            |
| La cuenta de origen no existe, no te pertenece o no es una cuenta bancaria | Source account does not exist, is not yours or is not a bank account | create new CDA                                      |
| La cuenta no existe, no te pertenece o ya es una inversión                 | Account does not exist, is not yours or is already an investment     | account conversion                                  |
| La inversión no existe o no te pertenece                                   | Investment does not exist or is not yours                            | edit investment                                     |
| El CDA no existe o no te pertenece                                         | CDA does not exist or is not yours                                   | interest collection                                 |
| El fondo no existe o no te pertenece                                       | Fund does not exist or is not yours                                  | fund operation and valuation                        |
| La cuenta no existe, no te pertenece o no es una cuenta bancaria           | Account does not exist, is not yours or is not a bank account        | fund operation                                      |
| La dirección debe ser aporte o retiro                                      | Direction must be contribution or withdrawal                         | fund operation                                      |
| El valor cuota debe ser mayor a cero                                       | Unit value must be greater than zero                                 | fund operation and valuation                        |
| El retiro supera las cuotapartes del fondo                                 | Withdrawal exceeds the fund's units                                  | fund withdrawal                                     |
| Hay aportes o retiros sin valor cuota                                      | There are contributions or withdrawals without unit value            | valuation                                           |
| La fecha no puede ser anterior al último aporte o retiro                   | Date cannot be before the last contribution or withdrawal            | valuation                                           |
| El valor del fondo no cambió                                               | The fund's value did not change                                      | valuation                                           |

### 3.10 Row-level security policies

The database requires each row to be visible and modifiable only by whoever it belongs to; it is
**the only real barrier**: the client access key travels in the browser and the tables are open to
any role, so any "per user" filter the interface applies is a convenience, not security. Every table
has the rules enabled.

| Table            | Policy                                       | Operation | What it allows                                                             |
| ---------------- | -------------------------------------------- | --------- | -------------------------------------------------------------------------- |
| `accounts`       | Users can view own accounts                  | read      | only accounts owned by the user                                            |
| `accounts`       | Users can create in own accounts             | create    | only with owner = the user                                                 |
| `accounts`       | Users can update own accounts                | modify    | only own accounts (and they cannot end up with another owner)              |
| `accounts`       | Users can delete own accounts                | delete    | only own accounts                                                          |
| `movement_types` | movement_types_read                          | read      | any authenticated user, all types                                          |
| `movement_types` | movement_types_insert                        | create    | only the app owner                                                         |
| `movement_types` | movement_types_update                        | modify    | only the app owner                                                         |
| `movement_types` | movement_types_delete                        | delete    | only the app owner                                                         |
| `budgets`        | Users can view own budgets                   | read      | own budgets                                                                |
| `budgets`        | Users can create own budgets                 | create    | with owner = the user                                                      |
| `budgets`        | Users can update own budgets                 | modify    | own budgets                                                                |
| `budgets`        | Users can delete own budgets                 | delete    | own budgets                                                                |
| `budget_periods` | Users can view periods of own budgets        | read      | caps of own budgets                                                        |
| `budget_periods` | Users can create periods of own budgets      | create    | only for an own budget                                                     |
| `budget_periods` | Users can update periods of own budgets      | modify    | caps of own budgets                                                        |
| `budget_periods` | Users can delete periods of own budgets      | delete    | caps of own budgets                                                        |
| `debts`          | Users can view own debts                     | read      | own debts                                                                  |
| `debts`          | Users can create own debts                   | create    | with owner = the user                                                      |
| `debts`          | Users can update own debts                   | modify    | own debts                                                                  |
| `debts`          | Users can delete own debts                   | delete    | own debts                                                                  |
| `cda_terms`      | Users can view own cda_terms                 | read      | own terms                                                                  |
| `cda_terms`      | Users can create own cda_terms               | create    | with owner = the user                                                      |
| `cda_terms`      | Users can update own cda_terms               | modify    | own terms                                                                  |
| `cda_terms`      | Users can delete own cda_terms               | delete    | own terms                                                                  |
| `movements`      | Users can view movements from own accounts   | read      | movements of own accounts                                                  |
| `movements`      | Users can insert movements to own accounts   | create    | only in an own account                                                     |
| `movements`      | Users can update movements from own accounts | modify    | movements of own accounts, and the result must also stay in an own account |
| `movements`      | Users can delete movements from own accounts | delete    | movements of own accounts                                                  |

Details that matter:

- `movements` and `budget_periods` have no owner of their own: ownership is resolved through the
  account and the budget. A `movements` rule that only looked at `movements` columns would not be
  restricting by owner.
- Columns that point to other rows (`debt_id`, `investment_account_id`) are not validated against the
  owner by these rules; that is why those links are only created by the operations in 3.6 and 3.7,
  which do validate it. Even if someone forced them, reads filter by owner and the foreign data does
  not appear on the victim's screens.
- A visitor without a session sees and modifies nothing.
- The app owner is identified by a fixed UUID written into the three write policies of
  `movement_types`.

---

## 4. Users and permissions

### 4.1 Who exists

- **Visitor without a session**: only sees the home page (a bar with «Sign in» and «Sign up») and the
  authentication screens. Any other address sends them to sign in.
- **Registered user**: uses the whole app with their own data.
- **App owner**: one more registered user, with the single extra privilege of managing the global
  catalogue of movement types.

There are no roles, teams, invitations or data shared between users (except the type catalogue).

### 4.2 What each one sees

|                                                                                | User                                                                                                                | App owner                                            |
| ------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------- |
| Accounts, movements, transfers, import, budgets, debts, investments, dashboard | Only their own                                                                                                      | Only their own                                       |
| Movement types                                                                 | Sees all and uses them                                                                                              | Sees all, uses them, creates, edits and deletes them |
| Creating a type from the movement form                                         | Fails with «Solo el dueño de la app puede crear tipos de movimiento» (Only the app owner can create movement types) | Works                                                |

The interface does not hide the create/edit/delete type buttons from non-owners; the refusal comes
from the database (see 7.10).

### 4.3 Isolation

Every owned piece of data (accounts, budgets, debts, CDA terms) carries the user; movements and
monthly caps inherit the owner of their account and their budget. The database filters every read
and every write by the authenticated user (3.10), and the operations in 3.3–3.7 also validate that
every account, debt or investment they receive belongs to the user.

### 4.4 Authentication

Email and password, delegated to an authentication service external to the app. The authentication
screens are in English.

- **Sign-up** («Sign up»): email, «Password», «Repeat Password». If they do not match: «Passwords do
  not match». After signing up it goes to the screen «Thank you for signing up! / Check your email to
  confirm / You've successfully signed up. Please check your email to confirm your account before
  signing in.». The email link leads to the dashboard. If the service rejects (invalid email, short
  password, etc.) the service's message is shown.
- **Sign-in** («Login»): email and password; on success it goes to the dashboard; on error it shows
  the service's message. Links to «Forgot your password?» and «Sign up».
- **Recovery**: «Reset Your Password», the email is entered and a link is sent; it shows «Check Your
  Email / Password reset instructions sent / If you registered using your email and password, you
  will receive a password reset email.». The link leads to a screen to enter a «New password» («Save
  new password»), which saves it and goes to the dashboard.
- **Link confirmation**: there is an entry point that validates a one-time token sent by email
  (confirmation or recovery) and redirects to the indicated destination (or home); if it fails, it
  shows «Sorry, something went wrong. / Code error: <reason>».
- **Sign-out**: exists only on the home page (top bar: «Hey, <email>!», «Go Panel», «Logout»); it
  ends the session and goes to sign-in. Inside the app there is no sign-out button nor a link to that
  page (see 7.12).
- **Screen protection**: every address except the home page and the authentication ones requires a
  session; without one it redirects to «Login». The session is refreshed on every request.

---

## 5. Features and experience

### 5.0 Common elements

**Navigation.** On wide screens, a collapsible sidebar with the name «OwnMonetaryApp», the items
«Dashboard», «Cuentas», «Movimientos», «Tipos de movimientos», «Presupuestos», «Deudas»,
«Inversiones» (Dashboard, Accounts, Movements, Movement types, Budgets, Debts, Investments) and the
caption «Versión 0.1». The active item is highlighted (the dashboard only when exactly on it). On
narrow screens (< 768 px), a floating bottom bar with four fixed items («Inicio», «Cuentas»,
«Movs.», «Topes») and a «Menú» button that opens «Más secciones» (More sections) with «Tipos de
movimientos», «Deudas» and «Inversiones» in a 3-column grid.

**Lists.** On wide screens they are tables; on narrow ones each row is shown as a card with the same
data. Row actions are icons (edit, delete…) or, for debts and investments, a «⋯» menu with the
actions as text, destructive ones last in red.

**Create/edit/delete forms.** Each takes its own screen with a title and a «<» arrow to go back.
Validation messages appear under each field. Server errors appear as a notification at the top
right. After a successful save it returns to the originating screen with refreshed data. Some screens
can be opened from several places and remember where to return to (debts, investments, movements
from the calendar); they only accept internal app screens as destination (any other value is ignored
and the default destination is used).

**Deletion.** Always with a confirmation screen: question, record summary, «Eliminar» (Delete) and
«Cancelar» (Cancel, goes back) buttons.

**Amount field.** Every amount is entered in a field that shows thousands separators while typing
and also works as a calculator:

- Starting with `=`, typing an operator after a number, or tapping the «Calculadora» (Calculator)
  button enters calculation mode. `+ − × ÷ ( )` are supported (buttons «Sumar», «Restar»,
  «Multiplicar», «Dividir», «Abrir paréntesis», «Cerrar paréntesis», «Calcular»).
- While calculating, the preview is shown (`= 30.000`). Enter or leaving the field resolves it;
  Escape or «Cancelar cálculo» returns to the previous amount.
- Only the final result is rounded, to an integer. Errors: «Cálculo incompleto» (incomplete), «No se
  puede dividir por cero» (division by zero), «El resultado debe ser mayor a cero» (must be > 0), «El
  resultado es demasiado grande» (too large; maximum 9.999.999.999.999).
- With an unresolved expression, the form receives the partial result or 0, **never the previous
  amount** (so an old amount is not saved by mistake).
- Evaluation is done by an own arithmetic interpreter; text is never executed as code.

**Decimal field** (unit value): `es-PY` format; the `.` key types the decimal comma; thousands dots
are added by the format; up to 6 decimals; on paste, `1250.5` or `0.123456` are read with a decimal
point, `1.250` as one thousand two hundred fifty. Empty = no value.

**Date.** A button showing `dd/mm/yyyy` (or «Elegí una fecha», pick a date) that opens a Spanish
calendar with month and year selectors (from 2000 to 10 years ahead) and a «Hoy» (Today) button.
**Date and time.** A button showing `dd/mm/yyyy, HH:mm` (or «Elegí fecha y hora»); the calendar
includes an «Hora» (Time) field and the buttons «Ahora» (Now) and «Listo» (Done); picking a day does
not close the selector. Date-range filters use plain date fields.

**Account selector.** Shows name and a color dot; if there are investments, it groups them under
«Cuentas» and «Inversiones». In filters it includes «Todas las cuentas» (All accounts). **Type
selector**: name and color; in filters it includes «Todos los tipos» (All types). They do not offer
the «Transferencia» type.

### 5.1 Authentication screens

Described in 4.4: «Login», «Sign up», sign-up success, «Reset Your Password» (request), «Reset Your
Password» (new password), error. The home page without a session has no content besides the bar.

### 5.2 Dashboard («Dashboard»)

Home screen after signing in. Title «Dashboard».

**Filters** (at the top; their state lives in the page address, so the user can go back and share
it):

- «Cuenta» (Account): primary account by default; «Todas las cuentas» or one account (see 6.11).
- «Período» (Period): buttons «Mes actual», «Mes anterior», «Últimos 3 meses», «Este año» (current
  month, previous month, last 3 months, this year — the one matching the range is highlighted) and
  «Desde»/«Hasta» (From/To) fields. By default, the full current month. If either end is missing, the
  current month is used.
- «Volver al mes actual» (Back to current month): removes the chosen period.

**Which card follows which filter:**

| Card                                                                                                     | Account | Period                  |
| -------------------------------------------------------------------------------------------------------- | ------- | ----------------------- |
| Net worth, Balance distribution, Due dates, Debts of the month, Upcoming interest collections, Budgets   | no      | no                      |
| Income / Expenses / Net balance, Expenses by type, Monthly evolution, Latest movements, Largest expenses | yes     | yes                     |
| Daily expenses by type                                                                                   | yes     | no (has its own period) |

**Cards, in order:**

1. **«Patrimonio total»** (Net worth; «Saldo actual, no depende del período seleccionado.»): Σ
   balances of all accounts, investments included. If there are investments: «Disponible <Σ bank> ·
   Invertido <Σ investments>» (Available · Invested).
2. **Income / Expenses / Net balance** («Ingresos», «Egresos», «Balance neto»): three cards with 3.4
   (`get_movements_totals`) for the account and period; income in green, expenses in red, net green
   if ≥ 0 or red. With an account filtered, they include that account's transfers.
3. **«Distribución del saldo actual»** (Current balance distribution; «No depende del rango de fechas
   seleccionado: muestra el saldo actual de cada cuenta.»). No accounts: «Todavía no hay cuentas
   creadas.». If any account has balance ≤ 0: warning «Hay cuentas con saldo negativo; los
   porcentajes no aplican.» and horizontal bars with each account's balance. Otherwise: a ring with
   the accounts with positive balance (each account's color), the total in the center and, if there
   are investments, «Disponible …» / «Invertido …»; below, the legend with each account's balance and
   percentage (1 decimal); with investments, grouped into «Disponible» and «Invertido» with each
   group's total and percentage. Order: bank accounts first, then investments, each group by name.
   Percentage = balance / total × 100.
4. **«Gastos por tipo»** (Expenses by type; «Distribución de egresos del período seleccionado.» +
   «No incluye: X, Y.» listing the excluded types): horizontal bars per type (type color), ordered
   from largest to smallest, with the abbreviated amount at the end of each bar. If there are more
   than 8 types, the 8 largest and the rest summed into «Otros» (Others, gray `#9ca3af`). Percentages
   over the total of the included types. Empty: «No hay gastos registrados en este período.».
5. **«Evolución mensual»** (Monthly evolution; «Ingresos, egresos y balance neto por mes.»): for each
   month of the period, income and expense bars and a net balance line; months without movements
   inside the range appear as 0. **The card is not shown if the period covers a single month** (the
   default case). Excludes transfers even when filtering by account.
6. **«Gastos diarios por tipo»** (Daily expenses by type): its own period, which also lives in the
   page address:
   - «7 días» (default: the last 7 days including today), «1 mes» (last 30 days including today),
     «Personalizado» (Custom: shows «Desde»/«Hasta» as a draft and only applies with «Aplicar»;
     errors «La fecha inicial es posterior a la final» and «El rango máximo es de 92 días»; «Aplicar»
     is disabled if a date is missing or nothing changed). An invalid custom period arriving via the
     address silently falls back to 7 days.
   - The effective range **is cut at today**: future days are never shown, but the fields keep the
     «Hasta» the user chose. If the whole range is in the future: «Desde el dd/mm/yyyy.» and «El
     período elegido todavía no empezó.».
   - Description: «Del dd/mm/yyyy al dd/mm/yyyy.», «Los 8 tipos con más gasto; el resto, en Otros.»
     if it grouped, and «No incluye: …».
   - Stacked bar chart: one bar per day (every day of the range, 0 if no spending), one segment per
     type, the day's total written on top (vertical if there are more than 31 days, or more than 10
     on narrow screens). Hovering a segment: date, type, amount and «Total del día». Legend with the
     types.
   - With more than 8 types, the 8 with the highest period total plus «Otros». The checkbox «Ver
     todos los tipos» (See all types; visible only if grouping happened or it is already on) shows
     all of them.
   - Empty: «No hay gastos registrados en este período.».
   - Changing the period or the checkbox does not scroll the page to the top.
7. **«Vencimientos»** (Due dates, with «Ver todas»): unfinished debts whose next due date is today or
   earlier, or within the next 7 days (overdue ones also appear), by date. Each: name, amount (with
   `≈` if variable) and a relative label («Vence hoy», «Vence mañana», «Vence en N días», «Venció
   ayer», «Vencida hace N días» — due today, tomorrow, in N days, was due yesterday, overdue N days;
   in red if already due) and «Pagar» (Pay; opens the payment and returns to the dashboard). Empty:
   «No hay vencimientos en los próximos 7 días.».
8. **«Deudas del mes»** (Debts of the month, with «Ver todas»): current month, same calculation as
   the monthly debts section (3.6). Header «<Month Year> · Gs. X pagado de Gs. Y», paid / total
   progress bar (rounded to an integer), «Pendiente: Gs. Z» or «Todo pagado» (All paid), and the list:
   name, pending amount (with `≈` if variable) or what was paid in the month, status («Pagada»,
   «Pendiente», «Vencida») and «Pagar» if it has something pending and is not finished. Empty: «No
   hay deudas para este mes.».
9. **«Próximos cobros de intereses»** (Upcoming interest collections, with «Ver inversiones»): only
   appears if the user has some CDA. CDAs with balance > 0 whose next collection is today, already
   passed or falls in the next 7 days, by date: name, «≈ <estimated interest> · <relative label>» and
   «Registrar cobro» (Record collection; returns to the dashboard). Empty: «No hay cobros en los
   próximos 7 días.».
10. **«Presupuestos»** (Budgets, with «Ver todos»): current month, active only, ordered by consumed
    percentage descending. Header «<Month Year> · Gs. spent de Gs. budgeted». Each: type and progress
    bar (see 5.10). Empty: «No hay presupuestos configurados aún. Crear uno». Opening the dashboard
    records the month's caps (3.5).
11. **«Últimos movimientos»** (Latest movements, with «Ver todos», which opens Movements with the same
    account and period): the 5 most recent (date desc., ties by creation desc.) of the account and
    period, transfers included: description, date · account, amount in a green (credit) or red
    (debit) badge. Empty: «No hay movimientos registrados en este período.».
12. **«Mayores gastos»** (Largest expenses): the 5 largest debits of the account and period, without
    transfers: description, date · type, amount in red. Empty: «No hay gastos registrados en este
    período.».

While loading, each card shows its own skeleton; a slow card does not block the others.

### 5.3 Accounts

**List «Cuentas»** («Nuevo» button): bank accounts only, by name. Columns: «Nombre» (with a
«Principal» badge when applicable), «Saldo actual», «Color» (round swatch), «Creado», «Actualizado»
(dates), «Acciones»: edit, «Convertir en inversión» (Convert into investment; opens investment
creation in conversion mode, see 5.12) and delete. Empty: «No hay cuentas aún.».

**«Crear una nueva cuenta»** (Create a new account): «Nombre» (mandatory: «El nombre es requerido»;
max 100: «El nombre es muy largo»), «Color» (color picker, black by default, with the code next to
it) and the checkbox «Cuenta principal» with the help «Queda preseleccionada al filtrar movimientos y
al cargar uno nuevo. Podés marcar más de una: se usa la primera por orden alfabético.». Button
«Crear» / «Creando...». The account is born with balance 0. Returns to the list.

**«Editar cuenta»** (Edit account): the same fields plus a read-only «Saldo actual». «Guardar» (Save)
button. If the account is an investment, it redirects to the investment edit screen (an investment is
never edited as an account nor marked primary).

**«Eliminar cuenta»** (Delete account): «¿Estás seguro de que deseas eliminar la cuenta "<name>"?».
Consequences in 2.1. Returns to the account list or, if reached from Investments, to Investments. It
currently does not warn that all movements are deleted (see 7.9).

### 5.4 Movement types

**List «Tipos de movimiento»** («Nuevo» button): all catalogue types, including «Transferencia», by
name. Columns: «Nombre» (with an «Excluido de gráficos» badge when applicable), «Descripción»,
«Color», «Creado», «Actualizado», «Acciones» (edit and delete; absent on «Transferencia» and
«Rendimientos de inversiones»). Empty: «No hay tipos aún.».

**«Crear un nuevo tipo de movimiento»** (Create a new movement type): «Nombre» (1–100),
«Descripción» (mandatory, max 255: «La descripción es requerida» / «La descripción es muy larga»),
«Color» (default `#6B7280`) and the checkbox «Excluir de los gráficos de gastos» (Exclude from
expense charts) with the help «No aparece en «Gastos por tipo» ni en «Gastos diarios por tipo». Sigue
contando en saldos, egresos y flujo mensual.». Errors: «Ya existe un tipo de movimiento con ese
nombre» (already exists), «Solo el dueño de la app puede crear tipos de movimiento», «Los datos del
tipo de movimiento no son válidos» (invalid data). After creating, it returns to the previous screen.

**«Editar tipos de movimiento»** (Edit): same fields, «Guardar». **«Eliminar el tipo de
movimiento»** (Delete): «¿Esta seguro que quiere eliminar el tipo de movimiento "<name>"?». The
protected types respond "not found" if their edit or delete screens are opened.

### 5.5 Movements

**Screen «Movimientos».** Header with the buttons «Nuevo» (New; opens creation with the current
filter's account), «Importar» (Import), «Transferir» (Transfer), «Analizar con IA» (Analyse with AI,
5.7) and the view selector «Lista» / «Calendario» (List / Calendar, 5.6).

Filters (state in the page address):

- «Cuenta»: absent ⇒ primary account (or all if there is no primary); «Todas las cuentas»; or one
  account (see 6.11).
- «Tipo de movimiento»: «Todos los tipos» or one.
- «Período» (list only): the same buttons and fields as the dashboard, **without a default value**
  (with no period all movements are shown). It may have only one end.
- «Limpiar filtros» (Clear filters): all accounts, no type, no period (in the calendar it keeps the
  view and the week).
- Changing a filter goes back to page 1.

Below, three cards **«Ingresos»**, **«Egresos»**, **«Balance neto»** with 3.4 for the active filters
(in the calendar, for the visible week).

**List.** 25 movements per page, ordered by date and time descending with ties broken by creation
descending (mandatory so pagination neither repeats nor skips rows). Columns: «Fecha» (no time if
00:00), «Descripción», «Monto», «Cuenta» (color dot), «Tipo» (color dot), «Naturaleza» («Crédito» /
«Débito»; for transfers «Transferencia» with an outgoing or incoming arrow; if it is a debt payment,
also «Deuda: <name>» which opens the debt), «Acciones» (edit, delete; on a transfer leg they open the
transfer's edit/delete). With «Todas las cuentas» a transfer appears twice (one per leg). Footer:
«Página N de M» with «Anterior» and «Siguiente» (Previous / Next, disabled at the ends); page links
keep the filters and set the account explicitly.

Empty states:

- With some filter chosen by the user: «No hay resultados para estos filtros.».
- No filters and the primary applied by default: «No hay movimientos en tu cuenta principal. Ver
  todas las cuentas.» (link).
- No filters and no primary: «No hay movimientos aún.».

**«Crear un nuevo movimiento»** (Create a new movement):

| Field                                | Rule and message                                                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Fecha» (Date)                       | Date and time; defaults to now (local time). «La fecha es requerida» / «La fecha no es válida».                                                                                                                                                                                                                                                                                                               |
| «Descripción»                        | 1–255. «La descripción es requerida» / «La descripción es muy larga».                                                                                                                                                                                                                                                                                                                                         |
| «Monto» (Amount)                     | Integer > 0. «El monto debe ser un número entero positivo».                                                                                                                                                                                                                                                                                                                                                   |
| «Naturaleza» (Nature)                | «Crédito» / «Débito»; defaults to «Débito».                                                                                                                                                                                                                                                                                                                                                                   |
| «Cuenta» (Account)                   | Defaults to the account of the filter it was opened from, or the primary. «Cuenta inválida».                                                                                                                                                                                                                                                                                                                  |
| «Tipo de movimiento» (Movement type) | Searchable: filters by name ignoring case and accents («Buscar tipo…», «No se encontraron tipos»). If the text does not exactly match a type, it offers «Crear «<text>»», which opens the dialog «Nuevo tipo de movimiento» («Al crearlo queda seleccionado en el movimiento.») with the name prefilled; once created it is selected and «Tipo de movimiento creado» is shown. «Tipo de movimiento inválido». |

Buttons: «Crear» → returns to Movements **filtered by the account of the created movement** (not by
the primary). «Crear y agregar otro» (Create and add another) → saves, stays on the form with fields
cleared, date set to now and **the same account** selected. Server errors as a notification.

**«Editar movimiento»** (Edit movement): same fields with current values (date with time).
«Guardar». Only those six fields are written: the link to a debt or an investment, the unit value
and the import identifier are kept (see 6.16). A transfer leg redirects to editing the transfer. It
returns to where it was told (calendar) or to the list.

**«Eliminar movimiento»** (Delete movement): «¿Estás seguro de que deseas eliminar el siguiente
movimiento?» with description, amount and account. A transfer leg redirects to deleting the
transfer. The balance corrects itself; if it was a debt payment, the debt recalculates its
installments and next due date.

### 5.6 Movements calendar view

A weekly agenda-style view, one day at a time on narrow screens, which allows changing a movement's
date and time by dragging it.

- **Week**: Monday to Sunday. Chosen by any day of the week (normalised to Monday); an invalid value
  leads to the current week. Navigation: previous week, «Hoy» (Today), next week, and the label («2 –
  8 nov 2026», «30 nov – 6 dic 2026», «29 dic 2026 – 4 ene 2027»). Changing the week keeps account and
  type.
- **Own period**: it ignores the list's period and hides that filter; the totals cards and the AI
  analysis use the visible week. It respects the account and type filters.
- **Grid**: header with day («LUN»…«DOM») and number (today highlighted); a «Sin hora» (No time) band
  at the top; 24 one-hour rows labelled `HH:00`; on opening it scrolls to 07:00; a red line marks
  Paraguay's current time on today's column (updated every minute).
- **Movements at 00:00 = "no time"**: they go to the top band, not to the midnight row. The band
  shows up to 3 per day and «+N más» / «Mostrar menos» (expands for every day).
- **Blocks**: each movement takes 30 minutes in the grid, with the type's color (border and soft
  background), description, time and signed amount (`+Gs.` green for credit, `−Gs.` red for debit);
  an arrows icon if it is a transfer. If several overlap, they are split into side-by-side columns,
  up to 3; with more, the third column is replaced by a «+N» button that opens the list of hidden
  ones.
- **Narrow screen**: a single day; on top a strip with the 7 days («LUN 2» …) to change day. By
  default, today if it falls in the week, otherwise Monday.
- **Click on a block** (or Enter): detail window with color, description, «Miércoles, 7 de enero ·
  14:30» (or «· Sin hora»), signed amount, account, type, «Transferencia» if applicable, «Pago de
  <debt>» (link) if applicable, and buttons «Editar», «Eliminar», «Cerrar» (Edit, Delete, Close).
  Edit and delete open the normal screens (movement or transfer) and when done return to the same
  week and day of the calendar. Choosing an item from «+N» opens the same detail.
- **Dragging**:
  - to another position on the grid: new date = that day, time according to the position, rounded to
    multiples of 15 minutes, between 00:00 and 23:45;
  - to the «Sin hora» band: that day at 00:00;
  - to a day in the strip (narrow screen): that day, same time;
  - if date and time do not change, nothing happens.
    Only the movement's date is modified; a transfer moves as a whole (both legs). The change is shown
    immediately; if it fails it reverts and warns «No se pudo mover el movimiento» (Could not move the
    movement). After moving, the screen refreshes without losing the vertical scroll. On touch screens
    dragging starts with a long press (~¼ s); with a mouse, after moving a few pixels (a click without
    moving opens the detail).
- Notices: «No hay movimientos en esta semana.»; if the week has more than 1000 movements, the first
  1000 (by ascending date) are shown together with «Se muestran los primeros 1000 movimientos de esta
  semana.».

### 5.7 AI analysis

«Analizar con IA» button in Movements. It opens «Prompt para analizar tus movimientos» with
«Período: dd/mm/yyyy al dd/mm/yyyy. Copialo y pegalo en tu agente de IA.». The app does **not** call
any model: it builds a text for the user to copy.

- Period: in the calendar, the visible week. In the list: the filter's period; if there is none, the
  current month (only for this text; the list remains without a period); if only «Desde» is set, up
  to today; if only «Hasta» is set, from day 1 of that month. Respects account and type.
- It is generated when the dialog opens. States: skeleton while loading; «No hay movimientos para
  analizar con estos filtros.»; «Filtros inválidos» or «No se pudo generar el prompt» if it fails.
- The text is editable and has a «Copiar» (Copy) button («¡Copiado!» for 2 s). If the browser does
  not allow copying, it selects the text and warns «No se pudo copiar automáticamente: el texto quedó
  seleccionado, copialo a mano.». If the period has more than 1000 movements: «El período tiene más
  de 1000 movimientos: el prompt incluye solo los primeros 1000.».

Content of the text (in Spanish), in this order:

1. Role and instruction: personal finance advisor, answer in Spanish.
2. «Qué quiero que analices» (What I want analysed): period summary; where the money goes by type;
   recurring or small frequent expenses; debts (how much went to payments and how much is left);
   concrete recommendations.
3. «Cómo leer los datos» (How to read the data): amounts in guaraníes without decimals with dot as
   thousands separator; Crédito = in, Débito = out; the mark «(transferencia entre cuentas propias)»
   indicates an own-account transfer, which is neither income nor expense; a movement without that
   mark is real even if its description says "transferencia"; the «Deuda» column indicates a payment
   of that debt.
4. «Filtros»: period, account (or «Todas las cuentas»), type (or «Todos los tipos»), number of
   movements included and, if there was a cut-off, a warning that the totals are complete anyway.
5. «Totales del período»: income, expense and net balance (3.4) and a line clarifying whether they
   include own-account transfers or not (they include them only if filtered by account).
6. «Movimientos»: table with Fecha, Descripción, Cuenta, Tipo de movimiento, Naturaleza (with the
   transfer mark, which comes **only** from the movement being a transfer leg, never from the
   description), Monto, Deuda (or «—»). Ordered by ascending date. `|` characters and line breaks in
   the texts are neutralised so they do not break the table.
7. «Deudas involucradas» (Debts involved; only if some movement is a debt payment): for each debt
   involved, name, class; for installments «cuota de Gs. X, N/T cuotas pagadas, faltan Gs. Y.»; for
   services «Gs. X por período» (+ «, monto variable»); and «Finalizada.» or «Próximo vencimiento:
   dd/mm/yyyy.».

### 5.8 Bank statement import

Screen «Importar movimientos», a step-by-step wizard. All file analysis happens on the user's device;
the server only receives the lookup of already-imported identifiers and the movements to create.

**Step 1 — Source.** «Cuenta destino» (destination account; any of the user's accounts), «Banco /
formato» («Selecciona un formato»): «Itaú — Extracto de cuenta (Excel)» or «Solar Banco — Ahorros a
la vista (PDF)», and «Archivo» (file; filtered by extension according to the format). «Continuar»
(enabled with all three; «Leyendo...» while processing).

**Format check.** Before extracting, the file is checked for the expected columns or phrases. If they
are missing: error screen «El archivo no coincide con el formato esperado para "<format>".»,
«Falta(n) la(s) columna(s): …», «Columnas encontradas: … / ninguna», «Puede que el banco haya
cambiado el formato. Hay que actualizar el adaptador.» and «Volver». If the file cannot be read:
notification with the reason or «No se pudo leer el archivo».

**Itaú format (Excel `.xlsx`/`.xls`).**

- The first sheet is read. The header row is **searched by name** in any row (there is metadata
  before the table), ignoring case and accents. Required columns: «Fecha», «Descripcion»,
  «Movimiento», «Debitos», «Creditos». Column order does not matter.
- The following rows are read until the **first completely empty row** (what follows is a summary
  and is ignored).
- Date: text `d/m/yyyy`, spreadsheet date or spreadsheet serial number → calendar day.
- «Movimiento» is the receipt number (optional).
- Exactly one of «Debitos»/«Creditos» must have an amount ≠ 0; that defines the nature. Accepted
  amounts: number, `1.234.567,00`, `(1.234,00)`, `-1234`; the absolute value is taken, **rounded to an
  integer**.
- A problematic row does not abort the file: it stays as an error with its reason («Falta la fecha o
  la descripción», «La fila tiene monto en débito y crédito a la vez», «La fila no tiene monto»,
  «Fecha con formato desconocido: "…"», «Monto con formato desconocido: "…"» — missing date or
  description, both debit and credit, no amount, unknown date format, unknown amount format).

**Solar Banco format (PDF).**

- Text is extracted from all pages and grouped into lines by vertical position, ordered by horizontal
  position.
- Required header phrases (anywhere in the text): «Fecha Conf.», «Fecha Tran.», «Número
  Comprobante», «Descripción de la Transacción», «Importe Débito», «Importe Crédito», «Saldo Actual».
- Year: that of the **first `dd/mm/yyyy` date in the document** (the statement date). If there is
  none: «No se pudo determinar el año del extracto (falta la fecha de estado de cuenta).».
- Any line that starts with two `dd/mm` dates is a candidate movement. Fields in order: confirmation
  date, **transaction date** (the one used, combined with the year), receipt number, description,
  branch, debit, credit, balance. Same debit/credit rule as Itaú. A candidate line that does not fit:
  «No se pudo interpretar la fila».

**Deduplication identifier** (for each extracted row, computed once over the data as it came from the
statement):

- With a receipt number: `doc:<receipt>`. If the same receipt repeats **within the same file** (it
  happens in Itaú: a charge and its VAT share a number), all repetitions get an occurrence suffix:
  `doc:<receipt>:0`, `doc:<receipt>:1`, … in order of appearance.
- Without a receipt: fingerprint `fp:<h>:<n>`, where _h_ is the first 12 hexadecimal characters of the
  SHA-256 of `yyyy-mm-dd|<credit or debit>|<amount>|<normalised description>` (description lower-cased,
  accents removed, whitespace collapsed) and _n_ is the occurrence number of that fingerprint in the
  file (starting at 0).
- Editing the description in the preview does **not** change the identifier (so that re-importing the
  same file recognises the row).

**Step 2 — Preview.** Summary: «Filas a importar» (rows to import), «Total créditos», «Total
débitos», «Rango de fechas» (of the included rows). Each row: «Incluir» (include checkbox), status,
«Fecha», «Descripción» (editable, max 255), «Monto», «Naturaleza», «Tipo de movimiento» (selector).
Statuses:

| Status                                        | When                                                           | Included by default                 |
| --------------------------------------------- | -------------------------------------------------------------- | ----------------------------------- |
| «Nueva» (New)                                 | its identifier does not exist in the destination account       | yes                                 |
| «Ya importada» (Already imported)             | a movement with that identifier already exists in that account | no                                  |
| «Duplicada en el archivo» (Duplicate in file) | the identifier already appeared earlier in the file            | no (does not happen today, see 7.5) |
| «Error de lectura» (Read error)               | could not be read; shows «Fila N: <reason>»                    | no, and cannot be included          |

Bulk assignment: «Asignar tipo a las filas seleccionadas (N)» + «Asignar» (applies to the included
rows). «Continuar» validates and warns: «Asigná un tipo de movimiento a las N filas seleccionadas
antes de continuar.», «Completá la descripción de las N filas seleccionadas antes de continuar.», «La
descripción de N filas seleccionadas supera los 255 caracteres.», «No hay filas seleccionadas para
importar.» (missing type, missing description, description too long, nothing selected). «Volver»
returns to step 1.

**Step 3 — Confirmation.** «Se van a crear N movimientos en la cuenta elegida. Esta acción no se puede
deshacer.», the summary, «Volver» and «Confirmar importación» («Importando...»). Movements are created
dated on their day at **00:00** (no time), with the edited description, the assigned type and the
identifier; if when creating them one already exists in that account (a race, or an «Ya importada»
row included by hand), it is silently skipped without touching the balance. Result: «Se importaron N
movimientos.» or «Se importaron N movimientos, se omitieron M ya existentes.», and it returns to
Movements.

Properties that must be kept: re-importing the same file creates 0 movements; importing an
overlapping period only creates the new ones; the balance matches the sum of movements.

### 5.9 Transfers

They have no list of their own: they are seen as movements (5.5) and in the calendar. They are
created from the «Transferir» button in Movements, from «Registrar vencimiento» of a CDA (5.12) or
from the edit/delete action of one of their legs.

**«Nueva transferencia»** (New transfer): «Fecha» (date and time, defaults to now), «Descripción»
(1–255), «Monto» (integer > 0), «Cuenta de origen», «Cuenta de destino» (source, destination; each
selector hides the account chosen in the other). Messages: «La fecha es requerida», «Cuenta de origen
inválida», «Cuenta de destino inválida», «La cuenta de destino debe ser distinta a la de origen», plus
the database ones (3.3). It can be opened with source, destination, amount and description prefilled
(only the user's accounts and a positive integer amount are accepted; the description is cut to 255).
«Crear» returns to Movements or to the originating screen.

**«Editar transferencia»** (Edit transfer): same fields, «Guardar». **«Eliminar transferencia»**
(Delete transfer): «¿Estás seguro de que deseas eliminar la siguiente transferencia?» with
description, amount and «Cuentas: A → B». If either leg does not exist, both screens respond "not
found".

### 5.10 Budgets

**Screen «Presupuestos»** («Nuevo» button). Calendar month, not a date range; the current month by
default. Month selector: previous, month field, next, «Mes actual» (disabled if already on it) and the
label «Diciembre 2026». Opening the screen records any missing caps (3.5).

- Totals (active budgets only): «Total presupuestado» (total budgeted), «Total gastado» (total spent,
  red), «Restante del mes» (remaining this month; green if ≥ 0, red otherwise).
- List: active first, paused last and dimmed; within each group by type name. Columns: «Tipo» (color),
  «Tope» (cap), «Gastado» (spent), «Restante» (remaining; red if negative), «Progreso», «Acciones»
  (see history, edit, delete).
- Progress: bar with the percentage (length capped at 100 %) and «Gs. spent / Gs. cap»; on the right
  «Restan Gs. X» (X left) or «Excedido Gs. X» (exceeded, red). Bar color: the type's; amber
  (`#f59e0b`) from 80 %; red (`#ef4444`) if exceeded. A paused budget shows the «Pausado» badge
  instead of the bar.
- Empty: «No hay presupuestos configurados aún.».

**«Crear un nuevo presupuesto»** (Create a new budget): «Tipo de movimiento» («Tipo de movimiento
inválido»), «Tope mensual (Gs.)» (monthly cap; integer > 0). Born active. Errors: «Ya existe un
presupuesto para este tipo de movimiento» (one already exists for this type) or «No se pudo crear el
presupuesto».

**«Editar presupuesto»** (Edit budget): additionally, the «Activo» checkbox with the help «Pausar un
presupuesto (desmarcarlo) conserva todo su histórico; eliminarlo lo borra.». On save: updates cap,
type and status, and **rewrites the current month's cap** (never past months). Errors: «Ya existe un
presupuesto para este tipo de movimiento» or «No se pudo guardar el presupuesto».

**«Eliminar presupuesto»** (Delete budget): «¿Está seguro que quiere eliminar el presupuesto de
"<type>"?» and «El borrado se lleva todo el histórico mensual de este presupuesto y no se puede
deshacer. Si solo querés dejar de usarlo sin perder el histórico, pausalo desde la edición.».

**«Histórico: <type>»** (History): last 12 recorded months (3.5). Bar chart Cap (gray) vs Spent (red)
from oldest to newest if there are at least 2 months (otherwise: «Todavía no hay histórico suficiente
para graficar: los meses se registran a medida que pasan.»), and a table «Mes», «Tope», «Gastado»,
«Diferencia» (green/red), from most recent to oldest. No months: «Este presupuesto todavía no tiene
meses registrados.».

### 5.11 Debts

**Screen «Deudas»** («Nueva» button), two sections.

**«Deudas de <Month Year>»**: month selector (like budgets; current month by default), totals «Total
del mes», «Pagado» (green), «Pendiente» (red if > 0) and the monthly list (3.6): «Nombre» (dot with
the type's color), «Cuota» (`n/T` for installments, otherwise «—»), «Vence» (the month's due date or
«—»; in the current month, below and in red «+1 atrasada» / «+N atrasadas» — N overdue), «Pagado en
el mes» (or «—»), «Pendiente» (with `≈` if variable, or «—»), «Estado» («Pagada», «Pendiente»,
«Vencida»), «Acciones» («Ver deuda»; «Pagar deuda» if it has something pending and is not finished,
returns to this month). Empty: «No hay deudas para este mes.».

**«Todas las deudas»** (All debts): order from 3.6. Columns: «Nombre», «Tipo» («Servicio»/«En
cuotas»), «Monto» (`≈` if variable), «Cuotas» (`paid/total` or «—»), «Pagado», «Por pagar»
(installments only, `≈` if variable), «Próximo vencimiento» (date + relative label, red if due; «—»
if none), «Estado» («Finalizada» / «Activa»; finished ones dimmed), «Acciones»: «Ver deuda», «Pagar
deuda» (if not finished), «Editar deuda», «Eliminar deuda». Empty: «No hay deudas cargadas aún. Crear
una.».

**«Crear una nueva deuda»** (Create a new debt):

| Field                                              | Rule and message                                                                                                                                                                                  |
| -------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Nombre»                                           | 1–100. «El nombre es requerido» / «El nombre es muy largo».                                                                                                                                       |
| «Tipo»                                             | «Servicio» (default) / «En cuotas».                                                                                                                                                               |
| «Modalidad»                                        | «Monto fijo» (default) / «Monto variable».                                                                                                                                                        |
| «Monto» (or «Monto base (aproximado)» if variable) | Integer > 0.                                                                                                                                                                                      |
| «Tipo de movimiento»                               | Mandatory. «Tipo de movimiento inválido».                                                                                                                                                         |
| «Próximo vencimiento» (next due date)              | Date. Help: «La próxima cuota o factura que vas a pagar.». «El vencimiento es requerido» / «La fecha no es válida». Stored as the first due date.                                                 |
| «Total de cuotas» (installments only)              | Integer ≥ 1. «El total de cuotas es requerido».                                                                                                                                                   |
| «Cuotas pendientes» (installments only)            | Between 1 and the total. «Las cuotas pendientes son requeridas» / «Las cuotas pendientes deben estar entre 1 y el total». Shows «N de T ya pagadas». Stored as previously paid = total − pending. |

**«Editar deuda»** (Edit debt): same fields, «Tipo» disabled (to change it, delete and recreate).
«Cuotas pendientes» comes prefilled with the remaining installments; on save, previously paid = total
− pending − payments already recorded; if negative: «Las cuotas pendientes más los pagos ya
registrados superan el total de cuotas». It does not touch the finished mark. Returns to the detail
or the list depending on where it was opened from.

**Debt detail** (title = name): cards «Pagado», for installments «Por pagar» and «Cuotas»
(`paid/total`), «Próximo vencimiento» (date and label, or «—»), «Estado» («Finalizada»/«Activa»).
Buttons: «Pagar» (if not finished), «Editar», and «Marcar como finalizada» / «Reabrir» (Mark as
finished / Reopen; hidden if the installment debt ended by having paid all installments, because
reopening it would have no effect). Section «Pagos» (Payments): all payments (no pagination), most
recent first, with «Fecha», «Descripción», «Monto», «Cuenta» and edit/delete (movement screens).
Empty: «Todavía no hay pagos registrados.».

**«Registrar pago – <name>»** (Record payment): subtitle «<movement type> · vence dd/mm/yyyy».
Fields: «Cuenta» (primary by default; «Cuenta inválida»), «Fecha» (now), «Monto» (prefilled with the
debt amount and **locked if the mode is fixed**), «Descripción» (prefilled: «Cuota N/T – <name>» for
installments, with N = paid installments + 1; «<name> – <Month Year of next due date>» for
services). «Registrar pago» creates the payment (3.6) and returns to the originating screen
(dashboard, list, month or detail). If the debt is already finished, the screen redirects to the
detail.

**«Eliminar deuda»** (Delete debt): shows name, type and paid amount, and warns «Los N pagos
registrados quedan como movimientos sin deuda asociada; el saldo de las cuentas no cambia.» (the N
payments remain as movements without a debt; balances do not change).

### 5.12 Investments

**Screen «Inversiones»** («Nueva inversión» button). Totals: «Total invertido» (Σ current value) and
«Rendimiento acumulado» (Σ accumulated return, signed). List by name: «Nombre» (opens the detail),
«Tipo» («CDA» / «Fondo mutuo»), «Valor actual», «Rendimiento acumulado» (signed), «Detalle» (CDA:
«Tasa anual: 12%», «Vencimiento», «Próximo cobro»; fund: «Cuotapartes» with 4 decimals, «Último valor
cuota» with its date) plus status badges («Finalizado», «Vencido», «Cobro pendiente», «Falta valor
cuota» — missing unit value), and the actions menu. Empty: «No hay inversiones aún.».

Actions on an investment (as a menu in the list; as icons in the detail):

| Action                                    | When it appears                           | What it does                                                                                                                                                                                        |
| ----------------------------------------- | ----------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| «Ver detalle»                             | always (except in the detail itself)      | opens the detail                                                                                                                                                                                    |
| «Registrar cobro»                         | CDA with a next collection and not closed | 5.12 collection                                                                                                                                                                                     |
| «Registrar vencimiento» (Record maturity) | matured CDA with a payout account         | opens «Nueva transferencia» from the CDA to the payout account for the current balance, description «Vencimiento <name>»; on save it returns to Investments and the CDA is left at 0 («Finalizado») |
| «Aportar», «Retirar», «Actualizar valor»  | funds                                     | 5.12 operations and valuation                                                                                                                                                                       |
| «Editar inversión»                        | always                                    | edit                                                                                                                                                                                                |
| «Eliminar inversión»                      | always                                    | uses the account delete confirmation and returns to Investments                                                                                                                                     |

**«Nueva inversión»** (New investment) / **«Convertir en inversión»** (Convert into investment, from
a bank account):

| Field                                                         | Rule and message                                                                                                         |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| «Nombre»                                                      | 1–100 (when converting, prefilled with the account's name).                                                              |
| «Color»                                                       | (when converting, the account's).                                                                                        |
| «Tipo»                                                        | «CDA» (default) or «Fondo mutuo». A fund only asks for name and color.                                                   |
| «Entidad» (CDA)                                               | Optional, max 100. «La entidad es muy larga».                                                                            |
| «Capital» (CDA)                                               | Integer > 0. «El capital debe ser mayor a cero». When converting, prefilled with the account balance (or 0 if negative). |
| «Tasa anual (%)» (CDA)                                        | > 0 and ≤ 100, step 0,01. «La tasa debe estar entre 0 y 100».                                                            |
| «Frecuencia de pago» (CDA)                                    | «Mensual» (default), «Trimestral», «Semestral», «Anual», «Al vencimiento».                                               |
| «Inicio» (CDA)                                                | Date; defaults to today (Paraguay). «La fecha es requerida» / «La fecha no es válida».                                   |
| «Vencimiento» (CDA)                                           | Date after the start. «El vencimiento debe ser posterior al inicio».                                                     |
| «Cuenta de cobro» (CDA)                                       | Bank accounts only. «Elegí la cuenta de cobro».                                                                          |
| «Cuenta de origen del capital» (new CDA, not when converting) | Bank accounts only. «Elegí de qué cuenta sale el capital».                                                               |

«Crear» / «Convertir» runs 3.7 and returns to Investments. A new CDA moves the principal from the
source account; a conversion moves no money (the balance is already in the account). Converting an
account with movements into a fund leaves those movements as operations without a unit value («Falta
valor cuota») until they are completed in the detail.

**«Editar inversión»** (Edit investment): same fields with «Tipo» disabled and without source
account. «Guardar».

**Detail** (title = name): class and status badges, actions, and data: «Valor actual», «Rendimiento
acumulado»; for CDAs «Capital», «Frecuencia de pago», «Entidad» and «Cuenta de cobro» (if any), «Tasa
anual», «Vencimiento», «Próximo cobro»; for funds «Cuotapartes» and «Último valor cuota».

- Funds — section «Aportes y retiros» (Contributions and withdrawals): all fund movements that are
  not adjustments (most recent first): «Fecha», «Descripción», «Monto», «Naturaleza», «Valor cuota»
  (editable field with «Guardar», and the «Falta valor cuota» badge if missing; on save it shows
  «Valor cuota guardado»; value ≤ 0: «El valor cuota debe ser mayor a cero») and «Cuotapartes» of
  that operation (signed, 4 decimals). Empty: «No hay aportes ni retiros aún.».
- Section «Cobros de intereses» (Interest collections, CDA) or «Ajustes de valor» (Value
  adjustments, fund): «Fecha», «Cuenta», «Descripción», signed «Monto» and, for funds, «Valor cuota».
  Empty: «No hay cobros registrados aún.» / «No hay ajustes de valor aún.».

**«Registrar cobro – <name>»** (Record collection, CDA): «Cuenta de cobro» (bank accounts; defaults
to the CDA's), «Fecha» (defaults to the next collection at 00:00, or now if none), «Monto»
(prefilled with the estimated interest of one period, see 3.7; help «Estimado: capital × tasa.
Corregilo con lo que cobraste.» — estimate, correct it with what you collected), «Descripción»
(«Intereses CDA <name>»). «Registrar cobro». Each recorded collection advances the next collection by
one period.

**«Aportar – <name>» / «Retirar – <name>»** (Contribute / Withdraw, fund): «Desde» / «Hacia» (from /
to; bank account; «Elegí una cuenta»), «Fecha» (now), «Monto», «Valor cuota» (decimal; «El valor
cuota es requerido» / «El valor cuota debe ser mayor a cero»), «Descripción» («Aporte a <name>» /
«Retiro de <name>»). Preview «Compra N cuotapartes» / «Vende N cuotapartes» (buys / sells N units;
amount / unit value, 4 decimals). Button «Aportar» / «Retirar».

**«Actualizar valor – <name>»** (Update value, fund): if there are operations without a unit value,
it only shows «Hay aportes o retiros sin valor cuota. Completalos en el detalle del fondo. Ir al
detalle». Otherwise: «N cuotapartes · valor registrado Gs. X», fields «Valor cuota» and «Fecha»
(now), preview «N cuotapartes × V = Gs. T (+Gs. difference)» and «Actualizar valor» (3.7).

### 5.13 Screen map

Forty-two screens plus one entry point without a screen (email link validation):

| Area                        | Screens                                                                                                                              |
| --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| Home and authentication (7) | Home page; «Login»; «Sign up»; sign-up success; recovery request; new password; authentication error. (+ email link validation, 4.4) |
| Dashboard (1)               | «Dashboard»                                                                                                                          |
| Accounts (4)                | List; create; edit; delete                                                                                                           |
| Movement types (4)          | List; create; edit; delete                                                                                                           |
| Movements (5)               | List/calendar; create; edit; delete; import                                                                                          |
| Transfers (3)               | Create; edit; delete                                                                                                                 |
| Budgets (5)                 | List; history; create; edit; delete                                                                                                  |
| Debts (6)                   | List; detail; record payment; create; edit; delete                                                                                   |
| Investments (7)             | List; detail; record collection; contribute/withdraw; update value; create/convert; edit                                             |

Every detail, edit or delete screen that receives a non-existent or someone else's record shows «404
/ Página no encontrada / Volver al inicio» (Page not found / Back home).

---

## 6. Behaviours that must be preserved

1. **"Today" is Paraguay's date** (`America/Asuncion`), not the server's nor the browser's: default
   day and week of the calendar, current-time line, «7 días»/«1 mes» ranges and the cut at today in
   «Gastos diarios», default start of a CDA and its matured/collection-due status. A server in UTC is
   already in "tomorrow" between 21:00 and 24:00 Paraguay time.
2. **Movement dates without a time zone**: they are stored and compared as Paraguay local time.
   Storing them with a zone and converting to UTC would move a movement at 22:00 on 30/09 to 01/10 and
   change its month in the dashboard and budgets. Accepted trade-off: they are shown as Paraguay time
   even if the user is in another zone.
3. **Every range end is exclusive of the next day**: "until 31/12" means `< 01/01 00:00`, never
   `≤ 31/12` (that would lose everything after 00:00 on the last day). The start is `≥ day 00:00`.
4. **Ordering with a tie-breaker**: the movements list orders by date and time descending and, on
   equality, by creation descending (without a tie-breaker pagination repeats or skips rows). The
   calendar and the AI text, ascending with the same tie-breaker. "Largest expenses" orders by amount
   descending with the same tie-breaker.
5. **Rounding**: amounts are integers. The calculator only rounds the final result. Import rounds each
   amount to the nearest integer. Fund valuation rounds the target value to an integer and records
   the difference. Units are not rounded when computed (only when displayed, to 4 decimals). The
   estimated interest is rounded to an integer.
6. **00:00 = "no time"**: omitted when showing the date, goes to the calendar's «Sin hora» band and is
   the time of everything imported (statements carry no time).
7. **Recurring dates always from the base date, never chained**: next due date = first due date +
   _payments_ months; next collection = start + (collections + 1) × period. Adding a month to the
   previous result would leave the day stuck at 28 from the first February onwards.
8. **Derived values are not stored** (except the balance, which the database maintains): budget spent,
   debt status, units, accumulated return, next collection. Any edit or deletion of a movement from
   any screen must be reflected automatically.
9. **Only movements move the balance** (3.2), including moving a movement between accounts. Nobody
   writes it directly; a new account starts at 0.
10. **Transfers are neither income nor expenses** in any sum (totals without an account, expenses by
    type, monthly flow, daily expenses, budgets, debts, "Largest expenses"), except: totals filtered by
    one account (they include them) and fund units (they include them).
11. **Three-state account filter**: unspecified ⇒ primary account; "all" ⇒ explicit; one account ⇒
    that one. That is why every link the app builds (pagination, «Ver todos», «Limpiar filtros», view
    or week change) carries the account explicitly: omitting it would mean "primary account", not
    "all". The resolved value is what the selector shows (if it were read separately, the selector
    would say "all" while the list shows the primary).
12. **Primary account**: there can be several; the first in alphabetical order of name wins.
13. **Reads that write**: showing budgets (screen, totals and dashboard card) creates the missing
    monthly cap records, always **before** reading the status. Do not cache those reads: if the write
    does not run, the current month never enters the history.
14. **Editing a budget's cap only rewrites the current month.**
15. **`exclude_from_expense_charts` is filtered before computing the top 8 and the percentages** (a
    type removed afterwards would already have taken a slot and added to the total), and only in
    those two charts.
16. **Editing a movement writes only its editable fields** (date, description, amount, nature,
    account, type). Never clear the link to a debt or an investment, the unit value or the import
    identifier when editing: a payment or a return would be silently unlinked.
17. **Dragging in the calendar changes only the date**; a transfer moves as a whole.
18. **Debt payments, interest collections, fund operations and valuations only through their
    validated operations** (3.6, 3.7): they validate owner and account class, copy the debt's type,
    use the fixed returns type.
19. **Debts per month**: payments cover due dates in order; overdue items only count in the current
    month; an advance payment leaves «Pagada» without adding to the month's «Pagado».
20. **Absolute valuation**: the adjustment brings the balance to the target value, it does not add a
    delta.
21. **Import deduplication**: the exact identifier format (`doc:`, occurrence suffix only if
    repeated, `fp:` with a 12-character fingerprint over
    `yyyy-mm-dd|nature|amount|normalised description` and occurrence) must stay identical, or
    re-importing old statements would duplicate everything. If a statement ever carries a time, it
    goes separately and outside the fingerprint. Uniqueness is per account and must not prevent manual
    movements without an identifier.
22. **Aggregations over the complete set**: every sum is computed over all rows, never over a
    truncated or paginated list (the current data server cuts responses at 1000 rows without
    warning).
23. **Fixed ids**: the two system movement types and the app owner (2.8).
24. **Security in the database**: isolation between users is guaranteed by the row-level rules and the
    validated operations, not by the interface's filters.
25. **Internal-only return destinations**: any "return to" arriving via the address is only accepted
    if it is an app screen (prevents redirects to external sites).
26. **Forms inside a dialog do not submit the form that contains them** (creating a type from the
    movement form must not submit the movement).
27. **The amount calculator never executes text as code.**

---

## 7. Questionable current behaviours

Bugs or inconsistencies found. They are flagged so it can be decided whether to replicate or fix them.

1. **"Today" and "current month" do not always come from Paraguay.** The default current month of
   budgets, debts and the dashboard, the «Vence hoy / en N días» labels, the 7-day limit of
   «Vencimientos» and «Próximos cobros», and the «Vencida» status of a debt use the server's time
   zone; the period buttons («Mes actual», etc.) use the browser's. The rest uses Paraguay (6.1). With
   a server in UTC, in the last hours of the day or month results can jump to the next day or month.
2. **The database uses its own date** (in UTC) in two places: the "current month" cap of
   `ensure_budget_periods` and a budget's first month (month of `created_at`, truncated in the
   database's zone). A budget created on 30/09 at 22:00 Paraguay time starts in October.
3. **Default value of `movements.date`**: if inserted without a date, it would take the database's
   local time (UTC), not Paraguay's. Today the app always sends the date.
4. **Import preview with shifted dates**: the preview dates and the summary's «Rango de fechas» are
   shown interpreting the day as UTC midnight, so in Paraguay they appear **one day earlier**. The
   saved date is correct.
5. **The «Duplicada en el archivo» status never appears**: since repetitions already carry an
   occurrence suffix, no identifier repeats within the file.
6. **«Ya importada» rows can be included by hand**; on confirmation they are skipped and reported as
   «omitidos» (skipped).
7. **Solar statements crossing year end** get the statement's year (a movement on 30/12 in a statement
   dated 05/01 is dated in the new year). Also, the row number reported in Solar errors is an internal
   number (page × 1000 + position), not a real row.
8. **Deleting an account leaves orphaned transfers**: the leg in the other account keeps its effect on
   the balance, is still marked as a transfer and **cannot be edited or deleted from the interface**
   (the transfer screen responds "not found" because the other leg is missing). It also happens when
   deleting an investment (the principal transfer and the contributions) and when deleting a CDA (the
   interest collections remain as normal credits).
9. **Account deletion reports no errors and does not warn about the cascade**: if the database rejects
   the deletion, no message appears; the confirmation does not mention that all movements are
   deleted.
10. **Movement types for non-owners**: the interface offers create/edit/delete to anyone. Editing fails
    without a clear message; **deleting deletes nothing but returns to the list as if it had worked**.
    Deleting a type used by movements or debts fails without a message. Deleting a type with a budget
    deletes the budget and its history without warning. After creating a type from its own screen,
    the list is not necessarily refreshed on return.
11. **Type description**: the database allows it empty but the interface requires it; a type without a
    description cannot be edited without filling it in.
12. **Authentication**: the screens are in English while the rest is in Spanish; there is no way to
    sign out inside the app nor a link to the home page where «Logout» is. The home page has no
    content.
13. **«Creado»/«Actualizado» dates** of accounts and types are shown with the environment's default
    regional format, not `dd/mm/yyyy`; and an account's «Actualizado» changes with every movement
    (3.1).
14. **«Distribución del saldo» with balance 0**: the warning says «saldo negativo» (negative balance)
    but it also triggers with a balance of exactly 0, which happens whenever there is an empty account
    or a CDA already matured and collected; then the ring is replaced by bars.
15. **«Mayores gastos» can show fewer than 5**: it takes the 25 largest debits and only then removes
    the transfers; if many of those 25 are transfers, fewer than 5 remain even though there are more
    expenses.
16. **«Evolución mensual» does not appear with the default period** (a single month). It may be
    intentional.
17. **Budgets and months**: viewing a month before the budget's creation shows it with the current cap
    and that month's real spending; reactivating a paused budget fills the paused months with the
    current cap; changing a budget's type retroactively changes the "spent" of its whole history;
    editing a paused budget still rewrites the current month's cap.
18. **Editing a debt**: the field is called «Próximo vencimiento» (next due date) but edits the
    **first** due date; with payments recorded the value shown is not the next one and changing it
    shifts the whole schedule. A fully paid installment debt cannot be edited (pending must be ≥ 1).
    Some errors of the numeric installment fields (for example 0) come out with the validator's
    generic message in English.
19. **Debt payments from investments**: the payment account can be an investment (the database only
    requires it to belong to the user).
20. **Editing a CDA's principal does not move money**, and converting an account into a CDA does not
    validate that the principal matches the balance: «Capital» and «Valor actual» can diverge.
21. **Editing a transfer that is a fund contribution/withdrawal**: the unit value stays on the row that
    had it; if the accounts are swapped, the unit value ends up on the bank leg and the fund is left
    with an operation without a unit value.
22. **Manual movements in a fund** (entered as a normal movement) count as operations without a unit
    value and block valuation until completed. It may be intentional.
23. **Funds' «net invested» is computed but not shown.**
24. **Misaligned validations**: the interface accepts 3-digit colors or colors without `#` while the
    database requires `#RRGGBB` (it does not happen with the color picker, which always gives 6
    digits); account name 100 in the interface and 200 in the database; the transfer date is only
    validated as "not empty".
25. **Raw server messages**: several forms show the error text exactly as returned by the server
    (possibly in English and technical) instead of their own message.
26. **Out-of-range pagination**: a page beyond the last shows «No hay resultados para estos filtros.»
    without controls to go back; an invalid page number is not validated.
27. **Percentages with a dot**: in the «Distribución del saldo» legend the percentage is shown with a
    decimal point (`37.5%`) instead of a comma.
28. **Returns as income/expense**: a negative fund adjustment appears as «Egreso» and in «Mayores
    gastos», and would count toward a budget of type «Rendimientos de inversiones» if someone created
    one. Documented as intentional in the project, but worth reviewing.
29. **«Crear y agregar otro»** shows no success confirmation.
30. **The row-level rules of `accounts` and `movements`** use a way of evaluating the user that repeats
    per row (slower on bulk inserts) and some of them also apply to visitors without a session; it is
    not a security hole (a visitor has no user and sees nothing), but it does not follow the
    convention of the other tables.
31. **Users and deletion**: owned tables reference the user without a delete rule; deleting a user
    with data would fail.

---

## 8. Open questions

Things that cannot be confirmed from the code or the schema:

1. **Actual configuration of the authentication service**: whether sign-up is open in production,
   whether email confirmation is required (the project's local configuration has it disabled, but the
   sign-up screen asks to confirm it), minimum password length, session duration, and which email
   templates are used (whether links go through the token validation entry point or directly to the
   destination screen).
2. **Actual time zone of the app server and the database** in production (affects 7.1 and 7.2). UTC is
   assumed for the database.
3. **Where the app runs today** (there is no deployment configuration in the code; the home page
   assumes a provider through environment variables).
4. **Existing data**: how many users exist besides the owner (at least one test user exists for the
   automated tests), whether there are movement types without a description, whether there are
   orphaned transfers or mismatched balances (the project documents diagnostic queries, which suggests
   it happened at some point), and which types are marked as excluded from the charts besides
   «Prestado».
5. **Itaú `.xls` format**: the import accepts the extension, but there is no evidence it has been
   tested with that format.
6. **Solar statements crossing year end**: there are no examples; it is unknown how they come.
7. **Data server row limit** (1000): it is the value the code assumes; it cannot be verified from
   here.
8. **Intent behind some questionable behaviours**: whether «Evolución mensual» hides itself on purpose
   with a single month (7.16), whether returns should count as income/expense (7.28) and whether manual
   movements in a fund should block valuation (7.22).
9. **Planned evolution**: the project documentation has an approved, not implemented, plan to turn the
   app into a suite of personal apps (launcher, calendar, Telegram reminders) named «OwnWorld». It is
   not part of the current behaviour.
