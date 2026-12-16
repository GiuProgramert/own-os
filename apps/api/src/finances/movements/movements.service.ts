import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  addDays,
  isUuid,
  isValidLocalDate,
  isValidLocalDateTime,
  MOVEMENTS_BATCH_LIMIT,
  paraguayToday,
  startOfWeek,
  type AnalysisPromptResponse,
  type MoveMovementRequest,
  type MovementsTotals,
  type MovementsWeekResponse,
  MOVEMENTS_PAGE_SIZE,
  SYSTEM_MOVEMENT_TYPE_IDS,
  validateMovement,
  type LargestExpensesResponse,
  type MovementNature,
  type MovementRequest,
  type MovementResponse,
  type MovementsListResponse,
  type MovementsQuery,
} from "@repo/shared";
import { AccountsService } from "../accounts/accounts.service";
import { DebtsService } from "../debts/debts.service";
import { MovementTypesService } from "../movement-types/movement-types.service";
import { firstError } from "../validation";
import { buildAnalysisPrompt } from "./analysis-prompt";
import { fromDbDate, toDbDate } from "./movement-dates";
import {
  MovementsRepository,
  type EditableMovementData,
  type MovementFilter,
  type MovementRow,
} from "./movements.repository";

/** How many movements «Mayores gastos» shows. */
const LARGEST_EXPENSES = 5;

/** Raw query string values: anything can arrive. */
type RawQuery = { [K in keyof MovementsQuery]?: unknown };

@Injectable()
export class MovementsService {
  constructor(
    private readonly movementsRepository: MovementsRepository,
    private readonly accountsService: AccountsService,
    private readonly movementTypesService: MovementTypesService,
    private readonly debtsService: DebtsService,
  ) {}

  async list(userId: number, query: RawQuery): Promise<MovementsListResponse> {
    const { filter, account } = await this.parseQuery(userId, query);
    const totals = await this.movementsRepository.totals(filter);
    const pageCount = Math.max(1, Math.ceil(totals.count / MOVEMENTS_PAGE_SIZE));
    // A page past the last shows the last one (fixes spec 7.26).
    const page = Math.min(parsePage(query.page), pageCount);
    const rows = await this.movementsRepository.list(
      filter,
      MOVEMENTS_PAGE_SIZE,
      (page - 1) * MOVEMENTS_PAGE_SIZE,
    );

    return {
      account,
      items: rows.map(toResponse),
      page,
      pageCount,
      totals: toTotals(filter, totals),
    };
  }

  /** A week (Monday to Sunday) of movements, oldest first, for the calendar (spec 5.6). */
  async week(userId: number, query: RawQuery & { week?: unknown }): Promise<MovementsWeekResponse> {
    // An invalid week leads to the current one.
    const requested = isValidLocalDate(query.week) ? query.week : paraguayToday();
    const week = startOfWeek(requested);
    const { filter, account } = await this.parseQuery(userId, {
      account: query.account,
      type: query.type,
      from: week,
      to: addDays(week, 6),
    });
    const [rows, totals] = await Promise.all([
      this.movementsRepository.listAscending(filter, MOVEMENTS_BATCH_LIMIT + 1),
      this.movementsRepository.totals(filter),
    ]);
    const truncated = rows.length > MOVEMENTS_BATCH_LIMIT;

    return {
      account,
      week,
      items: rows.slice(0, MOVEMENTS_BATCH_LIMIT).map(toResponse),
      truncated,
      totals: toTotals(filter, totals),
    };
  }

  /**
   * Moves a movement to another date and time, changing nothing else; a
   * transfer moves as a whole (spec 6.17).
   */
  async moveDate(
    id: string,
    userId: number,
    body: Partial<MoveMovementRequest> | undefined,
  ): Promise<MovementResponse> {
    const date = body?.date;

    if (!isValidLocalDateTime(date)) throw new BadRequestException("La fecha no es válida");

    const row = await this.findRow(id, userId);
    const target = row.transferId ? { transferId: row.transferId } : { id };

    await this.movementsRepository.moveDate(target, toDbDate(date));

    return this.findOne(id, userId);
  }

  /** The «Analizar con IA» text for the filters and a period (spec 5.7). */
  async analysisPrompt(userId: number, query: RawQuery): Promise<AnalysisPromptResponse> {
    if (!isValidLocalDate(query.from) || !isValidLocalDate(query.to)) {
      throw new BadRequestException("Filtros inválidos");
    }

    const { filter, account } = await this.parseQuery(userId, query);
    const [rows, totals] = await Promise.all([
      this.movementsRepository.listAscending(filter, MOVEMENTS_BATCH_LIMIT),
      this.movementsRepository.totals(filter),
    ]);
    const movements = rows.map(toResponse);
    const accountName =
      account === "all"
        ? null
        : ((await this.accountsService.findOwned(account, userId))?.name ?? null);
    const typeName = filter.movementTypeId
      ? ((await this.movementTypesService.findOne(filter.movementTypeId))?.name ?? null)
      : null;
    const debtIds = new Set(movements.map((movement) => movement.debt?.id).filter(Boolean));
    const debts =
      debtIds.size > 0
        ? (await this.debtsService.findAll(userId)).filter((debt) => debtIds.has(debt.id))
        : [];
    const truncated = totals.count > movements.length;
    const text = buildAnalysisPrompt({
      from: query.from,
      to: query.to,
      accountName,
      typeName,
      movements,
      count: totals.count,
      truncated,
      totals: toTotals(filter, totals),
      debts,
    });

    return { from: query.from, to: query.to, count: totals.count, truncated, text };
  }

  /** The 5 largest debits of the account and period, without transfers («Mayores gastos»). */
  async largestExpenses(
    userId: number,
    query: { account?: unknown; from: string; to: string },
  ): Promise<LargestExpensesResponse> {
    const accountId = await this.accountsService.resolveFilter(userId, query.account);
    const filter: MovementFilter = {
      userId,
      accountId,
      from: query.from,
      toExclusive: addDays(query.to, 1),
    };
    const rows = await this.movementsRepository.largestDebits(filter, LARGEST_EXPENSES);

    return { account: accountId ?? "all", items: rows.map(toResponse) };
  }

  async findOne(id: string, userId: number): Promise<MovementResponse> {
    return toResponse(await this.findRow(id, userId));
  }

  async create(
    userId: number,
    body: Partial<MovementRequest> | undefined,
  ): Promise<MovementResponse> {
    const data = await this.parseBody(userId, body);
    const id = await this.movementsRepository.create(data);

    return this.findOne(id, userId);
  }

  /** Writes only the six editable fields: debt and investment links are kept (spec 6.16). */
  async update(
    id: string,
    userId: number,
    body: Partial<MovementRequest> | undefined,
  ): Promise<MovementResponse> {
    assertNotTransfer(await this.findRow(id, userId));
    await this.movementsRepository.update(id, await this.parseBody(userId, body));

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: number): Promise<void> {
    assertNotTransfer(await this.findRow(id, userId));
    await this.movementsRepository.delete(id);
  }

  private async findRow(id: string, userId: number): Promise<MovementRow> {
    const row = await this.movementsRepository.findByIdForUser(id, userId);
    if (!row) throw new NotFoundException("El movimiento no existe o no te pertenece");

    return row;
  }

  /**
   * The account filter has three states (spec 6.11): absent means the primary
   * account (or all if there is none), `all`, or one account.
   */
  private async parseQuery(userId: number, query: RawQuery) {
    const accountId = await this.accountsService.resolveFilter(userId, query.account);

    const movementTypeId = query.type === undefined || query.type === "" ? undefined : query.type;

    if (movementTypeId !== undefined && !isUuid(movementTypeId)) {
      throw new BadRequestException("Tipo de movimiento inválido");
    }

    const from = parseDay(query.from, "Desde");
    const to = parseDay(query.to, "Hasta");
    if (from && to && from > to) {
      throw new BadRequestException("La fecha inicial es posterior a la final");
    }

    const filter: MovementFilter = {
      userId,
      accountId,
      movementTypeId,
      from,
      toExclusive: to && addDays(to, 1),
    };

    return { filter, account: accountId ?? "all" };
  }

  private async parseBody(
    userId: number,
    body: Partial<MovementRequest> | undefined,
  ): Promise<EditableMovementData> {
    const data = body ?? {};
    const error = firstError(validateMovement(data));
    if (error) throw new BadRequestException(error);

    const valid = data as MovementRequest;

    if (!(await this.accountsService.findOwned(valid.accountId, userId))) {
      throw new BadRequestException("Cuenta inválida");
    }
    const type = await this.movementTypesService.findOne(valid.movementTypeId);
    // «Transferencia» is only for transfers (spec 2.8).
    if (!type || type.id === SYSTEM_MOVEMENT_TYPE_IDS.transfer) {
      throw new BadRequestException("Tipo de movimiento inválido");
    }

    return {
      date: toDbDate(valid.date),
      description: valid.description.trim(),
      amount: valid.amount,
      type: valid.type,
      accountId: valid.accountId,
      movementTypeId: valid.movementTypeId,
    };
  }
}

function toTotals(
  filter: MovementFilter,
  totals: Awaited<ReturnType<MovementsRepository["totals"]>>,
): MovementsTotals {
  // Without an account, both legs of each transfer are listed: no direction.
  const noTransfers = { count: 0, amount: 0 };

  return {
    income: totals.income,
    expense: totals.expense,
    count: totals.count,
    transfersIn: filter.accountId
      ? { count: totals.transfersInCount, amount: totals.transfersInAmount }
      : noTransfers,
    transfersOut: filter.accountId
      ? { count: totals.transfersOutCount, amount: totals.transfersOutAmount }
      : noTransfers,
  };
}

function assertNotTransfer(row: MovementRow) {
  if (row.transferId) {
    throw new ConflictException("Es parte de una transferencia: editala como transferencia");
  }
}

function parseDay(value: unknown, label: string): string | undefined {
  if (value === undefined || value === "") return undefined;
  if (!isValidLocalDate(value)) throw new BadRequestException(`«${label}» no es una fecha válida`);

  return value;
}

function parsePage(value: unknown): number {
  if (value === undefined || value === "") return 1;

  const page = Number(value);
  if (!Number.isInteger(page) || page < 1) throw new BadRequestException("Página inválida");

  return page;
}

function toResponse(row: MovementRow): MovementResponse {
  return {
    id: row.id,
    date: fromDbDate(row.date),
    description: row.description,
    amount: row.amount,
    type: row.type as MovementNature,
    account: { id: row.accountId, name: row.accountName, color: row.accountColor },
    movementType: {
      id: row.movementTypeId,
      name: row.movementTypeName,
      color: row.movementTypeColor,
    },
    transferId: row.transferId,
    debt: row.debtId && row.debtName ? { id: row.debtId, name: row.debtName } : null,
    createdAt: row.createdAt.toISOString(),
  };
}
