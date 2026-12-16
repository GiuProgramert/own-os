import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, desc, eq, gte, isNull, lt, sql, type SQL } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { alias } from "drizzle-orm/pg-core";
import { accounts, debts, movements, movementTypes, type NewMovement } from "../../db/schema";

/** Filters of the movements list; `to` is included (spec 6.3). */
export interface MovementFilter {
  userId: number;
  accountId?: string;
  movementTypeId?: string;
  /** `YYYY-MM-DD`, from 00:00. */
  from?: string;
  /** `YYYY-MM-DD` exclusive: the day after the last included day. */
  toExclusive?: string;
}

/** Columns that a manual edit may change (spec 6.16): never the links. */
export type EditableMovementData = Pick<
  NewMovement,
  "date" | "description" | "amount" | "type" | "accountId" | "movementTypeId"
>;

const movementAccount = alias(accounts, "movement_account");

const rowColumns = {
  id: movements.id,
  date: movements.date,
  description: movements.description,
  amount: movements.amount,
  type: movements.type,
  transferId: movements.transferId,
  debtId: movements.debtId,
  createdAt: movements.createdAt,
  accountId: movementAccount.id,
  accountName: movementAccount.name,
  accountColor: movementAccount.color,
  movementTypeId: movementTypes.id,
  movementTypeName: movementTypes.name,
  movementTypeColor: movementTypes.color,
  debtName: debts.name,
};

function selectRows(db: NodePgDatabase) {
  return db
    .select(rowColumns)
    .from(movements)
    .innerJoin(movementAccount, eq(movementAccount.id, movements.accountId))
    .innerJoin(movementTypes, eq(movementTypes.id, movements.movementTypeId))
    .leftJoin(debts, eq(debts.id, movements.debtId))
    .$dynamic();
}

/** A movement with the names and colors of its account, type and debt. */
export type MovementRow = Awaited<ReturnType<typeof selectRows>>[number];

@Injectable()
export class MovementsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** A page of movements, newest first, ties broken by creation (spec 6.4). */
  list(filter: MovementFilter, limit: number, offset: number): Promise<MovementRow[]> {
    return selectRows(this.db)
      .where(conditions(filter))
      .orderBy(desc(movements.date), desc(movements.createdAt), desc(movements.id))
      .limit(limit)
      .offset(offset);
  }

  /**
   * Sums over every matching movement, never a page (spec 6.22). Transfers
   * count as income or expense only when filtering by one account (spec 3.4).
   */
  async totals(filter: MovementFilter) {
    const isTransfer = sql`${movements.transferId} is not null`;
    const counts = filter.accountId ? sql`true` : sql`${movements.transferId} is null`;
    const sumWhere = (where: SQL) =>
      sql<number>`coalesce(sum(${movements.amount}) filter (where ${where}), 0)`.mapWith(Number);
    const countWhere = (where: SQL) =>
      sql<number>`count(*) filter (where ${where})`.mapWith(Number);
    const credit = sql`${movements.type} = 'credit'`;
    const debit = sql`${movements.type} = 'debit'`;

    const [row] = await this.db
      .select({
        count: sql<number>`count(*)`.mapWith(Number),
        income: sumWhere(sql`${credit} and ${counts}`),
        expense: sumWhere(sql`${debit} and ${counts}`),
        transfersInCount: countWhere(sql`${credit} and ${isTransfer}`),
        transfersInAmount: sumWhere(sql`${credit} and ${isTransfer}`),
        transfersOutCount: countWhere(sql`${debit} and ${isTransfer}`),
        transfersOutAmount: sumWhere(sql`${debit} and ${isTransfer}`),
      })
      .from(movements)
      .innerJoin(movementAccount, eq(movementAccount.id, movements.accountId))
      .where(conditions(filter));

    return row;
  }

  /** Movements oldest first, ties by creation (spec 6.4): the calendar and the AI prompt. */
  listAscending(filter: MovementFilter, limit: number): Promise<MovementRow[]> {
    return selectRows(this.db)
      .where(conditions(filter))
      .orderBy(movements.date, movements.createdAt, movements.id)
      .limit(limit);
  }

  /** Changes only the date of a movement, or of both legs of its transfer (spec 6.17). */
  async moveDate(target: { id: string } | { transferId: string }, date: string): Promise<void> {
    const where =
      "transferId" in target
        ? eq(movements.transferId, target.transferId)
        : eq(movements.id, target.id);

    await this.db.update(movements).set({ date }).where(where);
  }

  /**
   * The largest debits that match the filter, without transfers, largest
   * first (ties by date, then creation): filtered in the query itself, so
   * there are always `limit` if they exist (fixes spec 7.15).
   */
  largestDebits(filter: MovementFilter, limit: number): Promise<MovementRow[]> {
    return selectRows(this.db)
      .where(and(conditions(filter), eq(movements.type, "debit"), isNull(movements.transferId)))
      .orderBy(desc(movements.amount), desc(movements.date), desc(movements.createdAt))
      .limit(limit);
  }

  async findByIdForUser(id: string, userId: number): Promise<MovementRow | undefined> {
    const [row] = await selectRows(this.db).where(
      and(eq(movements.id, id), eq(movementAccount.userId, userId)),
    );

    return row;
  }

  async create(data: NewMovement): Promise<string> {
    const [row] = await this.db.insert(movements).values(data).returning({ id: movements.id });

    return row.id;
  }

  async update(id: string, data: EditableMovementData): Promise<void> {
    await this.db.update(movements).set(data).where(eq(movements.id, id));
  }

  async delete(id: string): Promise<void> {
    await this.db.delete(movements).where(eq(movements.id, id));
  }
}

function conditions(filter: MovementFilter) {
  return and(
    eq(movementAccount.userId, filter.userId),
    filter.accountId ? eq(movements.accountId, filter.accountId) : undefined,
    filter.movementTypeId ? eq(movements.movementTypeId, filter.movementTypeId) : undefined,
    filter.from ? gte(movements.date, `${filter.from} 00:00:00`) : undefined,
    filter.toExclusive ? lt(movements.date, `${filter.toExclusive} 00:00:00`) : undefined,
  );
}
