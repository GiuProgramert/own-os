import { addMonths, type MovementResponse, type MovementsListResponse } from "@repo/shared";
import { ArrowLeftRight } from "lucide-react";
import { Bar, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from "recharts";
import { ColorDot } from "@/components/finances/color-dot";
import { CardEmpty, DashboardCard } from "@/components/finances/dashboard/dashboard-card";
import { SummaryCard } from "@/components/finances/summary-card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { financesApi } from "@/lib/finances/api";
import { excludedText, TOP_TYPES } from "@/lib/finances/dashboard";
import {
  formatAxisAmount,
  formatGs,
  formatLocalDateTime,
  formatShortMonth,
} from "@/lib/finances/format";
import { formatDecimal } from "@/lib/finances/investments";
import { useAsync } from "@/lib/finances/use-async";
import { cn } from "@/lib/utils";

/** Account filter (an id or `all`) and period of the period cards. */
export interface PeriodFilter {
  account: string;
  from: string;
  to: string;
}

/** «Ingresos», «Egresos» and «Balance neto» of the account and period (spec 3.4). */
export function TotalsCards({
  list,
  loading,
  accountName,
}: {
  list?: MovementsListResponse;
  loading: boolean;
  accountName?: string;
}) {
  if (!list) {
    return (
      <>
        <DashboardCard title="Ingresos" loading={loading} />
        <DashboardCard title="Egresos" loading={loading} />
        <DashboardCard title="Balance neto" loading={loading} />
      </>
    );
  }

  const { income, expense } = list.totals;
  const net = income - expense;
  const byAccount = list.account !== "all";

  return (
    <>
      <SummaryCard
        size="sm"
        title="Ingresos"
        value={formatGs(income)}
        valueClassName="text-chart-3"
        help={
          byAccount
            ? "Créditos del período, con las transferencias recibidas."
            : "Créditos del período, sin transferencias entre cuentas propias."
        }
      />
      <SummaryCard
        size="sm"
        title="Egresos"
        value={formatGs(expense)}
        valueClassName="text-destructive"
        help={
          byAccount
            ? "Débitos del período, con las transferencias enviadas."
            : "Débitos del período, sin transferencias entre cuentas propias."
        }
      />
      <SummaryCard
        size="sm"
        title="Balance neto"
        value={formatGs(net, { signed: true })}
        valueClassName={net >= 0 ? "text-chart-3" : "text-destructive"}
        help={
          accountName
            ? `Ingresos menos egresos de ${accountName}.`
            : "Ingresos menos egresos de todas las cuentas."
        }
      />
    </>
  );
}

function MovementLine({
  movement,
  detail,
  showTransfer = false,
}: {
  movement: MovementResponse;
  detail: string;
  showTransfer?: boolean;
}) {
  const signed = movement.type === "credit" ? movement.amount : -movement.amount;

  return (
    <li className="flex items-center justify-between gap-3">
      <span className="flex min-w-0 flex-col">
        <span className="truncate text-sm font-medium">{movement.description}</span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </span>
      <span className="flex shrink-0 items-center gap-2">
        {showTransfer && movement.transferId && (
          <ArrowLeftRight aria-label="Transferencia" className="size-4 text-muted-foreground" />
        )}
        <span
          className={cn(
            "text-sm font-medium",
            movement.type === "credit" ? "text-chart-3" : "text-destructive",
          )}
        >
          {formatGs(signed, { signed: true })}
        </span>
      </span>
    </li>
  );
}

/** «Últimos movimientos»: the 5 most recent of the account and period, transfers included. */
export function LatestMovementsCard({
  list,
  loading,
  error,
  filter,
}: {
  list?: MovementsListResponse;
  loading: boolean;
  error?: unknown;
  filter: PeriodFilter;
}) {
  const latest = list?.items.slice(0, 5) ?? [];

  return (
    <DashboardCard
      title="Últimos movimientos"
      description="Los 5 más recientes de la cuenta y el período, con transferencias."
      link={{
        label: "Ver todos",
        to: "/finances/movements",
        search: { account: filter.account, from: filter.from, to: filter.to },
      }}
      loading={loading && !list}
      error={error}
    >
      {latest.length === 0 ? (
        <CardEmpty>No hay movimientos registrados en este período.</CardEmpty>
      ) : (
        <ul className="flex flex-col gap-3">
          {latest.map((movement) => (
            <MovementLine
              key={movement.id}
              movement={movement}
              detail={`${formatLocalDateTime(movement.date)} · ${movement.account.name}`}
              showTransfer
            />
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}

/** «Mayores gastos»: the 5 largest debits of the account and period, without transfers. */
export function LargestExpensesCard({
  filter,
  refresh,
}: {
  filter: PeriodFilter;
  refresh: number;
}) {
  const { data, loading, error } = useAsync(
    `largest:${filter.account}:${filter.from}:${filter.to}:${refresh}`,
    () => financesApi.largestExpenses(filter),
  );

  return (
    <DashboardCard
      title="Mayores gastos"
      description="Los 5 débitos más grandes del período, sin transferencias."
      loading={loading && !data}
      error={error}
    >
      {data && data.items.length === 0 ? (
        <CardEmpty>No hay gastos registrados en este período.</CardEmpty>
      ) : (
        <ul className="flex flex-col gap-3">
          {data?.items.map((movement) => (
            <MovementLine
              key={movement.id}
              movement={movement}
              detail={`${formatLocalDateTime(movement.date)} · ${movement.movementType.name}`}
            />
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}

/** «Gastos por tipo»: debits per type, the 8 largest and the rest as «Otros». */
export function ExpensesByTypeCard({ filter, refresh }: { filter: PeriodFilter; refresh: number }) {
  const { data, loading, error } = useAsync(
    `by-type:${filter.account}:${filter.from}:${filter.to}:${refresh}`,
    () => financesApi.expensesByType(filter),
  );
  const items = data?.items ?? [];
  const total = items.reduce((sum, item) => sum + item.total, 0);
  const top: { key: string; name: string; color: string | null; total: number }[] = items
    .slice(0, TOP_TYPES)
    .map((item) => ({
      key: item.movementType.id,
      name: item.movementType.name,
      color: item.movementType.color,
      total: item.total,
    }));
  const rest = items.slice(TOP_TYPES).reduce((sum, item) => sum + item.total, 0);

  // «Otros» is gray: no color, the bar uses the muted token.
  if (rest > 0) top.push({ key: "others", name: "Otros", color: null, total: rest });

  const largest = Math.max(...top.map((item) => item.total), 1);
  const excluded = data ? excludedText(data.excludedTypes) : null;

  return (
    <DashboardCard
      title="Gastos por tipo"
      description={
        <>
          Distribución de egresos del período seleccionado.
          {excluded && ` ${excluded}`}
        </>
      }
      loading={loading && !data}
      error={error}
    >
      {data && items.length === 0 ? (
        <CardEmpty>No hay gastos registrados en este período.</CardEmpty>
      ) : (
        <>
          <ul className="flex flex-col gap-2.5 text-sm">
            {top.map((item) => (
              <li key={item.key} className="grid grid-cols-[8rem_1fr_3.5rem] items-center gap-3">
                <span className="flex min-w-0 items-center gap-2">
                  {item.color ? (
                    <ColorDot color={item.color} />
                  ) : (
                    <span
                      aria-hidden
                      className="size-2 shrink-0 rounded-full bg-muted-foreground"
                    />
                  )}
                  <span className="truncate">{item.name}</span>
                </span>
                <span className="flex items-center gap-2">
                  <span
                    className={cn("h-4 rounded-sm", !item.color && "bg-muted-foreground")}
                    style={{
                      width: `${Math.max((item.total / largest) * 100, 2)}%`,
                      backgroundColor: item.color ?? undefined,
                    }}
                  />
                  <span className="shrink-0 text-xs font-medium">
                    {formatAxisAmount(item.total)}
                  </span>
                </span>
                <span className="text-right text-xs text-muted-foreground">
                  {formatDecimal(Math.round((item.total / total) * 1000) / 10, 1)}%
                </span>
              </li>
            ))}
          </ul>
          <p className="text-xs text-muted-foreground">Total del período: {formatGs(total)}</p>
        </>
      )}
    </DashboardCard>
  );
}

const flowConfig = {
  income: { label: "Ingresos", color: "var(--chart-3)" },
  expense: { label: "Egresos", color: "var(--destructive)" },
  net: { label: "Balance neto", color: "var(--primary)" },
} satisfies ChartConfig;

/** Every month (`YYYY-MM`) from `from` to `to`. */
function monthsOf(from: string, to: string): string[] {
  const months: string[] = [];

  for (let month = from.slice(0, 7); month <= to.slice(0, 7); month = addMonths(month, 1)) {
    months.push(month);
  }

  return months;
}

/**
 * «Evolución mensual»: income and expense bars and a net line per month,
 * empty months at 0. Only when the period spans more than one month (spec 5.2).
 */
export function MonthlyEvolutionCard({
  filter,
  refresh,
}: {
  filter: PeriodFilter;
  refresh: number;
}) {
  const { data, loading, error } = useAsync(
    `flow:${filter.account}:${filter.from}:${filter.to}:${refresh}`,
    () => financesApi.monthlyFlow(filter),
  );
  const byMonth = new Map(data?.months.map((row) => [row.month, row]));
  const chartData = monthsOf(filter.from, filter.to).map((month) => {
    const row = byMonth.get(month);
    const income = row?.income ?? 0;
    const expense = row?.expense ?? 0;

    return { label: formatShortMonth(month), income, expense, net: income - expense };
  });

  return (
    <DashboardCard
      title="Evolución mensual"
      description="Ingresos, egresos y balance neto por mes."
      loading={loading && !data}
      error={error}
    >
      <ChartContainer config={flowConfig} className="h-64 w-full">
        <ComposedChart data={chartData} barCategoryGap="30%" barGap={4} accessibilityLayer>
          <CartesianGrid vertical={false} />
          <XAxis dataKey="label" tickLine={false} axisLine={false} />
          <YAxis
            width={64}
            tickLine={false}
            axisLine={false}
            tickFormatter={(value: number) => formatAxisAmount(value)}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                formatter={(value, name) => (
                  <span className="flex w-full justify-between gap-4">
                    <span className="text-muted-foreground">
                      {flowConfig[name as keyof typeof flowConfig].label}
                    </span>
                    <span className="font-medium">{formatGs(Number(value))}</span>
                  </span>
                )}
              />
            }
          />
          <ChartLegend content={<ChartLegendContent />} />
          <Bar dataKey="income" fill="var(--color-income)" radius={4} />
          <Bar dataKey="expense" fill="var(--color-expense)" radius={4} />
          <Line dataKey="net" stroke="var(--color-net)" strokeWidth={2} dot={false} />
        </ComposedChart>
      </ChartContainer>
    </DashboardCard>
  );
}
