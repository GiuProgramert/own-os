// Finances app: API types, constants and validation shared by api and web
// (docs/financial-app-specification.md). User-facing messages are in Spanish,
// like the rest of the Finances interface.

/** Movement types the code depends on (spec 2.8). They can't be edited or deleted. */
export const SYSTEM_MOVEMENT_TYPE_IDS = {
  /** Every transfer leg uses it. Not offered in type selectors. */
  transfer: "e7f1b48a-be01-48a5-9982-5a4d4025493c",
  /** CDA interest and fund value adjustments. Offered in type selectors. */
  investmentReturns: "b3c1d2e4-5f60-4a71-8b92-c3d4e5f60718",
} as const;

export function isSystemMovementType(id: string): boolean {
  return (
    id === SYSTEM_MOVEMENT_TYPE_IDS.transfer || id === SYSTEM_MOVEMENT_TYPE_IDS.investmentReturns
  );
}

/** Movements per page of the list. */
export const MOVEMENTS_PAGE_SIZE = 25;
/** Largest amount the app accepts: 9.999.999.999.999 guaraníes. */
export const MAX_AMOUNT = 9_999_999_999_999;

// ----- Accounts -----

/** `bank`: bank account or wallet; `cda` and `mutual_fund` are investments. */
export type AccountKind = "bank" | "cda" | "mutual_fund";

/** An account, as returned by `GET /api/finances/accounts` (all kinds, by name). */
export interface AccountResponse {
  id: string;
  name: string;
  /** `#RRGGBB`. */
  color: string;
  isPrimary: boolean;
  kind: AccountKind;
  /** Whole guaraníes; maintained from the movements. */
  currentBalance: number;
  createdAt: string;
  updatedAt: string;
}

/** Body of `POST /api/finances/accounts` and `PUT /api/finances/accounts/:id`. */
export interface AccountRequest {
  name: string;
  color: string;
  isPrimary: boolean;
}

/** `GET /api/finances/accounts/:id/deletion-summary`: what deleting the account takes with it. */
export interface AccountDeletionSummaryResponse {
  movementCount: number;
  /** Transfers with other accounts: their other leg is deleted too. */
  transferCount: number;
}

// ----- Movement types -----

export interface MovementTypeResponse {
  id: string;
  name: string;
  description: string | null;
  color: string;
  excludeFromExpenseCharts: boolean;
  /** One of `SYSTEM_MOVEMENT_TYPE_IDS`: can't be edited or deleted. */
  isSystem: boolean;
  createdAt: string;
  updatedAt: string;
}

/** `GET /api/finances/movement-types`: the whole catalogue, by name. */
export interface MovementTypesResponse {
  /** Whether the logged-in user is the app owner, who manages the catalogue. */
  canManage: boolean;
  types: MovementTypeResponse[];
}

/** Body of `POST /api/finances/movement-types` and `PUT /api/finances/movement-types/:id`. */
export interface MovementTypeRequest {
  name: string;
  description: string;
  color: string;
  excludeFromExpenseCharts: boolean;
}

/** `GET /api/finances/movement-types/:id/usage`: what uses a type, before deleting it. */
export interface MovementTypeUsageResponse {
  /** Movements of every user: any of them blocks the deletion. */
  movementCount: number;
  /** Debts of every user: any of them blocks the deletion. */
  debtCount: number;
  /** The logged-in user's budget of this type, deleted along with it. */
  budget: { amount: number } | null;
}

// ----- Movements -----

/** `credit`: money enters the account; `debit`: money leaves it. */
export type MovementNature = "credit" | "debit";

/** An account or a movement type as shown next to a movement. */
export interface MovementLabel {
  id: string;
  name: string;
  color: string;
}

export interface MovementResponse {
  id: string;
  /** Paraguay local time without a zone, `YYYY-MM-DDTHH:mm`. `T00:00` means "no time". */
  date: string;
  description: string;
  /** Whole guaraníes, always positive: the sign comes from `type`. */
  amount: number;
  type: MovementNature;
  account: MovementLabel;
  movementType: MovementLabel;
  /** Set on transfer legs: edit and delete them as a transfer. */
  transferId: string | null;
  /** The debt this movement is a payment of. */
  debt: { id: string; name: string } | null;
  createdAt: string;
}

/** Body of `POST /api/finances/movements` and `PUT /api/finances/movements/:id`. */
export interface MovementRequest {
  /** `YYYY-MM-DDTHH:mm`, Paraguay local time. */
  date: string;
  description: string;
  amount: number;
  type: MovementNature;
  accountId: string;
  movementTypeId: string;
}

/**
 * Query of `GET /api/finances/movements`. `account`: an account id, `all`, or
 * absent for the primary account. `from`/`to`: `YYYY-MM-DD`, both included.
 */
export interface MovementsQuery {
  account?: string;
  type?: string;
  from?: string;
  to?: string;
  page?: number;
}

export interface MovementsTotals {
  /** Σ credits. Transfers count only when filtering by one account. */
  income: number;
  /** Σ debits. Transfers count only when filtering by one account. */
  expense: number;
  /** Movements matching the filters (the list's total). */
  count: number;
  /** Transfers into the filtered account; zero without an account filter. */
  transfersIn: { count: number; amount: number };
  /** Transfers out of the filtered account; zero without an account filter. */
  transfersOut: { count: number; amount: number };
}

export interface MovementsListResponse {
  /** The account filter actually applied: an id, or `all`. */
  account: string;
  items: MovementResponse[];
  page: number;
  pageCount: number;
  totals: MovementsTotals;
}

/** Most movements the calendar week and the AI prompt include (spec 5.6, 5.7). */
export const MOVEMENTS_BATCH_LIMIT = 1000;

/** `GET /api/finances/movements/week`: a week of movements, oldest first. */
export interface MovementsWeekResponse {
  account: string;
  /** Monday of the week, `YYYY-MM-DD`. */
  week: string;
  items: MovementResponse[];
  /** More than 1000 movements: only the first 1000 are included. */
  truncated: boolean;
  totals: MovementsTotals;
}

/** Body of `PUT /api/finances/movements/:id/date`: moves a movement (and its transfer). */
export interface MoveMovementRequest {
  /** `YYYY-MM-DDTHH:mm`. */
  date: string;
}

/** `GET /api/finances/movements/analysis-prompt` (spec 5.7). */
export interface AnalysisPromptResponse {
  /** The period the text covers, both days included. */
  from: string;
  to: string;
  /** Movements in the period; 0 means there is nothing to analyze. */
  count: number;
  truncated: boolean;
  text: string;
}

// ----- Transfers -----

/** Body of `POST /api/finances/transfers` and `PUT /api/finances/transfers/:id`. */
export interface TransferRequest {
  date: string;
  description: string;
  amount: number;
  fromAccountId: string;
  toAccountId: string;
}

export interface TransferResponse {
  id: string;
  date: string;
  description: string;
  amount: number;
  fromAccount: MovementLabel;
  toAccount: MovementLabel;
}

// ----- Budgets -----

/** A budget's status in one month (`GET /api/finances/budgets?month=YYYY-MM`). */
export interface BudgetStatusResponse {
  id: string;
  movementType: MovementLabel;
  /** The month's cap: the one recorded for that month, or else the current one. */
  amount: number;
  /** The current cap, for new months. */
  currentAmount: number;
  /** Σ debits of the type in the month, from all the user's accounts, without transfers. */
  spent: number;
  isActive: boolean;
  /** Recorded months (`YYYY-MM`), oldest and newest, and how many; `null` if none. */
  recordedMonths: { count: number; first: string; last: string } | null;
}

export interface BudgetsMonthResponse {
  /** `YYYY-MM`. */
  month: string;
  /** Active budgets first, then paused ones; by type name. */
  budgets: BudgetStatusResponse[];
}

/** Body of `POST /api/finances/budgets` (born active) and `PUT /api/finances/budgets/:id`. */
export interface BudgetRequest {
  movementTypeId: string;
  /** Monthly cap, whole guaraníes. */
  amount: number;
  /** Only when editing. */
  isActive?: boolean;
}

/** `GET /api/finances/budgets/:id/history`: the recorded months, newest first. */
export interface BudgetHistoryResponse {
  budget: {
    id: string;
    movementType: MovementLabel;
    amount: number;
    isActive: boolean;
    /** `YYYY-MM` of the budget's first month. */
    firstMonth: string;
  };
  months: { month: string; amount: number; spent: number }[];
}

// ----- Debts -----

/** `service`: no end (electricity, rent); `installments`: a fixed number of payments. */
export type DebtKind = "service" | "installments";
/** `fixed`: every payment is the amount; `variable`: the amount is an estimate (shown with ≈). */
export type DebtAmountMode = "fixed" | "variable";

/** A debt with its computed status (spec 3.6). */
export interface DebtResponse {
  id: string;
  name: string;
  kind: DebtKind;
  amountMode: DebtAmountMode;
  /** Installment or period amount. */
  amount: number;
  movementType: MovementLabel;
  /** `YYYY-MM-DD`: payment k is due k months after it. */
  firstDueDate: string;
  /** Installments only. */
  totalInstallments: number | null;
  /** Installments paid before using the app. */
  initialPaidInstallments: number;
  /** The manual «finalizada» mark. */
  markedFinished: boolean;
  /** Payments recorded in the app; each one covers one installment or period. */
  paymentCount: number;
  /** Σ of those payments. */
  paid: number;
  /** Installments only: previously paid + payments. */
  paidInstallments: number | null;
  /** Installments only: what's left, remaining installments × amount. */
  toPay: number | null;
  /** The manual mark, or every installment paid. */
  isFinished: boolean;
  /** `YYYY-MM-DD`, or `null` once finished. */
  nextDueDate: string | null;
  /** Installments only: due date of the last installment. */
  lastDueDate: string | null;
}

/** A payment of a debt: a debit movement linked to it. */
export interface DebtPaymentResponse {
  id: string;
  date: string;
  description: string;
  amount: number;
  account: MovementLabel;
}

/** `GET /api/finances/debts/:id`. */
export interface DebtDetailResponse {
  debt: DebtResponse;
  /** Newest first. */
  payments: DebtPaymentResponse[];
}

/** «Pagada», «Pendiente» or «Vencida» in a month. */
export type DebtMonthStatus = "paid" | "pending" | "overdue";

/** A debt in the month view (spec 3.6, `get_debts_month_status`). */
export interface DebtMonthItem {
  debt: DebtResponse;
  /** The month's due date, `YYYY-MM-DD`, or `null` if none falls in the month. */
  dueDate: string | null;
  /** Installments only: number of the month's installment. */
  installmentNumber: number | null;
  /** Whether payments already cover the month's due date. */
  covered: boolean;
  /** Uncovered due dates of earlier months; only counted in the current month. */
  overdue: number;
  paidInMonthCount: number;
  paidInMonth: number;
  /** Still to pay in the month: the month's installment if uncovered, plus the overdue ones. */
  pending: number;
  status: DebtMonthStatus;
}

/** `GET /api/finances/debts/month?month=YYYY-MM`. */
export interface DebtsMonthResponse {
  month: string;
  /** Those needing attention first, then by the month's due date, then by name. */
  items: DebtMonthItem[];
  totals: { paid: number; pending: number; total: number };
}

/** Body of `POST /api/finances/debts` and `PUT /api/finances/debts/:id`. */
export interface DebtRequest {
  name: string;
  /** Can't change after creation. */
  kind: DebtKind;
  amountMode: DebtAmountMode;
  amount: number;
  movementTypeId: string;
  /** `YYYY-MM-DD`: the next installment or bill to pay. */
  nextDueDate: string;
  /** Installments only. */
  totalInstallments?: number;
  /** Installments only: how many are still to pay, counting the next one. */
  pendingInstallments?: number;
}

/** Body of `POST /api/finances/debts/:id/payments`. */
export interface DebtPaymentRequest {
  accountId: string;
  amount: number;
  /** `YYYY-MM-DDTHH:mm`. */
  date: string;
  description: string;
}

// ----- Investments -----

export type InvestmentKind = "cda" | "mutual_fund";
export type InterestFrequency = "monthly" | "quarterly" | "semiannual" | "annual" | "at_maturity";

/** Months per interest period; `at_maturity` pays once. */
export const FREQUENCY_MONTHS: Record<Exclude<InterestFrequency, "at_maturity">, number> = {
  monthly: 1,
  quarterly: 3,
  semiannual: 6,
  annual: 12,
};

export interface CdaStatus {
  institution: string | null;
  principal: number;
  /** Nominal annual rate, as a percentage (`10.5`). */
  annualRate: number;
  /** `YYYY-MM-DD`. */
  startDate: string;
  maturityDate: string;
  interestFrequency: InterestFrequency;
  /** Bank account that collects the interest and, at maturity, the principal. */
  payoutAccount: MovementLabel | null;
  /** Interest collections recorded. */
  collectionCount: number;
  /** Collections the CDA pays over its term. */
  totalCollections: number;
  /** `YYYY-MM-DD` of the next collection, or `null` when there are no more. */
  nextCollection: string | null;
  /** Interest of one period: principal × rate × months / 12, rounded. */
  estimatedInterest: number;
}

export interface FundStatus {
  /** Σ ±amount / unit value of the contributions and withdrawals that have one. */
  units: number;
  /** Σ ±amount of those operations. */
  netInvested: number;
  /** Contributions and withdrawals without a unit value: they block the valuation. */
  missingUnitValues: number;
  contributionCount: number;
  withdrawalCount: number;
  /** The latest recorded unit value (operations and adjustments) and its date (`YYYY-MM-DD`). */
  lastUnitValue: number | null;
  lastUnitValueDate: string | null;
}

/** An investment: an account of kind `cda` or `mutual_fund` (spec 3.7). */
export interface InvestmentResponse {
  id: string;
  name: string;
  color: string;
  kind: InvestmentKind;
  /** «Valor actual»: the account's balance. */
  currentValue: number;
  /** Σ ±amount of its returns: interest collected or value adjustments. */
  accumulatedReturn: number;
  cda: CdaStatus | null;
  fund: FundStatus | null;
}

/** A return: CDA interest (in the payout account) or a fund value adjustment (in the fund). */
export interface InvestmentReturnResponse {
  id: string;
  date: string;
  description: string;
  /** Signed: positive for credits. */
  amount: number;
  account: MovementLabel;
  unitValue: number | null;
}

/** A fund contribution (`in`) or withdrawal (`out`): its leg in the fund. */
export interface FundOperationResponse {
  id: string;
  date: string;
  description: string;
  amount: number;
  direction: "in" | "out";
  unitValue: number | null;
  /** Signed units bought or sold, when the unit value is known. */
  units: number | null;
}

/** `GET /api/finances/investments/:id`. */
export interface InvestmentDetailResponse {
  investment: InvestmentResponse;
  /** Newest first. */
  returns: InvestmentReturnResponse[];
  /** Funds only; newest first. */
  operations: FundOperationResponse[];
}

export interface CdaTermsRequest {
  institution: string;
  principal: number;
  annualRate: number;
  startDate: string;
  maturityDate: string;
  interestFrequency: InterestFrequency;
  payoutAccountId: string;
}

/** Body of `POST /api/finances/investments`: a new investment, or a bank account converted. */
export interface InvestmentRequest {
  name: string;
  color: string;
  kind: InvestmentKind;
  /** Converts this bank account instead of creating one: its movements and balance stay. */
  convertAccountId?: string;
  cda?: CdaTermsRequest & {
    /** New CDAs only: the bank account the principal comes from. */
    sourceAccountId?: string;
  };
}

/** Body of `PUT /api/finances/investments/:id`: moves no money. */
export interface UpdateInvestmentRequest {
  name: string;
  color: string;
  cda?: CdaTermsRequest;
}

/** Body of `POST /api/finances/investments/:id/interest`. */
export interface CdaInterestRequest {
  payoutAccountId: string;
  amount: number;
  date: string;
  description: string;
}

/** Body of `POST /api/finances/investments/:id/operations`. */
export interface FundOperationRequest {
  /** The bank account money comes from (`in`) or goes to (`out`). */
  accountId: string;
  direction: "in" | "out";
  amount: number;
  unitValue: number;
  date: string;
  description: string;
}

/** Body of `POST /api/finances/investments/:id/valuations`. */
export interface FundValuationRequest {
  unitValue: number;
  date: string;
}

// ----- Reports (dashboard) -----

/**
 * Query of the report endpoints (`/api/finances/reports/...`): the account
 * filter has the movements list's three states, and the period both ends
 * included (`YYYY-MM-DD`).
 */
export interface ReportQuery {
  account?: string;
  from?: string;
  to?: string;
}

/** `GET /api/finances/reports/expenses-by-type`: debits per type, largest first. */
export interface ExpensesByTypeResponse {
  /** The account filter applied: an id, or `all`. */
  account: string;
  items: { movementType: MovementLabel; total: number }[];
  /** Types left out because they're excluded from the expense charts. */
  excludedTypes: string[];
}

/** `GET /api/finances/reports/monthly-flow`: income and expense of each month with movements. */
export interface MonthlyFlowResponse {
  account: string;
  /** `month` is `YYYY-MM`; months without movements are missing. */
  months: { month: string; income: number; expense: number }[];
}

/** Longest range of the daily expenses chart. */
export const DAILY_EXPENSES_MAX_DAYS = 92;

/** `GET /api/finances/reports/daily-expenses`: one row per type, largest total first. */
export interface DailyExpensesResponse {
  account: string;
  items: {
    movementType: MovementLabel;
    total: number;
    /** Only the days with spending, `YYYY-MM-DD`. */
    days: { day: string; amount: number }[];
  }[];
  excludedTypes: string[];
}

/** `GET /api/finances/reports/largest-expenses`: the 5 largest debits, without transfers. */
export interface LargestExpensesResponse {
  account: string;
  items: MovementResponse[];
}

// ----- Validation -----

/** Spanish message of each invalid field; empty when everything is valid. */
export type FieldErrors<T> = Partial<Record<keyof T, string>>;

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Every finance id is a UUID. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

const COLOR_PATTERN = /^#[0-9A-Fa-f]{6}$/;

export function isValidColor(value: unknown): value is string {
  return typeof value === "string" && COLOR_PATTERN.test(value);
}

/** A positive whole amount the app can store. */
export function isValidAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value > 0 && value <= MAX_AMOUNT;
}

function textError(value: unknown, max: number, required: string, tooLong: string) {
  if (typeof value !== "string" || !value.trim()) return required;
  if (value.trim().length > max) return tooLong;

  return undefined;
}

function withoutEmpty<T>(errors: FieldErrors<T>): FieldErrors<T> {
  return Object.fromEntries(Object.entries(errors).filter(([, v]) => v)) as FieldErrors<T>;
}

export function validateAccount(body: Partial<AccountRequest>): FieldErrors<AccountRequest> {
  return withoutEmpty<AccountRequest>({
    name: textError(body.name, 100, "El nombre es requerido", "El nombre es muy largo"),
    color: isValidColor(body.color) ? undefined : "El color debe tener el formato #RRGGBB",
    isPrimary: typeof body.isPrimary === "boolean" ? undefined : "Valor inválido",
  });
}

export function validateMovementType(
  body: Partial<MovementTypeRequest>,
): FieldErrors<MovementTypeRequest> {
  return withoutEmpty<MovementTypeRequest>({
    name: textError(body.name, 100, "El nombre es requerido", "El nombre es muy largo"),
    description: textError(
      body.description,
      255,
      "La descripción es requerida",
      "La descripción es muy larga",
    ),
    color: isValidColor(body.color) ? undefined : "El color debe tener el formato #RRGGBB",
    excludeFromExpenseCharts:
      typeof body.excludeFromExpenseCharts === "boolean" ? undefined : "Valor inválido",
  });
}

const LOCAL_DATE_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;
const LOCAL_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/** `YYYY-MM-DD` that exists in the calendar. */
export function isValidLocalDate(value: unknown): value is string {
  if (typeof value !== "string") return false;

  const match = LOCAL_DATE.exec(value);

  if (!match) return false;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const dayOfMonth = Number(match[3]);
  // Date.UTC rolls 30/02 over to 02/03: the day exists only if nothing rolled over.
  const date = new Date(Date.UTC(year, month - 1, dayOfMonth));
  const sameYear = date.getUTCFullYear() === year;
  const sameMonth = date.getUTCMonth() === month - 1;
  const sameDay = date.getUTCDate() === dayOfMonth;

  return sameYear && sameMonth && sameDay;
}

/** `YYYY-MM-DDTHH:mm` with a real date and time. */
export function isValidLocalDateTime(value: unknown): value is string {
  if (typeof value !== "string") return false;

  const match = LOCAL_DATE_TIME.exec(value);
  if (!match) return false;

  const hours = Number(match[4]);
  const minutes = Number(match[5]);

  return isValidLocalDate(value.slice(0, 10)) && hours < 24 && minutes < 60;
}

function dateError(value: unknown) {
  if (!value) return "La fecha es requerida";

  return isValidLocalDateTime(value) ? undefined : "La fecha no es válida";
}

const AMOUNT_ERROR = "El monto debe ser un número entero positivo";

export function validateMovement(body: Partial<MovementRequest>): FieldErrors<MovementRequest> {
  return withoutEmpty<MovementRequest>({
    date: dateError(body.date),
    description: textError(
      body.description,
      255,
      "La descripción es requerida",
      "La descripción es muy larga",
    ),
    amount: isValidAmount(body.amount) ? undefined : AMOUNT_ERROR,
    type: body.type === "credit" || body.type === "debit" ? undefined : "Naturaleza inválida",
    accountId: typeof body.accountId === "string" && body.accountId ? undefined : "Cuenta inválida",
    movementTypeId:
      typeof body.movementTypeId === "string" && body.movementTypeId
        ? undefined
        : "Tipo de movimiento inválido",
  });
}

export function validateBudget(body: Partial<BudgetRequest>): FieldErrors<BudgetRequest> {
  const typeIsValid = typeof body.movementTypeId === "string" && !!body.movementTypeId;
  const activeIsValid = body.isActive === undefined || typeof body.isActive === "boolean";

  return withoutEmpty<BudgetRequest>({
    movementTypeId: typeIsValid ? undefined : "Tipo de movimiento inválido",
    amount: isValidAmount(body.amount) ? undefined : "El tope debe ser un número entero positivo",
    isActive: activeIsValid ? undefined : "Valor inválido",
  });
}

export function validateDebt(
  body: Partial<DebtRequest>,
  { editing = false } = {},
): FieldErrors<DebtRequest> {
  const isInstallments = body.kind === "installments";
  const total = body.totalInstallments;
  const pending = body.pendingInstallments;
  const totalIsValid = typeof total === "number" && Number.isInteger(total) && total >= 1;
  // When editing, 0 pending is valid if payments already cover the rest (checked by the API).
  const minPending = editing ? 0 : 1;
  const pendingInRange =
    typeof pending === "number" &&
    Number.isInteger(pending) &&
    pending >= minPending &&
    (!totalIsValid || pending <= total);

  return withoutEmpty<DebtRequest>({
    name: textError(body.name, 100, "El nombre es requerido", "El nombre es muy largo"),
    kind: body.kind === "service" || isInstallments ? undefined : "Tipo de deuda inválido",
    amountMode:
      body.amountMode === "fixed" || body.amountMode === "variable"
        ? undefined
        : "Modalidad inválida",
    amount: isValidAmount(body.amount) ? undefined : AMOUNT_ERROR,
    movementTypeId:
      typeof body.movementTypeId === "string" && body.movementTypeId
        ? undefined
        : "Tipo de movimiento inválido",
    nextDueDate: !body.nextDueDate
      ? "El vencimiento es requerido"
      : isValidLocalDate(body.nextDueDate)
        ? undefined
        : "La fecha no es válida",
    totalInstallments:
      !isInstallments || totalIsValid ? undefined : "El total de cuotas es requerido",
    pendingInstallments: !isInstallments
      ? undefined
      : pending === undefined
        ? "Las cuotas pendientes son requeridas"
        : pendingInRange
          ? undefined
          : "Las cuotas pendientes deben estar entre 1 y el total",
  });
}

export function validateDebtPayment(
  body: Partial<DebtPaymentRequest>,
): FieldErrors<DebtPaymentRequest> {
  return withoutEmpty<DebtPaymentRequest>({
    accountId: typeof body.accountId === "string" && body.accountId ? undefined : "Cuenta inválida",
    amount: isValidAmount(body.amount) ? undefined : AMOUNT_ERROR,
    date: dateError(body.date),
    description: textError(
      body.description,
      255,
      "La descripción es requerida",
      "La descripción es muy larga",
    ),
  });
}

/** A positive unit value with up to 6 decimals. */
export function isValidUnitValue(value: unknown): value is number {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return false;

  const scaled = value * 1_000_000;

  return Math.abs(scaled - Math.round(scaled)) < 1e-6 && value < 1e14;
}

const FREQUENCIES = ["monthly", "quarterly", "semiannual", "annual", "at_maturity"];

export function validateCdaTerms(
  body: Partial<CdaTermsRequest> & { sourceAccountId?: string },
  { needsSource }: { needsSource: boolean },
): FieldErrors<CdaTermsRequest & { sourceAccountId: string }> {
  const rate = body.annualRate;
  const rateIsValid = typeof rate === "number" && Number.isFinite(rate) && rate > 0 && rate <= 100;
  const institution = body.institution ?? "";
  const datesAreValid = isValidLocalDate(body.startDate) && isValidLocalDate(body.maturityDate);
  const maturityAfterStart =
    datesAreValid && (body.maturityDate as string) > (body.startDate as string);
  const sourceIsSet = typeof body.sourceAccountId === "string" && !!body.sourceAccountId;

  return withoutEmpty<CdaTermsRequest & { sourceAccountId: string }>({
    institution:
      typeof institution === "string" && institution.trim().length <= 100
        ? undefined
        : "La entidad es muy larga",
    principal: isValidAmount(body.principal) ? undefined : "El capital debe ser mayor a cero",
    annualRate: rateIsValid ? undefined : "La tasa debe estar entre 0 y 100",
    startDate: !body.startDate
      ? "La fecha es requerida"
      : isValidLocalDate(body.startDate)
        ? undefined
        : "La fecha no es válida",
    maturityDate: !body.maturityDate
      ? "La fecha es requerida"
      : !isValidLocalDate(body.maturityDate)
        ? "La fecha no es válida"
        : datesAreValid && !maturityAfterStart
          ? "El vencimiento debe ser posterior al inicio"
          : undefined,
    interestFrequency: FREQUENCIES.includes(body.interestFrequency ?? "")
      ? undefined
      : "Frecuencia de pago inválida",
    payoutAccountId:
      typeof body.payoutAccountId === "string" && body.payoutAccountId
        ? undefined
        : "Elegí la cuenta de cobro",
    sourceAccountId:
      !needsSource || sourceIsSet ? undefined : "Elegí de qué cuenta sale el capital",
  });
}

export function validateInvestment(
  body: Partial<InvestmentRequest>,
): FieldErrors<Pick<InvestmentRequest, "name" | "color" | "kind">> {
  return withoutEmpty<Pick<InvestmentRequest, "name" | "color" | "kind">>({
    name: textError(body.name, 100, "El nombre es requerido", "El nombre es muy largo"),
    color: isValidColor(body.color) ? undefined : "El color debe tener el formato #RRGGBB",
    kind:
      body.kind === "cda" || body.kind === "mutual_fund"
        ? undefined
        : "El tipo de inversión debe ser CDA o fondo mutuo",
  });
}

export function validateFundOperation(
  body: Partial<FundOperationRequest>,
): FieldErrors<FundOperationRequest> {
  return withoutEmpty<FundOperationRequest>({
    accountId:
      typeof body.accountId === "string" && body.accountId ? undefined : "Elegí una cuenta",
    direction:
      body.direction === "in" || body.direction === "out"
        ? undefined
        : "La dirección debe ser aporte o retiro",
    amount: isValidAmount(body.amount) ? undefined : "El monto debe ser mayor a cero",
    unitValue:
      body.unitValue === undefined
        ? "El valor cuota es requerido"
        : isValidUnitValue(body.unitValue)
          ? undefined
          : "El valor cuota debe ser mayor a cero",
    date: dateError(body.date),
    description: textError(
      body.description,
      255,
      "La descripción es requerida",
      "La descripción es muy larga",
    ),
  });
}

export function validateTransfer(body: Partial<TransferRequest>): FieldErrors<TransferRequest> {
  const fromOk = typeof body.fromAccountId === "string" && !!body.fromAccountId;
  const toOk = typeof body.toAccountId === "string" && !!body.toAccountId;

  return withoutEmpty<TransferRequest>({
    date: dateError(body.date),
    description: textError(
      body.description,
      255,
      "La descripción es requerida",
      "La descripción es muy larga",
    ),
    amount: isValidAmount(body.amount) ? undefined : AMOUNT_ERROR,
    fromAccountId: fromOk ? undefined : "Cuenta de origen inválida",
    toAccountId: !toOk
      ? "Cuenta de destino inválida"
      : body.toAccountId === body.fromAccountId
        ? "La cuenta de destino debe ser distinta a la de origen"
        : undefined,
  });
}
