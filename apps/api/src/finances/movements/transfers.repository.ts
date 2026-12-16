import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { accounts, movements } from "../../db/schema";

/** What both legs of a transfer share; the debit leg is the source account. */
export interface TransferData {
  fromAccountId: string;
  toAccountId: string;
  amount: number;
  /** Database format, `YYYY-MM-DD HH:mm:00`. */
  date: string;
  description: string;
}

export interface TransferLeg {
  id: string;
  type: string;
  date: string;
  description: string;
  amount: number;
  accountId: string;
  accountName: string;
  accountColor: string;
}

/**
 * Transfers are two movements with the same `transfer_id`: a debit in the
 * source and a credit in the destination (spec 3.3). They are only written as
 * a pair, so a half transfer never stays behind.
 */
@Injectable()
export class TransfersRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** The legs of the transfer that are in the user's accounts. */
  findLegs(transferId: string, userId: number): Promise<TransferLeg[]> {
    return this.db
      .select({
        id: movements.id,
        type: movements.type,
        date: movements.date,
        description: movements.description,
        amount: movements.amount,
        accountId: accounts.id,
        accountName: accounts.name,
        accountColor: accounts.color,
      })
      .from(movements)
      .innerJoin(accounts, eq(accounts.id, movements.accountId))
      .where(and(eq(movements.transferId, transferId), eq(accounts.userId, userId)));
  }

  async create(transferId: string, movementTypeId: string, data: TransferData): Promise<void> {
    const { fromAccountId, toAccountId, ...shared } = data;
    await this.db.insert(movements).values([
      { ...shared, transferId, movementTypeId, type: "debit", accountId: fromAccountId },
      { ...shared, transferId, movementTypeId, type: "credit", accountId: toAccountId },
    ]);
  }

  /** Updates account, amount, date and description of each leg; other columns are kept. */
  async update(transferId: string, data: TransferData): Promise<void> {
    const { fromAccountId, toAccountId, ...shared } = data;
    await this.db.transaction(async (tx) => {
      const leg = (type: string) =>
        and(eq(movements.transferId, transferId), eq(movements.type, type));
      await tx
        .update(movements)
        .set({ ...shared, accountId: fromAccountId })
        .where(leg("debit"));
      await tx
        .update(movements)
        .set({ ...shared, accountId: toAccountId })
        .where(leg("credit"));
    });
  }

  async delete(transferId: string): Promise<void> {
    await this.db.delete(movements).where(eq(movements.transferId, transferId));
  }
}
