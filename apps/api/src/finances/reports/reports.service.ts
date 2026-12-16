import { BadRequestException, Injectable } from "@nestjs/common";
import {
  addDays,
  DAILY_EXPENSES_MAX_DAYS,
  endOfMonth,
  isValidLocalDate,
  paraguayToday,
  startOfMonth,
  type DailyExpensesResponse,
  type ExpensesByTypeResponse,
  type LargestExpensesResponse,
  type MonthlyFlowResponse,
  type ReportQuery,
} from "@repo/shared";
import { AccountsService } from "../accounts/accounts.service";
import { MovementsService } from "../movements/movements.service";
import { ReportsRepository, type ReportFilter } from "./reports.repository";

/** Raw query string values: anything can arrive. */
type RawQuery = { [K in keyof ReportQuery]?: unknown };

@Injectable()
export class ReportsService {
  constructor(
    private readonly reportsRepository: ReportsRepository,
    private readonly accountsService: AccountsService,
    private readonly movementsService: MovementsService,
  ) {}

  async expensesByType(userId: number, query: RawQuery): Promise<ExpensesByTypeResponse> {
    const filter = await this.parseQuery(userId, query);
    const [items, excludedTypes] = await Promise.all([
      this.reportsRepository.expensesByType(filter),
      this.reportsRepository.excludedTypeNames(),
    ]);

    return { account: filter.accountId ?? "all", items, excludedTypes };
  }

  async monthlyFlow(userId: number, query: RawQuery): Promise<MonthlyFlowResponse> {
    const filter = await this.parseQuery(userId, query);
    const months = await this.reportsRepository.monthlyFlow(filter);

    return { account: filter.accountId ?? "all", months };
  }

  /** One row per type with its days, so the response stays small (spec 3.4); at most 92 days. */
  async dailyExpenses(userId: number, query: RawQuery): Promise<DailyExpensesResponse> {
    if (!isValidLocalDate(query.from) || !isValidLocalDate(query.to)) {
      throw new BadRequestException("«Desde» y «Hasta» son requeridos");
    }

    const filter = await this.parseQuery(userId, query);
    const days = daysBetween(filter.from, filter.toExclusive);

    if (days > DAILY_EXPENSES_MAX_DAYS) {
      throw new BadRequestException(`El rango máximo es de ${DAILY_EXPENSES_MAX_DAYS} días`);
    }

    const [rows, excludedTypes] = await Promise.all([
      this.reportsRepository.dailyExpenses(filter),
      this.reportsRepository.excludedTypeNames(),
    ]);
    const byType = new Map<string, DailyExpensesResponse["items"][number]>();

    for (const row of rows) {
      const item = byType.get(row.movementType.id) ?? {
        movementType: row.movementType,
        total: 0,
        days: [],
      };

      item.total += row.amount;
      item.days.push({ day: row.day, amount: row.amount });
      byType.set(row.movementType.id, item);
    }

    const items = [...byType.values()].sort((a, b) => b.total - a.total);

    return { account: filter.accountId ?? "all", items, excludedTypes };
  }

  async largestExpenses(userId: number, query: RawQuery): Promise<LargestExpensesResponse> {
    const { from, to } = parsePeriod(query);

    return this.movementsService.largestExpenses(userId, { account: query.account, from, to });
  }

  private async parseQuery(userId: number, query: RawQuery): Promise<ReportFilter> {
    const accountId = await this.accountsService.resolveFilter(userId, query.account);
    const { from, to } = parsePeriod(query);

    return { userId, accountId, from, toExclusive: addDays(to, 1) };
  }
}

/** The period, both days included; if either end is missing, Paraguay's current month (spec 5.2). */
function parsePeriod(query: RawQuery): { from: string; to: string } {
  const hasFrom = query.from !== undefined && query.from !== "";
  const hasTo = query.to !== undefined && query.to !== "";

  if (!hasFrom || !hasTo) {
    const today = paraguayToday();

    return { from: startOfMonth(today), to: endOfMonth(today) };
  }

  if (!isValidLocalDate(query.from) || !isValidLocalDate(query.to)) {
    throw new BadRequestException("Las fechas no son válidas");
  }

  if (query.from > query.to) {
    throw new BadRequestException("La fecha inicial es posterior a la final");
  }

  return { from: query.from, to: query.to };
}

function daysBetween(from: string, toExclusive: string): number {
  const toTime = (day: string) =>
    Date.UTC(Number(day.slice(0, 4)), Number(day.slice(5, 7)) - 1, Number(day.slice(8, 10)));

  return Math.round((toTime(toExclusive) - toTime(from)) / (24 * 60 * 60 * 1000));
}
