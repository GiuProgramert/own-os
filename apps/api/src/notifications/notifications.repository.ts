import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { and, eq } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { pushSubscriptions, type NewPushSubscription, type PushSubscription } from "../db/schema";

@Injectable()
export class NotificationsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  findAllByUser(userId: number): Promise<PushSubscription[]> {
    return this.db.select().from(pushSubscriptions).where(eq(pushSubscriptions.userId, userId));
  }

  /**
   * Saves a subscription. A browser that subscribes again keeps its endpoint,
   * so the existing row is updated: its keys may have changed, or another user
   * may have logged in on that browser.
   */
  async upsert(data: NewPushSubscription): Promise<void> {
    await this.db
      .insert(pushSubscriptions)
      .values(data)
      .onConflictDoUpdate({
        target: pushSubscriptions.endpoint,
        set: { userId: data.userId, p256dh: data.p256dh, auth: data.auth },
      });
  }

  async deleteForUser(endpoint: string, userId: number): Promise<void> {
    await this.db
      .delete(pushSubscriptions)
      .where(and(eq(pushSubscriptions.endpoint, endpoint), eq(pushSubscriptions.userId, userId)));
  }

  async deleteById(id: number): Promise<void> {
    await this.db.delete(pushSubscriptions).where(eq(pushSubscriptions.id, id));
  }
}
