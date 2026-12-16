import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from "@nestjs/common";
import type {
  BudgetHistoryResponse,
  BudgetRequest,
  BudgetsMonthResponse,
  BudgetStatusResponse,
  CurrentUserResponse,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { BudgetsService } from "./budgets.service";

@Controller("finances/budgets")
export class BudgetsController {
  constructor(private readonly budgetsService: BudgetsService) {}

  /** `?month=YYYY-MM`, the current month by default. */
  @Get()
  findForMonth(
    @CurrentUser() user: CurrentUserResponse,
    @Query("month") month: unknown,
  ): Promise<BudgetsMonthResponse> {
    return this.budgetsService.findForMonth(user.id, month);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<BudgetRequest> | undefined,
  ): Promise<BudgetStatusResponse> {
    return this.budgetsService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<BudgetRequest> | undefined,
  ): Promise<BudgetStatusResponse> {
    return this.budgetsService.update(id, user.id, body);
  }

  /** `?months=N`, 12 by default. */
  @Get(":id/history")
  history(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Query("months") months: unknown,
  ): Promise<BudgetHistoryResponse> {
    return this.budgetsService.history(id, user.id, months);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.budgetsService.remove(id, user.id);
  }
}
