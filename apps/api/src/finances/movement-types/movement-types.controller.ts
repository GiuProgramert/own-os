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
} from "@nestjs/common";
import type {
  CurrentUserResponse,
  MovementTypeRequest,
  MovementTypeResponse,
  MovementTypesResponse,
  MovementTypeUsageResponse,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { MovementTypesService } from "./movement-types.service";

@Controller("finances/movement-types")
export class MovementTypesController {
  constructor(private readonly movementTypesService: MovementTypesService) {}

  @Get()
  findAll(@CurrentUser() user: CurrentUserResponse): Promise<MovementTypesResponse> {
    return this.movementTypesService.findAll(user);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<MovementTypeRequest> | undefined,
  ): Promise<MovementTypeResponse> {
    return this.movementTypesService.create(user, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<MovementTypeRequest> | undefined,
  ): Promise<MovementTypeResponse> {
    return this.movementTypesService.update(id, user, body);
  }

  @Get(":id/usage")
  usage(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<MovementTypeUsageResponse> {
    return this.movementTypesService.usage(id, user);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.movementTypesService.remove(id, user);
  }
}
