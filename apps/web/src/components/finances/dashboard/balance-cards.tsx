import type { AccountResponse } from "@repo/shared";
import { Cell, Pie, PieChart } from "recharts";
import { CardEmpty, DashboardCard } from "@/components/finances/dashboard/dashboard-card";
import { ColorDot } from "@/components/finances/color-dot";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "@/components/ui/chart";
import { formatAxisAmount, formatGs } from "@/lib/finances/format";
import { formatDecimal } from "@/lib/finances/investments";

function split(accounts: AccountResponse[]) {
  const bank = accounts.filter((account) => account.kind === "bank");
  const invested = accounts.filter((account) => account.kind !== "bank");
  const sum = (list: AccountResponse[]) =>
    list.reduce((total, account) => total + account.currentBalance, 0);

  return { bank, invested, available: sum(bank), investedTotal: sum(invested) };
}

/** A percentage with one decimal and a comma: `37,5%` (fixes spec 7.27). */
function formatPercent(value: number): string {
  return `${formatDecimal(Math.round(value * 10) / 10, 1)}%`;
}

/** «Patrimonio total»: every balance, investments included; doesn't depend on the period. */
export function NetWorthCard({ accounts }: { accounts: AccountResponse[] }) {
  const { invested, available, investedTotal } = split(accounts);
  const total = available + investedTotal;
  const availableShare = total > 0 ? Math.max(Math.min((available / total) * 100, 100), 0) : 0;

  return (
    <DashboardCard
      title="Patrimonio total"
      description="Saldo actual, no depende del período seleccionado."
    >
      <p className="text-3xl font-medium">{formatGs(total)}</p>
      {invested.length > 0 && (
        <>
          <div className="flex h-2 overflow-hidden rounded-full bg-muted">
            <div className="bg-primary" style={{ width: `${availableShare}%` }} />
            <div className="flex-1 bg-chart-3" />
          </div>
          <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-primary" />
              Disponible <span className="font-medium text-foreground">{formatGs(available)}</span>
            </span>
            <span className="flex items-center gap-1.5">
              <span aria-hidden className="size-2 rounded-full bg-chart-3" />
              Invertido{" "}
              <span className="font-medium text-foreground">{formatGs(investedTotal)}</span>
            </span>
          </p>
        </>
      )}
    </DashboardCard>
  );
}

/**
 * «Distribución del saldo actual»: a ring of the accounts with a positive
 * balance. Only a negative balance replaces it with bars; accounts at 0 are
 * just left out of the ring (fixes spec 7.14).
 */
export function BalanceDistributionCard({ accounts }: { accounts: AccountResponse[] }) {
  const { bank, invested, available, investedTotal } = split(accounts);
  const total = available + investedTotal;
  const ordered = [...bank, ...invested];
  const hasNegative = ordered.some((account) => account.currentBalance < 0);
  const positive = ordered.filter((account) => account.currentBalance > 0);
  const share = (amount: number) => (total > 0 ? (amount / total) * 100 : 0);

  return (
    <DashboardCard
      title="Distribución del saldo actual"
      description="Saldo actual de cada cuenta; no depende de las fechas."
    >
      {accounts.length === 0 ? (
        <CardEmpty>Todavía no hay cuentas creadas.</CardEmpty>
      ) : hasNegative || total <= 0 ? (
        <>
          <p className="text-sm text-destructive">
            Hay cuentas con saldo negativo; los porcentajes no aplican.
          </p>
          <BalanceBars accounts={ordered} />
        </>
      ) : (
        <>
          <ChartContainer config={{}} className="mx-auto aspect-square h-52">
            <PieChart>
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    hideLabel
                    formatter={(value, name) => (
                      <span className="flex w-full justify-between gap-4">
                        <span>{name}</span>
                        <span className="font-medium">{formatGs(Number(value))}</span>
                      </span>
                    )}
                  />
                }
              />
              <Pie
                data={positive.map((account) => ({
                  name: account.name,
                  value: account.currentBalance,
                  color: account.color,
                }))}
                dataKey="value"
                nameKey="name"
                innerRadius="62%"
                outerRadius="100%"
                strokeWidth={2}
              >
                {positive.map((account) => (
                  <Cell key={account.id} fill={account.color} />
                ))}
              </Pie>
              <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle">
                <tspan x="50%" dy="-0.6em" className="fill-muted-foreground text-xs">
                  Total
                </tspan>
                <tspan x="50%" dy="1.4em" className="fill-foreground text-xl font-medium">
                  {formatAxisAmount(total)}
                </tspan>
              </text>
            </PieChart>
          </ChartContainer>
          <Legend
            groups={
              invested.length > 0
                ? [
                    { title: "Disponible", total: available, accounts: bank },
                    { title: "Invertido", total: investedTotal, accounts: invested },
                  ]
                : [{ accounts: bank }]
            }
            share={share}
          />
        </>
      )}
    </DashboardCard>
  );
}

function Legend({
  groups,
  share,
}: {
  groups: { title?: string; total?: number; accounts: AccountResponse[] }[];
  share: (amount: number) => number;
}) {
  return (
    <div className="flex flex-col gap-3 text-sm">
      {groups.map((group) => (
        <div key={group.title ?? "accounts"} className="flex flex-col gap-1.5">
          {group.title && group.total !== undefined && (
            <p className="flex justify-between text-xs text-muted-foreground">
              <span>{group.title}</span>
              <span>
                {formatGs(group.total)} · {formatPercent(share(group.total))}
              </span>
            </p>
          )}
          {group.accounts.map((account) => (
            <p key={account.id} className="flex items-center gap-2">
              <ColorDot color={account.color} />
              <span className="min-w-0 flex-1 truncate">{account.name}</span>
              <span className="font-medium">{formatGs(account.currentBalance)}</span>
              <span className="w-14 text-right text-muted-foreground">
                {formatPercent(share(account.currentBalance))}
              </span>
            </p>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Horizontal bars of every balance, negative ones in red. */
function BalanceBars({ accounts }: { accounts: AccountResponse[] }) {
  const largest = Math.max(...accounts.map((account) => Math.abs(account.currentBalance)), 1);

  return (
    <div className="flex flex-col gap-2 text-sm">
      {accounts.map((account) => {
        const width = `${(Math.abs(account.currentBalance) / largest) * 100}%`;
        const negative = account.currentBalance < 0;

        return (
          <div key={account.id} className="flex flex-col gap-1">
            <p className="flex justify-between gap-3">
              <span className="truncate">{account.name}</span>
              <span className={negative ? "text-destructive" : "font-medium"}>
                {formatGs(account.currentBalance)}
              </span>
            </p>
            <div className="h-2 overflow-hidden rounded-full bg-muted">
              <div
                className={negative ? "h-full bg-destructive" : "h-full"}
                style={{ width, backgroundColor: negative ? undefined : account.color }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}
