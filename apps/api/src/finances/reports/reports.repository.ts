import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { rowsOf } from "../../db/rows";

/** The user's movements in [from, toExclusive), of one account or all (`YYYY-MM-DD`). */
export interface ReportFilter {
  userId: number;
  accountId?: string;
  from: string;
  toExclusive: string;
}

/**
 * Aggregations of the dashboard (spec 3.4), always over every matching row.
 * Transfers are never income nor expense here.
 */
@Injectable()
export class ReportsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** Σ debits per type, largest first, without the types excluded from expense charts. */
  async expensesByType(filter: ReportFilter) {
    const result = await this.db.execute(sql`
      select mt.id, mt.name, mt.color, sum(m.amount) as total
      from movements m
      join accounts a on a.id = m.account_id
      join movement_types mt on mt.id = m.movement_type_id
      where ${scope(filter)} and m.type = 'debit' and m.transfer_id is null
        and not mt.exclude_from_expense_charts
      group by mt.id, mt.name, mt.color
      order by total desc, lower(mt.name)
    `);

    return rowsOf(result).map((row) => ({
      movementType: label(row),
      total: Number(row.total),
    }));
  }

  /** Income and expense of each month that has movements, oldest first. */
  async monthlyFlow(filter: ReportFilter) {
    const result = await this.db.execute(sql`
      select
        to_char(date_trunc('month', m.date), 'YYYY-MM') as month,
        coalesce(sum(m.amount) filter (where m.type = 'credit'), 0) as income,
        coalesce(sum(m.amount) filter (where m.type = 'debit'), 0) as expense
      from movements m
      join accounts a on a.id = m.account_id
      where ${scope(filter)} and m.transfer_id is null
      group by 1
      order by 1
    `);

    return rowsOf(result).map((row) => ({
      month: String(row.month),
      income: Number(row.income),
      expense: Number(row.expense),
    }));
  }

  /** Σ debits per type and day, without the types excluded from expense charts. */
  async dailyExpenses(filter: ReportFilter) {
    const result = await this.db.execute(sql`
      select mt.id, mt.name, mt.color, to_char(m.date, 'YYYY-MM-DD') as day, sum(m.amount) as amount
      from movements m
      join accounts a on a.id = m.account_id
      join movement_types mt on mt.id = m.movement_type_id
      where ${scope(filter)} and m.type = 'debit' and m.transfer_id is null
        and not mt.exclude_from_expense_charts
      group by mt.id, mt.name, mt.color, day
      order by day
    `);

    return rowsOf(result).map((row) => ({
      movementType: label(row),
      day: String(row.day),
      amount: Number(row.amount),
    }));
  }

  /** Names of the types excluded from the expense charts, for «No incluye: …». */
  async excludedTypeNames(): Promise<string[]> {
    const result = await this.db.execute(sql`
      select name from movement_types where exclude_from_expense_charts order by lower(name)
    `);

    return rowsOf(result).map((row) => String(row.name));
  }
}

function scope(filter: ReportFilter) {
  const account = filter.accountId ? sql`and m.account_id = ${filter.accountId}` : sql``;

  return sql`a.user_id = ${filter.userId} ${account}
    and m.date >= ${`${filter.from} 00:00:00`}::timestamp
    and m.date < ${`${filter.toExclusive} 00:00:00`}::timestamp`;
}

function label(row: Record<string, unknown>) {
  return { id: String(row.id), name: String(row.name), color: String(row.color) };
}
