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
  AccountDeletionSummaryResponse,
  AccountRequest,
  AccountResponse,
  CurrentUserResponse,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { AccountsService } from "./accounts.service";

@Controller("finances/accounts")
export class AccountsController {
  constructor(private readonly accountsService: AccountsService) {}

  @Get()
  findAll(@CurrentUser() user: CurrentUserResponse): Promise<AccountResponse[]> {
    return this.accountsService.findAll(user.id);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<AccountRequest> | undefined,
  ): Promise<AccountResponse> {
    return this.accountsService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<AccountRequest> | undefined,
  ): Promise<AccountResponse> {
    return this.accountsService.update(id, user.id, body);
  }

  @Get(":id/deletion-summary")
  deletionSummary(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<AccountDeletionSummaryResponse> {
    return this.accountsService.deletionSummary(id, user.id);
  }

  @Delete(":id")
  @HttpCode(204)
  remove(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.accountsService.remove(id, user.id);
  }
}
