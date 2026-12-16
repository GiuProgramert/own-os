import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { InvestmentsController } from "./investments.controller";
import { InvestmentsRepository } from "./investments.repository";
import { InvestmentsService } from "./investments.service";

@Module({
  imports: [AccountsModule],
  controllers: [InvestmentsController],
  providers: [InvestmentsService, InvestmentsRepository],
  exports: [InvestmentsService],
})
export class InvestmentsModule {}
