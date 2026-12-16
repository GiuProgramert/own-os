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
  CurrentUserResponse,
  DebtDetailResponse,
  DebtPaymentRequest,
  DebtPaymentResponse,
  DebtRequest,
  DebtResponse,
  DebtsMonthResponse,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { DebtsService } from "./debts.service";

@Controller("finances/debts")
export class DebtsController {
  constructor(private readonly debtsService: DebtsService) {}

  @Get()
  findAll(@CurrentUser() user: CurrentUserResponse): Promise<DebtResponse[]> {
    return this.debtsService.findAll(user.id);
  }

  /** `?month=YYYY-MM`, the current month by default. Declared before `:id`. */
  @Get("month")
  findMonth(
    @CurrentUser() user: CurrentUserResponse,
    @Query("month") month: unknown,
  ): Promise<DebtsMonthResponse> {
    return this.debtsService.findMonth(user.id, month);
  }

  @Get(":id")
  findDetail(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<DebtDetailResponse> {
    return this.debtsService.findDetail(id, user.id);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<DebtRequest> | undefined,
  ): Promise<DebtResponse> {
    return this.debtsService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<DebtRequest> | undefined,
  ): Promise<DebtResponse> {
    return this.debtsService.update(id, user.id, body);
  }

  /** Body `{ "isFinished": boolean }`. */
  @Put(":id/finished")
  setFinished(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: { isFinished?: unknown } | undefined,
  ): Promise<DebtResponse> {
    return this.debtsService.setFinished(id, user.id, body?.isFinished);
  }

  @Post(":id/payments")
  createPayment(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<DebtPaymentRequest> | undefined,
  ): Promise<DebtPaymentResponse> {
    return this.debtsService.createPayment(id, user.id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.debtsService.remove(id, user.id);
  }
}
