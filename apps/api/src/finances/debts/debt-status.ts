// Debt status (spec 3.6), computed when reading from the debt and its
// payments: nothing here is stored. Pure functions, so the rules can be read
// and checked in one place.
import {
  addMonthsToDay,
  monthsBetween,
  type DebtAmountMode,
  type DebtKind,
  type DebtMonthItem,
  type DebtResponse,
} from "@repo/shared";
import type { DebtRow } from "./debts.repository";

export function toDebtResponse(row: DebtRow): DebtResponse {
  const isInstallments = row.kind === "installments";
  const total = row.totalInstallments ?? 0;
  const paidInstallments = isInstallments ? row.initialPaidInstallments + row.paymentCount : null;
  const remainingInstallments = isInstallments ? Math.max(total - (paidInstallments ?? 0), 0) : 0;
  const allPaid = isInstallments && (paidInstallments ?? 0) >= total;
  const isFinished = row.isFinished || allPaid;
  // Each payment covers one due date, whatever its amount: the next one is
  // counted from the first due date, never from the previous one (spec 6.7).
  const nextDueDate = isFinished ? null : addMonthsToDay(row.firstDueDate, row.paymentCount);
  const installmentsInApp = total - row.initialPaidInstallments;
  const lastDueDate = isInstallments
    ? addMonthsToDay(row.firstDueDate, installmentsInApp - 1)
    : null;

  return {
    id: row.id,
    name: row.name,
    kind: row.kind as DebtKind,
    amountMode: row.amountMode as DebtAmountMode,
    amount: row.amount,
    movementType: {
      id: row.movementTypeId,
      name: row.movementTypeName,
      color: row.movementTypeColor,
    },
    firstDueDate: row.firstDueDate,
    totalInstallments: row.totalInstallments,
    initialPaidInstallments: row.initialPaidInstallments,
    markedFinished: row.isFinished,
    paymentCount: row.paymentCount,
    paid: row.paid,
    paidInstallments,
    toPay: isInstallments ? remainingInstallments * row.amount : null,
    isFinished,
    nextDueDate,
    lastDueDate,
  };
}

/** Unfinished first, by next due date, then by name (spec 3.6). */
export function compareDebts(a: DebtResponse, b: DebtResponse): number {
  if (a.isFinished !== b.isFinished) return a.isFinished ? 1 : -1;

  const aDue = a.nextDueDate ?? "9999-12-31";
  const bDue = b.nextDueDate ?? "9999-12-31";

  if (aDue !== bDue) return aDue < bDue ? -1 : 1;

  return a.name.localeCompare(b.name, "es");
}

interface MonthContext {
  /** `YYYY-MM`. */
  month: string;
  /** Paraguay's `YYYY-MM-DD`. */
  today: string;
}

/**
 * A debt in a month, or `null` if the month doesn't concern it. Due date k
 * falls on first due date + k months; payments cover due dates in order,
 * whenever they were made (spec 3.6).
 */
export function toMonthItem(
  debt: DebtResponse,
  paidInMonth: { count: number; amount: number },
  { month, today }: MonthContext,
): DebtMonthItem | null {
  const isInstallments = debt.kind === "installments";
  const dueCount = isInstallments
    ? (debt.totalInstallments ?? 0) - debt.initialPaidInstallments
    : Number.POSITIVE_INFINITY;
  const monthIndex = monthsBetween(debt.firstDueDate, month);
  const hasDueInMonth = monthIndex >= 0 && monthIndex < dueCount;
  const covered = hasDueInMonth && monthIndex < debt.paymentCount;
  // A finished debt only shows the month's due date if it was paid.
  const showsDue = hasDueInMonth && (!debt.isFinished || covered);
  const dueDate = showsDue ? addMonthsToDay(debt.firstDueDate, monthIndex) : null;
  const installmentNumber =
    showsDue && isInstallments ? debt.initialPaidInstallments + monthIndex + 1 : null;

  const uncoveredBefore = Math.max(Math.min(monthIndex, dueCount) - debt.paymentCount, 0);
  const rawOverdue = debt.isFinished ? 0 : uncoveredBefore;
  // In a past month they already showed where they fell due; in a future one it isn't known yet.
  const isCurrentMonth = month === today.slice(0, 7);
  const overdue = isCurrentMonth ? rawOverdue : 0;

  const hasPaymentsInMonth = paidInMonth.count > 0;

  if (!hasPaymentsInMonth && !showsDue && overdue === 0) return null;

  const dueUnpaid = showsDue && !covered ? debt.amount : 0;
  const pending = dueUnpaid + overdue * debt.amount;
  const duePassed = dueDate !== null && dueDate < today;
  const status = pending === 0 ? "paid" : overdue > 0 || duePassed ? "overdue" : "pending";

  return {
    debt,
    dueDate,
    installmentNumber,
    covered,
    overdue,
    paidInMonthCount: paidInMonth.count,
    paidInMonth: paidInMonth.amount,
    pending,
    status,
  };
}

/** Those needing attention first, then by the month's due date (none last), then by name. */
export function compareMonthItems(a: DebtMonthItem, b: DebtMonthItem): number {
  const aNeedsAttention = (a.dueDate !== null && !a.covered) || a.overdue > 0;
  const bNeedsAttention = (b.dueDate !== null && !b.covered) || b.overdue > 0;

  if (aNeedsAttention !== bNeedsAttention) return aNeedsAttention ? -1 : 1;

  const aDue = a.dueDate ?? "9999-12-31";
  const bDue = b.dueDate ?? "9999-12-31";

  if (aDue !== bDue) return aDue < bDue ? -1 : 1;

  return a.debt.name.localeCompare(b.debt.name, "es");
}
