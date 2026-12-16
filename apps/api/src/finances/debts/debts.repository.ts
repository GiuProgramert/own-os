import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, count, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  accounts,
  debts,
  movements,
  movementTypes,
  type Debt,
  type NewDebt,
  type NewMovement,
} from "../../db/schema";

/** A debt with its type and the count and sum of all its payments. */
export interface DebtRow {
  id: string;
  name: string;
  kind: string;
  amountMode: string;
  amount: number;
  movementTypeId: string;
  movementTypeName: string;
  movementTypeColor: string;
  firstDueDate: string;
  totalInstallments: number | null;
  initialPaidInstallments: number;
  isFinished: boolean;
  paymentCount: number;
  paid: number;
}

export type DebtData = Pick<
  NewDebt,
  | "name"
  | "kind"
  | "amountMode"
  | "amount"
  | "movementTypeId"
  | "firstDueDate"
  | "totalInstallments"
  | "initialPaidInstallments"
>;

/** Payments of a debt: its movements, transfers excluded (they can't be payments anyway). */
const paymentStats = sql`
  (select count(*) from movements m where m.debt_id = ${debts.id} and m.transfer_id is null)
`.mapWith(Number);
const paymentSum = sql`
  (select coalesce(sum(m.amount), 0) from movements m where m.debt_id = ${debts.id} and m.transfer_id is null)
`.mapWith(Number);

@Injectable()
export class DebtsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** The user's debts, or one of them, with their payment totals. */
  findAll(userId: number, id?: string): Promise<DebtRow[]> {
    return this.db
      .select({
        id: debts.id,
        name: debts.name,
        kind: debts.kind,
        amountMode: debts.amountMode,
        amount: debts.amount,
        movementTypeId: movementTypes.id,
        movementTypeName: movementTypes.name,
        movementTypeColor: movementTypes.color,
        firstDueDate: debts.firstDueDate,
        totalInstallments: debts.totalInstallments,
        initialPaidInstallments: debts.initialPaidInstallments,
        isFinished: debts.isFinished,
        paymentCount: paymentStats,
        paid: paymentSum,
      })
      .from(debts)
      .innerJoin(movementTypes, eq(movementTypes.id, debts.movementTypeId))
      .where(and(eq(debts.userId, userId), id ? eq(debts.id, id) : undefined));
  }

  async findByIdForUser(id: string, userId: number): Promise<Debt | undefined> {
    const [debt] = await this.db
      .select()
      .from(debts)
      .where(and(eq(debts.id, id), eq(debts.userId, userId)));

    return debt;
  }

  /** Count and sum of each debt's payments dated in [start, end) (`YYYY-MM-DD`). */
  async paymentsBetween(debtIds: string[], start: string, end: string) {
    if (debtIds.length === 0) return new Map<string, { count: number; amount: number }>();

    const rows = await this.db
      .select({
        debtId: movements.debtId,
        count: count(),
        amount: sql`coalesce(sum(${movements.amount}), 0)`.mapWith(Number),
      })
      .from(movements)
      .where(
        and(
          inArray(movements.debtId, debtIds),
          gte(movements.date, `${start} 00:00:00`),
          lt(movements.date, `${end} 00:00:00`),
        ),
      )
      .groupBy(movements.debtId);

    return new Map(
      rows.map((row) => [String(row.debtId), { count: row.count, amount: row.amount }]),
    );
  }

  /** All the debt's payments, newest first, ties broken by creation. */
  payments(debtId: string) {
    return this.db
      .select({
        id: movements.id,
        date: movements.date,
        description: movements.description,
        amount: movements.amount,
        accountId: accounts.id,
        accountName: accounts.name,
        accountColor: accounts.color,
      })
      .from(movements)
      .innerJoin(accounts, eq(accounts.id, movements.accountId))
      .where(eq(movements.debtId, debtId))
      .orderBy(desc(movements.date), desc(movements.createdAt), desc(movements.id));
  }

  async create(data: NewDebt): Promise<string> {
    const [debt] = await this.db.insert(debts).values(data).returning({ id: debts.id });

    return debt.id;
  }

  async update(id: string, userId: number, data: DebtData): Promise<void> {
    await this.db
      .update(debts)
      .set(data)
      .where(and(eq(debts.id, id), eq(debts.userId, userId)));
  }

  async setFinished(id: string, userId: number, isFinished: boolean): Promise<void> {
    await this.db
      .update(debts)
      .set({ isFinished })
      .where(and(eq(debts.id, id), eq(debts.userId, userId)));
  }

  /** Its payments stay, as movements without a debt: the money really left. */
  async delete(id: string, userId: number): Promise<boolean> {
    const deleted = await this.db
      .delete(debts)
      .where(and(eq(debts.id, id), eq(debts.userId, userId)))
      .returning({ id: debts.id });

    return deleted.length > 0;
  }

  async createPayment(data: NewMovement): Promise<string> {
    const [movement] = await this.db.insert(movements).values(data).returning({ id: movements.id });

    return movement.id;
  }
}
