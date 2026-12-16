import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import {
  isUuid,
  validateAccount,
  type AccountDeletionSummaryResponse,
  type AccountKind,
  type AccountRequest,
  type AccountResponse,
} from "@repo/shared";
import type { Account } from "../../db/schema";
import { firstError } from "../validation";
import { AccountsRepository } from "./accounts.repository";

@Injectable()
export class AccountsService {
  constructor(private readonly accountsRepository: AccountsRepository) {}

  async findAll(userId: number): Promise<AccountResponse[]> {
    const accounts = await this.accountsRepository.findAllByUser(userId);

    return accounts.map(toResponse);
  }

  /** The user's account, or `undefined`: for other features that receive an account id. */
  async findOwned(id: unknown, userId: number): Promise<AccountResponse | undefined> {
    if (!isUuid(id)) return undefined;

    const account = await this.accountsRepository.findByIdForUser(id, userId);

    return account && toResponse(account);
  }

  /** The account preselected in filters and forms: the first primary one by name (spec 6.12). */
  async findPrimary(userId: number): Promise<AccountResponse | undefined> {
    const accounts = await this.findAll(userId);

    return accounts.find((account) => account.isPrimary && account.kind === "bank");
  }

  /**
   * The account filter of movements and reports (spec 6.11): absent means the
   * primary account (or all if there is none), `all` means every account, or
   * one of the user's accounts. Returns the account's id, or `undefined` for all.
   */
  async resolveFilter(userId: number, raw: unknown): Promise<string | undefined> {
    if (raw === undefined || raw === "") return (await this.findPrimary(userId))?.id;
    if (raw === "all") return undefined;

    const owned = await this.findOwned(raw, userId);

    if (!owned) throw new BadRequestException("Cuenta inválida");

    return owned.id;
  }

  async create(
    userId: number,
    body: Partial<AccountRequest> | undefined,
  ): Promise<AccountResponse> {
    const data = parseBody(body);
    const account = await this.accountsRepository.create({ ...data, userId, kind: "bank" });

    return toResponse(account);
  }

  async update(
    id: string,
    userId: number,
    body: Partial<AccountRequest> | undefined,
  ): Promise<AccountResponse> {
    const data = parseBody(body);
    const existing = await this.findOwnedOrThrow(id, userId);
    if (existing.kind !== "bank") {
      throw new ConflictException("Las inversiones se editan desde Inversiones");
    }
    const account = await this.accountsRepository.update(id, userId, data);
    if (!account) throw notFound();

    return toResponse(account);
  }

  async deletionSummary(id: string, userId: number): Promise<AccountDeletionSummaryResponse> {
    await this.findOwnedOrThrow(id, userId);

    return this.accountsRepository.countMovements(id);
  }

  async remove(id: string, userId: number): Promise<void> {
    if (!(await this.accountsRepository.delete(id, userId))) throw notFound();
  }

  private async findOwnedOrThrow(id: string, userId: number): Promise<AccountResponse> {
    const account = await this.findOwned(id, userId);
    if (!account) throw notFound();

    return account;
  }
}

function notFound() {
  return new NotFoundException("La cuenta no existe o no te pertenece");
}

function parseBody(body: Partial<AccountRequest> | undefined): AccountRequest {
  const data = body ?? {};
  const error = firstError(validateAccount(data));
  if (error) throw new BadRequestException(error);

  const { name, color, isPrimary } = data as AccountRequest;

  return { name: name.trim(), color: color.toUpperCase(), isPrimary };
}

function toResponse(account: Account): AccountResponse {
  return {
    id: account.id,
    name: account.name,
    color: account.color,
    isPrimary: account.isPrimary,
    kind: account.kind as AccountKind,
    currentBalance: account.currentBalance,
    createdAt: account.createdAt.toISOString(),
    updatedAt: account.updatedAt.toISOString(),
  };
}
