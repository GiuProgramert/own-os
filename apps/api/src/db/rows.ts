import type { NodePgRawExecuteResult } from "drizzle-orm/node-postgres";

/** The rows of a raw `db.execute(sql...)`, or of its last statement if it ran several. */
export function rowsOf(result: NodePgRawExecuteResult): Record<string, unknown>[] {
  const last = Array.isArray(result) ? result.at(-1) : result;

  return last?.rows ?? [];
}
