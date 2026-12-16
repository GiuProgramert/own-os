import { Module } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module";
import { MovementTypesModule } from "./movement-types/movement-types.module";
import { MovementsModule } from "./movements/movements.module";

/** The Finances app (docs/financial-app-specification.md): every route is under /api/finances. */
@Module({
  imports: [AccountsModule, MovementTypesModule, MovementsModule],
})
export class FinancesModule {}
