import { Controller, Get, Query } from "@nestjs/common";
import type {
  CurrentUserResponse,
  DailyExpensesResponse,
  ExpensesByTypeResponse,
  LargestExpensesResponse,
  MonthlyFlowResponse,
  ReportQuery,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { ReportsService } from "./reports.service";

type RawQuery = { [K in keyof ReportQuery]?: unknown };

/** Aggregations of the dashboard; `?account=&from=&to=` like the movements list. */
@Controller("finances/reports")
export class ReportsController {
  constructor(private readonly reportsService: ReportsService) {}

  @Get("expenses-by-type")
  expensesByType(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: RawQuery,
  ): Promise<ExpensesByTypeResponse> {
    return this.reportsService.expensesByType(user.id, query);
  }

  @Get("monthly-flow")
  monthlyFlow(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: RawQuery,
  ): Promise<MonthlyFlowResponse> {
    return this.reportsService.monthlyFlow(user.id, query);
  }

  @Get("daily-expenses")
  dailyExpenses(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: RawQuery,
  ): Promise<DailyExpensesResponse> {
    return this.reportsService.dailyExpenses(user.id, query);
  }

  @Get("largest-expenses")
  largestExpenses(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: RawQuery,
  ): Promise<LargestExpensesResponse> {
    return this.reportsService.largestExpenses(user.id, query);
  }
}
