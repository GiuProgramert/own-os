import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { BudgetHistoryResponse } from "@repo/shared";
import { Pencil } from "lucide-react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { BudgetDialog } from "@/components/finances/budget-dialogs";
import { ListTable } from "@/components/finances/list-layout";
import { PageError, PagePending } from "@/components/finances/page-states";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { financesApi } from "@/lib/finances/api";
import { formatAxisAmount, formatGs, formatMonth, formatShortMonth } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/finances/budgets/$budgetId")({
  loader: async ({ params }) => {
    // The budgets list records the missing months before the history is read.
    const [budgets, types] = await Promise.all([
      financesApi.budgets(),
      financesApi.movementTypes(),
    ]);
    const history = await financesApi.budgetHistory(params.budgetId);

    return { history, budgets, types: types.types };
  },
  staleTime: 0,
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: BudgetHistory,
});

const chartConfig = {
  amount: { label: "Tope", color: "var(--muted-foreground)" },
  spent: { label: "Gastado", color: "var(--destructive)" },
} satisfies ChartConfig;

/** «Histórico: <tipo>» (spec 5.10): the last 12 recorded months. */
function BudgetHistory() {
  const router = useRouter();
  const { history, budgets, types } = Route.useLoaderData();
  const [editing, setEditing] = useState(false);
  const { budget, months } = history;
  const back = () => router.history.push("/finances/budgets");

  return (
    <AppPage
      title={`Histórico: ${budget.movementType.name}`}
      back={<BackLink href="/finances/budgets" onClick={back} />}
      description={`Tope actual ${formatGs(budget.amount)} · registrado desde ${formatMonth(budget.firstMonth, { lower: true })}. Cada mes guarda el tope que tenía.`}
      actions={
        <Button variant="outline" onClick={() => setEditing(true)}>
          <Pencil />
          Editar presupuesto
        </Button>
      }
    >
      {months.length === 0 ? (
        <p className="rounded-xl border border-dashed border-input p-8 text-center text-sm text-muted-foreground">
          Este presupuesto todavía no tiene meses registrados.
        </p>
      ) : (
        <>
          <HistoryChart months={months} />

          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Mes</TableHead>
                <TableHead>Tope</TableHead>
                <TableHead>Gastado</TableHead>
                <TableHead>Diferencia</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {months.map((row) => {
                const difference = row.amount - row.spent;

                return (
                  <TableRow key={row.month}>
                    <TableCell>{formatMonth(row.month)}</TableCell>
                    <TableCell>{formatGs(row.amount)}</TableCell>
                    <TableCell>{formatGs(row.spent)}</TableCell>
                    <TableCell
                      className={cn(difference >= 0 ? "text-chart-3" : "text-destructive")}
                    >
                      {formatGs(difference, { signed: true })}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </ListTable>

          <ul className="flex flex-col gap-2 md:hidden">
            {months.map((row) => {
              const difference = row.amount - row.spent;

              return (
                <li
                  key={row.month}
                  className="flex items-center justify-between gap-3 rounded-xl border bg-card p-4 text-sm"
                >
                  <span className="flex flex-col">
                    <span className="font-medium">{formatMonth(row.month)}</span>
                    <span className="text-xs text-muted-foreground">
                      {formatGs(row.spent)} de {formatGs(row.amount)}
                    </span>
                  </span>
                  <span className={cn(difference >= 0 ? "text-chart-3" : "text-destructive")}>
                    {formatGs(difference, { signed: true })}
                  </span>
                </li>
              );
            })}
          </ul>
        </>
      )}

      <BudgetDialog
        open={editing}
        onClose={() => setEditing(false)}
        budget={{
          id: budget.id,
          movementTypeId: budget.movementType.id,
          movementTypeName: budget.movementType.name,
          amount: budget.amount,
          isActive: budget.isActive,
        }}
        types={types}
        budgetedTypeIds={budgets.budgets.map((item) => item.movementType.id)}
        onSaved={() => void router.invalidate()}
      />
    </AppPage>
  );
}

/** Cap (gray) against spent (red), oldest month first; needs two months to be worth drawing. */
function HistoryChart({ months }: { months: BudgetHistoryResponse["months"] }) {
  const data = [...months].reverse().map((row) => ({ ...row, label: formatShortMonth(row.month) }));
  const enoughMonths = data.length >= 2;

  return (
    <Card>
      <CardHeader>
        <CardTitle>Tope vs. gastado</CardTitle>
        <CardDescription>
          {data.length === 1
            ? "Último mes registrado."
            : `Últimos ${data.length} meses registrados.`}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {enoughMonths ? (
          <ChartContainer config={chartConfig} className="h-72 w-full">
            <BarChart data={data} barCategoryGap="30%" barGap={4} accessibilityLayer>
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
                          {chartConfig[name as keyof typeof chartConfig].label}
                        </span>
                        <span className="font-medium">{formatGs(Number(value))}</span>
                      </span>
                    )}
                  />
                }
              />
              <ChartLegend content={<ChartLegendContent />} />
              <Bar dataKey="amount" fill="var(--color-amount)" radius={4} />
              <Bar dataKey="spent" fill="var(--color-spent)" radius={4} />
            </BarChart>
          </ChartContainer>
        ) : (
          <p className="text-sm text-muted-foreground">
            Todavía no hay histórico suficiente para graficar: los meses se registran a medida que
            pasan.
          </p>
        )}
      </CardContent>
    </Card>
  );
}
