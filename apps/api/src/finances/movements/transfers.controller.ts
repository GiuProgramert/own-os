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
import type { CurrentUserResponse, TransferRequest, TransferResponse } from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { TransfersService } from "./transfers.service";

/** A transfer's id is the `transferId` its two movements share. */
@Controller("finances/transfers")
export class TransfersController {
  constructor(private readonly transfersService: TransfersService) {}

  @Get(":id")
  findOne(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<TransferResponse> {
    return this.transfersService.findOne(id, user.id);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<TransferRequest> | undefined,
  ): Promise<TransferResponse> {
    return this.transfersService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<TransferRequest> | undefined,
  ): Promise<TransferResponse> {
    return this.transfersService.update(id, user.id, body);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.transfersService.remove(id, user.id);
  }
}
