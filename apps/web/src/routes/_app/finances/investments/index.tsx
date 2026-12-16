import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import { paraguayToday, type InvestmentResponse } from "@repo/shared";
import {
  CalendarCheck,
  Eye,
  HandCoins,
  Minus,
  Pencil,
  Plus,
  RefreshCw,
  Trash2,
  TrendingUp,
} from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorLabel } from "@/components/finances/color-dot";
import { DeleteAccountDialog } from "@/components/finances/delete-account-dialog";
import { EmptyState } from "@/components/finances/empty-state";
import { InvestmentBadges } from "@/components/finances/investment-badges";
import { InvestmentActionDialog } from "@/components/finances/investment-dialogs";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionsMenu,
  type RowAction,
} from "@/components/finances/list-layout";
import { PageError, PagePending } from "@/components/finances/page-states";
import { SummaryCard } from "@/components/finances/summary-card";
import { TransferDialog } from "@/components/finances/transfer-dialogs";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { financesApi } from "@/lib/finances/api";
import { formatDay, formatGs } from "@/lib/finances/format";
import { availableActions, type InvestmentActionKind } from "@/lib/finances/investment-actions";
import {
  formatDecimal,
  formatRate,
  formatUnits,
  INVESTMENT_KIND_LABELS,
} from "@/lib/finances/investments";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/finances/investments/")({
  loader: async () => {
    const [investments, accounts] = await Promise.all([
      financesApi.investments(),
      financesApi.accounts(),
    ]);

    return { investments, accounts };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Investments,
});

type DialogState = { kind: InvestmentActionKind; investment: InvestmentResponse } | null;

const ACTION_LABELS: Record<InvestmentActionKind, { label: string; icon: typeof Eye }> = {
  interest: { label: "Registrar cobro", icon: HandCoins },
  maturity: { label: "Registrar vencimiento", icon: CalendarCheck },
  contribute: { label: "Aportar", icon: Plus },
  withdraw: { label: "Retirar", icon: Minus },
  valuation: { label: "Actualizar valor", icon: RefreshCw },
  edit: { label: "Editar inversión", icon: Pencil },
  delete: { label: "Eliminar inversión", icon: Trash2 },
};

/** «Inversiones» (spec 5.12, design/pages/finances-investments.pen). */
function Investments() {
  const router = useRouter();
  const navigate = useNavigate();
  const { investments, accounts } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();
  const today = paraguayToday();

  const totalValue = investments.reduce((sum, item) => sum + item.currentValue, 0);
  const totalReturn = investments.reduce((sum, item) => sum + item.accumulatedReturn, 0);

  const actions = (investment: InvestmentResponse): RowAction[] => [
    {
      label: "Ver detalle",
      icon: Eye,
      onClick: () =>
        void navigate({
          to: "/finances/investments/$investmentId",
          params: { investmentId: investment.id },
        }),
    },
    ...availableActions(investment, today).map((kind) => ({
      ...ACTION_LABELS[kind],
      destructive: kind === "delete",
      onClick: () =>
        kind === "edit"
          ? void navigate({
              to: "/finances/investments/$investmentId/edit",
              params: { investmentId: investment.id },
            })
          : setDialog({ kind, investment }),
    })),
  ];

  const newInvestment = (
    <Button nativeButton={false} render={<Link to="/finances/investments/new" />}>
      <Plus />
      Nueva inversión
    </Button>
  );
  const moneyAction =
    dialog && ["interest", "contribute", "withdraw", "valuation"].includes(dialog.kind)
      ? (dialog.kind as "interest" | "contribute" | "withdraw" | "valuation")
      : null;
  const maturing = dialog?.kind === "maturity" ? dialog.investment : null;

  return (
    <AppPage
      title="Inversiones"
      description="CDAs y fondos mutuos. Su saldo cuenta en el patrimonio; los intereses se cobran en la cuenta de cobro."
      actions={investments.length > 0 && newInvestment}
    >
      {investments.length === 0 ? (
        <EmptyState icon={TrendingUp} action={newInvestment}>
          No hay inversiones aún.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <SummaryCard
              title="Total invertido"
              value={formatGs(totalValue)}
              help={`Valor actual de ${investments.length === 1 ? "la inversión" : `las ${investments.length} inversiones`}.`}
            />
            <SummaryCard
              title="Rendimiento acumulado"
              value={formatGs(totalReturn, { signed: true })}
              valueClassName={totalReturn >= 0 ? "text-chart-3" : "text-destructive"}
              help="Intereses cobrados y ajustes de valor."
            />
          </div>

          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Valor actual</TableHead>
                <TableHead>Rendimiento acumulado</TableHead>
                <TableHead>Detalle</TableHead>
                <TableHead className="w-0">
                  <span className="sr-only">Acciones</span>
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {investments.map((investment) => (
                <TableRow key={investment.id}>
                  <TableCell className="font-medium">
                    <Link
                      to="/finances/investments/$investmentId"
                      params={{ investmentId: investment.id }}
                      className="hover:underline"
                    >
                      <ColorLabel color={investment.color} name={investment.name} />
                    </Link>
                  </TableCell>
                  <TableCell>{INVESTMENT_KIND_LABELS[investment.kind]}</TableCell>
                  <TableCell className="font-medium">{formatGs(investment.currentValue)}</TableCell>
                  <TableCell>
                    <SignedAmount amount={investment.accumulatedReturn} />
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    <Details investment={investment} today={today} />
                  </TableCell>
                  <TableCell>
                    <RowActionsMenu actions={actions(investment)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>

          <ListCards>
            {investments.map((investment) => (
              <ListCard key={investment.id} actions={actions(investment)} className="gap-2">
                <span className="pr-8 font-medium">
                  <ColorLabel color={investment.color} name={investment.name} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {INVESTMENT_KIND_LABELS[investment.kind]}
                </span>
                <span className="flex items-baseline justify-between gap-3">
                  <span className="text-xl font-medium">{formatGs(investment.currentValue)}</span>
                  <SignedAmount amount={investment.accumulatedReturn} />
                </span>
                <Details investment={investment} today={today} />
              </ListCard>
            ))}
          </ListCards>
        </>
      )}

      <InvestmentActionDialog
        action={moneyAction}
        investment={moneyAction ? (dialog?.investment ?? null) : null}
        accounts={accounts}
        onClose={() => setDialog(null)}
        onSaved={reload}
      />
      <TransferDialog
        target={maturing ? "new" : null}
        onClose={() => setDialog(null)}
        accounts={accounts}
        defaultFromAccountId={maturing?.id}
        defaults={
          maturing
            ? {
                toAccountId: maturing.cda?.payoutAccount?.id,
                amount: maturing.currentValue,
                description: `Vencimiento ${maturing.name}`,
              }
            : undefined
        }
        onSaved={reload}
      />
      <DeleteAccountDialog
        kind="investment"
        account={
          dialog?.kind === "delete"
            ? {
                id: dialog.investment.id,
                name: dialog.investment.name,
                currentBalance: dialog.investment.currentValue,
              }
            : null
        }
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

function SignedAmount({ amount }: { amount: number }) {
  return (
    <span className={cn(amount > 0 && "text-chart-3", amount < 0 && "text-destructive")}>
      {formatGs(amount, { signed: true })}
    </span>
  );
}

/** CDA: rate, maturity, next collection; fund: units and last unit value; plus the statuses. */
function Details({ investment, today }: { investment: InvestmentResponse; today: string }) {
  const { cda, fund } = investment;
  const lines: string[] = [];

  if (cda) {
    lines.push(
      `Tasa anual: ${formatRate(cda.annualRate)}`,
      `Vencimiento: ${formatDay(cda.maturityDate)}`,
      `Próximo cobro: ${cda.nextCollection ? formatDay(cda.nextCollection) : "—"}`,
    );
  }

  if (fund) {
    const lastValue =
      fund.lastUnitValue !== null && fund.lastUnitValueDate
        ? `${formatDecimal(fund.lastUnitValue)} (${formatDay(fund.lastUnitValueDate)})`
        : "—";

    lines.push(`Cuotapartes: ${formatUnits(fund.units)}`, `Último valor cuota: ${lastValue}`);
  }

  return (
    <div className="flex flex-col gap-1 text-xs text-muted-foreground">
      {lines.map((line) => (
        <span key={line}>{line}</span>
      ))}
      <span className="flex flex-wrap gap-1">
        <InvestmentBadges investment={investment} today={today} />
      </span>
    </div>
  );
}
