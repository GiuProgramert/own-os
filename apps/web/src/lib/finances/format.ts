// Formats of the Finances app (spec section 1): guaraníes without decimals,
// `es-PY` separators and `dd/mm/yyyy` dates in Paraguay time.
import { FINANCES_TIME_ZONE } from "@repo/shared";

const integerFormat = new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 });

/** `1.234.567`, without a prefix. */
export function formatNumber(value: number): string {
  return integerFormat.format(value);
}

/** `Gs. 1.234.567`, `Gs. -150.000`; with `signed`, `+Gs. 100.000` / `-Gs. 400.000` / `Gs. 0`. */
export function formatGs(amount: number, { signed = false } = {}): string {
  const digits = formatNumber(Math.abs(amount));

  if (!signed) {
    return amount < 0 ? `Gs. -${digits}` : `Gs. ${digits}`;
  }

  const sign = amount > 0 ? "+" : amount < 0 ? "-" : "";

  return `${sign}Gs. ${digits}`;
}

/** `YYYY-MM-DD` → `dd/mm/yyyy`. */
export function formatDay(day: string): string {
  const year = day.slice(0, 4);
  const month = day.slice(5, 7);
  const dayOfMonth = day.slice(8, 10);

  return `${dayOfMonth}/${month}/${year}`;
}

/** `YYYY-MM-DDTHH:mm` → `dd/mm/yyyy, HH:mm`, without the time at 00:00 ("no time", spec 6.6). */
export function formatLocalDateTime(value: string): string {
  const day = formatDay(value.slice(0, 10));
  const time = value.slice(11, 16);
  const hasTime = time !== "00:00";

  return hasTime ? `${day}, ${time}` : day;
}

const instantFormat = new Intl.DateTimeFormat("es-PY", {
  timeZone: FINANCES_TIME_ZONE,
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
});

/** An ISO instant (`createdAt`) → its Paraguay date, `dd/mm/yyyy` (fixes spec 7.13). */
export function formatInstantDay(iso: string): string {
  return instantFormat.format(new Date(iso));
}
