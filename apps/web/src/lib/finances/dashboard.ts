// Helpers of the Finances dashboard (spec 5.2).
import { addDays, DAILY_EXPENSES_MAX_DAYS, isValidLocalDate } from "@repo/shared";
import { daysUntil } from "./debts";

/** Types shown before the rest goes into «Otros». */
export const TOP_TYPES = 8;

/** «No incluye: X, Y.», or `null` when no type is excluded. */
export function excludedText(names: string[]): string | null {
  return names.length > 0 ? `No incluye: ${names.join(", ")}.` : null;
}

/** The card's own period, kept in the address (spec 5.2). */
export interface DailySearch {
  /** `30d` («1 mes») or `custom`; «7 días» when absent. */
  daily?: "30d" | "custom";
  dailyFrom?: string;
  dailyTo?: string;
  /** «Ver todos los tipos». */
  allTypes?: boolean;
}

/** The chosen range; an invalid custom one falls back to the last 7 days. */
export function dailyRange(search: DailySearch, today: string): { from: string; to: string } {
  if (search.daily === "30d") return { from: addDays(today, -29), to: today };

  const { dailyFrom, dailyTo } = search;
  const customIsValid =
    search.daily === "custom" &&
    isValidLocalDate(dailyFrom) &&
    isValidLocalDate(dailyTo) &&
    customRangeError(dailyFrom, dailyTo) === null;

  if (customIsValid) return { from: dailyFrom, to: dailyTo };

  return { from: addDays(today, -6), to: today };
}

export function customRangeError(from: string, to: string): string | null {
  if (from > to) return "La fecha inicial es posterior a la final";
  if (daysUntil(to, from) + 1 > DAILY_EXPENSES_MAX_DAYS) {
    return `El rango máximo es de ${DAILY_EXPENSES_MAX_DAYS} días`;
  }

  return null;
}
