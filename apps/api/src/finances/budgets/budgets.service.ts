import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  addMonths,
  isValidMonth,
  paraguayMonth,
  SYSTEM_MOVEMENT_TYPE_IDS,
  validateBudget,
  type BudgetHistoryResponse,
  type BudgetRequest,
  type BudgetsMonthResponse,
  type BudgetStatusResponse,
} from "@repo/shared";
import type { Budget } from "../../db/schema";
import { MovementTypesService } from "../movement-types/movement-types.service";
import { firstError } from "../validation";
import { BudgetsRepository, type BudgetStatusRow } from "./budgets.repository";

const DUPLICATE = "Ya existe un presupuesto para este tipo de movimiento";
const DEFAULT_HISTORY_MONTHS = 12;

@Injectable()
export class BudgetsService {
  constructor(
    private readonly budgetsRepository: BudgetsRepository,
    private readonly movementTypesService: MovementTypesService,
  ) {}

  /**
   * Every budget's status in `month` (default: Paraguay's current month).
   * First records the missing months' caps (spec 3.5): this read writes, so
   * never cache it.
   */
  async findForMonth(userId: number, month: unknown): Promise<BudgetsMonthResponse> {
    const requested = month === undefined || month === "" ? paraguayMonth() : month;

    if (!isValidMonth(requested)) throw new BadRequestException("Mes inválido");

    await this.budgetsRepository.ensurePeriods(userId, `${paraguayMonth()}-01`);

    const rows = await this.budgetsRepository.statusForMonth(
      userId,
      `${requested}-01`,
      `${addMonths(requested, 1)}-01`,
    );

    return { month: requested, budgets: rows.map(toStatusResponse) };
  }

  async create(
    userId: number,
    body: Partial<BudgetRequest> | undefined,
  ): Promise<BudgetStatusResponse> {
    const data = await this.parseBody(body);
    const budget = await this.budgetsRepository.create({
      userId,
      movementTypeId: data.movementTypeId,
      amount: data.amount,
    });

    if (!budget) throw new ConflictException(DUPLICATE);

    return this.findStatus(budget.id, userId);
  }

  /** Changes cap, type and status; the new cap applies from the current month on. */
  async update(
    id: string,
    userId: number,
    body: Partial<BudgetRequest> | undefined,
  ): Promise<BudgetStatusResponse> {
    const data = await this.parseBody(body);
    const existing = await this.findOwned(id, userId);
    const isActive = data.isActive ?? existing.isActive;
    const budget = await this.budgetsRepository.update(
      id,
      userId,
      { movementTypeId: data.movementTypeId, amount: data.amount, isActive },
      `${paraguayMonth()}-01`,
    );

    if (budget === "duplicate") throw new ConflictException(DUPLICATE);
    if (!budget) throw notFound();

    return this.findStatus(id, userId);
  }

  async remove(id: string, userId: number): Promise<void> {
    if (!(await this.budgetsRepository.delete(id, userId))) throw notFound();
  }

  async history(id: string, userId: number, months: unknown): Promise<BudgetHistoryResponse> {
    const limit = months === undefined || months === "" ? DEFAULT_HISTORY_MONTHS : Number(months);

    if (!Number.isInteger(limit) || limit < 1 || limit > 120) {
      throw new BadRequestException("Cantidad de meses inválida");
    }

    const status = await this.findStatus(id, userId);
    const firstMonth = await this.budgetsRepository.firstMonth(id);
    const history = await this.budgetsRepository.history(id, limit);

    return {
      budget: {
        id: status.id,
        movementType: status.movementType,
        amount: status.currentAmount,
        isActive: status.isActive,
        firstMonth,
      },
      months: history,
    };
  }

  /** The budget's status in the current month. */
  private async findStatus(id: string, userId: number): Promise<BudgetStatusResponse> {
    const { budgets } = await this.findForMonth(userId, paraguayMonth());
    const status = budgets.find((budget) => budget.id === id);

    if (!status) throw notFound();

    return status;
  }

  private async findOwned(id: string, userId: number): Promise<Budget> {
    const budget = await this.budgetsRepository.findByIdForUser(id, userId);

    if (!budget) throw notFound();

    return budget;
  }

  private async parseBody(body: Partial<BudgetRequest> | undefined): Promise<BudgetRequest> {
    const data = body ?? {};
    const error = firstError(validateBudget(data));

    if (error) throw new BadRequestException(error);

    const valid = data as BudgetRequest;
    const type = await this.movementTypesService.findOne(valid.movementTypeId);
    const isTransferType = type?.id === SYSTEM_MOVEMENT_TYPE_IDS.transfer;

    if (!type || isTransferType) throw new BadRequestException("Tipo de movimiento inválido");

    return valid;
  }
}

function notFound() {
  return new NotFoundException("El presupuesto no existe o no te pertenece");
}

function toStatusResponse(row: BudgetStatusRow): BudgetStatusResponse {
  const recordedMonths =
    row.periodCount > 0 && row.firstPeriod && row.lastPeriod
      ? { count: row.periodCount, first: row.firstPeriod, last: row.lastPeriod }
      : null;

  return {
    id: row.id,
    movementType: {
      id: row.movementTypeId,
      name: row.movementTypeName,
      color: row.movementTypeColor,
    },
    amount: row.amount,
    currentAmount: row.currentAmount,
    spent: row.spent,
    isActive: row.isActive,
    recordedMonths,
  };
}
