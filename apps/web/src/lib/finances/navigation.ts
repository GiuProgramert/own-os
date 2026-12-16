/**
 * A "return to" address from the URL, accepted only if it's a page of the
 * Finances app (spec 6.25): never another site ("//evil.com", "/\evil.com").
 */
export function safeFinancesReturn(value: unknown): string | undefined {
  return typeof value === "string" && /^\/finances(?:[/?#]|$)/.test(value) ? value : undefined;
}
