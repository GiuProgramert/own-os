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
