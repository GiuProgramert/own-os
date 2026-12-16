import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  isUuid,
  isValidLocalDate,
  paraguayToday,
  periodRange,
  type DebtResponse,
  type InvestmentResponse,
} from "@repo/shared";
import { RotateCcw } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorSelect } from "@/components/finances/color-select";
import {
  BalanceDistributionCard,
  NetWorthCard,
} from "@/components/finances/dashboard/balance-cards";
import {
  BudgetsCard,
  DebtsOfMonthCard,
  DueDatesCard,
  UpcomingInterestCard,
} from "@/components/finances/dashboard/commitment-cards";
import { DailyExpensesCard } from "@/components/finances/dashboard/daily-expenses-card";
import {
  ExpensesByTypeCard,
  LargestExpensesCard,
  LatestMovementsCard,
  MonthlyEvolutionCard,
  TotalsCards,
} from "@/components/finances/dashboard/period-cards";
import { DebtPaymentDialog } from "@/components/finances/debt-dialogs";
import { InvestmentActionDialog } from "@/components/finances/investment-dialogs";
import { PageError, PagePending } from "@/components/finances/page-states";
import { DateRangeFields, PeriodButtons } from "@/components/finances/period-filter";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { financesApi } from "@/lib/finances/api";
import type { DailySearch } from "@/lib/finances/dashboard";
import { accountOptions } from "@/lib/finances/options";
import { useAsync } from "@/lib/finances/use-async";

/**
 * Filters of the dashboard, kept in the address (spec 5.2). `account`: an
 * id, `all`, or absent for the primary account. The period, both ends; if
 * either is missing, the current month.
 */
interface DashboardSearch extends DailySearch {
  account?: string;
  from?: string;
  to?: string;
}

export const Route = createFileRoute("/_app/finances/")({
  validateSearch: (search: Record<string, unknown>): DashboardSearch => ({
    account: search.account === "all" || isUuid(search.account) ? search.account : undefined,
    from: isValidLocalDate(search.from) ? search.from : undefined,
    to: isValidLocalDate(search.to) ? search.to : undefined,
    daily: search.daily === "30d" || search.daily === "custom" ? search.daily : undefined,
    dailyFrom: isValidLocalDate(search.dailyFrom) ? search.dailyFrom : undefined,
    dailyTo: isValidLocalDate(search.dailyTo) ? search.dailyTo : undefined,
    allTypes: search.allTypes === true ? true : undefined,
  }),
  loader: async () => financesApi.accounts(),
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Dashboard,
});

type DialogState =
  { kind: "pay"; debt: DebtResponse } | { kind: "collect"; investment: InvestmentResponse } | null;

/** «Dashboard» (spec 5.2, design/pages/finances.pen): each card loads on its own. */
function Dashboard() {
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const search = Route.useSearch();
  const accounts = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  // Bumped after recording a payment or a collection, so the cards reload.
  const [refresh, setRefresh] = useState(0);
  const today = paraguayToday();

  const hasPeriod = !!search.from && !!search.to;
  const period = hasPeriod
    ? { from: search.from as string, to: search.to as string }
    : periodRange("currentMonth", today);
  const listQuery = { account: search.account, from: period.from, to: period.to };
  const list = useAsync(`list:${search.account ?? ""}:${period.from}:${period.to}:${refresh}`, () =>
    financesApi.movements(listQuery),
  );
  // The resolved account filter is what the selector shows (spec 6.11).
  const account = list.data?.account ?? search.account ?? "all";
  const filter = { account, from: period.from, to: period.to };
  const accountName = accounts.find((item) => item.id === account)?.name;
  const spansMonths = period.from.slice(0, 7) !== period.to.slice(0, 7);

  const debts = useAsync(`debts:${refresh}`, () => financesApi.debts());
  const debtsMonth = useAsync(`debts-month:${refresh}`, () => financesApi.debtsMonth());
  const investments = useAsync(`investments:${refresh}`, () => financesApi.investments());
  // Showing budgets records the month's caps (spec 6.13): loaded every time.
  const budgets = useAsync(`budgets:${refresh}`, () => financesApi.budgets());
  const hasCdas = (investments.data ?? []).some((investment) => investment.kind === "cda");

  function setSearch(changes: Partial<DashboardSearch>) {
    // Changing a filter doesn't scroll the page back to the top (spec 5.2).
    void navigate({ search: { ...search, account, ...changes }, resetScroll: false });
  }

  /** After a payment or collection: balances (from the loader) and every card. */
  function reload() {
    void router.invalidate();
    setRefresh((value) => value + 1);
  }

  return (
    <AppPage title="Dashboard">
      <div className="flex flex-wrap items-end gap-3">
        <FormField id="dashboard-account" label="Cuenta" className="w-64">
          <ColorSelect
            id="dashboard-account"
            options={accountOptions(accounts, { all: true })}
            value={account}
            placeholder="Todas las cuentas"
            onChange={(value) => setSearch({ account: value })}
          />
        </FormField>
        <PeriodButtons from={search.from} to={search.to} onChange={setSearch} />
        <DateRangeFields
          idPrefix="dashboard"
          from={search.from}
          to={search.to}
          onChange={setSearch}
        />
        {hasPeriod && (
          <Button variant="ghost" onClick={() => setSearch({ from: undefined, to: undefined })}>
            <RotateCcw />
            Volver al mes actual
          </Button>
        )}
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <NetWorthCard accounts={accounts} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TotalsCards list={list.data} loading={list.loading} accountName={accountName} />
        </div>

        <BalanceDistributionCard accounts={accounts} />
        <ExpensesByTypeCard filter={filter} refresh={refresh} />

        {spansMonths && (
          <div className="lg:col-span-2">
            <MonthlyEvolutionCard filter={filter} refresh={refresh} />
          </div>
        )}

        <DailyExpensesCard
          account={account}
          search={search}
          refresh={refresh}
          onChange={(daily) =>
            setSearch({
              daily: daily.daily,
              dailyFrom: daily.dailyFrom,
              dailyTo: daily.dailyTo,
              allTypes: daily.allTypes,
            })
          }
        />

        <div className="flex flex-col gap-4">
          <DueDatesCard
            debts={debts}
            today={today}
            onPay={(debt) => setDialog({ kind: "pay", debt })}
          />
          {hasCdas && investments.data && (
            <UpcomingInterestCard
              investments={investments.data}
              today={today}
              onCollect={(investment) => setDialog({ kind: "collect", investment })}
            />
          )}
        </div>
        <DebtsOfMonthCard
          month={debtsMonth}
          today={today}
          onPay={(debt) => setDialog({ kind: "pay", debt })}
        />

        <BudgetsCard budgets={budgets} />

        <LatestMovementsCard
          list={list.data}
          loading={list.loading}
          error={list.error}
          filter={filter}
        />
        <LargestExpensesCard filter={filter} refresh={refresh} />
      </div>

      <DebtPaymentDialog
        debt={dialog?.kind === "pay" ? dialog.debt : null}
        accounts={accounts}
        onClose={() => setDialog(null)}
        onPaid={reload}
      />
      <InvestmentActionDialog
        action={dialog?.kind === "collect" ? "interest" : null}
        investment={dialog?.kind === "collect" ? dialog.investment : null}
        accounts={accounts}
        onClose={() => setDialog(null)}
        onSaved={reload}
      />
    </AppPage>
  );
}
