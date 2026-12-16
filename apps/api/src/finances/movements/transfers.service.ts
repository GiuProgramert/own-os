import { randomUUID } from "node:crypto";
import { BadRequestException, Injectable, NotFoundException } from "@nestjs/common";
import {
  SYSTEM_MOVEMENT_TYPE_IDS,
  validateTransfer,
  type TransferRequest,
  type TransferResponse,
} from "@repo/shared";
import { AccountsService } from "../accounts/accounts.service";
import { firstError } from "../validation";
import { fromDbDate, toDbDate } from "./movement-dates";
import { TransfersRepository, type TransferData, type TransferLeg } from "./transfers.repository";

@Injectable()
export class TransfersService {
  constructor(
    private readonly transfersRepository: TransfersRepository,
    private readonly accountsService: AccountsService,
  ) {}

  async findOne(id: string, userId: number): Promise<TransferResponse> {
    const { debit, credit } = await this.findLegs(id, userId);

    return {
      id,
      date: fromDbDate(debit.date),
      description: debit.description,
      amount: debit.amount,
      fromAccount: label(debit),
      toAccount: label(credit),
    };
  }

  async create(
    userId: number,
    body: Partial<TransferRequest> | undefined,
  ): Promise<TransferResponse> {
    const data = await this.parseBody(userId, body);
    const id = randomUUID();
    await this.transfersRepository.create(id, SYSTEM_MOVEMENT_TYPE_IDS.transfer, data);

    return this.findOne(id, userId);
  }

  async update(
    id: string,
    userId: number,
    body: Partial<TransferRequest> | undefined,
  ): Promise<TransferResponse> {
    const data = await this.parseBody(userId, body);
    await this.findLegs(id, userId);
    await this.transfersRepository.update(id, data);

    return this.findOne(id, userId);
  }

  async remove(id: string, userId: number): Promise<void> {
    await this.findLegs(id, userId);
    await this.transfersRepository.delete(id);
  }

  /** Both legs, or "not found" if either is missing or isn't the user's (spec 5.9). */
  private async findLegs(id: string, userId: number) {
    const legs = await this.transfersRepository.findLegs(id, userId);
    const debit = legs.find((leg) => leg.type === "debit");
    const credit = legs.find((leg) => leg.type === "credit");
    if (legs.length !== 2 || !debit || !credit) {
      throw new NotFoundException("Transferencia no encontrada");
    }

    return { debit, credit };
  }

  private async parseBody(
    userId: number,
    body: Partial<TransferRequest> | undefined,
  ): Promise<TransferData> {
    const data = body ?? {};
    const error = firstError(validateTransfer(data));
    if (error) throw new BadRequestException(error);

    const valid = data as TransferRequest;

    const [from, to] = await Promise.all([
      this.accountsService.findOwned(valid.fromAccountId, userId),
      this.accountsService.findOwned(valid.toAccountId, userId),
    ]);
    if (!from || !to) throw new BadRequestException("Cuenta de origen o destino inválida");

    return {
      fromAccountId: from.id,
      toAccountId: to.id,
      amount: valid.amount,
      date: toDbDate(valid.date),
      description: valid.description.trim(),
    };
  }
}

function label(leg: TransferLeg) {
  return { id: leg.accountId, name: leg.accountName, color: leg.accountColor };
}
