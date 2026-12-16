// Layout of the movements calendar (spec 5.6): a week from Monday to Sunday,
// 24 one-hour rows, movements as 30-minute blocks.
import { addDays, type MovementResponse } from "@repo/shared";

/** Height of one hour row, in pixels. */
export const HOUR_HEIGHT = 64;
/** Every movement takes 30 minutes in the grid. */
export const BLOCK_MINUTES = 30;
/** Columns of overlapping blocks; with more, the last one becomes «+N». */
export const MAX_COLUMNS = 3;
/** Movements shown per day in «Sin hora» before «+N más». */
export const NO_TIME_VISIBLE = 3;

/** The seven days of the week that starts on `monday`. */
export function weekDays(monday: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(monday, index));
}

const shortMonth = new Intl.DateTimeFormat("es-PY", { month: "short", timeZone: "UTC" });

function monthAbbreviation(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);

  return shortMonth.format(date).replace(".", "").slice(0, 3).toLowerCase();
}

/** «2 – 8 nov 2026», «30 nov – 6 dic 2026», «29 dic 2026 – 4 ene 2027». */
export function weekLabel(monday: string): string {
  const sunday = addDays(monday, 6);
  const startDay = Number(monday.slice(8, 10));
  const endDay = Number(sunday.slice(8, 10));
  const sameYear = monday.slice(0, 4) === sunday.slice(0, 4);
  const sameMonth = monday.slice(0, 7) === sunday.slice(0, 7);
  const end = `${endDay} ${monthAbbreviation(sunday)} ${sunday.slice(0, 4)}`;

  if (sameMonth) return `${startDay} – ${end}`;
  if (sameYear) return `${startDay} ${monthAbbreviation(monday)} – ${end}`;

  return `${startDay} ${monthAbbreviation(monday)} ${monday.slice(0, 4)} – ${end}`;
}

const weekdayFormat = new Intl.DateTimeFormat("es-PY", { weekday: "short", timeZone: "UTC" });
const longDayFormat = new Intl.DateTimeFormat("es-PY", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** «LUN», «MAR», … */
export function weekdayLabel(day: string): string {
  const name = weekdayFormat.format(new Date(`${day}T00:00:00Z`));

  return name.replace(".", "").slice(0, 3).toUpperCase();
}

/** «Miércoles, 7 de enero». */
export function longDayLabel(day: string): string {
  const text = longDayFormat.format(new Date(`${day}T00:00:00Z`));

  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** Minutes since midnight of `YYYY-MM-DDTHH:mm`. */
export function minutesOf(date: string): number {
  return Number(date.slice(11, 13)) * 60 + Number(date.slice(14, 16));
}

/** 00:00 means "no time" (spec 6.6). */
export function hasTime(date: string): boolean {
  return date.slice(11, 16) !== "00:00";
}

export interface PlacedBlock {
  movement: MovementResponse;
  /** Column among the overlapping blocks, from 0. */
  column: number;
  /** Columns the overlapping group is split into (at most `MAX_COLUMNS`). */
  columns: number;
}

export interface OverflowButton {
  /** The hidden movements, shown from «+N». */
  movements: MovementResponse[];
  /** Minutes since midnight where the overlapping group starts. */
  start: number;
}

/**
 * Splits a day's timed movements into side-by-side columns where they
 * overlap, up to 3; with more, the third column becomes a «+N» button.
 */
export function layoutDay(movements: MovementResponse[]): {
  blocks: PlacedBlock[];
  overflows: OverflowButton[];
} {
  const sorted = [...movements].sort((a, b) => minutesOf(a.date) - minutesOf(b.date));
  const blocks: PlacedBlock[] = [];
  const overflows: OverflowButton[] = [];
  let group: { movement: MovementResponse; column: number }[] = [];
  let groupEnd = -1;
  let columnEnds: number[] = [];

  const closeGroup = () => {
    if (group.length === 0) return;

    const columns = columnEnds.length;
    const overflowing = columns > MAX_COLUMNS;
    const visibleColumns = overflowing ? MAX_COLUMNS : columns;
    const hidden = group.filter((item) => overflowing && item.column >= MAX_COLUMNS - 1);

    for (const item of group) {
      if (!hidden.includes(item)) {
        blocks.push({ movement: item.movement, column: item.column, columns: visibleColumns });
      }
    }

    if (hidden.length > 0) {
      overflows.push({
        movements: hidden.map((item) => item.movement),
        start: minutesOf(group[0].movement.date),
      });
    }

    group = [];
    columnEnds = [];
  };

  for (const movement of sorted) {
    const start = minutesOf(movement.date);
    const end = start + BLOCK_MINUTES;

    if (start >= groupEnd) closeGroup();

    const free = columnEnds.findIndex((columnEnd) => columnEnd <= start);
    const column = free === -1 ? columnEnds.length : free;

    columnEnds[column] = end;
    group.push({ movement, column });
    groupEnd = Math.max(groupEnd, end);
  }

  closeGroup();

  return { blocks, overflows };
}

/** Minutes for a drop at `offsetY` pixels from the top of a day column: multiples of 15, 00:00–23:45. */
export function minutesAt(offsetY: number): number {
  const minutes = Math.round(((offsetY / HOUR_HEIGHT) * 60) / 15) * 15;

  return Math.min(Math.max(minutes, 0), 23 * 60 + 45);
}

/** `YYYY-MM-DDTHH:mm` of `day` at `minutes` since midnight. */
export function atMinutes(day: string, minutes: number): string {
  const hours = String(Math.floor(minutes / 60)).padStart(2, "0");
  const rest = String(minutes % 60).padStart(2, "0");

  return `${day}T${hours}:${rest}`;
}
