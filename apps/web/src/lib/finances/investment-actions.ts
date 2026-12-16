import type { InvestmentResponse } from "@repo/shared";
import { canCollect, canRecordMaturity } from "./investments";

/** What an investment's action opens. */
export type InvestmentActionKind =
  "interest" | "maturity" | "contribute" | "withdraw" | "valuation" | "edit" | "delete";

/** The actions that apply to an investment, in the order of the spec's table (5.12). */
export function availableActions(
  investment: InvestmentResponse,
  today: string,
): InvestmentActionKind[] {
  const actions: InvestmentActionKind[] = [];

  if (investment.kind === "cda") {
    if (canCollect(investment, today)) actions.push("interest");
    if (canRecordMaturity(investment, today)) actions.push("maturity");
  } else {
    actions.push("contribute", "withdraw", "valuation");
  }

  actions.push("edit", "delete");

  return actions;
}
