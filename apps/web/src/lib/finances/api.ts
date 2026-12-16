// Calls to /api/finances. Errors are `ApiError`s whose message is the
// server's, in Spanish, ready to show.
import type {
  AccountDeletionSummaryResponse,
  BudgetHistoryResponse,
  BudgetRequest,
  BudgetsMonthResponse,
  BudgetStatusResponse,
  DebtDetailResponse,
  DebtPaymentRequest,
  DebtPaymentResponse,
  DebtRequest,
  DebtResponse,
  DebtsMonthResponse,
  AccountRequest,
  AccountResponse,
  MovementRequest,
  MovementResponse,
  MovementsListResponse,
  MovementsQuery,
  MovementTypeRequest,
  MovementTypeResponse,
  MovementTypesResponse,
  MovementTypeUsageResponse,
  TransferRequest,
  TransferResponse,
} from "@repo/shared";
import { ApiError, apiGet, apiSend } from "../api";

export const financesApi = {
  accounts: () => apiGet<AccountResponse[]>("/finances/accounts"),
  createAccount: (body: AccountRequest) =>
    apiSend<AccountResponse>("POST", "/finances/accounts", body),
  updateAccount: (id: string, body: AccountRequest) =>
    apiSend<AccountResponse>("PUT", `/finances/accounts/${id}`, body),
  accountDeletionSummary: (id: string) =>
    apiGet<AccountDeletionSummaryResponse>(`/finances/accounts/${id}/deletion-summary`),
  deleteAccount: (id: string) => apiSend("DELETE", `/finances/accounts/${id}`),

  movementTypes: () => apiGet<MovementTypesResponse>("/finances/movement-types"),
  createMovementType: (body: MovementTypeRequest) =>
    apiSend<MovementTypeResponse>("POST", "/finances/movement-types", body),
  updateMovementType: (id: string, body: MovementTypeRequest) =>
    apiSend<MovementTypeResponse>("PUT", `/finances/movement-types/${id}`, body),
  movementTypeUsage: (id: string) =>
    apiGet<MovementTypeUsageResponse>(`/finances/movement-types/${id}/usage`),
  deleteMovementType: (id: string) => apiSend("DELETE", `/finances/movement-types/${id}`),

  movements: (query: MovementsQuery) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(query)) {
      if (value !== undefined && value !== "") params.set(key, String(value));
    }

    return apiGet<MovementsListResponse>(`/finances/movements?${params.toString()}`);
  },
  movement: (id: string) => apiGet<MovementResponse>(`/finances/movements/${id}`),
  createMovement: (body: MovementRequest) =>
    apiSend<MovementResponse>("POST", "/finances/movements", body),
  updateMovement: (id: string, body: MovementRequest) =>
    apiSend<MovementResponse>("PUT", `/finances/movements/${id}`, body),
  deleteMovement: (id: string) => apiSend("DELETE", `/finances/movements/${id}`),

  budgets: (month?: string) =>
    apiGet<BudgetsMonthResponse>(`/finances/budgets${month ? `?month=${month}` : ""}`),
  createBudget: (body: BudgetRequest) =>
    apiSend<BudgetStatusResponse>("POST", "/finances/budgets", body),
  updateBudget: (id: string, body: BudgetRequest) =>
    apiSend<BudgetStatusResponse>("PUT", `/finances/budgets/${id}`, body),
  deleteBudget: (id: string) => apiSend("DELETE", `/finances/budgets/${id}`),
  budgetHistory: (id: string) => apiGet<BudgetHistoryResponse>(`/finances/budgets/${id}/history`),

  debts: () => apiGet<DebtResponse[]>("/finances/debts"),
  debtsMonth: (month?: string) =>
    apiGet<DebtsMonthResponse>(`/finances/debts/month${month ? `?month=${month}` : ""}`),
  debt: (id: string) => apiGet<DebtDetailResponse>(`/finances/debts/${id}`),
  createDebt: (body: DebtRequest) => apiSend<DebtResponse>("POST", "/finances/debts", body),
  updateDebt: (id: string, body: DebtRequest) =>
    apiSend<DebtResponse>("PUT", `/finances/debts/${id}`, body),
  setDebtFinished: (id: string, isFinished: boolean) =>
    apiSend<DebtResponse>("PUT", `/finances/debts/${id}/finished`, { isFinished }),
  deleteDebt: (id: string) => apiSend("DELETE", `/finances/debts/${id}`),
  createDebtPayment: (id: string, body: DebtPaymentRequest) =>
    apiSend<DebtPaymentResponse>("POST", `/finances/debts/${id}/payments`, body),

  transfer: (id: string) => apiGet<TransferResponse>(`/finances/transfers/${id}`),
  createTransfer: (body: TransferRequest) =>
    apiSend<TransferResponse>("POST", "/finances/transfers", body),
  updateTransfer: (id: string, body: TransferRequest) =>
    apiSend<TransferResponse>("PUT", `/finances/transfers/${id}`, body),
  deleteTransfer: (id: string) => apiSend("DELETE", `/finances/transfers/${id}`),
};

/** The message to show for a failed call. */
export function errorText(error: unknown): string {
  return error instanceof ApiError && !error.message.startsWith("HTTP ")
    ? error.message
    : "Algo salió mal. Probá de nuevo en un momento.";
}
