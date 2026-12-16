import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { MovementTypesModule } from "../movement-types/movement-types.module";
import { DebtsController } from "./debts.controller";
import { DebtsRepository } from "./debts.repository";
import { DebtsService } from "./debts.service";

@Module({
  imports: [AccountsModule, MovementTypesModule],
  controllers: [DebtsController],
  providers: [DebtsService, DebtsRepository],
  exports: [DebtsService],
})
export class DebtsModule {}
