// Dates of the Finances app. "Today" is always Paraguay's (spec 6.1), never the
// server's or the browser's. Dates are plain strings without a zone:
// `YYYY-MM-DD` for days, `YYYY-MM-DDTHH:mm` for Paraguay local date and time.

export const FINANCES_TIME_ZONE = "America/Asuncion";

const partsFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: FINANCES_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Paraguay local date and time of `instant`, `YYYY-MM-DDTHH:mm`. */
export function paraguayNow(instant: Date = new Date()): string {
  const parts = Object.fromEntries(
    partsFormat.formatToParts(instant).map((part) => [part.type, part.value]),
  );

  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

/** Paraguay's date today, `YYYY-MM-DD`. */
export function paraguayToday(instant: Date = new Date()): string {
  return paraguayNow(instant).slice(0, 10);
}

function toUtcDate(day: string): Date {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const dayOfMonth = Number(day.slice(8, 10));

  return new Date(Date.UTC(year, month - 1, dayOfMonth));
}

function fromUtcDate(date: Date): string {
  return date.toISOString().slice(0, 10);
}

/** `day` plus `days` days (negative to go back). */
export function addDays(day: string, days: number): string {
  const date = toUtcDate(day);
  date.setUTCDate(date.getUTCDate() + days);

  return fromUtcDate(date);
}

/** First day of the month of `day`, plus `months` months. */
export function startOfMonth(day: string, months = 0): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));

  return fromUtcDate(new Date(Date.UTC(year, month - 1 + months, 1)));
}

/** Last day of the month of `day`, plus `months` months. */
export function endOfMonth(day: string, months = 0): string {
  return addDays(startOfMonth(day, months + 1), -1);
}

/** Paraguay's current month, `YYYY-MM`. */
export function paraguayMonth(instant: Date = new Date()): string {
  return paraguayToday(instant).slice(0, 7);
}

/** `YYYY-MM` plus `months` months (negative to go back). */
export function addMonths(month: string, months: number): string {
  return startOfMonth(`${month}-01`, months).slice(0, 7);
}

/**
 * `day` (`YYYY-MM-DD`) plus `months` months, keeping the day of the month or
 * the month's last day if it doesn't exist: 31/01 + 1 → 28/02. Always count
 * from the base date, never from a previous result (spec 6.7).
 */
export function addMonthsToDay(day: string, months: number): string {
  const targetMonthStart = startOfMonth(day, months);
  const lastDay = Number(endOfMonth(targetMonthStart).slice(8, 10));
  const dayOfMonth = Math.min(Number(day.slice(8, 10)), lastDay);

  return `${targetMonthStart.slice(0, 8)}${String(dayOfMonth).padStart(2, "0")}`;
}

/** Whole months from the month of `from` to the month of `to` (`YYYY-MM` or longer). */
export function monthsBetween(from: string, to: string): number {
  const fromIndex = Number(from.slice(0, 4)) * 12 + Number(from.slice(5, 7));
  const toIndex = Number(to.slice(0, 4)) * 12 + Number(to.slice(5, 7));

  return toIndex - fromIndex;
}

/** `YYYY-MM` that exists. */
export function isValidMonth(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}$/.test(value)) return false;

  const month = Number(value.slice(5, 7));

  return month >= 1 && month <= 12;
}

/** The period shortcuts of the movements and dashboard filters. */
export type PeriodPreset = "currentMonth" | "previousMonth" | "last3Months" | "thisYear";

/** Range of a period shortcut, both days included, for Paraguay's `today`. */
export function periodRange(
  preset: PeriodPreset,
  today: string = paraguayToday(),
): { from: string; to: string } {
  switch (preset) {
    case "currentMonth":
      return { from: startOfMonth(today), to: endOfMonth(today) };
    case "previousMonth":
      return { from: startOfMonth(today, -1), to: endOfMonth(today, -1) };
    case "last3Months":
      return { from: startOfMonth(today, -2), to: endOfMonth(today) };
    case "thisYear":
      return { from: `${today.slice(0, 4)}-01-01`, to: `${today.slice(0, 4)}-12-31` };
  }
}

/**
 * Calendar months from `start` to `end` (`YYYY-MM-DD`), minus one if `end`'s
 * day comes before `start`'s: 15/01 → 10/01 next year is 11 months.
 */
export function fullMonthsBetween(start: string, end: string): number {
  const months = monthsBetween(start, end);
  const endsEarlierInMonth = Number(end.slice(8, 10)) < Number(start.slice(8, 10));

  return endsEarlierInMonth ? months - 1 : months;
}

/** Monday of the week of `day` (`YYYY-MM-DD`). */
export function startOfWeek(day: string): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const dayOfMonth = Number(day.slice(8, 10));
  const weekday = new Date(Date.UTC(year, month - 1, dayOfMonth)).getUTCDay();
  const daysSinceMonday = (weekday + 6) % 7;

  return addDays(day, -daysSinceMonday);
}
