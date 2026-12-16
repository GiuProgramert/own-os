import {
  addDays,
  paraguayMonth,
  type BudgetsMonthResponse,
  type DebtMonthItem,
  type DebtResponse,
  type DebtsMonthResponse,
  type InvestmentResponse,
} from "@repo/shared";
import { Link } from "@tanstack/react-router";
import { BudgetProgress } from "@/components/finances/budget-progress";
import { ColorDot } from "@/components/finances/color-dot";
import { DebtMonthStatusBadge } from "@/components/finances/debt-badges";
import { CardEmpty, DashboardCard } from "@/components/finances/dashboard/dashboard-card";
import { Button } from "@/components/ui/button";
import { daysUntil, dueLabel, formatDebtAmount } from "@/lib/finances/debts";
import { formatGs, formatMonth } from "@/lib/finances/format";
import { collectionLabel, investmentFlags } from "@/lib/finances/investments";
import { cn } from "@/lib/utils";

/** How far ahead «Vencimientos» and «Próximos cobros» look. */
const UPCOMING_DAYS = 7;

interface Loaded<T> {
  data?: T;
  loading: boolean;
  error?: unknown;
}

/** «Vencimientos»: unfinished debts due today or before, or in the next 7 days. */
export function DueDatesCard({
  debts,
  today,
  onPay,
}: {
  debts: Loaded<DebtResponse[]>;
  today: string;
  onPay: (debt: DebtResponse) => void;
}) {
  const limit = addDays(today, UPCOMING_DAYS);
  const due = (debts.data ?? [])
    .filter((debt) => !debt.isFinished && debt.nextDueDate !== null && debt.nextDueDate <= limit)
    .sort((a, b) => ((a.nextDueDate ?? "") < (b.nextDueDate ?? "") ? -1 : 1));

  return (
    <DashboardCard
      title="Vencimientos"
      description="Deudas vencidas o que vencen en los próximos 7 días."
      link={{ label: "Ver todas", to: "/finances/debts" }}
      loading={debts.loading && !debts.data}
      error={debts.error}
    >
      {due.length === 0 ? (
        <CardEmpty>No hay vencimientos en los próximos 7 días.</CardEmpty>
      ) : (
        <ul className="flex flex-col gap-3">
          {due.map((debt) => {
            const nextDue = debt.nextDueDate ?? today;
            const isDue = daysUntil(nextDue, today) < 0;

            return (
              <li key={debt.id} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{debt.name}</span>
                  <span
                    className={cn("text-xs", isDue ? "text-destructive" : "text-muted-foreground")}
                  >
                    {dueLabel(nextDue, today)}
                  </span>
                </span>
                <span className="flex shrink-0 items-center gap-3">
                  <span className="text-sm font-medium">{formatDebtAmount(debt.amount, debt)}</span>
                  <Button size="sm" variant="outline" onClick={() => onPay(debt)}>
                    Pagar
                  </Button>
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}

/** «Pagado el 05/12», «Vencía el 12/12», «Cuota 8/12 · vence el 20/12». */
function monthItemDetail(item: DebtMonthItem, today: string): string {
  const shortDay = (day: string) => `${day.slice(8, 10)}/${day.slice(5, 7)}`;

  if (item.pending === 0) {
    return item.dueDate ? `Pagado · vencía el ${shortDay(item.dueDate)}` : "Pagado";
  }

  const installment =
    item.installmentNumber !== null
      ? `Cuota ${item.installmentNumber}/${item.debt.totalInstallments} · `
      : "";

  if (!item.dueDate)
    return `${installment}${item.overdue} atrasada${item.overdue === 1 ? "" : "s"}`;

  const passed = item.dueDate < today;
  const verb = passed ? "vencía" : "vence";
  const text = `${installment}${verb} el ${shortDay(item.dueDate)}`;

  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** «Deudas del mes»: the current month, like the Debts page's month view (spec 3.6). */
export function DebtsOfMonthCard({
  month,
  today,
  onPay,
}: {
  month: Loaded<DebtsMonthResponse>;
  today: string;
  onPay: (debt: DebtResponse) => void;
}) {
  const data = month.data;
  const totals = data?.totals;
  const paidPercent =
    totals && totals.total > 0 ? Math.round((totals.paid / totals.total) * 100) : 0;

  return (
    <DashboardCard
      title="Deudas del mes"
      description={
        data && totals
          ? `${formatMonth(data.month)} · ${formatGs(totals.paid)} pagado de ${formatGs(totals.total)}`
          : undefined
      }
      link={{ label: "Ver todas", to: "/finances/debts" }}
      loading={month.loading && !data}
      error={month.error}
    >
      {data && data.items.length === 0 ? (
        <CardEmpty>No hay deudas para este mes.</CardEmpty>
      ) : data && totals ? (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className="h-full rounded-full bg-primary"
                style={{ width: `${paidPercent}%` }}
              />
            </div>
            <p className="flex justify-between text-xs">
              <span className="text-muted-foreground">{paidPercent}% pagado</span>
              {totals.pending > 0 ? (
                <span className="text-destructive">Pendiente: {formatGs(totals.pending)}</span>
              ) : (
                <span className="text-chart-3">Todo pagado</span>
              )}
            </p>
          </div>
          <ul className="flex flex-col gap-3">
            {data.items.map((item) => {
              const canPay = item.pending > 0 && !item.debt.isFinished;

              return (
                <li key={item.debt.id} className="flex items-center justify-between gap-3">
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm font-medium">{item.debt.name}</span>
                    <span className="text-xs text-muted-foreground">
                      {monthItemDetail(item, today)}
                    </span>
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    <span className="text-sm font-medium">
                      {item.pending > 0
                        ? formatDebtAmount(item.pending, item.debt)
                        : formatGs(item.paidInMonth)}
                    </span>
                    <DebtMonthStatusBadge status={item.status} />
                    {canPay && (
                      <Button size="sm" variant="ghost" onClick={() => onPay(item.debt)}>
                        Pagar
                      </Button>
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      ) : null}
    </DashboardCard>
  );
}

/** «Próximos cobros de intereses»: CDAs with a collection due or in the next 7 days. */
export function UpcomingInterestCard({
  investments,
  today,
  onCollect,
}: {
  investments: InvestmentResponse[];
  today: string;
  onCollect: (investment: InvestmentResponse) => void;
}) {
  const limit = addDays(today, UPCOMING_DAYS);
  const upcoming = investments
    .filter((investment) => {
      const next = investment.cda?.nextCollection;
      const open = !investmentFlags(investment, today).closed && investment.currentValue > 0;

      return open && next !== null && next !== undefined && next <= limit;
    })
    .sort((a, b) => ((a.cda?.nextCollection ?? "") < (b.cda?.nextCollection ?? "") ? -1 : 1));

  return (
    <DashboardCard
      title="Próximos cobros de intereses"
      description="CDAs con cobro vencido o en los próximos 7 días."
      link={{ label: "Ver inversiones", to: "/finances/investments" }}
    >
      {upcoming.length === 0 ? (
        <CardEmpty>No hay cobros en los próximos 7 días.</CardEmpty>
      ) : (
        <ul className="flex flex-col gap-3">
          {upcoming.map((investment) => {
            const cda = investment.cda;
            const label = cda?.nextCollection ? collectionLabel(cda.nextCollection, today) : "";

            return (
              <li key={investment.id} className="flex items-center justify-between gap-3">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{investment.name}</span>
                  <span className="text-xs text-muted-foreground">
                    ≈ {formatGs(cda?.estimatedInterest ?? 0)} ·{" "}
                    {label.charAt(0).toUpperCase() + label.slice(1)}
                  </span>
                </span>
                <Button size="sm" variant="outline" onClick={() => onCollect(investment)}>
                  Registrar cobro
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </DashboardCard>
  );
}

/** «Presupuestos»: the current month's active budgets, by share spent. */
export function BudgetsCard({ budgets }: { budgets: Loaded<BudgetsMonthResponse> }) {
  const data = budgets.data;
  const active = (data?.budgets ?? []).filter((budget) => budget.isActive);
  const share = (budget: { spent: number; amount: number }) =>
    budget.amount > 0 ? budget.spent / budget.amount : 0;
  const ordered = [...active].sort((a, b) => share(b) - share(a));
  const spent = active.reduce((sum, budget) => sum + budget.spent, 0);
  const budgeted = active.reduce((sum, budget) => sum + budget.amount, 0);

  return (
    <DashboardCard
      title="Presupuestos"
      description={
        data && active.length > 0
          ? `${formatMonth(data.month ?? paraguayMonth())} · ${formatGs(spent)} gastados de ${formatGs(budgeted)} presupuestados. Ordenados por porcentaje consumido.`
          : undefined
      }
      link={{ label: "Ver todos", to: "/finances/budgets" }}
      loading={budgets.loading && !data}
      error={budgets.error}
      className="lg:col-span-2"
    >
      {data && active.length === 0 ? (
        <CardEmpty>
          No hay presupuestos configurados aún.{" "}
          <Link to="/finances/budgets" className="text-primary underline-offset-4 hover:underline">
            Crear uno
          </Link>
        </CardEmpty>
      ) : (
        <ul className="grid gap-x-6 gap-y-4 sm:grid-cols-2 xl:grid-cols-4">
          {ordered.map((budget) => (
            <li key={budget.id} className="flex flex-col gap-1.5">
              <span className="flex items-center justify-between gap-2 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  <ColorDot color={budget.movementType.color} />
                  <span className="truncate">{budget.movementType.name}</span>
                </span>
                <span
                  className={cn(
                    "text-xs",
                    budget.spent > budget.amount ? "text-destructive" : "text-muted-foreground",
                  )}
                >
                  {Math.round(share(budget) * 100)}%
                </span>
              </span>
              <BudgetProgress
                spent={budget.spent}
                cap={budget.amount}
                color={budget.movementType.color}
              />
            </li>
          ))}
        </ul>
      )}
    </DashboardCard>
  );
}
