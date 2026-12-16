import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  isValidMonth,
  paraguayMonth,
  paraguayToday,
  type DebtMonthItem,
  type DebtResponse,
} from "@repo/shared";
import { Eye, HandCoins, Pencil, Plus, ReceiptText, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorLabel } from "@/components/finances/color-dot";
import { DebtMonthStatusBadge, DebtStatusBadge } from "@/components/finances/debt-badges";
import { DebtPaymentDialog, DeleteDebtDialog } from "@/components/finances/debt-dialogs";
import { EmptyState } from "@/components/finances/empty-state";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionsMenu,
  type RowAction,
} from "@/components/finances/list-layout";
import { MonthSelector } from "@/components/finances/month-selector";
import { PageError, PagePending } from "@/components/finances/page-states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { financesApi } from "@/lib/finances/api";
import {
  DEBT_KIND_LABELS,
  daysUntil,
  dueLabel,
  formatDebtAmount,
  installmentsLabel,
} from "@/lib/finances/debts";
import { formatDay, formatGs, formatMonth } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

interface DebtsSearch {
  /** Month of «Deudas de <mes>», `YYYY-MM`; the current month when absent. */
  month?: string;
}

export const Route = createFileRoute("/_app/finances/debts/")({
  validateSearch: (search: Record<string, unknown>): DebtsSearch => ({
    month: isValidMonth(search.month) ? search.month : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const [month, debts, accounts] = await Promise.all([
      financesApi.debtsMonth(deps.month),
      financesApi.debts(),
      financesApi.accounts(),
    ]);

    return { month, debts, accounts };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Debts,
});

type DialogState =
  { kind: "pay"; debt: DebtResponse } | { kind: "delete"; debt: DebtResponse } | null;

/** «Deudas» (spec 5.11, design/pages/finances-debts.pen). */
function Debts() {
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const { month, debts, accounts } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();
  const today = paraguayToday();

  const openDebt = (debt: DebtResponse) =>
    void navigate({ to: "/finances/debts/$debtId", params: { debtId: debt.id } });
  const actions = (debt: DebtResponse): RowAction[] => [
    { label: "Ver deuda", icon: Eye, onClick: () => openDebt(debt) },
    ...(debt.isFinished
      ? []
      : [
          {
            label: "Pagar deuda",
            icon: HandCoins,
            onClick: () => setDialog({ kind: "pay", debt }),
          },
        ]),
    {
      label: "Editar deuda",
      icon: Pencil,
      onClick: () =>
        void navigate({ to: "/finances/debts/$debtId/edit", params: { debtId: debt.id } }),
    },
    {
      label: "Eliminar deuda",
      icon: Trash2,
      destructive: true,
      onClick: () => setDialog({ kind: "delete", debt }),
    },
  ];

  const newDebt = (
    <Button nativeButton={false} render={<Link to="/finances/debts/new" />}>
      <Plus />
      Nueva deuda
    </Button>
  );

  if (debts.length === 0) {
    return (
      <AppPage title="Deudas">
        <EmptyState icon={ReceiptText} action={newDebt}>
          No hay deudas cargadas aún.
        </EmptyState>
      </AppPage>
    );
  }

  return (
    <AppPage
      title="Deudas"
      description="Servicios sin fin definido y compras en cuotas. Cada pago es un movimiento de débito vinculado a la deuda."
      actions={newDebt}
    >
      <MonthSection
        month={month.month}
        items={month.items}
        totals={month.totals}
        today={today}
        onMonthChange={(next) =>
          void navigate({ search: { month: next === paraguayMonth() ? undefined : next } })
        }
        onPay={(debt) => setDialog({ kind: "pay", debt })}
      />

      <Card>
        <CardHeader>
          <CardTitle>Todas las deudas</CardTitle>
          <CardDescription>Activas primero, por próximo vencimiento.</CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Monto</TableHead>
                <TableHead>Cuotas</TableHead>
                <TableHead>Pagado</TableHead>
                <TableHead>Por pagar</TableHead>
                <TableHead>Próximo vencimiento</TableHead>
                <TableHead>Estado</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {debts.map((debt) => (
                <TableRow key={debt.id} className={cn(debt.isFinished && "text-muted-foreground")}>
                  <TableCell className="font-medium">
                    <ColorLabel color={debt.movementType.color} name={debt.name} />
                  </TableCell>
                  <TableCell>{DEBT_KIND_LABELS[debt.kind]}</TableCell>
                  <TableCell>{formatDebtAmount(debt.amount, debt)}</TableCell>
                  <TableCell>{installmentsLabel(debt)}</TableCell>
                  <TableCell>{formatGs(debt.paid)}</TableCell>
                  <TableCell>
                    {debt.toPay === null ? "—" : formatDebtAmount(debt.toPay, debt)}
                  </TableCell>
                  <TableCell>
                    <NextDue debt={debt} today={today} />
                  </TableCell>
                  <TableCell>
                    <DebtStatusBadge debt={debt} />
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu actions={actions(debt)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>

          <ListCards>
            {debts.map((debt) => (
              <ListCard
                key={debt.id}
                actions={actions(debt)}
                className={cn("gap-1", debt.isFinished && "text-muted-foreground")}
              >
                <span className="pr-8 font-medium">
                  <ColorLabel color={debt.movementType.color} name={debt.name} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {DEBT_KIND_LABELS[debt.kind]}
                  {debt.kind === "installments" && ` · ${installmentsLabel(debt)}`}
                </span>
                <span className="font-medium">{formatDebtAmount(debt.amount, debt)}</span>
                <NextDue debt={debt} today={today} />
              </ListCard>
            ))}
          </ListCards>
        </CardContent>
      </Card>

      <DebtPaymentDialog
        debt={dialog?.kind === "pay" ? dialog.debt : null}
        accounts={accounts}
        onClose={() => setDialog(null)}
        onPaid={reload}
      />
      <DeleteDebtDialog
        debt={dialog?.kind === "delete" ? dialog.debt : null}
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

/** The next due date and a relative label, red once it's due. */
function NextDue({ debt, today }: { debt: DebtResponse; today: string }) {
  if (!debt.nextDueDate) return <span>—</span>;

  const isDue = daysUntil(debt.nextDueDate, today) < 0;

  return (
    <span className="flex flex-col">
      <span>{formatDay(debt.nextDueDate)}</span>
      <span className={cn("text-xs", isDue ? "text-destructive" : "text-muted-foreground")}>
        {dueLabel(debt.nextDueDate, today)}
      </span>
    </span>
  );
}

/** «Deudas de <mes>»: the month's due dates and what was paid in it (spec 3.6). */
function MonthSection({
  month,
  items,
  totals,
  today,
  onMonthChange,
  onPay,
}: {
  month: string;
  items: DebtMonthItem[];
  totals: { paid: number; pending: number; total: number };
  today: string;
  onMonthChange: (month: string) => void;
  onPay: (debt: DebtResponse) => void;
}) {
  const canPay = (item: DebtMonthItem) => item.pending > 0 && !item.debt.isFinished;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Deudas de {formatMonth(month)}</CardTitle>
        <CardDescription>Vencimientos del mes y lo que pagaste en él.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <MonthSelector month={month} onChange={onMonthChange} />

        <dl className="flex flex-wrap gap-x-8 gap-y-2">
          <Total label="Total del mes" value={formatGs(totals.total)} />
          <Total label="Pagado" value={formatGs(totals.paid)} className="text-chart-3" />
          <Total
            label="Pendiente"
            value={formatGs(totals.pending)}
            className={cn(totals.pending > 0 && "text-destructive")}
          />
        </dl>

        {items.length === 0 ? (
          <p className="rounded-xl border border-dashed border-input p-6 text-center text-sm text-muted-foreground">
            No hay deudas para este mes.
          </p>
        ) : (
          <>
            <ListTable>
              <TableHeader>
                <TableRow>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Cuota</TableHead>
                  <TableHead>Vence</TableHead>
                  <TableHead>Pagado en el mes</TableHead>
                  <TableHead>Pendiente</TableHead>
                  <TableHead>Estado</TableHead>
                  <TableHead className="w-0">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.debt.id}>
                    <TableCell className="font-medium">
                      <ColorLabel color={item.debt.movementType.color} name={item.debt.name} />
                    </TableCell>
                    <TableCell>
                      {item.installmentNumber === null
                        ? "—"
                        : `${item.installmentNumber}/${item.debt.totalInstallments}`}
                    </TableCell>
                    <TableCell>
                      <MonthDue item={item} today={today} />
                    </TableCell>
                    <TableCell>
                      {item.paidInMonthCount > 0 ? formatGs(item.paidInMonth) : "—"}
                    </TableCell>
                    <TableCell>
                      {item.pending > 0 ? formatDebtAmount(item.pending, item.debt) : "—"}
                    </TableCell>
                    <TableCell>
                      <DebtMonthStatusBadge status={item.status} />
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Button
                          variant="ghost"
                          nativeButton={false}
                          render={
                            <Link to="/finances/debts/$debtId" params={{ debtId: item.debt.id }} />
                          }
                        >
                          Ver deuda
                        </Button>
                        {canPay(item) && (
                          <Button variant="outline" onClick={() => onPay(item.debt)}>
                            Pagar deuda
                          </Button>
                        )}
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>

            <ListCards>
              {items.map((item) => (
                <ListCard key={item.debt.id} className="gap-2">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="font-medium">
                        <ColorLabel color={item.debt.movementType.color} name={item.debt.name} />
                      </span>
                      <span className="text-xs text-muted-foreground">
                        <MonthDue item={item} today={today} />
                      </span>
                      <DebtMonthStatusBadge status={item.status} />
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <span className="font-medium">
                        {item.pending > 0
                          ? formatDebtAmount(item.pending, item.debt)
                          : formatGs(item.paidInMonth)}
                      </span>
                      {canPay(item) && (
                        <Button size="sm" variant="outline" onClick={() => onPay(item.debt)}>
                          Pagar
                        </Button>
                      )}
                    </div>
                  </div>
                </ListCard>
              ))}
            </ListCards>
          </>
        )}
      </CardContent>
    </Card>
  );
}

function Total({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className={cn("text-2xl font-medium", className)}>{value}</dd>
    </div>
  );
}

/** The month's due date (red if past and unpaid) and, in the current month, «+N atrasadas». */
function MonthDue({ item, today }: { item: DebtMonthItem; today: string }) {
  const isLate = item.dueDate !== null && !item.covered && item.dueDate < today;
  const overdueLabel =
    item.overdue === 1 ? "+1 atrasada" : item.overdue > 1 ? `+${item.overdue} atrasadas` : null;

  return (
    <span className="flex flex-col">
      <span className={cn(isLate && "text-destructive")}>
        {item.dueDate ? formatDay(item.dueDate) : "—"}
      </span>
      {overdueLabel && <span className="text-xs text-destructive">{overdueLabel}</span>}
    </span>
  );
}
