import { useState } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  paraguayToday,
  type FundOperationResponse,
  type InvestmentResponse,
  type InvestmentReturnResponse,
} from "@repo/shared";
import { CalendarCheck, HandCoins, Minus, Pencil, Plus, RefreshCw, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { ColorLabel } from "@/components/finances/color-dot";
import { DecimalInput } from "@/components/finances/decimal-input";
import { DeleteAccountDialog } from "@/components/finances/delete-account-dialog";
import { InvestmentBadges } from "@/components/finances/investment-badges";
import { InvestmentActionDialog } from "@/components/finances/investment-dialogs";
import { ListTable } from "@/components/finances/list-layout";
import { PageError, PagePending } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { SummaryCard } from "@/components/finances/summary-card";
import { TransferDialog } from "@/components/finances/transfer-dialogs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatDay, formatGs, formatLocalDateTime } from "@/lib/finances/format";
import { availableActions, type InvestmentActionKind } from "@/lib/finances/investment-actions";
import {
  collectionLabel,
  formatDecimal,
  formatRate,
  formatUnits,
  FREQUENCY_LABELS,
  INVESTMENT_KIND_LABELS,
} from "@/lib/finances/investments";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/finances/investments/$investmentId/")({
  loader: async ({ params }) => {
    const [detail, accounts] = await Promise.all([
      financesApi.investment(params.investmentId),
      financesApi.accounts(),
    ]);

    return { ...detail, accounts };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: InvestmentDetail,
});

/** An investment's detail (spec 5.12): data, actions, returns and, for funds, operations. */
function InvestmentDetail() {
  const router = useRouter();
  const navigate = useNavigate();
  const { investment, returns, operations, accounts } = Route.useLoaderData();
  const [dialog, setDialog] = useState<InvestmentActionKind | null>(null);
  const reload = () => void router.invalidate();
  const back = () => router.history.push("/finances/investments");
  const today = paraguayToday();
  const isCda = investment.kind === "cda";
  const actions = availableActions(investment, today);
  const moneyAction =
    dialog === "interest" ||
    dialog === "contribute" ||
    dialog === "withdraw" ||
    dialog === "valuation"
      ? dialog
      : null;

  return (
    <AppPage
      title={investment.name}
      back={<BackLink href="/finances/investments" onClick={back} />}
      description={
        <span className="flex flex-wrap items-center gap-2">
          {subtitle(investment)}
          <InvestmentBadges investment={investment} today={today} />
        </span>
      }
      actions={
        <>
          {actions.includes("interest") && (
            <Button onClick={() => setDialog("interest")}>
              <HandCoins />
              Registrar cobro
            </Button>
          )}
          {actions.includes("maturity") && (
            <Button onClick={() => setDialog("maturity")}>
              <CalendarCheck />
              Registrar vencimiento
            </Button>
          )}
          {actions.includes("contribute") && (
            <Button onClick={() => setDialog("contribute")}>
              <Plus />
              Aportar
            </Button>
          )}
          {actions.includes("withdraw") && (
            <Button variant="outline" onClick={() => setDialog("withdraw")}>
              <Minus />
              Retirar
            </Button>
          )}
          {actions.includes("valuation") && (
            <Button variant="outline" onClick={() => setDialog("valuation")}>
              <RefreshCw />
              Actualizar valor
            </Button>
          )}
          <Button
            variant="outline"
            nativeButton={false}
            render={
              <Link
                to="/finances/investments/$investmentId/edit"
                params={{ investmentId: investment.id }}
              />
            }
          >
            <Pencil />
            Editar
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="size-9"
            aria-label="Eliminar inversión"
            onClick={() => setDialog("delete")}
          >
            <Trash2 />
          </Button>
        </>
      }
    >
      {isCda ? (
        <CdaSections investment={investment} returns={returns} today={today} />
      ) : (
        <FundSections
          investment={investment}
          returns={returns}
          operations={operations}
          onChanged={reload}
        />
      )}

      <InvestmentActionDialog
        action={moneyAction}
        investment={moneyAction ? investment : null}
        accounts={accounts}
        onDetail
        onClose={() => setDialog(null)}
        onSaved={reload}
      />
      <TransferDialog
        target={dialog === "maturity" ? "new" : null}
        onClose={() => setDialog(null)}
        accounts={accounts}
        defaultFromAccountId={investment.id}
        defaults={{
          toAccountId: investment.cda?.payoutAccount?.id,
          amount: investment.currentValue,
          description: `Vencimiento ${investment.name}`,
        }}
        onSaved={() => void navigate({ to: "/finances/investments" })}
      />
      <DeleteAccountDialog
        kind="investment"
        account={
          dialog === "delete"
            ? { id: investment.id, name: investment.name, currentBalance: investment.currentValue }
            : null
        }
        onClose={() => setDialog(null)}
        onDeleted={() => void navigate({ to: "/finances/investments" })}
      />
    </AppPage>
  );
}

/** «CDA · Banco Basa · Gs. 50.000.000 al 10,5% anual, cobro mensual». */
function subtitle(investment: InvestmentResponse): string {
  const cda = investment.cda;

  if (!cda) return `${INVESTMENT_KIND_LABELS[investment.kind]} · medido en cuotapartes`;

  const frequency = FREQUENCY_LABELS[cda.interestFrequency].toLowerCase();
  const parts = [
    "CDA",
    cda.institution,
    `${formatGs(cda.principal)} al ${formatRate(cda.annualRate)} anual, cobro ${frequency}`,
  ];

  return parts.filter(Boolean).join(" · ");
}

function SignedAmount({ amount }: { amount: number }) {
  return (
    <span className={cn(amount > 0 && "text-chart-3", amount < 0 && "text-destructive")}>
      {formatGs(amount, { signed: true })}
    </span>
  );
}

function CdaSections({
  investment,
  returns,
  today,
}: {
  investment: InvestmentResponse;
  returns: InvestmentReturnResponse[];
  today: string;
}) {
  const cda = investment.cda;

  if (!cda) return null;

  const next = cda.nextCollection;

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-3">
        <SummaryCard
          title="Valor actual"
          value={formatGs(investment.currentValue)}
          help="El capital transferido al CDA."
        />
        <SummaryCard
          title="Rendimiento acumulado"
          value={formatGs(investment.accumulatedReturn, { signed: true })}
          valueClassName="text-chart-3"
          help={`${cda.collectionCount} ${cda.collectionCount === 1 ? "cobro registrado" : "cobros registrados"}.`}
        />
        <SummaryCard
          title="Próximo cobro"
          value={next ? formatDay(next) : "—"}
          help={
            next
              ? `≈ ${formatGs(cda.estimatedInterest)} · ${collectionLabel(next, today)}.`
              : "No quedan cobros."
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Condiciones</CardTitle>
        </CardHeader>
        <CardContent>
          <RecordSummary
            lines={[
              ["Capital", formatGs(cda.principal)],
              ["Tasa anual", formatRate(cda.annualRate)],
              ["Frecuencia de pago", FREQUENCY_LABELS[cda.interestFrequency]],
              ...(cda.institution ? [["Entidad", cda.institution] as [string, string]] : []),
              ...(cda.payoutAccount
                ? [["Cuenta de cobro", cda.payoutAccount.name] as [string, string]]
                : []),
              ["Inicio", formatDay(cda.startDate)],
              ["Vencimiento", formatDay(cda.maturityDate)],
            ]}
          />
        </CardContent>
      </Card>

      <ReturnsCard
        title="Cobros de intereses"
        description="Se acreditan en la cuenta de cobro con el tipo «Rendimientos de inversiones»."
        empty="No hay cobros registrados aún."
        returns={returns}
        showUnitValue={false}
      />
    </>
  );
}

function FundSections({
  investment,
  returns,
  operations,
  onChanged,
}: {
  investment: InvestmentResponse;
  returns: InvestmentReturnResponse[];
  operations: FundOperationResponse[];
  onChanged: () => void;
}) {
  const fund = investment.fund;

  if (!fund) return null;

  const lastValue = fund.lastUnitValue === null ? "—" : formatDecimal(fund.lastUnitValue);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <SummaryCard
          size="sm"
          title="Valor actual"
          value={formatGs(investment.currentValue)}
          help="Cuotapartes × último valor cuota."
        />
        <SummaryCard
          size="sm"
          title="Rendimiento acumulado"
          value={formatGs(investment.accumulatedReturn, { signed: true })}
          valueClassName={investment.accumulatedReturn >= 0 ? "text-chart-3" : "text-destructive"}
          help="Suma de los ajustes de valor."
        />
        <SummaryCard
          size="sm"
          title="Cuotapartes"
          value={formatUnits(fund.units)}
          help={`${fund.contributionCount} ${fund.contributionCount === 1 ? "aporte" : "aportes"}, ${fund.withdrawalCount} ${fund.withdrawalCount === 1 ? "retiro" : "retiros"}.`}
        />
        <SummaryCard
          size="sm"
          title="Último valor cuota"
          value={lastValue}
          help={
            fund.lastUnitValueDate
              ? `Registrado el ${formatDay(fund.lastUnitValueDate)}.`
              : undefined
          }
        />
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Aportes y retiros</CardTitle>
          <CardDescription>
            El valor cuota de cada operación define cuántas cuotapartes compró o vendió.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {operations.length === 0 ? (
            <p className="text-sm text-muted-foreground">No hay aportes ni retiros aún.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border">
              <table className="w-full text-sm [&_td]:px-3 [&_td]:py-3 [&_th]:h-10 [&_th]:px-3 [&_th]:text-left [&_th]:font-normal [&_th]:text-muted-foreground [&_tr]:border-b [&_tbody_tr:last-child]:border-0">
                <thead>
                  <tr>
                    <th>Fecha</th>
                    <th>Descripción</th>
                    <th>Monto</th>
                    <th>Naturaleza</th>
                    <th>Valor cuota</th>
                    <th>Cuotapartes</th>
                  </tr>
                </thead>
                <tbody>
                  {operations.map((operation) => (
                    <OperationRow
                      key={operation.id}
                      fundId={investment.id}
                      operation={operation}
                      onSaved={onChanged}
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      <ReturnsCard
        title="Ajustes de valor"
        description="Llevan el saldo del fondo a cuotapartes × valor cuota."
        empty="No hay ajustes de valor aún."
        returns={returns}
        showUnitValue
      />
    </>
  );
}

/** A contribution or withdrawal, with its unit value editable (and flagged when missing). */
function OperationRow({
  fundId,
  operation,
  onSaved,
}: {
  fundId: string;
  operation: FundOperationResponse;
  onSaved: () => void;
}) {
  const [unitValue, setUnitValue] = useState<number | null>(operation.unitValue);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<{ error: boolean; text: string } | null>(null);
  const changed = unitValue !== operation.unitValue;

  async function save() {
    if (unitValue === null || unitValue <= 0) {
      setMessage({ error: true, text: "El valor cuota debe ser mayor a cero" });

      return;
    }

    setSaving(true);
    setMessage(null);

    try {
      await financesApi.setFundUnitValue(fundId, operation.id, unitValue);
      setMessage({ error: false, text: "Valor cuota guardado" });
      onSaved();
    } catch (error) {
      setMessage({ error: true, text: errorText(error) });
    } finally {
      setSaving(false);
    }
  }

  return (
    <tr className="align-top">
      <td className="text-muted-foreground">{formatLocalDateTime(operation.date)}</td>
      <td className="font-medium">{operation.description}</td>
      <td>{formatGs(operation.amount)}</td>
      <td>{operation.direction === "in" ? "Aporte" : "Retiro"}</td>
      <td>
        <div className="flex min-w-56 flex-col gap-1">
          <div className="flex items-center gap-2">
            <DecimalInput
              id={`unit-value-${operation.id}`}
              className="h-9 w-32"
              value={unitValue}
              disabled={saving}
              onChange={setUnitValue}
            />
            <Button
              size="sm"
              variant="outline"
              disabled={saving || !changed}
              onClick={() => void save()}
            >
              Guardar
            </Button>
          </div>
          {operation.unitValue === null && <Badge variant="destructive">Falta valor cuota</Badge>}
          {message && (
            <span className={cn("text-xs", message.error ? "text-destructive" : "text-chart-3")}>
              {message.text}
            </span>
          )}
        </div>
      </td>
      <td>{operation.units === null ? "—" : formatUnits(operation.units, { signed: true })}</td>
    </tr>
  );
}

function ReturnsCard({
  title,
  description,
  empty,
  returns,
  showUnitValue,
}: {
  title: string;
  description: string;
  empty: string;
  returns: InvestmentReturnResponse[];
  showUnitValue: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent>
        {returns.length === 0 ? (
          <p className="text-sm text-muted-foreground">{empty}</p>
        ) : (
          <>
            <ListTable>
              <TableHeader>
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Cuenta</TableHead>
                  <TableHead>Descripción</TableHead>
                  <TableHead>Monto</TableHead>
                  {showUnitValue && <TableHead>Valor cuota</TableHead>}
                </TableRow>
              </TableHeader>
              <TableBody>
                {returns.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-muted-foreground">
                      {formatLocalDateTime(item.date)}
                    </TableCell>
                    <TableCell>
                      <ColorLabel color={item.account.color} name={item.account.name} />
                    </TableCell>
                    <TableCell>{item.description}</TableCell>
                    <TableCell>
                      <SignedAmount amount={item.amount} />
                    </TableCell>
                    {showUnitValue && (
                      <TableCell>
                        {item.unitValue === null ? "—" : formatDecimal(item.unitValue)}
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </ListTable>
            <ul className="flex flex-col gap-2 md:hidden">
              {returns.map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-card p-3 text-sm"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{item.description}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatLocalDateTime(item.date)} · {item.account.name}
                    </span>
                  </span>
                  <SignedAmount amount={item.amount} />
                </li>
              ))}
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}
