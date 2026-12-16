import { Module } from "@nestjs/common";
import { AccountsModule } from "../accounts/accounts.module";
import { DebtsModule } from "../debts/debts.module";
import { MovementTypesModule } from "../movement-types/movement-types.module";
import { MovementsController } from "./movements.controller";
import { MovementsRepository } from "./movements.repository";
import { MovementsService } from "./movements.service";
import { TransfersController } from "./transfers.controller";
import { TransfersRepository } from "./transfers.repository";
import { TransfersService } from "./transfers.service";

@Module({
  imports: [AccountsModule, DebtsModule, MovementTypesModule],
  controllers: [MovementsController, TransfersController],
  providers: [MovementsService, MovementsRepository, TransfersService, TransfersRepository],
  exports: [MovementsService],
})
export class MovementsModule {}
