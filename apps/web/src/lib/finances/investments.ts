// Labels and statuses of the Investments module (spec 3.7 and 5.12).
import type { InterestFrequency, InvestmentKind, InvestmentResponse } from "@repo/shared";

export const INVESTMENT_KIND_LABELS: Record<InvestmentKind, string> = {
  cda: "CDA",
  mutual_fund: "Fondo mutuo",
};

export const FREQUENCY_LABELS: Record<InterestFrequency, string> = {
  monthly: "Mensual",
  quarterly: "Trimestral",
  semiannual: "Semestral",
  annual: "Anual",
  at_maturity: "Al vencimiento",
};

export interface InvestmentFlags {
  /** «Finalizado»: a CDA whose balance is 0 or less (collected at maturity). */
  closed: boolean;
  /** «Vencido»: a CDA whose maturity is today or past. */
  matured: boolean;
  /** «Cobro pendiente»: an active CDA whose next collection is today or past. */
  collectionDue: boolean;
  /** «Falta valor cuota»: a fund with operations without a unit value. */
  missingUnitValue: boolean;
}

/** Statuses computed with Paraguay's `today` (spec 3.7). */
export function investmentFlags(investment: InvestmentResponse, today: string): InvestmentFlags {
  const cda = investment.cda;
  const closed = !!cda && investment.currentValue <= 0;
  const matured = !!cda && !closed && cda.maturityDate <= today;
  const active = !!cda && !closed && !matured;
  const collectionDue = active && cda.nextCollection !== null && cda.nextCollection <= today;
  const missingUnitValue = (investment.fund?.missingUnitValues ?? 0) > 0;

  return { closed, matured, collectionDue, missingUnitValue };
}

/** Whether interest can be recorded: a CDA with a next collection that isn't closed. */
export function canCollect(investment: InvestmentResponse, today: string): boolean {
  return !!investment.cda?.nextCollection && !investmentFlags(investment, today).closed;
}

/** Whether «Registrar vencimiento» applies: a matured CDA with a payout account. */
export function canRecordMaturity(investment: InvestmentResponse, today: string): boolean {
  return investmentFlags(investment, today).matured && !!investment.cda?.payoutAccount;
}

const decimalFormats = new Map<number, Intl.NumberFormat>();

/** `es-PY` with up to `maxDecimals` decimals: `2.634,9425`. */
export function formatDecimal(value: number, maxDecimals = 6): string {
  let format = decimalFormats.get(maxDecimals);

  if (!format) {
    format = new Intl.NumberFormat("es-PY", { maximumFractionDigits: maxDecimals });
    decimalFormats.set(maxDecimals, format);
  }

  return format.format(value);
}

const unitsFormat = new Intl.NumberFormat("es-PY", {
  minimumFractionDigits: 4,
  maximumFractionDigits: 4,
});

/** Units always with 4 decimals: `592,3077`. With `signed`, `+381,6794` / `-100,0000`. */
export function formatUnits(units: number, { signed = false } = {}): string {
  const text = unitsFormat.format(units);
  const needsPlus = signed && units > 0;

  return needsPlus ? `+${text}` : text;
}

/** A rate as `12%` or `10,5%`. */
export function formatRate(rate: number): string {
  return `${formatDecimal(rate, 4)}%`;
}

/**
 * Reads a typed or pasted decimal (spec 5.0): `2.640,5` (es-PY), and pasted
 * `1250.5` or `0.123456` with a decimal point; `1.250` is one thousand two
 * hundred fifty. Returns `null` for empty or invalid text.
 */
export function parseDecimal(text: string): number | null {
  const trimmed = text.trim();

  if (!trimmed) return null;

  const hasComma = trimmed.includes(",");
  const dots = trimmed.split(".").length - 1;
  const afterDot = trimmed.split(".").at(-1) ?? "";
  // A single dot that isn't followed by exactly three digits is a decimal point.
  const dotIsDecimal = !hasComma && dots === 1 && afterDot.length !== 3;
  const normalized = dotIsDecimal ? trimmed : trimmed.replace(/\./g, "").replace(",", ".");

  if (!/^\d+(\.\d+)?$/.test(normalized)) return null;

  return Number(normalized);
}

/** «cobro hoy», «cobro mañana», «cobro en N días», «cobro atrasado N días». */
export function collectionLabel(day: string, today: string): string {
  const toTime = (value: string) =>
    Date.UTC(Number(value.slice(0, 4)), Number(value.slice(5, 7)) - 1, Number(value.slice(8, 10)));
  const days = Math.round((toTime(day) - toTime(today)) / (24 * 60 * 60 * 1000));

  if (days === 0) return "cobro hoy";
  if (days === 1) return "cobro mañana";
  if (days > 1) return `cobro en ${days} días`;
  if (days === -1) return "cobro atrasado 1 día";

  return `cobro atrasado ${-days} días`;
}
