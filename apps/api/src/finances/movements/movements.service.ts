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
import { MovementTypesService } from "../movement-types/movement-types.service";
import { firstError } from "../validation";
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
      totals: {
        income: totals.income,
        expense: totals.expense,
        count: totals.count,
        // Without an account, both legs of each transfer are listed: no direction.
        transfersIn: filter.accountId
          ? { count: totals.transfersInCount, amount: totals.transfersInAmount }
          : { count: 0, amount: 0 },
        transfersOut: filter.accountId
          ? { count: totals.transfersOutCount, amount: totals.transfersOutAmount }
          : { count: 0, amount: 0 },
      },
    };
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
