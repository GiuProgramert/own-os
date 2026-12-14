import { Injectable } from '@nestjs/common';
import { InjectDrizzle } from '@nestjs/drizzle';
import { and, eq, gt, lte } from 'drizzle-orm';
import type { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { sessions, type NewSession, type Session } from '../db/schema';

@Injectable()
export class AuthRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  async findActiveSession(tokenHash: string): Promise<Session | undefined> {
    const [session] = await this.db
      .select()
      .from(sessions)
      .where(and(eq(sessions.tokenHash, tokenHash), gt(sessions.expiresAt, new Date())));
    return session;
  }

  /** Also deletes the user's expired sessions, so they don't pile up. */
  async createSession(data: NewSession): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .delete(sessions)
        .where(and(eq(sessions.userId, data.userId), lte(sessions.expiresAt, new Date())));
      await tx.insert(sessions).values(data);
    });
  }

  async deleteSession(tokenHash: string): Promise<void> {
    await this.db.delete(sessions).where(eq(sessions.tokenHash, tokenHash));
  }
}
