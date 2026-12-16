import { Module } from "@nestjs/common";
import { AccountsModule } from "./accounts/accounts.module";
import { BudgetsModule } from "./budgets/budgets.module";
import { DebtsModule } from "./debts/debts.module";
import { InvestmentsModule } from "./investments/investments.module";
import { MovementTypesModule } from "./movement-types/movement-types.module";
import { MovementsModule } from "./movements/movements.module";
import { ReportsModule } from "./reports/reports.module";

/** The Finances app (docs/financial-app-specification.md): every route is under /api/finances. */
@Module({
  imports: [
    AccountsModule,
    BudgetsModule,
    DebtsModule,
    InvestmentsModule,
    MovementTypesModule,
    MovementsModule,
    ReportsModule,
  ],
})
export class FinancesModule {}
