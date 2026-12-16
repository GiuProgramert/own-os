import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, asc, count, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import {
  budgets,
  debts,
  movements,
  movementTypes,
  type MovementType,
  type NewMovementType,
} from "../../db/schema";
import { PG_FOREIGN_KEY_VIOLATION, PG_UNIQUE_VIOLATION, pgErrorCode } from "../../db/errors";

type MovementTypeData = Pick<
  NewMovementType,
  "name" | "description" | "color" | "excludeFromExpenseCharts"
>;

@Injectable()
export class MovementTypesRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  findAll(): Promise<MovementType[]> {
    return this.db
      .select()
      .from(movementTypes)
      .orderBy(sql`lower(${movementTypes.name})`, asc(movementTypes.id));
  }

  async findById(id: string): Promise<MovementType | undefined> {
    const [type] = await this.db.select().from(movementTypes).where(eq(movementTypes.id, id));

    return type;
  }

  /** Returns `undefined` if the name is taken. */
  async create(data: MovementTypeData): Promise<MovementType | undefined> {
    const [type] = await this.db
      .insert(movementTypes)
      .values(data)
      .onConflictDoNothing({ target: movementTypes.name })
      .returning();

    return type;
  }

  /** Returns `'duplicate'` if the name is taken, `undefined` if there is no such type. */
  async update(
    id: string,
    data: MovementTypeData,
  ): Promise<MovementType | "duplicate" | undefined> {
    try {
      const [type] = await this.db
        .update(movementTypes)
        .set(data)
        .where(eq(movementTypes.id, id))
        .returning();

      return type;
    } catch (error) {
      if (pgErrorCode(error) === PG_UNIQUE_VIOLATION) return "duplicate";

      throw error;
    }
  }

  /** Movements and debts of every user, and the given user's budget. */
  async usage(id: string, userId: number) {
    const [[movementRow], [debtRow], [budget]] = await Promise.all([
      this.db.select({ value: count() }).from(movements).where(eq(movements.movementTypeId, id)),
      this.db.select({ value: count() }).from(debts).where(eq(debts.movementTypeId, id)),
      this.db
        .select({ amount: budgets.amount })
        .from(budgets)
        .where(and(eq(budgets.movementTypeId, id), eq(budgets.userId, userId))),
    ]);

    return { movementCount: movementRow.value, debtCount: debtRow.value, budget: budget ?? null };
  }

  /**
   * Deletes the type and, in cascade, the budgets that use it. Returns
   * `'in_use'` if a movement or a debt uses it, false if it doesn't exist.
   */
  async delete(id: string): Promise<boolean | "in_use"> {
    try {
      const deleted = await this.db
        .delete(movementTypes)
        .where(eq(movementTypes.id, id))
        .returning({ id: movementTypes.id });

      return deleted.length > 0;
    } catch (error) {
      if (pgErrorCode(error) === PG_FOREIGN_KEY_VIOLATION) return "in_use";

      throw error;
    }
  }
}
