import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { FINANCES_TIME_ZONE } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { budgetPeriods, budgets, type Budget, type NewBudget } from "../../db/schema";
import { PG_UNIQUE_VIOLATION, pgErrorCode } from "../../db/errors";
import { rowsOf } from "../../db/rows";

export interface BudgetStatusRow {
  id: string;
  movementTypeId: string;
  movementTypeName: string;
  movementTypeColor: string;
  /** The month's cap: the recorded one, or else the current one. */
  amount: number;
  currentAmount: number;
  spent: number;
  isActive: boolean;
  periodCount: number;
  /** `YYYY-MM`, or `null` without recorded months. */
  firstPeriod: string | null;
  lastPeriod: string | null;
}

export interface BudgetHistoryRow {
  /** `YYYY-MM`. */
  month: string;
  amount: number;
  spent: number;
}

type BudgetData = Pick<NewBudget, "movementTypeId" | "amount" | "isActive">;

/** First day of a budget's first month: the month it was created in, in Paraguay (fixes spec 7.2). */
const FIRST_MONTH = sql`date_trunc('month', b.created_at at time zone ${FINANCES_TIME_ZONE})::date`;

/** Σ debits of the budget's type in [start, end), from all its owner's accounts, without transfers. */
function spentBetween(start: unknown, end: unknown) {
  return sql`coalesce((
    select sum(m.amount)
    from movements m
    join accounts a on a.id = m.account_id
    where a.user_id = b.user_id
      and m.movement_type_id = b.movement_type_id
      and m.type = 'debit'
      and m.transfer_id is null
      and m.date >= ${start}
      and m.date < ${end}
  ), 0)`;
}

@Injectable()
export class BudgetsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /**
   * Records the cap of every missing month of the user's active budgets, from
   * each one's first month up to `currentMonth` (`YYYY-MM-01`), with the
   * current cap (spec 3.5). Never touches recorded months.
   */
  async ensurePeriods(userId: number, currentMonth: string): Promise<void> {
    await this.db.execute(sql`
      insert into budget_periods (budget_id, period_month, amount)
      select b.id, month::date, b.amount
      from budgets b
      cross join generate_series(${FIRST_MONTH}, ${currentMonth}::date, interval '1 month') as month
      where b.user_id = ${userId} and b.is_active
      on conflict (budget_id, period_month) do nothing
    `);
  }

  /** Every budget of the user in a month (`YYYY-MM-01`), active ones first, by type name. */
  async statusForMonth(userId: number, monthStart: string, nextMonthStart: string) {
    const result = await this.db.execute(sql`
      select
        b.id,
        mt.id as "movementTypeId",
        mt.name as "movementTypeName",
        mt.color as "movementTypeColor",
        coalesce(p.amount, b.amount) as amount,
        b.amount as "currentAmount",
        ${spentBetween(sql`${monthStart}::timestamp`, sql`${nextMonthStart}::timestamp`)} as spent,
        b.is_active as "isActive",
        (select count(*) from budget_periods bp where bp.budget_id = b.id) as "periodCount",
        (select to_char(min(bp.period_month), 'YYYY-MM') from budget_periods bp where bp.budget_id = b.id) as "firstPeriod",
        (select to_char(max(bp.period_month), 'YYYY-MM') from budget_periods bp where bp.budget_id = b.id) as "lastPeriod"
      from budgets b
      join movement_types mt on mt.id = b.movement_type_id
      left join budget_periods p on p.budget_id = b.id and p.period_month = ${monthStart}::date
      where b.user_id = ${userId}
      order by b.is_active desc, lower(mt.name), b.id
    `);

    return rowsOf(result).map(toStatusRow);
  }

  async findByIdForUser(id: string, userId: number): Promise<Budget | undefined> {
    const [budget] = await this.db
      .select()
      .from(budgets)
      .where(and(eq(budgets.id, id), eq(budgets.userId, userId)));

    return budget;
  }

  /** `YYYY-MM` of the budget's first month. */
  async firstMonth(id: string): Promise<string> {
    const result = await this.db.execute(
      sql`select to_char(${FIRST_MONTH}, 'YYYY-MM') as month from budgets b where b.id = ${id}`,
    );

    return String(rowsOf(result)[0].month);
  }

  /** Returns `undefined` if the user already has a budget for the type. */
  async create(data: NewBudget): Promise<Budget | undefined> {
    const [budget] = await this.db
      .insert(budgets)
      .values(data)
      .onConflictDoNothing({ target: [budgets.userId, budgets.movementTypeId] })
      .returning();

    return budget;
  }

  /**
   * Updates the budget and, if it stays active, the current month's cap: past
   * months keep theirs (spec 6.14). Returns `'duplicate'` if the user already
   * has a budget for the new type.
   */
  async update(
    id: string,
    userId: number,
    data: BudgetData,
    currentMonth: string,
  ): Promise<Budget | "duplicate" | undefined> {
    try {
      return await this.db.transaction(async (tx) => {
        const [budget] = await tx
          .update(budgets)
          .set(data)
          .where(and(eq(budgets.id, id), eq(budgets.userId, userId)))
          .returning();

        if (budget?.isActive) {
          await tx
            .insert(budgetPeriods)
            .values({ budgetId: id, periodMonth: currentMonth, amount: budget.amount })
            .onConflictDoUpdate({
              target: [budgetPeriods.budgetId, budgetPeriods.periodMonth],
              set: { amount: budget.amount },
            });
        }

        return budget;
      });
    } catch (error) {
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) return "duplicate";

      throw error;
    }
  }

  /** Deletes the budget and its monthly history. */
  async delete(id: string, userId: number): Promise<boolean> {
    const deleted = await this.db
      .delete(budgets)
      .where(and(eq(budgets.id, id), eq(budgets.userId, userId)))
      .returning({ id: budgets.id });

    return deleted.length > 0;
  }

  /** The latest `limit` recorded months, newest first, with the cap they had and what was spent. */
  async history(id: string, limit: number): Promise<BudgetHistoryRow[]> {
    const monthEnd = sql`(p.period_month + interval '1 month')`;
    const result = await this.db.execute(sql`
      select
        to_char(p.period_month, 'YYYY-MM') as month,
        p.amount,
        ${spentBetween(sql`p.period_month::timestamp`, monthEnd)} as spent
      from budget_periods p
      join budgets b on b.id = p.budget_id
      where p.budget_id = ${id}
      order by p.period_month desc
      limit ${limit}
    `);

    return rowsOf(result).map((row) => ({
      month: String(row.month),
      amount: Number(row.amount),
      spent: Number(row.spent),
    }));
  }
}

function toStatusRow(row: Record<string, unknown>): BudgetStatusRow {
  return {
    id: String(row.id),
    movementTypeId: String(row.movementTypeId),
    movementTypeName: String(row.movementTypeName),
    movementTypeColor: String(row.movementTypeColor),
    amount: Number(row.amount),
    currentAmount: Number(row.currentAmount),
    spent: Number(row.spent),
    isActive: Boolean(row.isActive),
    periodCount: Number(row.periodCount),
    firstPeriod: stringOrNull(row.firstPeriod),
    lastPeriod: stringOrNull(row.lastPeriod),
  };
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}
