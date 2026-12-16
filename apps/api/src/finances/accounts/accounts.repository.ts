import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, asc, count, eq, inArray, isNotNull, ne, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { accounts, movements, type Account, type NewAccount } from "../../db/schema";

@Injectable()
export class AccountsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** All the user's accounts, investments included, by name. */
  findAllByUser(userId: number): Promise<Account[]> {
    return (
      this.db
        .select()
        .from(accounts)
        .where(eq(accounts.userId, userId))
        // Case-insensitive, whatever the database collation: «Fondo convertido» before «Fondo RF».
        .orderBy(sql`lower(${accounts.name})`, asc(accounts.id))
    );
  }

  async findByIdForUser(id: string, userId: number): Promise<Account | undefined> {
    const [account] = await this.db
      .select()
      .from(accounts)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));

    return account;
  }

  async create(data: NewAccount): Promise<Account> {
    const [account] = await this.db.insert(accounts).values(data).returning();

    return account;
  }

  async update(
    id: string,
    userId: number,
    data: Pick<NewAccount, "name" | "color" | "isPrimary">,
  ): Promise<Account | undefined> {
    const [account] = await this.db
      .update(accounts)
      .set(data)
      .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
      .returning();

    return account;
  }

  async countMovements(id: string): Promise<{ movementCount: number; transferCount: number }> {
    const [row] = await this.db
      .select({ movementCount: count(), transferCount: count(movements.transferId) })
      .from(movements)
      .where(eq(movements.accountId, id));

    return row;
  }

  /**
   * Deletes the account with its movements and the other leg of each of its
   * transfers, so no half transfer is left behind (fixes spec 7.8). The
   * balance trigger corrects the other accounts. Returns false if there was
   * no such account of the user.
   */
  delete(id: string, userId: number): Promise<boolean> {
    return this.db.transaction(async (tx) => {
      const [account] = await tx
        .select({ id: accounts.id })
        .from(accounts)
        .where(and(eq(accounts.id, id), eq(accounts.userId, userId)))
        .for("update");
      if (!account) return false;

      const transferIds = tx
        .select({ transferId: movements.transferId })
        .from(movements)
        .where(and(eq(movements.accountId, id), isNotNull(movements.transferId)));
      await tx
        .delete(movements)
        .where(and(inArray(movements.transferId, transferIds), ne(movements.accountId, id)));
      await tx.delete(accounts).where(eq(accounts.id, id));

      return true;
    });
  }
}
