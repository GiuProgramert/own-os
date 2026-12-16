import { useState, type ReactNode } from "react";
import { createFileRoute, Link, useNavigate, useRouter } from "@tanstack/react-router";
import {
  isUuid,
  isValidLocalDate,
  type AccountResponse,
  addDays,
  paraguayToday,
  periodRange,
  startOfMonth,
  type MovementResponse,
  type MovementsTotals,
  type MovementsListResponse,
  type MovementTypeResponse,
} from "@repo/shared";
import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorLabel } from "@/components/finances/color-dot";
import { ColorSelect } from "@/components/finances/color-select";
import { accountOptions, movementTypeFilterOptions } from "@/lib/finances/options";
import { DateRangeFields, PeriodButtons } from "@/components/finances/period-filter";
import { DeleteMovementDialog } from "@/components/finances/delete-movement-dialog";
import { EmptyState } from "@/components/finances/empty-state";
import {
  ListCard,
  ListTable,
  RowActionButtons,
  type RowAction,
} from "@/components/finances/list-layout";
import { PageError, PagePending } from "@/components/finances/page-states";
import { SummaryCard } from "@/components/finances/summary-card";
import { DeleteTransferDialog, TransferDialog } from "@/components/finances/transfer-dialogs";
import { WeekCalendar } from "@/components/finances/week-calendar";
import { MovementDetailDialog } from "@/components/finances/movement-detail-dialog";
import { AnalysisDialog } from "@/components/finances/analysis-dialog";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { financesApi } from "@/lib/finances/api";
import { formatGs, formatLocalDateTime } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

/**
 * Filters of the list, kept in the address. `account`: an account id, `all`,
 * or absent for the primary account (spec 6.11): every link the page builds
 * sets it explicitly.
 */
export interface MovementsSearch {
  account?: string;
  type?: string;
  from?: string;
  to?: string;
  page?: number;
  /** `calendar` for the week view (spec 5.6); the list when absent. */
  view?: "calendar";
  /** Any day of the calendar's week; the current week when absent. */
  week?: string;
  /** The calendar's day on narrow screens. */
  day?: string;
}

export const Route = createFileRoute("/_app/finances/movements/")({
  validateSearch: (search: Record<string, unknown>): MovementsSearch => ({
    account: search.account === "all" || isUuid(search.account) ? search.account : undefined,
    type: isUuid(search.type) ? search.type : undefined,
    from: isValidLocalDate(search.from) ? search.from : undefined,
    to: isValidLocalDate(search.to) ? search.to : undefined,
    page:
      typeof search.page === "number" && Number.isInteger(search.page) && search.page > 1
        ? search.page
        : undefined,
    view: search.view === "calendar" ? "calendar" : undefined,
    week: isValidLocalDate(search.week) ? search.week : undefined,
    day: isValidLocalDate(search.day) ? search.day : undefined,
  }),
  // The narrow-screen day doesn't change the data.
  loaderDeps: ({ search }) => ({
    account: search.account,
    type: search.type,
    from: search.from,
    to: search.to,
    page: search.page,
    view: search.view,
    week: search.week,
  }),
  loader: async ({ deps }) => {
    const isCalendar = deps.view === "calendar";
    const [list, week, accounts, types] = await Promise.all([
      isCalendar ? null : financesApi.movements(deps),
      isCalendar
        ? financesApi.movementsWeek({ account: deps.account, type: deps.type, week: deps.week })
        : null,
      financesApi.accounts(),
      financesApi.movementTypes(),
    ]);

    return { list, week, accounts, types: types.types };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Movements,
});

type DialogState =
  | { kind: "detail"; movement: MovementResponse }
  | { kind: "analysis" }
  /** `id`: `'new'` or the transfer to edit. */
  | { kind: "transfer"; id: string }
  | { kind: "deleteTransfer"; id: string }
  | { kind: "deleteMovement"; movement: MovementResponse }
  | null;

/** «Movimientos» (spec 5.5, design/pages/finances-movements.pen), list view. */
function Movements() {
  const router = useRouter();
  const navigate = useNavigate({ from: Route.fullPath });
  const search = Route.useSearch();
  const { list, week, accounts, types } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();
  const isCalendar = search.view === "calendar";

  const filtered = !!(search.account || search.type || search.from || search.to);
  // The account filter actually applied is what the selector shows (spec 6.11).
  const account = list?.account ?? week?.account ?? "all";
  const totals = list?.totals ?? week?.totals;
  const analysisQuery = {
    account,
    type: search.type,
    ...analysisPeriod(search, week?.week),
  };

  /** Changes filters, back to page 1, always with the account explicit. */
  function setFilters(changes: Partial<MovementsSearch>) {
    void navigate({ search: { ...search, account, page: undefined, ...changes } });
  }

  const actions = (movement: MovementResponse): RowAction[] => {
    const transferId = movement.transferId;

    return transferId
      ? [
          {
            label: "Editar transferencia",
            icon: Pencil,
            onClick: () => setDialog({ kind: "transfer", id: transferId }),
          },
          {
            label: "Eliminar transferencia",
            icon: Trash2,
            destructive: true,
            onClick: () => setDialog({ kind: "deleteTransfer", id: transferId }),
          },
        ]
      : [
          {
            label: "Editar movimiento",
            icon: Pencil,
            onClick: () =>
              void navigate({
                to: "/finances/movements/$movementId/edit",
                params: { movementId: movement.id },
                search: { returnTo: currentHref(router.state.location.href) },
              }),
          },
          {
            label: "Eliminar movimiento",
            icon: Trash2,
            destructive: true,
            onClick: () => setDialog({ kind: "deleteMovement", movement }),
          },
        ];
  };

  /** Editing or deleting from the calendar's detail opens the movement's or the transfer's. */
  function act(movement: MovementResponse, kind: "edit" | "delete") {
    const action = actions(movement).find((item) =>
      kind === "edit" ? item.icon === Pencil : item.icon === Trash2,
    );

    action?.onClick();
  }

  return (
    <AppPage
      title="Movimientos"
      titleAddon={
        <div role="group" aria-label="Vista" className="flex gap-1 rounded-lg bg-muted p-1">
          {(
            [
              [undefined, "Lista"],
              ["calendar", "Calendario"],
            ] as const
          ).map(([view, label]) => (
            <Link
              key={label}
              to="/finances/movements"
              // Changing the view keeps the account (explicit) and the type.
              search={{ account, type: search.type, view, week: search.week }}
              aria-current={search.view === view ? "page" : undefined}
              className={cn(
                "rounded-md px-3 py-1 text-sm text-muted-foreground hover:text-foreground",
                search.view === view && "bg-card font-medium text-foreground shadow-xs",
              )}
            >
              {label}
            </Link>
          ))}
        </div>
      }
      actions={
        <>
          <Button variant="outline" onClick={() => setDialog({ kind: "analysis" })}>
            <Sparkles />
            Analizar con IA
          </Button>
          <Button variant="outline" onClick={() => setDialog({ kind: "transfer", id: "new" })}>
            <ArrowLeftRight />
            Transferir
          </Button>
          <Button
            nativeButton={false}
            render={
              <Link
                to="/finances/movements/new"
                search={{ account: account === "all" ? undefined : account }}
              />
            }
          >
            <Plus />
            Nuevo
          </Button>
        </>
      }
    >
      <Filters
        search={search}
        account={account}
        accounts={accounts}
        types={types}
        showPeriod={!isCalendar}
        onChange={setFilters}
      />

      {totals && (
        <Totals
          account={account}
          totals={totals}
          hasPeriod={!!(search.from || search.to)}
          isWeek={isCalendar}
        />
      )}

      {week ? (
        <WeekCalendar
          week={week}
          selectedDay={search.day}
          onSelectDay={(day) => void navigate({ search: { ...search, day }, resetScroll: false })}
          onWeekChange={(monday) =>
            void navigate({ search: { ...search, account, week: monday, day: undefined } })
          }
          onOpen={(movement) => setDialog({ kind: "detail", movement })}
          onMoved={reload}
        />
      ) : !list ? null : list.items.length === 0 ? (
        <EmptyMovements filtered={filtered} defaultAccount={!search.account && account !== "all"} />
      ) : (
        <>
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Fecha</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Monto</TableHead>
                <TableHead>Cuenta</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Naturaleza</TableHead>
                <TableHead className="w-0">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.items.map((movement) => (
                <TableRow key={movement.id}>
                  <TableCell className="text-muted-foreground">
                    {formatLocalDateTime(movement.date)}
                  </TableCell>
                  <TableCell className="max-w-56 font-medium whitespace-normal">
                    {movement.description}
                  </TableCell>
                  <TableCell>
                    <Amount movement={movement} />
                  </TableCell>
                  <TableCell className="max-w-48">
                    <ColorLabel color={movement.account.color} name={movement.account.name} />
                  </TableCell>
                  <TableCell className="max-w-40">
                    <ColorLabel
                      color={movement.movementType.color}
                      name={movement.movementType.name}
                    />
                  </TableCell>
                  <TableCell>
                    <Nature movement={movement} />
                  </TableCell>
                  <TableCell>
                    <RowActionButtons actions={actions(movement)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>

          <MovementCards items={list.items} actions={actions} />

          <Pagination list={list} search={search} />
        </>
      )}

      <MovementDetailDialog
        movement={dialog?.kind === "detail" ? dialog.movement : null}
        onClose={() => setDialog(null)}
        onEdit={(movement) => act(movement, "edit")}
        onDelete={(movement) => act(movement, "delete")}
      />
      <AnalysisDialog
        open={dialog?.kind === "analysis"}
        onClose={() => setDialog(null)}
        query={analysisQuery}
      />
      <TransferDialog
        target={dialog?.kind === "transfer" ? dialog.id : null}
        onClose={() => setDialog(null)}
        accounts={accounts}
        defaultFromAccountId={account === "all" ? null : account}
        onSaved={reload}
      />
      <DeleteTransferDialog
        transferId={dialog?.kind === "deleteTransfer" ? dialog.id : null}
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
      <DeleteMovementDialog
        movement={
          dialog?.kind === "deleteMovement"
            ? {
                id: dialog.movement.id,
                description: dialog.movement.description,
                amount: dialog.movement.amount,
                accountName: dialog.movement.account.name,
                debtName: dialog.movement.debt?.name ?? null,
              }
            : null
        }
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

/**
 * Period of «Analizar con IA» (spec 5.7): the calendar's week; in the list,
 * the filter's period, or the current month without one; only «Desde» runs
 * to today, only «Hasta» starts on day 1 of its month.
 */
function analysisPeriod(search: MovementsSearch, week: string | undefined) {
  const today = paraguayToday();

  if (week) return { from: week, to: addDays(week, 6) };
  if (search.from && search.to) return { from: search.from, to: search.to };
  if (search.from) return { from: search.from, to: today };
  if (search.to) return { from: startOfMonth(search.to), to: search.to };

  return periodRange("currentMonth", today);
}

/** The address of this page, to come back to after editing a movement. */
function currentHref(href: string): string {
  return href.startsWith("/finances/movements") ? href : "/finances/movements";
}

function Filters({
  search,
  account,
  accounts,
  types,
  showPeriod,
  onChange,
}: {
  search: MovementsSearch;
  account: string;
  accounts: AccountResponse[];
  types: MovementTypeResponse[];
  /** The calendar has its own period: the week. */
  showPeriod: boolean;
  onChange: (changes: Partial<MovementsSearch>) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[repeat(2,minmax(0,16rem))_1fr]">
        <FormField id="filter-account" label="Cuenta">
          <ColorSelect
            id="filter-account"
            options={accountOptions(accounts, { all: true })}
            value={account}
            placeholder="Todas las cuentas"
            onChange={(value) => onChange({ account: value })}
          />
        </FormField>
        <FormField id="filter-type" label="Tipo de movimiento">
          <ColorSelect
            id="filter-type"
            options={movementTypeFilterOptions(types)}
            value={search.type ?? "all"}
            placeholder="Todos los tipos"
            onChange={(value) => onChange({ type: value === "all" ? undefined : value })}
          />
        </FormField>
        {showPeriod && (
          <div className="sm:col-span-2 lg:col-span-1">
            <PeriodButtons from={search.from} to={search.to} onChange={onChange} />
          </div>
        )}
      </div>
      <div className="flex flex-wrap items-end gap-3">
        {showPeriod && <DateRangeFields from={search.from} to={search.to} onChange={onChange} />}
        <Button
          variant="ghost"
          onClick={() =>
            onChange({ account: "all", type: undefined, from: undefined, to: undefined })
          }
        >
          <X />
          Limpiar filtros
        </Button>
      </div>
    </div>
  );
}

function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`;
}

/** «Ingresos», «Egresos» and «Balance neto» of every movement that matches the filters. */
function Totals({
  account,
  totals,
  hasPeriod,
  isWeek,
}: {
  account: string;
  totals: MovementsTotals;
  hasPeriod: boolean;
  /** The calendar: totals of the visible week. */
  isWeek: boolean;
}) {
  const { income, expense, count, transfersIn, transfersOut } = totals;
  const net = income - expense;
  const byAccount = account !== "all";
  const scope = isWeek ? " en la semana" : hasPeriod ? " en el período" : "";
  const transfersHelp = (transfers: { count: number; amount: number }, direction: string) =>
    byAccount
      ? transfers.count > 0
        ? `Incluye ${plural(transfers.count, `transferencia ${direction}`, `transferencias ${direction}s`)} (${formatGs(transfers.amount)}).`
        : undefined
      : "Sin las transferencias entre cuentas propias.";

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <SummaryCard
        title={isWeek ? "Ingresos de la semana" : "Ingresos"}
        value={formatGs(income)}
        valueClassName="text-chart-3"
        help={transfersHelp(transfersIn, "recibida")}
      />
      <SummaryCard
        title={isWeek ? "Egresos de la semana" : "Egresos"}
        value={formatGs(expense)}
        valueClassName="text-destructive"
        help={transfersHelp(transfersOut, "enviada")}
      />
      <SummaryCard
        title="Balance neto"
        value={formatGs(net, { signed: true })}
        valueClassName={net >= 0 ? "text-chart-3" : "text-destructive"}
        help={`${plural(count, "movimiento", "movimientos")}${scope}.`}
      />
    </div>
  );
}

/** Signed amount: credits in green, transfers muted. */
function Amount({ movement, className }: { movement: MovementResponse; className?: string }) {
  const signed = formatGs(movement.type === "credit" ? movement.amount : -movement.amount, {
    signed: true,
  });

  return (
    <span
      className={cn(
        "font-medium whitespace-nowrap",
        movement.transferId
          ? "text-muted-foreground"
          : movement.type === "credit" && "text-chart-3",
        className,
      )}
    >
      {signed}
    </span>
  );
}

/** «Débito» / «Crédito», or the direction of a transfer, and the debt it pays. */
function Nature({ movement }: { movement: MovementResponse }) {
  const Icon = movement.type === "credit" ? ArrowDownLeft : ArrowUpRight;
  const label = movement.transferId
    ? movement.type === "credit"
      ? "Transferencia recibida"
      : "Transferencia enviada"
    : movement.type === "credit"
      ? "Crédito"
      : "Débito";

  return (
    <div className="flex flex-col gap-0.5">
      <span
        className={cn(
          "flex items-center gap-1.5",
          movement.transferId
            ? "text-muted-foreground"
            : movement.type === "credit" && "text-chart-3",
        )}
      >
        <Icon aria-hidden className="size-3.5" />
        {label}
      </span>
      {movement.debt && <span className="text-xs text-primary">Deuda: {movement.debt.name}</span>}
    </div>
  );
}

const dayFormat = new Intl.DateTimeFormat("es-PY", {
  weekday: "long",
  day: "numeric",
  month: "long",
  timeZone: "UTC",
});

/** `2026-12-15` → «Martes 15 de diciembre». */
function dayHeading(day: string): string {
  const year = Number(day.slice(0, 4));
  const month = Number(day.slice(5, 7));
  const dayOfMonth = Number(day.slice(8, 10));
  const text = dayFormat.format(new Date(Date.UTC(year, month - 1, dayOfMonth))).replace(",", "");

  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** The list on narrow screens: movements grouped by day. */
function MovementCards({
  items,
  actions,
}: {
  items: MovementResponse[];
  actions: (movement: MovementResponse) => RowAction[];
}) {
  const days: { day: string; movements: MovementResponse[] }[] = [];
  for (const movement of items) {
    const day = movement.date.slice(0, 10);
    const last = days.at(-1);
    if (last?.day === day) last.movements.push(movement);
    else days.push({ day, movements: [movement] });
  }

  return (
    <div className="flex flex-col gap-4 md:hidden">
      {days.map(({ day, movements }) => (
        <section key={day} className="flex flex-col gap-2">
          <h2 className="text-sm font-medium text-muted-foreground">{dayHeading(day)}</h2>
          <ul className="flex flex-col gap-2">
            {movements.map((movement) => {
              const time = movement.date.slice(11, 16);

              return (
                <ListCard key={movement.id} actions={actions(movement)} className="gap-1 pr-12">
                  <span className="truncate font-medium">{movement.description}</span>
                  <span className="text-xs text-muted-foreground">
                    {[
                      time !== "00:00" && time,
                      movement.transferId ? "Transferencia" : movement.movementType.name,
                      movement.account.name,
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                  <Amount movement={movement} />
                  {movement.debt && (
                    <span className="text-xs text-primary">Deuda: {movement.debt.name}</span>
                  )}
                </ListCard>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}

function Pagination({ list, search }: { list: MovementsListResponse; search: MovementsSearch }) {
  const pageSearch = (page: number) => ({
    ...search,
    account: list.account,
    page: page > 1 ? page : undefined,
  });

  return (
    <nav aria-label="Páginas" className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">
        Página {list.page} de {list.pageCount} ·{" "}
        {plural(list.totals.count, "movimiento", "movimientos")}
      </p>
      <div className="flex gap-2">
        <PageLink page={list.page - 1} disabled={list.page <= 1} search={pageSearch}>
          <ChevronLeft />
          Anterior
        </PageLink>
        <PageLink page={list.page + 1} disabled={list.page >= list.pageCount} search={pageSearch}>
          Siguiente
          <ChevronRight />
        </PageLink>
      </div>
    </nav>
  );
}

/** «Anterior» / «Siguiente»: a link, or a disabled button at the ends. */
function PageLink({
  page,
  disabled,
  search,
  children,
}: {
  page: number;
  disabled: boolean;
  search: (page: number) => MovementsSearch;
  children: ReactNode;
}) {
  if (disabled) {
    return (
      <Button variant="ghost" disabled>
        {children}
      </Button>
    );
  }

  return (
    <Button
      variant="ghost"
      nativeButton={false}
      render={<Link to="/finances/movements" search={search(page)} />}
    >
      {children}
    </Button>
  );
}

function EmptyMovements({
  filtered,
  defaultAccount,
}: {
  filtered: boolean;
  defaultAccount: boolean;
}) {
  return (
    <EmptyState icon={ArrowLeftRight}>
      {filtered ? (
        "No hay resultados para estos filtros."
      ) : defaultAccount ? (
        <>
          No hay movimientos en tu cuenta principal.{" "}
          <Link
            to="/finances/movements"
            search={{ account: "all" }}
            className="text-primary underline-offset-4 hover:underline"
          >
            Ver todas las cuentas
          </Link>
        </>
      ) : (
        "No hay movimientos aún."
      )}
    </EmptyState>
  );
}
