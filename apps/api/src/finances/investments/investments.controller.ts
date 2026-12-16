import { Body, Controller, Get, Param, ParseUUIDPipe, Post, Put } from "@nestjs/common";
import type {
  CdaInterestRequest,
  CurrentUserResponse,
  FundOperationRequest,
  FundValuationRequest,
  InvestmentDetailResponse,
  InvestmentRequest,
  InvestmentResponse,
  UpdateInvestmentRequest,
} from "@repo/shared";
import { CurrentUser } from "../../auth/current-user.decorator";
import { InvestmentsService } from "./investments.service";

/** Investments are accounts: they are deleted with `DELETE /api/finances/accounts/:id`. */
@Controller("finances/investments")
export class InvestmentsController {
  constructor(private readonly investmentsService: InvestmentsService) {}

  @Get()
  findAll(@CurrentUser() user: CurrentUserResponse): Promise<InvestmentResponse[]> {
    return this.investmentsService.findAll(user.id);
  }

  @Get(":id")
  findDetail(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
  ): Promise<InvestmentDetailResponse> {
    return this.investmentsService.findDetail(id, user.id);
  }

  @Post()
  create(
    @CurrentUser() user: CurrentUserResponse,
    @Body() body: Partial<InvestmentRequest> | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.create(user.id, body);
  }

  @Put(":id")
  update(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<UpdateInvestmentRequest> | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.update(id, user.id, body);
  }

  @Post(":id/interest")
  createInterest(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<CdaInterestRequest> | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.createInterest(id, user.id, body);
  }

  @Post(":id/operations")
  createFundOperation(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<FundOperationRequest> | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.createFundOperation(id, user.id, body);
  }

  /** Body `{ "unitValue": number }`. */
  @Put(":id/operations/:movementId/unit-value")
  setUnitValue(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Param("movementId", ParseUUIDPipe) movementId: string,
    @Body() body: { unitValue?: unknown } | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.setUnitValue(id, movementId, user.id, body?.unitValue);
  }

  @Post(":id/valuations")
  registerValuation(
    @CurrentUser() user: CurrentUserResponse,
    @Param("id", ParseUUIDPipe) id: string,
    @Body() body: Partial<FundValuationRequest> | undefined,
  ): Promise<InvestmentResponse> {
    return this.investmentsService.registerValuation(id, user.id, body);
  }
}
