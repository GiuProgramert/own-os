import type { BudgetStatusResponse } from "@repo/shared";

/** What a budget dialog edits: the budget's type, current cap and status. */
export interface EditableBudget {
  id: string;
  movementTypeId: string;
  movementTypeName: string;
  amount: number;
  isActive: boolean;
}

export function toEditableBudget(budget: BudgetStatusResponse): EditableBudget {
  return {
    id: budget.id,
    movementTypeId: budget.movementType.id,
    movementTypeName: budget.movementType.name,
    amount: budget.currentAmount,
    isActive: budget.isActive,
  };
}
