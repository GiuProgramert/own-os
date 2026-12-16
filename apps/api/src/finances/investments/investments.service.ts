import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  isValidUnitValue,
  validateCdaTerms,
  validateFundOperation,
  validateInvestment,
  type CdaInterestRequest,
  type CdaTermsRequest,
  type FundOperationRequest,
  type FundValuationRequest,
  type InvestmentDetailResponse,
  type InvestmentRequest,
  type InvestmentResponse,
  type UpdateInvestmentRequest,
} from "@repo/shared";
import { AccountsService } from "../accounts/accounts.service";
import { fromDbDate, toDbDate } from "../movements/movement-dates";
import { firstError } from "../validation";
import { toInvestmentResponse } from "./investment-status";
import { InvestmentsRepository, type CdaTermsData } from "./investments.repository";

const PAYOUT_ACCOUNT_ERROR =
  "La cuenta de cobro no existe, no te pertenece o no es una cuenta bancaria";

@Injectable()
export class InvestmentsService {
  constructor(
    private readonly investmentsRepository: InvestmentsRepository,
    private readonly accountsService: AccountsService,
  ) {}

  async findAll(userId: number): Promise<InvestmentResponse[]> {
    const rows = await this.investmentsRepository.findAll(userId);

    return rows.map(toInvestmentResponse);
  }

  async findOne(id: string, userId: number): Promise<InvestmentResponse> {
    const [row] = await this.investmentsRepository.findAll(userId, id);

    if (!row) throw new NotFoundException("La inversión no existe o no te pertenece");

    return toInvestmentResponse(row);
  }

  async findDetail(id: string, userId: number): Promise<InvestmentDetailResponse> {
    const investment = await this.findOne(id, userId);
    const returns = await this.investmentsRepository.returns(id);
    const operations =
      investment.kind === "mutual_fund" ? await this.investmentsRepository.operations(id) : [];

    return {
      investment,
      returns: returns.map((item) => ({ ...item, date: fromDbDate(item.date) })),
      operations: operations.map((item) => ({ ...item, date: fromDbDate(item.date) })),
    };
  }

  /**
   * A new investment, or a bank account converted into one (spec 3.7). A new
   * CDA moves its principal from the source account on the start day; a
   * conversion moves no money.
   */
  async create(
    userId: number,
    body: Partial<InvestmentRequest> | undefined,
  ): Promise<InvestmentResponse> {
    const data = body ?? {};
    const error = firstError(validateInvestment(data));

    if (error) throw new BadRequestException(error);

    const valid = data as InvestmentRequest;
    const converting = valid.convertAccountId !== undefined;

    if (converting) {
      const account = await this.accountsService.findOwned(valid.convertAccountId, userId);

      if (!account || account.kind !== "bank") {
        throw new BadRequestException("La cuenta no existe, no te pertenece o ya es una inversión");
      }
    }

    let terms: CdaTermsData | undefined;
    let principalTransfer:
      { sourceAccountId: string; amount: number; date: string; description: string } | undefined;

    if (valid.kind === "cda") {
      const cda = valid.cda ?? {};
      const termsError = firstError(validateCdaTerms(cda, { needsSource: !converting }));

      if (termsError) throw new BadRequestException(termsError);

      terms = await this.parseTerms(userId, cda as CdaTermsRequest);

      if (!converting) {
        const source = await this.accountsService.findOwned(valid.cda?.sourceAccountId, userId);

        if (!source || source.kind !== "bank") {
          throw new BadRequestException(
            "La cuenta de origen no existe, no te pertenece o no es una cuenta bancaria",
          );
        }

        principalTransfer = {
          sourceAccountId: source.id,
          amount: terms.principal,
          date: `${terms.startDate} 00:00:00`,
          description: `Capital CDA ${valid.name.trim()}`,
        };
      }
    }

    const id = await this.investmentsRepository.create({
      userId,
      name: valid.name.trim(),
      color: valid.color.toUpperCase(),
      kind: valid.kind,
      convertAccountId: valid.convertAccountId,
      terms,
      principalTransfer,
    });

    return this.findOne(id, userId);
  }

  /** Name, color and, for a CDA, its terms. Never moves money nor changes the kind. */
  async update(
    id: string,
    userId: number,
    body: Partial<UpdateInvestmentRequest> | undefined,
  ): Promise<InvestmentResponse> {
    const data = body ?? {};
    const current = await this.findOne(id, userId);
    const error = firstError(validateInvestment({ ...data, kind: current.kind }));

    if (error) throw new BadRequestException(error);

    const valid = data as UpdateInvestmentRequest;
    let terms: CdaTermsData | undefined;

    if (current.kind === "cda") {
      const termsError = firstError(validateCdaTerms(valid.cda ?? {}, { needsSource: false }));

      if (termsError) throw new BadRequestException(termsError);

      terms = await this.parseTerms(userId, valid.cda as CdaTermsRequest);
    }

    await this.investmentsRepository.update(id, userId, {
      name: valid.name.trim(),
      color: valid.color.toUpperCase(),
      terms,
    });

    return this.findOne(id, userId);
  }

  /** «Registrar cobro»: a credit in a bank account, type «Rendimientos de inversiones». */
  async createInterest(
    id: string,
    userId: number,
    body: Partial<CdaInterestRequest> | undefined,
  ): Promise<InvestmentResponse> {
    const data = body ?? {};
    const investment = await this.findOne(id, userId).catch(() => null);

    if (!investment || investment.kind !== "cda") {
      throw new NotFoundException("El CDA no existe o no te pertenece");
    }

    const payout = await this.accountsService.findOwned(data.payoutAccountId, userId);

    if (!payout || payout.kind !== "bank") throw new BadRequestException(PAYOUT_ACCOUNT_ERROR);

    const valid = this.parseMovementFields(data);

    await this.investmentsRepository.createInterest({
      cdaId: id,
      payoutAccountId: payout.id,
      ...valid,
    });

    return this.findOne(id, userId);
  }

  /** «Aportar» / «Retirar»: a transfer between a bank account and the fund. */
  async createFundOperation(
    id: string,
    userId: number,
    body: Partial<FundOperationRequest> | undefined,
  ): Promise<InvestmentResponse> {
    const fund = await this.findFund(id, userId);
    const data = body ?? {};
    const error = firstError(validateFundOperation(data));

    if (error) throw new BadRequestException(error);

    const valid = data as FundOperationRequest;
    const account = await this.accountsService.findOwned(valid.accountId, userId);

    if (!account || account.kind !== "bank") {
      throw new BadRequestException(
        "La cuenta no existe, no te pertenece o no es una cuenta bancaria",
      );
    }

    const result = await this.investmentsRepository.createFundOperation({
      fundId: fund.id,
      bankAccountId: account.id,
      direction: valid.direction,
      amount: valid.amount,
      unitValue: String(valid.unitValue),
      date: toDbDate(valid.date),
      description: valid.description.trim(),
    });

    if (result === "insufficient_units") {
      throw new ConflictException("El retiro supera las cuotapartes del fondo");
    }

    return this.findOne(id, userId);
  }

  /** «Actualizar valor»: brings the fund to units × unit value (spec 3.7, 6.20). */
  async registerValuation(
    id: string,
    userId: number,
    body: Partial<FundValuationRequest> | undefined,
  ): Promise<InvestmentResponse> {
    const fund = await this.findFund(id, userId);
    const data = body ?? {};

    if (!isValidUnitValue(data.unitValue)) {
      throw new BadRequestException("El valor cuota debe ser mayor a cero");
    }

    const date = this.parseDate(data.date);
    const result = await this.investmentsRepository.registerValuation({
      fundId: fund.id,
      unitValue: String(data.unitValue),
      date,
    });

    if (result === "missing_unit_values") {
      throw new ConflictException("Hay aportes o retiros sin valor cuota");
    }

    if (result === "before_last_operation") {
      throw new BadRequestException("La fecha no puede ser anterior al último aporte o retiro");
    }

    if (result === "unchanged") throw new ConflictException("El valor del fondo no cambió");

    return this.findOne(id, userId);
  }

  /** The unit value of one of the fund's contributions or withdrawals, missing or corrected. */
  async setUnitValue(
    id: string,
    movementId: string,
    userId: number,
    unitValue: unknown,
  ): Promise<InvestmentResponse> {
    const fund = await this.findFund(id, userId);

    if (!isValidUnitValue(unitValue)) {
      throw new BadRequestException("El valor cuota debe ser mayor a cero");
    }

    const updated = await this.investmentsRepository.setUnitValue(
      fund.id,
      movementId,
      String(unitValue),
    );

    if (!updated) throw new NotFoundException("La operación no existe en este fondo");

    return this.findOne(id, userId);
  }

  private async findFund(id: string, userId: number): Promise<InvestmentResponse> {
    const investment = await this.findOne(id, userId).catch(() => null);

    if (!investment || investment.kind !== "mutual_fund") {
      throw new NotFoundException("El fondo no existe o no te pertenece");
    }

    return investment;
  }

  private async parseTerms(userId: number, cda: CdaTermsRequest): Promise<CdaTermsData> {
    const payout = await this.accountsService.findOwned(cda.payoutAccountId, userId);

    if (!payout || payout.kind !== "bank") throw new BadRequestException(PAYOUT_ACCOUNT_ERROR);

    const institution = cda.institution.trim();

    return {
      institution: institution || null,
      principal: cda.principal,
      annualRate: String(cda.annualRate),
      startDate: cda.startDate,
      maturityDate: cda.maturityDate,
      interestFrequency: cda.interestFrequency,
      payoutAccountId: payout.id,
    };
  }

  private parseMovementFields(data: Partial<CdaInterestRequest>) {
    const amountIsValid =
      typeof data.amount === "number" && Number.isInteger(data.amount) && data.amount > 0;

    if (!amountIsValid) throw new BadRequestException("El monto debe ser mayor a cero");

    const description = typeof data.description === "string" ? data.description.trim() : "";

    if (!description || description.length > 255) {
      throw new BadRequestException("La descripción es requerida");
    }

    return { amount: data.amount as number, date: this.parseDate(data.date), description };
  }

  private parseDate(value: unknown): string {
    const isValid = typeof value === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value);

    if (!isValid) throw new BadRequestException("La fecha no es válida");

    return toDbDate(value);
  }
}
