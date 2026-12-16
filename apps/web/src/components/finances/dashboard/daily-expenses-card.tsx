import { useState, useSyncExternalStore } from "react";
import { addDays, paraguayToday, type DailyExpensesResponse } from "@repo/shared";
import { Bar, BarChart, CartesianGrid, LabelList, XAxis, YAxis } from "recharts";
import { ColorDot } from "@/components/finances/color-dot";
import { CardEmpty, DashboardCard } from "@/components/finances/dashboard/dashboard-card";
import { DatePicker } from "@/components/finances/date-picker";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { ChartContainer, ChartTooltip, type ChartConfig } from "@/components/ui/chart";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { financesApi } from "@/lib/finances/api";
import {
  customRangeError,
  dailyRange,
  excludedText,
  TOP_TYPES,
  type DailySearch,
} from "@/lib/finances/dashboard";
import { formatAxisAmount, formatDay, formatGs } from "@/lib/finances/format";
import { useAsync } from "@/lib/finances/use-async";
import { cn } from "@/lib/utils";

const NARROW_QUERY = "(max-width: 767px)";

function useIsNarrow(): boolean {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(NARROW_QUERY);

      media.addEventListener("change", onChange);

      return () => media.removeEventListener("change", onChange);
    },
    () => window.matchMedia(NARROW_QUERY).matches,
  );
}

interface Series {
  key: string;
  name: string;
  color: string;
}

/** Days × types, with «Otros» beyond the 8 largest unless every type is asked for. */
function chartData(
  items: DailyExpensesResponse["items"],
  from: string,
  to: string,
  allTypes: boolean,
) {
  const grouped = !allTypes && items.length > TOP_TYPES;
  const shown = grouped ? items.slice(0, TOP_TYPES) : items;
  const others = grouped ? items.slice(TOP_TYPES) : [];
  const series: Series[] = shown.map((item) => ({
    key: item.movementType.id,
    name: item.movementType.name,
    color: item.movementType.color,
  }));

  // «Otros» is gray: the muted-foreground token, as a CSS variable.
  if (grouped) series.push({ key: "others", name: "Otros", color: "var(--muted-foreground)" });

  const rows: Record<string, string | number>[] = [];

  for (let day = from; day <= to; day = addDays(day, 1)) {
    const row: Record<string, string | number> = {
      day,
      label: `${day.slice(8, 10)}/${day.slice(5, 7)}`,
      total: 0,
    };

    for (const item of shown) {
      row[item.movementType.id] = item.days.find((entry) => entry.day === day)?.amount ?? 0;
    }

    if (grouped) {
      row.others = others.reduce(
        (sum, item) => sum + (item.days.find((entry) => entry.day === day)?.amount ?? 0),
        0,
      );
    }

    row.total = series.reduce((sum, item) => sum + Number(row[item.key]), 0);
    rows.push(row);
  }

  return { rows, series, grouped };
}

interface DailyExpensesCardProps {
  /** The account filter, an id or `all`. */
  account: string;
  search: DailySearch;
  refresh: number;
  onChange: (search: DailySearch) => void;
}

/** «Gastos diarios por tipo» (spec 5.2): its own period, cut at today, up to 92 days. */
export function DailyExpensesCard({ account, search, refresh, onChange }: DailyExpensesCardProps) {
  const today = paraguayToday();
  const range = dailyRange(search, today);
  // Future days are never shown, but the chosen «Hasta» stays in the fields.
  const effectiveTo = range.to > today ? today : range.to;
  const notStarted = range.from > today;
  const isNarrow = useIsNarrow();
  const { data, loading, error } = useAsync(
    `daily:${account}:${range.from}:${effectiveTo}:${refresh}`,
    () =>
      notStarted
        ? Promise.resolve(null)
        : financesApi.dailyExpenses({ account, from: range.from, to: effectiveTo }),
  );
  const allTypes = !!search.allTypes;
  const chart = data ? chartData(data.items, range.from, effectiveTo, allTypes) : null;
  const dayCount = chart?.rows.length ?? 0;
  const verticalTotals = dayCount > 31 || (isNarrow && dayCount > 10);
  const config: ChartConfig = Object.fromEntries(
    (chart?.series ?? []).map((item) => [item.key, { label: item.name, color: item.color }]),
  );
  const excluded = data ? excludedText(data.excludedTypes) : null;
  const mode = search.daily ?? "7d";

  const description = notStarted ? (
    `Desde el ${formatDay(range.from)}.`
  ) : (
    <>
      Del {formatDay(range.from)} al {formatDay(effectiveTo)}.
      {chart?.grouped && ` Los ${TOP_TYPES} tipos con más gasto; el resto, en Otros.`}
      {excluded && ` ${excluded}`}
    </>
  );

  return (
    <DashboardCard
      title="Gastos diarios por tipo"
      description={description}
      loading={loading && data === undefined}
      error={error}
      className="lg:col-span-2"
    >
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div
          role="group"
          aria-label="Período de gastos diarios"
          className="flex w-fit gap-1 rounded-lg bg-muted p-1"
        >
          {(
            [
              ["7d", "7 días"],
              ["30d", "1 mes"],
              ["custom", "Personalizado"],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              aria-pressed={mode === value}
              className={cn(
                "h-8 rounded-md px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
                mode === value && "bg-card font-medium text-foreground shadow-xs",
              )}
              onClick={() =>
                onChange({
                  ...search,
                  daily: value === "7d" ? undefined : value,
                  dailyFrom: value === "custom" ? (search.dailyFrom ?? range.from) : undefined,
                  dailyTo: value === "custom" ? (search.dailyTo ?? range.to) : undefined,
                })
              }
            >
              {label}
            </button>
          ))}
        </div>
        {chart && (chart.grouped || allTypes) && (
          <Label>
            <Checkbox
              checked={allTypes}
              onCheckedChange={(checked) => onChange({ ...search, allTypes: checked || undefined })}
            />
            Ver todos los tipos
          </Label>
        )}
      </div>

      {mode === "custom" && (
        <CustomRange
          key={`${search.dailyFrom}:${search.dailyTo}`}
          from={search.dailyFrom ?? range.from}
          to={search.dailyTo ?? range.to}
          onApply={(from, to) =>
            onChange({ ...search, daily: "custom", dailyFrom: from, dailyTo: to })
          }
        />
      )}

      {notStarted ? (
        <CardEmpty>El período elegido todavía no empezó.</CardEmpty>
      ) : chart && chart.series.length === 0 ? (
        <CardEmpty>No hay gastos registrados en este período.</CardEmpty>
      ) : chart ? (
        <>
          <ChartContainer config={config} className="h-72 w-full">
            <BarChart
              data={chart.rows}
              margin={{ top: verticalTotals ? 44 : 20 }}
              accessibilityLayer
            >
              <CartesianGrid vertical={false} />
              <XAxis dataKey="label" tickLine={false} axisLine={false} minTickGap={8} />
              <YAxis
                width={64}
                tickLine={false}
                axisLine={false}
                tickFormatter={(value: number) => formatAxisAmount(value)}
              />
              <ChartTooltip content={<DayTooltip series={chart.series} />} />
              {chart.series.map((item, index) => (
                <Bar
                  key={item.key}
                  dataKey={item.key}
                  stackId="day"
                  fill={item.color}
                  maxBarSize={48}
                >
                  {index === chart.series.length - 1 && (
                    <LabelList
                      dataKey="total"
                      position="top"
                      angle={verticalTotals ? -90 : 0}
                      offset={verticalTotals ? 24 : 6}
                      className="fill-foreground text-[10px]"
                      formatter={(value: unknown) =>
                        Number(value) > 0 ? formatAxisAmount(Number(value)) : ""
                      }
                    />
                  )}
                </Bar>
              ))}
            </BarChart>
          </ChartContainer>
          <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            {chart.series.map((item) => (
              <li key={item.key} className="flex items-center gap-1.5">
                <ColorDot color={item.color} />
                {item.name}
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </DashboardCard>
  );
}

/** «Desde» / «Hasta» as a draft, applied with «Aplicar» (spec 5.2). */
function CustomRange({
  from,
  to,
  onApply,
}: {
  from: string;
  to: string;
  onApply: (from: string, to: string) => void;
}) {
  const [draftFrom, setDraftFrom] = useState(from);
  const [draftTo, setDraftTo] = useState(to);
  const complete = !!draftFrom && !!draftTo;
  const error = complete ? customRangeError(draftFrom, draftTo) : null;
  const changed = draftFrom !== from || draftTo !== to;

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-end gap-3">
        <FormField id="daily-from" label="Desde" className="w-44">
          <DatePicker id="daily-from" value={draftFrom} onChange={setDraftFrom} />
        </FormField>
        <FormField id="daily-to" label="Hasta" className="w-44">
          <DatePicker id="daily-to" value={draftTo} onChange={setDraftTo} />
        </FormField>
        <Button
          variant="outline"
          disabled={!complete || !changed || error !== null}
          onClick={() => onApply(draftFrom, draftTo)}
        >
          Aplicar
        </Button>
      </div>
      {error && <p className="text-sm text-destructive">{error}</p>}
    </div>
  );
}

/** The day's segments: date, each type's amount and «Total del día». */
function DayTooltip({
  active,
  payload,
  series,
}: {
  active?: boolean;
  payload?: { dataKey?: unknown; value?: unknown; payload?: Record<string, unknown> }[];
  series: Series[];
}) {
  if (!active || !payload?.length) return null;

  const row = payload[0].payload ?? {};
  const day = typeof row.day === "string" ? row.day : "";
  const segments = series.filter((item) => Number(row[item.key]) > 0);

  return (
    <div className="grid min-w-44 gap-1.5 rounded-lg border bg-background px-2.5 py-1.5 text-xs shadow-xl">
      <p className="font-medium">{day && formatDay(day)}</p>
      {segments.map((item) => (
        <p key={item.key} className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5">
            <ColorDot color={item.color} />
            {item.name}
          </span>
          <span className="font-medium">{formatGs(Number(row[item.key]))}</span>
        </p>
      ))}
      <p className="flex justify-between gap-4 border-t pt-1.5">
        <span>Total del día</span>
        <span className="font-medium">{formatGs(Number(row.total))}</span>
      </p>
    </div>
  );
}
