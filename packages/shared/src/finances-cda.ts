// The interest schedule of a CDA (spec 3.7), used by the API for the status
// and by the web for the form's preview. Pure functions.
import { addMonthsToDay, fullMonthsBetween } from "./finances-dates.js";
import { FREQUENCY_MONTHS, type InterestFrequency } from "./finances.js";

/** What the collection schedule depends on. */
export interface CdaSchedule {
  principal: number;
  annualRate: number;
  startDate: string;
  maturityDate: string;
  interestFrequency: InterestFrequency;
}

/** Months of one interest period; at maturity, the whole term (at least 1). */
export function periodMonths(terms: CdaSchedule): number {
  if (terms.interestFrequency === "at_maturity") {
    return Math.max(fullMonthsBetween(terms.startDate, terms.maturityDate), 1);
  }

  return FREQUENCY_MONTHS[terms.interestFrequency];
}

/**
 * The next collection after `collected` collections: start + (n + 1) × period,
 * always from the start date (spec 6.7); none after maturity. At maturity:
 * the maturity date until it's collected.
 */
export function nextCollection(terms: CdaSchedule, collected: number): string | null {
  if (terms.interestFrequency === "at_maturity") {
    return collected === 0 ? terms.maturityDate : null;
  }

  const next = addMonthsToDay(terms.startDate, (collected + 1) * periodMonths(terms));

  return next > terms.maturityDate ? null : next;
}

export function totalCollections(terms: CdaSchedule): number {
  if (terms.interestFrequency === "at_maturity") return 1;

  return Math.floor(fullMonthsBetween(terms.startDate, terms.maturityDate) / periodMonths(terms));
}

/** Interest of one period: principal × rate / 100 × months / 12, rounded. */
export function estimatedInterest(terms: CdaSchedule): number {
  return Math.round((terms.principal * terms.annualRate * periodMonths(terms)) / 100 / 12);
}
