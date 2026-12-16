import { Module } from "@nestjs/common";
import { MovementTypesModule } from "../movement-types/movement-types.module";
import { BudgetsController } from "./budgets.controller";
import { BudgetsRepository } from "./budgets.repository";
import { BudgetsService } from "./budgets.service";

@Module({
  imports: [MovementTypesModule],
  controllers: [BudgetsController],
  providers: [BudgetsService, BudgetsRepository],
  exports: [BudgetsService],
})
export class BudgetsModule {}
