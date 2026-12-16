import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { paraguayToday, type DebtPaymentResponse, type DebtResponse } from "@repo/shared";
import { CircleCheck, HandCoins, Pencil, RotateCcw, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { ColorLabel } from "@/components/finances/color-dot";
import { DebtPaymentDialog, DeleteDebtDialog } from "@/components/finances/debt-dialogs";
import { DeleteMovementDialog } from "@/components/finances/delete-movement-dialog";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionButtons,
  type RowAction,
} from "@/components/finances/list-layout";
import { FormError, PageError, PagePending } from "@/components/finances/page-states";
import { SummaryCard } from "@/components/finances/summary-card";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorText, financesApi } from "@/lib/finances/api";
import {
  DEBT_KIND_LABELS,
  DEBT_MODE_LABELS,
  dueLabel,
  formatDebtAmount,
  installmentsLabel,
} from "@/lib/finances/debts";
import { formatDay, formatGs, formatLocalDateTime } from "@/lib/finances/format";

export const Route = createFileRoute("/_app/finances/debts/$debtId/")({
  loader: async ({ params }) => {
    const [detail, accounts] = await Promise.all([
      financesApi.debt(params.debtId),
      financesApi.accounts(),
    ]);

    return { ...detail, accounts };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: DebtDetail,
});

type DialogState =
  | { kind: "pay" }
  | { kind: "delete" }
  | { kind: "deletePayment"; payment: DebtPaymentResponse }
  | null;

/** A debt's detail (spec 5.11): its status and all its payments. */
function DebtDetail() {
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const { debt, payments, accounts } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const [markError, setMarkError] = useState<string | null>(null);
  const reload = () => void router.invalidate();
  const back = () => router.history.push("/finances/debts");
  const detailHref = `/finances/debts/${debt.id}`;

  const isInstallments = debt.kind === "installments";
  // Reopening a debt that ended by paying every installment would change nothing.
  const finishedByPayments = debt.isFinished && !debt.markedFinished;

  async function toggleFinished() {
    setMarkError(null);

    try {
      await financesApi.setDebtFinished(debt.id, !debt.markedFinished);
      reload();
    } catch (error) {
      setMarkError(errorText(error));
    }
  }

  const paymentActions = (payment: DebtPaymentResponse): RowAction[] => [
    {
      label: "Editar pago",
      icon: Pencil,
      onClick: () =>
        void navigate({
          to: "/finances/movements/$movementId/edit",
          params: { movementId: payment.id },
          search: { returnTo: detailHref },
        }),
    },
    {
      label: "Eliminar pago",
      icon: Trash2,
      destructive: true,
      onClick: () => setDialog({ kind: "deletePayment", payment }),
    },
  ];

  return (
    <AppPage
      title={debt.name}
      back={<BackLink href="/finances/debts" onClick={back} />}
      description={subtitle(debt)}
      actions={
        <>
          {!debt.isFinished && (
            <Button onClick={() => setDialog({ kind: "pay" })}>
              <HandCoins />
              Pagar
            </Button>
          )}
          <Button
            variant="outline"
            nativeButton={false}
            render={<Link to="/finances/debts/$debtId/edit" params={{ debtId: debt.id }} />}
          >
            <Pencil />
            Editar
          </Button>
          {!finishedByPayments && (
            <Button variant="outline" onClick={() => void toggleFinished()}>
              {debt.markedFinished ? <RotateCcw /> : <CircleCheck />}
              {debt.markedFinished ? "Reabrir" : "Marcar como finalizada"}
            </Button>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Eliminar deuda"
            onClick={() => setDialog({ kind: "delete" })}
          >
            <Trash2 />
          </Button>
        </>
      }
    >
      <FormError title="No se pudo cambiar el estado" message={markError} />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
        <SummaryCard
          size="sm"
          title="Pagado"
          value={formatGs(debt.paid)}
          valueClassName="text-chart-3"
          help={`${debt.paymentCount} ${debt.paymentCount === 1 ? "pago registrado" : "pagos registrados"} en la app.`}
        />
        {isInstallments && (
          <SummaryCard
            size="sm"
            title="Por pagar"
            value={formatDebtAmount(debt.toPay ?? 0, debt)}
            help={remainingHelp(debt)}
          />
        )}
        {isInstallments && (
          <SummaryCard
            size="sm"
            title="Cuotas"
            value={installmentsLabel(debt)}
            help={`${debt.initialPaidInstallments} pagadas antes de usar la app.`}
          />
        )}
        <SummaryCard
          size="sm"
          title="Próximo vencimiento"
          value={debt.nextDueDate ? formatDay(debt.nextDueDate) : "—"}
          help={debt.nextDueDate ? `${dueLabel(debt.nextDueDate, paraguayToday())}.` : undefined}
        />
        <SummaryCard
          size="sm"
          title="Estado"
          value={debt.isFinished ? "Finalizada" : "Activa"}
          help={
            isInstallments && debt.lastDueDate
              ? `Termina con la cuota ${debt.totalInstallments} (${formatDay(debt.lastDueDate)}).`
              : undefined
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Pagos</CardTitle>
          <CardDescription>
            Todos los pagos de esta deuda, del más reciente al más antiguo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground">Todavía no hay pagos registrados.</p>
          ) : (
            <>
              <ListTable>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fecha</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead>Monto</TableHead>
                    <TableHead>Cuenta</TableHead>
                    <TableHead className="w-0">Acciones</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((payment) => (
                    <TableRow key={payment.id}>
                      <TableCell className="text-muted-foreground">
                        {formatLocalDateTime(payment.date)}
                      </TableCell>
                      <TableCell className="font-medium">{payment.description}</TableCell>
                      <TableCell>{formatGs(payment.amount)}</TableCell>
                      <TableCell>
                        <ColorLabel color={payment.account.color} name={payment.account.name} />
                      </TableCell>
                      <TableCell>
                        <RowActionButtons actions={paymentActions(payment)} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </ListTable>

              <ListCards>
                {payments.map((payment) => (
                  <ListCard key={payment.id} actions={paymentActions(payment)} className="gap-1">
                    <span className="pr-8 font-medium">{payment.description}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatLocalDateTime(payment.date)} · {payment.account.name}
                    </span>
                    <span className="font-medium">{formatGs(payment.amount)}</span>
                  </ListCard>
                ))}
              </ListCards>
            </>
          )}
        </CardContent>
      </Card>

      <DebtPaymentDialog
        debt={dialog?.kind === "pay" ? debt : null}
        accounts={accounts}
        onClose={() => setDialog(null)}
        onPaid={reload}
      />
      <DeleteDebtDialog
        debt={dialog?.kind === "delete" ? debt : null}
        onClose={() => setDialog(null)}
        onDeleted={() => void navigate({ to: "/finances/debts" })}
      />
      <DeleteMovementDialog
        movement={
          dialog?.kind === "deletePayment"
            ? {
                id: dialog.payment.id,
                description: dialog.payment.description,
                amount: dialog.payment.amount,
                accountName: dialog.payment.account.name,
                debtName: debt.name,
              }
            : null
        }
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

/** «En cuotas · Monto fijo · Hogar · cuota de Gs. 450.000». */
function subtitle(debt: DebtResponse): string {
  const amount =
    debt.kind === "installments"
      ? `cuota de ${formatDebtAmount(debt.amount, debt)}`
      : `${formatDebtAmount(debt.amount, debt)} por período`;

  return [
    DEBT_KIND_LABELS[debt.kind],
    DEBT_MODE_LABELS[debt.amountMode],
    debt.movementType.name,
    amount,
  ].join(" · ");
}

function remainingHelp(debt: DebtResponse): string {
  const remaining = (debt.totalInstallments ?? 0) - (debt.paidInstallments ?? 0);
  const count = Math.max(remaining, 0);

  return `${count} ${count === 1 ? "cuota" : "cuotas"} de ${formatDebtAmount(debt.amount, debt)}.`;
}
