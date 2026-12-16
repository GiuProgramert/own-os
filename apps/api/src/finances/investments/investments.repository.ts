import { randomUUID } from "node:crypto";
import { Injectable } from "@nestjs/common";
import { InjectDrizzle } from "@nestjs/drizzle";
import { SYSTEM_MOVEMENT_TYPE_IDS } from "@repo/shared";
import { and, eq, sql } from "drizzle-orm";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";
import { accounts, cdaTerms, movements, type NewCdaTerms } from "../../db/schema";
import { rowsOf } from "../../db/rows";

/** An investment account with its terms and aggregates, as read from the database. */
export interface InvestmentRow {
  id: string;
  name: string;
  color: string;
  kind: string;
  currentValue: number;
  accumulatedReturn: number;
  returnCount: number;
  institution: string | null;
  principal: number | null;
  annualRate: number | null;
  startDate: string | null;
  maturityDate: string | null;
  interestFrequency: string | null;
  payoutAccountId: string | null;
  payoutAccountName: string | null;
  payoutAccountColor: string | null;
  units: number;
  netInvested: number;
  missingUnitValues: number;
  contributionCount: number;
  withdrawalCount: number;
  lastUnitValue: number | null;
  lastUnitValueDate: string | null;
}

export type CdaTermsData = Omit<NewCdaTerms, "accountId" | "userId" | "createdAt" | "updatedAt">;

/** Movements and accounts of a new investment, written together. */
export interface NewInvestmentData {
  userId: number;
  name: string;
  color: string;
  kind: string;
  /** Converts this bank account instead of creating one. */
  convertAccountId?: string;
  terms?: CdaTermsData;
  /** New CDAs: the principal's transfer from this account, on the start day at 00:00. */
  principalTransfer?: {
    sourceAccountId: string;
    amount: number;
    date: string;
    description: string;
  };
}

/** A fund operation: a transfer between a bank account and the fund. */
export interface FundOperationData {
  fundId: string;
  bankAccountId: string;
  direction: "in" | "out";
  amount: number;
  unitValue: string;
  date: string;
  description: string;
}

const RETURNS_TYPE = SYSTEM_MOVEMENT_TYPE_IDS.investmentReturns;
const TRANSFER_TYPE = SYSTEM_MOVEMENT_TYPE_IDS.transfer;

/** +amount for credits, −amount for debits. */
const SIGNED = sql`case when m.type = 'credit' then m.amount else -m.amount end`;

@Injectable()
export class InvestmentsRepository {
  constructor(@InjectDrizzle() private readonly db: NodePgDatabase) {}

  /** The user's investments (or one), by name, with everything the status needs (spec 3.7). */
  async findAll(userId: number, id?: string): Promise<InvestmentRow[]> {
    const result = await this.db.execute(sql`
      select
        a.id, a.name, a.color, a.kind,
        a.current_balance as "currentValue",
        (select coalesce(sum(${SIGNED}), 0) from movements m where m.investment_account_id = a.id) as "accumulatedReturn",
        (select count(*) from movements m where m.investment_account_id = a.id) as "returnCount",
        t.institution, t.principal, t.annual_rate as "annualRate",
        to_char(t.start_date, 'YYYY-MM-DD') as "startDate",
        to_char(t.maturity_date, 'YYYY-MM-DD') as "maturityDate",
        t.interest_frequency as "interestFrequency",
        p.id as "payoutAccountId", p.name as "payoutAccountName", p.color as "payoutAccountColor",
        (select coalesce(sum(${SIGNED} / m.fund_unit_value), 0) from movements m
          where m.account_id = a.id and m.investment_account_id is null and m.fund_unit_value is not null) as units,
        (select coalesce(sum(${SIGNED}), 0) from movements m
          where m.account_id = a.id and m.investment_account_id is null and m.fund_unit_value is not null) as "netInvested",
        (select count(*) from movements m
          where m.account_id = a.id and m.investment_account_id is null and m.fund_unit_value is null) as "missingUnitValues",
        (select count(*) from movements m
          where m.account_id = a.id and m.investment_account_id is null and m.type = 'credit') as "contributionCount",
        (select count(*) from movements m
          where m.account_id = a.id and m.investment_account_id is null and m.type = 'debit') as "withdrawalCount",
        last.fund_unit_value as "lastUnitValue",
        to_char(last.date, 'YYYY-MM-DD') as "lastUnitValueDate"
      from accounts a
      left join cda_terms t on t.account_id = a.id
      left join accounts p on p.id = t.payout_account_id
      left join lateral (
        select m.fund_unit_value, m.date from movements m
        where m.account_id = a.id and m.fund_unit_value is not null
        order by m.date desc, m.created_at desc
        limit 1
      ) last on true
      where a.user_id = ${userId} and a.kind <> 'bank' ${id ? sql`and a.id = ${id}` : sql``}
      order by lower(a.name), a.id
    `);

    return rowsOf(result).map(toInvestmentRow);
  }

  /** Returns of an investment, newest first: they live in the payout account (CDA) or the fund. */
  async returns(investmentId: string) {
    const result = await this.db.execute(sql`
      select m.id, m.date::text as date, m.description, ${SIGNED} as amount, m.fund_unit_value as "unitValue",
        a.id as "accountId", a.name as "accountName", a.color as "accountColor"
      from movements m join accounts a on a.id = m.account_id
      where m.investment_account_id = ${investmentId}
      order by m.date desc, m.created_at desc
    `);

    return rowsOf(result).map((row) => ({
      id: String(row.id),
      date: String(row.date),
      description: String(row.description),
      amount: Number(row.amount),
      unitValue: row.unitValue === null ? null : Number(row.unitValue),
      account: {
        id: String(row.accountId),
        name: String(row.accountName),
        color: String(row.accountColor),
      },
    }));
  }

  /** A fund's contributions and withdrawals (its movements that aren't adjustments), newest first. */
  async operations(fundId: string) {
    const result = await this.db.execute(sql`
      select m.id, m.date::text as date, m.description, m.amount, m.type,
        m.fund_unit_value as "unitValue",
        case when m.fund_unit_value is null then null else ${SIGNED} / m.fund_unit_value end as units
      from movements m
      where m.account_id = ${fundId} and m.investment_account_id is null
      order by m.date desc, m.created_at desc
    `);

    return rowsOf(result).map((row) => ({
      id: String(row.id),
      date: String(row.date),
      description: String(row.description),
      amount: Number(row.amount),
      direction: row.type === "credit" ? ("in" as const) : ("out" as const),
      unitValue: row.unitValue === null ? null : Number(row.unitValue),
      units: row.units === null ? null : Number(row.units),
    }));
  }

  /** Creates the investment (or converts the account) with its terms and principal transfer. */
  create(data: NewInvestmentData): Promise<string> {
    return this.db.transaction(async (tx) => {
      let accountId: string;

      if (data.convertAccountId) {
        accountId = data.convertAccountId;
        // A converted account keeps its movements and balance; investments are never primary.
        await tx
          .update(accounts)
          .set({ name: data.name, color: data.color, kind: data.kind, isPrimary: false })
          .where(and(eq(accounts.id, accountId), eq(accounts.userId, data.userId)));
      } else {
        const [account] = await tx
          .insert(accounts)
          .values({ userId: data.userId, name: data.name, color: data.color, kind: data.kind })
          .returning({ id: accounts.id });

        accountId = account.id;
      }

      if (data.terms) {
        await tx.insert(cdaTerms).values({ ...data.terms, accountId, userId: data.userId });
      }

      if (data.principalTransfer) {
        const { sourceAccountId, ...shared } = data.principalTransfer;
        const transferId = randomUUID();

        await tx.insert(movements).values([
          {
            ...shared,
            transferId,
            movementTypeId: TRANSFER_TYPE,
            type: "debit",
            accountId: sourceAccountId,
          },
          { ...shared, transferId, movementTypeId: TRANSFER_TYPE, type: "credit", accountId },
        ]);
      }

      return accountId;
    });
  }

  /** Name, color and CDA terms: moves no money. */
  async update(
    id: string,
    userId: number,
    data: { name: string; color: string; terms?: CdaTermsData },
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      await tx
        .update(accounts)
        .set({ name: data.name, color: data.color })
        .where(and(eq(accounts.id, id), eq(accounts.userId, userId)));

      if (data.terms) {
        await tx
          .update(cdaTerms)
          .set(data.terms)
          .where(and(eq(cdaTerms.accountId, id), eq(cdaTerms.userId, userId)));
      }
    });
  }

  /** CDA interest: a credit in the payout account, linked to the CDA. */
  async createInterest(data: {
    cdaId: string;
    payoutAccountId: string;
    amount: number;
    date: string;
    description: string;
  }): Promise<void> {
    await this.db.insert(movements).values({
      accountId: data.payoutAccountId,
      movementTypeId: RETURNS_TYPE,
      investmentAccountId: data.cdaId,
      type: "credit",
      amount: data.amount,
      date: data.date,
      description: data.description,
    });
  }

  /**
   * A contribution (bank → fund) or withdrawal (fund → bank) as a transfer,
   * with the unit value on the fund's leg. A withdrawal first checks, in the
   * same transaction, that the fund has the units: `'insufficient_units'`.
   */
  createFundOperation(data: FundOperationData): Promise<"ok" | "insufficient_units"> {
    return this.db.transaction(async (tx) => {
      // Locks the fund, so two withdrawals can't both pass the check.
      await tx.execute(sql`select id from accounts where id = ${data.fundId} for update`);

      if (data.direction === "out") {
        const result = await tx.execute(sql`
          select coalesce(sum(${SIGNED} / m.fund_unit_value), 0) >= ${data.amount}::numeric / ${data.unitValue}::numeric as enough
          from movements m
          where m.account_id = ${data.fundId} and m.investment_account_id is null and m.fund_unit_value is not null
        `);

        if (!rowsOf(result)[0]?.enough) return "insufficient_units";
      }

      const transferId = randomUUID();
      const shared = {
        transferId,
        movementTypeId: TRANSFER_TYPE,
        amount: data.amount,
        date: data.date,
        description: data.description,
      };
      const fundLeg = {
        ...shared,
        accountId: data.fundId,
        type: data.direction === "in" ? "credit" : "debit",
        fundUnitValue: data.unitValue,
      };
      const bankLeg = {
        ...shared,
        accountId: data.bankAccountId,
        type: data.direction === "in" ? "debit" : "credit",
      };

      await tx.insert(movements).values([bankLeg, fundLeg]);

      return "ok";
    });
  }

  /**
   * Brings the fund's balance to units × unit value, rounded (spec 3.7): an
   * adjustment for the difference with the balance, linked to the fund itself.
   */
  registerValuation(data: {
    fundId: string;
    unitValue: string;
    date: string;
  }): Promise<"ok" | "missing_unit_values" | "before_last_operation" | "unchanged"> {
    return this.db.transaction(async (tx) => {
      const result = await tx.execute(sql`
        select
          a.current_balance as balance,
          (select count(*) from movements m
            where m.account_id = a.id and m.investment_account_id is null and m.fund_unit_value is null) as missing,
          (select max(m.date)::text from movements m
            where m.account_id = a.id and m.investment_account_id is null) as "lastOperation",
          round((select coalesce(sum(${SIGNED} / m.fund_unit_value), 0) from movements m
            where m.account_id = a.id and m.investment_account_id is null and m.fund_unit_value is not null)
            * ${data.unitValue}::numeric) as target
        from accounts a where a.id = ${data.fundId}
        for update of a
      `);
      const row = rowsOf(result)[0];
      const lastOperation = stringOrNull(row.lastOperation);

      if (Number(row.missing) > 0) return "missing_unit_values";
      if (lastOperation !== null && data.date < lastOperation) return "before_last_operation";

      const difference = Number(row.target) - Number(row.balance);

      if (difference === 0) return "unchanged";

      await tx.insert(movements).values({
        accountId: data.fundId,
        movementTypeId: RETURNS_TYPE,
        investmentAccountId: data.fundId,
        type: difference > 0 ? "credit" : "debit",
        amount: Math.abs(difference),
        date: data.date,
        description: "Actualización de valor cuota",
        fundUnitValue: data.unitValue,
      });

      return "ok";
    });
  }

  /** Sets the unit value of a fund operation; `false` if it isn't one of the fund's operations. */
  async setUnitValue(fundId: string, movementId: string, unitValue: string): Promise<boolean> {
    const updated = await this.db.execute(sql`
      update movements set fund_unit_value = ${unitValue}, updated_at = now()
      where id = ${movementId} and account_id = ${fundId} and investment_account_id is null
      returning id
    `);

    return rowsOf(updated).length > 0;
  }
}

function numberOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : Number(value);
}

function stringOrNull(value: unknown): string | null {
  return typeof value === "string" ? value : null;
}

function toInvestmentRow(row: Record<string, unknown>): InvestmentRow {
  return {
    id: String(row.id),
    name: String(row.name),
    color: String(row.color),
    kind: String(row.kind),
    currentValue: Number(row.currentValue),
    accumulatedReturn: Number(row.accumulatedReturn),
    returnCount: Number(row.returnCount),
    institution: stringOrNull(row.institution),
    principal: numberOrNull(row.principal),
    annualRate: numberOrNull(row.annualRate),
    startDate: stringOrNull(row.startDate),
    maturityDate: stringOrNull(row.maturityDate),
    interestFrequency: stringOrNull(row.interestFrequency),
    payoutAccountId: stringOrNull(row.payoutAccountId),
    payoutAccountName: stringOrNull(row.payoutAccountName),
    payoutAccountColor: stringOrNull(row.payoutAccountColor),
    units: Number(row.units),
    netInvested: Number(row.netInvested),
    missingUnitValues: Number(row.missingUnitValues),
    contributionCount: Number(row.contributionCount),
    withdrawalCount: Number(row.withdrawalCount),
    lastUnitValue: numberOrNull(row.lastUnitValue),
    lastUnitValueDate: stringOrNull(row.lastUnitValueDate),
  };
}
