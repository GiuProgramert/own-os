import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  isValidMonth,
  paraguayMonth,
  paraguayToday,
  type BudgetStatusResponse,
} from "@repo/shared";
import { ChartColumn, ChartPie, Pencil, Plus, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { BudgetDialog, DeleteBudgetDialog } from "@/components/finances/budget-dialogs";
import { BudgetProgress } from "@/components/finances/budget-progress";
import { ColorDot } from "@/components/finances/color-dot";
import { EmptyState } from "@/components/finances/empty-state";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionButtons,
  type RowAction,
} from "@/components/finances/list-layout";
import { MonthSelector } from "@/components/finances/month-selector";
import { PageError, PagePending } from "@/components/finances/page-states";
import { SummaryCard } from "@/components/finances/summary-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { financesApi } from "@/lib/finances/api";
import { toEditableBudget, type EditableBudget } from "@/lib/finances/budgets";
import { formatGs, formatMonth, formatMonthName } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

interface BudgetsSearch {
  /** `YYYY-MM`; the current month when absent. */
  month?: string;
}

export const Route = createFileRoute("/_app/finances/budgets/")({
  validateSearch: (search: Record<string, unknown>): BudgetsSearch => ({
    month: isValidMonth(search.month) ? search.month : undefined,
  }),
  loaderDeps: ({ search }) => search,
  // Never cached: loading the budgets records the missing months (spec 6.13).
  staleTime: 0,
  loader: async ({ deps }) => {
    const [status, types] = await Promise.all([
      financesApi.budgets(deps.month),
      financesApi.movementTypes(),
    ]);

    return { status, types: types.types };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Budgets,
});

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; budget: EditableBudget }
  | { kind: "delete"; budget: BudgetStatusResponse }
  | null;

/** «Presupuestos» (spec 5.10, design/pages/finances-budgets.pen). */
function Budgets() {
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const { status, types } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();

  const { month, budgets } = status;
  const budgetedTypeIds = budgets.map((budget) => budget.movementType.id);

  function setMonth(next: string) {
    const isCurrentMonth = next === paraguayMonth();

    void navigate({ search: { month: isCurrentMonth ? undefined : next } });
  }

  const actions = (budget: BudgetStatusResponse): RowAction[] => [
    {
      label: "Ver histórico",
      icon: ChartColumn,
      onClick: () =>
        void navigate({ to: "/finances/budgets/$budgetId", params: { budgetId: budget.id } }),
    },
    {
      label: "Editar presupuesto",
      icon: Pencil,
      onClick: () => setDialog({ kind: "edit", budget: toEditableBudget(budget) }),
    },
    {
      label: "Eliminar presupuesto",
      icon: Trash2,
      destructive: true,
      onClick: () => setDialog({ kind: "delete", budget }),
    },
  ];

  const newBudget = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus />
      Nuevo presupuesto
    </Button>
  );

  return (
    <AppPage
      title="Presupuestos"
      description="Tope mensual de gasto por tipo de movimiento. Lo gastado se calcula con los débitos del mes de todas tus cuentas."
      actions={budgets.length > 0 && newBudget}
    >
      <MonthSelector month={month} onChange={setMonth} />

      {budgets.length === 0 ? (
        <EmptyState icon={ChartPie} action={newBudget}>
          No hay presupuestos configurados aún. Creá uno para controlar cuánto gastás por mes en un
          tipo de movimiento.
        </EmptyState>
      ) : (
        <>
          <Totals month={month} budgets={budgets} />

          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Tipo</TableHead>
                <TableHead>Tope</TableHead>
                <TableHead>Gastado</TableHead>
                <TableHead>Restante</TableHead>
                <TableHead className="w-80">Progreso</TableHead>
                <TableHead className="w-0">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {budgets.map((budget) => {
                const remaining = budget.amount - budget.spent;

                return (
                  <TableRow
                    key={budget.id}
                    className={cn(!budget.isActive && "text-muted-foreground")}
                  >
                    <TableCell>
                      <span className="flex items-center gap-2 font-medium">
                        <ColorDot color={budget.movementType.color} />
                        {budget.movementType.name}
                      </span>
                    </TableCell>
                    <TableCell>{formatGs(budget.amount)}</TableCell>
                    <TableCell>{budget.isActive ? formatGs(budget.spent) : "—"}</TableCell>
                    <TableCell
                      className={cn(
                        "font-medium",
                        budget.isActive && remaining < 0 && "text-destructive",
                      )}
                    >
                      {budget.isActive ? formatGs(remaining) : "—"}
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <Progress budget={budget} />
                    </TableCell>
                    <TableCell>
                      <RowActionButtons actions={actions(budget)} />
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </ListTable>

          <ListCards>
            {budgets.map((budget) => (
              <ListCard
                key={budget.id}
                actions={actions(budget)}
                className={cn("gap-3", !budget.isActive && "text-muted-foreground")}
              >
                <span className="flex items-center gap-2 pr-8 font-medium">
                  <ColorDot color={budget.movementType.color} />
                  {budget.movementType.name}
                </span>
                <Progress budget={budget} />
              </ListCard>
            ))}
          </ListCards>
        </>
      )}

      <BudgetDialog
        open={dialog?.kind === "create" || dialog?.kind === "edit"}
        onClose={() => setDialog(null)}
        budget={dialog?.kind === "edit" ? dialog.budget : undefined}
        types={types}
        budgetedTypeIds={budgetedTypeIds}
        onSaved={reload}
      />
      <DeleteBudgetDialog
        budget={dialog?.kind === "delete" ? dialog.budget : null}
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

/** A paused budget shows «Pausado» instead of the bar. */
function Progress({ budget }: { budget: BudgetStatusResponse }) {
  if (!budget.isActive) return <Badge variant="outline">Pausado</Badge>;

  return (
    <BudgetProgress spent={budget.spent} cap={budget.amount} color={budget.movementType.color} />
  );
}

/** Totals of the active budgets only (spec 5.10). */
function Totals({ month, budgets }: { month: string; budgets: BudgetStatusResponse[] }) {
  const active = budgets.filter((budget) => budget.isActive);
  const budgeted = active.reduce((sum, budget) => sum + budget.amount, 0);
  const spent = active.reduce((sum, budget) => sum + budget.spent, 0);
  const remaining = budgeted - spent;
  const spentPercent = budgeted > 0 ? Math.round((spent / budgeted) * 100) : 0;

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <SummaryCard
        title="Total presupuestado"
        value={formatGs(budgeted)}
        help={`${active.length} ${active.length === 1 ? "presupuesto activo" : "presupuestos activos"}.`}
      />
      <SummaryCard
        title="Total gastado"
        value={formatGs(spent)}
        valueClassName="text-destructive"
        help={`${spentPercent}% de lo presupuestado.`}
      />
      <SummaryCard
        title="Restante del mes"
        value={formatGs(remaining)}
        valueClassName={remaining >= 0 ? "text-chart-3" : "text-destructive"}
        help={monthProgressHelp(month)}
      />
    </div>
  );
}

/** «Quedan N días de diciembre.» in the current month; past and future months say so. */
function monthProgressHelp(month: string): string {
  const currentMonth = paraguayMonth();

  if (month < currentMonth) return `${formatMonth(month)} ya terminó.`;
  if (month > currentMonth) return `${formatMonth(month)} todavía no empezó.`;

  const today = Number(paraguayToday().slice(8, 10));
  const lastDay = daysInMonth(month);
  const daysLeft = lastDay - today;

  if (daysLeft === 0) return `Hoy termina ${formatMonthName(month)}.`;

  return `${daysLeft === 1 ? "Queda 1 día" : `Quedan ${daysLeft} días`} de ${formatMonthName(month)}.`;
}

function daysInMonth(month: string): number {
  const year = Number(month.slice(0, 4));
  const monthNumber = Number(month.slice(5, 7));

  return new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
}
