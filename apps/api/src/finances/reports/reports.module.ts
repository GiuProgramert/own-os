import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { MovementsModule } from "../movements/movements.module";
import { ReportsController } from "./reports.controller";
import { ReportsRepository } from "./reports.repository";
import { ReportsService } from "./reports.service";

@Module({
  imports: [AccountsModule, MovementsModule],
  controllers: [ReportsController],
  providers: [ReportsService, ReportsRepository],
})
export class ReportsModule {}
