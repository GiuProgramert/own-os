// Movement dates are Paraguay local time without a zone (spec 6.2). The API
// speaks `YYYY-MM-DDTHH:mm`; the database column is a `timestamp` read and
// written as a string, so no time zone conversion ever happens.

/** `2026-12-15 09:12:00` (database) → `2026-12-15T09:12` (API). */
export function fromDbDate(value: string): string {
  return value.slice(0, 16).replace(" ", "T");
}

/** `2026-12-15T09:12` (API) → `2026-12-15 09:12:00` (database). */
export function toDbDate(value: string): string {
  return `${value.replace("T", " ")}:00`;
}
