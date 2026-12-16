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

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.movementsService.remove(id, user.id);
  }
}
