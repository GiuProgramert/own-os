import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  addMonths,
  addMonthsToDay,
  isValidMonth,
  paraguayMonth,
  paraguayToday,
  SYSTEM_MOVEMENT_TYPE_IDS,
  validateDebt,
  validateDebtPayment,
  type DebtDetailResponse,
  type DebtPaymentRequest,
  type DebtPaymentResponse,
  type DebtRequest,
  type DebtResponse,
  type DebtsMonthResponse,
} from "@repo/shared";
import { AccountsService } from "../accounts/accounts.service";
import { MovementTypesService } from "../movement-types/movement-types.service";
import { fromDbDate, toDbDate } from "../movements/movement-dates";
import { firstError } from "../validation";
import { compareDebts, compareMonthItems, toDebtResponse, toMonthItem } from "./debt-status";
import { DebtsRepository, type DebtData } from "./debts.repository";

@Injectable()
export class DebtsService {
  constructor(
    private readonly debtsRepository: DebtsRepository,
    private readonly accountsService: AccountsService,
    private readonly movementTypesService: MovementTypesService,
  ) {}

  /** «Todas las deudas»: unfinished first, by next due date, then by name. */
  async findAll(userId: number): Promise<DebtResponse[]> {
    const rows = await this.debtsRepository.findAll(userId);

    return rows.map(toDebtResponse).sort(compareDebts);
  }

  /** «Deudas de <mes>» (default: Paraguay's current month) and the month's totals. */
  async findMonth(userId: number, month: unknown): Promise<DebtsMonthResponse> {
    const requested = month === undefined || month === "" ? paraguayMonth() : month;

    if (!isValidMonth(requested)) throw new BadRequestException("Mes inválido");

    const debts = await this.findAll(userId);
    const payments = await this.debtsRepository.paymentsBetween(
      debts.map((debt) => debt.id),
      `${requested}-01`,
      `${addMonths(requested, 1)}-01`,
    );
    const context = { month: requested, today: paraguayToday() };
    const noPayments = { count: 0, amount: 0 };
    const items = debts
      .map((debt) => toMonthItem(debt, payments.get(debt.id) ?? noPayments, context))
      .filter((item) => item !== null)
      .sort(compareMonthItems);

    const paid = items.reduce((sum, item) => sum + item.paidInMonth, 0);
    const pending = items.reduce((sum, item) => sum + item.pending, 0);

    return { month: requested, items, totals: { paid, pending, total: paid + pending } };
  }

  async findOne(id: string, userId: number): Promise<DebtResponse> {
    const [row] = await this.debtsRepository.findAll(userId, id);

    if (!row) throw notFound();

    return toDebtResponse(row);
  }

  async findDetail(id: string, userId: number): Promise<DebtDetailResponse> {
    const debt = await this.findOne(id, userId);
    const rows = await this.debtsRepository.payments(id);
    const payments: DebtPaymentResponse[] = rows.map((row) => ({
      id: row.id,
      date: fromDbDate(row.date),
      description: row.description,
      amount: row.amount,
      account: { id: row.accountId, name: row.accountName, color: row.accountColor },
    }));

    return { debt, payments };
  }

  async create(userId: number, body: Partial<DebtRequest> | undefined): Promise<DebtResponse> {
    const valid = await this.parseBody(body, false);
    const isInstallments = valid.kind === "installments";
    const total = valid.totalInstallments ?? 0;
    const pending = valid.pendingInstallments ?? 0;
    const id = await this.debtsRepository.create({
      userId,
      ...dataFrom(valid),
      firstDueDate: valid.nextDueDate,
      totalInstallments: isInstallments ? total : null,
      initialPaidInstallments: isInstallments ? total - pending : 0,
    });

    return this.findOne(id, userId);
  }

  /**
   * Edits everything but the kind and the finished mark. «Próximo vencimiento»
   * is the next due date: the first one is worked out from it and the
   * payments, and only moves if it changed (fixes spec 7.18).
   */
  async update(
    id: string,
    userId: number,
    body: Partial<DebtRequest> | undefined,
  ): Promise<DebtResponse> {
    const valid = await this.parseBody(body, true);
    const current = await this.findOne(id, userId);

    if (valid.kind !== current.kind) {
      throw new BadRequestException("El tipo de deuda no se puede cambiar");
    }

    const isInstallments = valid.kind === "installments";
    const total = valid.totalInstallments ?? 0;
    const pending = valid.pendingInstallments ?? 0;
    const initialPaid = isInstallments ? total - pending - current.paymentCount : 0;

    if (initialPaid < 0) {
      throw new BadRequestException(
        "Las cuotas pendientes más los pagos ya registrados superan el total de cuotas",
      );
    }

    if (isInstallments && initialPaid >= total) {
      throw new BadRequestException("Las cuotas pendientes deben estar entre 1 y el total");
    }

    // Where the next payment falls, even for a finished debt (whose next due date is empty).
    const scheduledNext = addMonthsToDay(current.firstDueDate, current.paymentCount);
    const dueDateChanged = valid.nextDueDate !== scheduledNext;
    const firstDueDate = dueDateChanged
      ? addMonthsToDay(valid.nextDueDate, -current.paymentCount)
      : current.firstDueDate;
    const data: DebtData = {
      ...dataFrom(valid),
      firstDueDate,
      totalInstallments: isInstallments ? total : null,
      initialPaidInstallments: initialPaid,
    };

    await this.debtsRepository.update(id, userId, data);

    return this.findOne(id, userId);
  }

  /** «Marcar como finalizada» / «Reabrir». */
  async setFinished(id: string, userId: number, isFinished: unknown): Promise<DebtResponse> {
    if (typeof isFinished !== "boolean") throw new BadRequestException("Valor inválido");

    await this.findOne(id, userId);
    await this.debtsRepository.setFinished(id, userId, isFinished);

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: number): Promise<void> {
    if (!(await this.debtsRepository.delete(id, userId))) throw notFound();
  }

  /**
   * Records a payment: a debit in a bank account of the user, with the debt's
   * movement type, linked to the debt (spec 3.6). Payments only come from
   * bank accounts, not investments (fixes spec 7.19).
   */
  async createPayment(
    id: string,
    userId: number,
    body: Partial<DebtPaymentRequest> | undefined,
  ): Promise<DebtPaymentResponse> {
    const data = body ?? {};
    const error = firstError(validateDebtPayment(data));

    if (error) throw new BadRequestException(error);

    const valid = data as DebtPaymentRequest;
    const debt = await this.findOne(id, userId);

    if (debt.isFinished) throw new ConflictException("La deuda ya está finalizada");

    const account = await this.accountsService.findOwned(valid.accountId, userId);

    if (!account || account.kind !== "bank") {
      throw new BadRequestException(
        "La cuenta no existe, no te pertenece o no es una cuenta bancaria",
      );
    }

    const paymentId = await this.debtsRepository.createPayment({
      accountId: account.id,
      movementTypeId: debt.movementType.id,
      debtId: debt.id,
      type: "debit",
      amount: valid.amount,
      date: toDbDate(valid.date),
      description: valid.description.trim(),
    });
    const { payments } = await this.findDetail(id, userId);
    const payment = payments.find((item) => item.id === paymentId);

    if (!payment) throw notFound();

    return payment;
  }

  private async parseBody(
    body: Partial<DebtRequest> | undefined,
    editing: boolean,
  ): Promise<DebtRequest> {
    const data = body ?? {};
    const error = firstError(validateDebt(data, { editing }));

    if (error) throw new BadRequestException(error);

    const valid = data as DebtRequest;
    const type = await this.movementTypesService.findOne(valid.movementTypeId);
    const isTransferType = type?.id === SYSTEM_MOVEMENT_TYPE_IDS.transfer;

    if (!type || isTransferType) throw new BadRequestException("Tipo de movimiento inválido");

    return valid;
  }
}

function notFound() {
  return new NotFoundException("La deuda no existe o no te pertenece");
}

function dataFrom(valid: DebtRequest) {
  return {
    name: valid.name.trim(),
    kind: valid.kind,
    amountMode: valid.amountMode,
    amount: valid.amount,
    movementTypeId: valid.movementTypeId,
  };
}
