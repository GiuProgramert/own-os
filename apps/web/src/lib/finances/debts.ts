// Labels of the Debts module (spec 5.11).
import { addMonthsToDay, type DebtResponse } from "@repo/shared";
import { formatGs, formatMonth } from "./format";

/** Days from `today` to `day`, both `YYYY-MM-DD`: negative when `day` is past. */
export function daysUntil(day: string, today: string): number {
  const toTime = (value: string) =>
    Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  const millisecondsPerDay = 24 * 60 * 60 * 1000;

  return Math.round((toTime(day) - toTime(today)) / millisecondsPerDay);
}

/** «Vence hoy», «Vence mañana», «Vence en N días», «Venció ayer», «Vencida hace N días». */
export function dueLabel(day: string, today: string): string {
  const days = daysUntil(day, today);

  if (days === 0) return "Vence hoy";
  if (days === 1) return "Vence mañana";
  if (days > 1) return `Vence en ${days} días`;
  if (days === -1) return "Venció ayer";

  return `Vencida hace ${-days} días`;
}

/** The amount, with `≈` when it's variable (an estimate). */
export function formatDebtAmount(amount: number, debt: Pick<DebtResponse, "amountMode">): string {
  const prefix = debt.amountMode === "variable" ? "≈ " : "";

  return `${prefix}${formatGs(amount)}`;
}

/** `paid/total` for installments, «—» for services. */
export function installmentsLabel(debt: DebtResponse): string {
  if (debt.kind !== "installments") return "—";

  return `${debt.paidInstallments}/${debt.totalInstallments}`;
}

export const DEBT_KIND_LABELS = { service: "Servicio", installments: "En cuotas" } as const;
export const DEBT_MODE_LABELS = { fixed: "Monto fijo", variable: "Monto variable" } as const;

/** Description of the next payment: «Cuota N/T – name» or «name – Month Year». */
export function paymentDescription(debt: DebtResponse): string {
  if (debt.kind === "installments") {
    const next = (debt.paidInstallments ?? 0) + 1;

    return `Cuota ${next}/${debt.totalInstallments} – ${debt.name}`;
  }

  const dueMonth = (debt.nextDueDate ?? debt.firstDueDate).slice(0, 7);

  return `${debt.name} – ${formatMonth(dueMonth)}`;
}

/** Where the next payment falls, also for a finished debt: what the edit form shows. */
export function scheduledNextDueDate(debt: DebtResponse): string {
  return addMonthsToDay(debt.firstDueDate, debt.paymentCount);
}
