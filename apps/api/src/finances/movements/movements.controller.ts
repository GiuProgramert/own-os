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
  AnalysisPromptResponse,
  CurrentUserResponse,
  MoveMovementRequest,
  MovementsWeekResponse,
  MovementRequest,
  MovementResponse,
  MovementsListResponse,
  MovementsQuery,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { MovementsService } from "./movements.service";

@Controller("finances/movements")
export class MovementsController {
  constructor(private readonly movementsService: MovementsService) {}

  @Get()
  list(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: { [K in keyof MovementsQuery]?: unknown },
  ): Promise<MovementsListResponse> {
    return this.movementsService.list(user.id, query);
  }

  /** `?week=YYYY-MM-DD` (any day of it; the current week by default), plus `account` and `type`. */
  @Get("week")
  week(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: { [K in keyof MovementsQuery | "week"]?: unknown },
  ): Promise<MovementsWeekResponse> {
    return this.movementsService.week(user.id, query);
  }

  /** `?account=&type=&from=&to=`: the «Analizar con IA» text. */
  @Get("analysis-prompt")
  analysisPrompt(
    @CurrentUser() user: CurrentUserResponse,
    @Query() query: { [K in keyof MovementsQuery]?: unknown },
  ): Promise<AnalysisPromptResponse> {
    return this.movementsService.analysisPrompt(user.id, query);
  }

  @Get(":id")
  findOne(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<MovementResponse> {
    return this.movementsService.findOne(id, user.id);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<MovementRequest> | undefined,
  ): Promise<MovementResponse> {
    return this.movementsService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<MovementRequest> | undefined,
  ): Promise<MovementResponse> {
    return this.movementsService.update(id, user.id, body);
  }

  /** Changes only the date; a transfer leg moves its whole transfer. */
  @Put(":id/date")
  moveDate(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<MoveMovementRequest> | undefined,
  ): Promise<MovementResponse> {
    return this.movementsService.moveDate(id, user.id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.movementsService.remove(id, user.id);
  }
}
