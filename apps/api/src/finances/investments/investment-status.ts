// Status of an investment (spec 3.7), computed when reading. Pure functions.
import {
  estimatedInterest,
  nextCollection,
  totalCollections,
  type CdaSchedule,
  type CdaStatus,
  type FundStatus,
  type InterestFrequency,
  type InvestmentKind,
  type InvestmentResponse,
} from "@repo/shared";
import type { InvestmentRow } from "./investments.repository";

export function toInvestmentResponse(row: InvestmentRow): InvestmentResponse {
  const isCda = row.kind === "cda";
  const hasTerms =
    row.principal !== null &&
    row.annualRate !== null &&
    row.startDate !== null &&
    row.maturityDate !== null &&
    row.interestFrequency !== null;
  let cda: CdaStatus | null = null;

  if (isCda && hasTerms) {
    const terms: CdaSchedule = {
      principal: row.principal as number,
      annualRate: row.annualRate as number,
      startDate: row.startDate as string,
      maturityDate: row.maturityDate as string,
      interestFrequency: row.interestFrequency as InterestFrequency,
    };
    const payoutAccount =
      row.payoutAccountId && row.payoutAccountName && row.payoutAccountColor
        ? { id: row.payoutAccountId, name: row.payoutAccountName, color: row.payoutAccountColor }
        : null;

    cda = {
      ...terms,
      institution: row.institution,
      payoutAccount,
      collectionCount: row.returnCount,
      totalCollections: totalCollections(terms),
      nextCollection: nextCollection(terms, row.returnCount),
      estimatedInterest: estimatedInterest(terms),
    };
  }

  const fund: FundStatus | null =
    row.kind === "mutual_fund"
      ? {
          units: row.units,
          netInvested: row.netInvested,
          missingUnitValues: row.missingUnitValues,
          contributionCount: row.contributionCount,
          withdrawalCount: row.withdrawalCount,
          lastUnitValue: row.lastUnitValue,
          lastUnitValueDate: row.lastUnitValueDate,
        }
      : null;

  return {
    id: row.id,
    name: row.name,
    color: row.color,
    kind: row.kind as InvestmentKind,
    currentValue: row.currentValue,
    accumulatedReturn: row.accumulatedReturn,
    cda,
    fund,
  };
}
