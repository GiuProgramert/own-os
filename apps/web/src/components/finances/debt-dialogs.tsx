import { useState, type SubmitEvent } from "react";
import {
  paraguayNow,
  validateDebtPayment,
  type AccountResponse,
  type DebtPaymentRequest,
  type DebtResponse,
  type FieldErrors,
} from "@repo/shared";
import { Info, LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { ColorSelect } from "@/components/finances/color-select";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { DateTimePicker } from "@/components/finances/date-picker";
import { FormError } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { FormField } from "@/components/form-field";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { errorText, financesApi } from "@/lib/finances/api";
import { DEBT_KIND_LABELS, paymentDescription } from "@/lib/finances/debts";
import { formatDay, formatGs } from "@/lib/finances/format";
import { accountOptions } from "@/lib/finances/options";
import { fieldA11y } from "@/lib/form";

interface DebtPaymentDialogProps {
  /** The debt to pay; closed when `null`. */
  debt: DebtResponse | null;
  accounts: AccountResponse[];
  onClose: () => void;
  onPaid: () => void;
}

/** «Registrar pago – <deuda>» (spec 5.11): a debit linked to the debt, with its type. */
export function DebtPaymentDialog({ debt, onClose, ...props }: DebtPaymentDialogProps) {
  return (
    <Dialog open={debt !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        {debt && <PaymentForm debt={debt} {...props} onClose={onClose} />}
      </DialogContent>
    </Dialog>
  );
}

type FormState = Omit<DebtPaymentRequest, "accountId" | "amount"> & {
  accountId: string | null;
  amount: number | null;
};

function PaymentForm({
  debt,
  accounts,
  onPaid,
  onClose,
}: Omit<DebtPaymentDialogProps, "debt" | "onClose"> & {
  debt: DebtResponse;
  onClose: () => void;
}) {
  // Payments come from bank accounts only; the primary one is preselected.
  const bankAccounts = accounts.filter((account) => account.kind === "bank");
  const primary = bankAccounts.find((account) => account.isPrimary);
  const [form, setForm] = useState<FormState>({
    accountId: primary?.id ?? null,
    amount: debt.amount,
    date: paraguayNow(),
    description: paymentDescription(debt),
  });
  const [errors, setErrors] = useState<FieldErrors<DebtPaymentRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const isFixed = debt.amountMode === "fixed";

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = form as DebtPaymentRequest;
    const invalid = validateDebtPayment(body);

    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);

    try {
      await financesApi.createDebtPayment(debt.id, body);
      onPaid();
      onClose();
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  const dueText = debt.nextDueDate ? ` · vence ${formatDay(debt.nextDueDate)}` : "";

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
      <DialogHeader>
        <DialogTitle>Registrar pago – {debt.name}</DialogTitle>
        <DialogDescription>
          {debt.movementType.name}
          {dueText}
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo registrar el pago" message={serverError} />

      <FormField id="payment-account" label="Cuenta" error={errors.accountId}>
        <ColorSelect
          {...fieldA11y("payment-account", errors.accountId)}
          invalid={!!errors.accountId}
          options={accountOptions(bankAccounts)}
          value={form.accountId}
          placeholder="Elegí una cuenta"
          disabled={saving}
          onChange={(id) => set("accountId", id)}
        />
      </FormField>
      <FormField id="payment-date" label="Fecha" error={errors.date}>
        <DateTimePicker
          {...fieldA11y("payment-date", errors.date)}
          invalid={!!errors.date}
          value={form.date}
          disabled={saving}
          onChange={(date) => set("date", date)}
        />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <AmountInput
          id="payment-amount"
          value={form.amount}
          error={errors.amount}
          disabled={saving}
          readOnly={isFixed}
          onChange={(amount) => set("amount", amount)}
        />
        {isFixed && (
          <p className="text-xs text-muted-foreground">
            Monto fijo de la deuda: no se puede cambiar.
          </p>
        )}
      </div>
      <FormField id="payment-description" label="Descripción" error={errors.description}>
        <Input
          {...fieldA11y("payment-description", errors.description)}
          value={form.description}
          maxLength={255}
          disabled={saving}
          onChange={(event) => set("description", event.target.value)}
        />
      </FormField>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          Registrar pago
        </Button>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
          Cancelar
        </DialogClose>
      </div>
    </form>
  );
}

/** «Eliminar deuda»: its payments stay as movements without a debt. */
export function DeleteDebtDialog({
  debt,
  onClose,
  onDeleted,
}: {
  debt: DebtResponse | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const count = debt?.paymentCount ?? 0;
  const paymentsTitle =
    count === 1
      ? "El pago registrado queda como movimiento"
      : `Los ${count} pagos registrados quedan como movimientos`;

  return (
    <ConfirmDeleteDialog
      open={debt !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar deuda"
      description={`¿Estás seguro de que querés eliminar la deuda "${debt?.name ?? ""}"?`}
      confirmLabel="Eliminar deuda"
      onConfirm={async () => {
        if (!debt) return;

        await financesApi.deleteDebt(debt.id);
        onDeleted();
      }}
    >
      {debt && (
        <>
          <RecordSummary
            lines={[
              ["Tipo", DEBT_KIND_LABELS[debt.kind]],
              ["Pagado", formatGs(debt.paid)],
            ]}
          />
          {count > 0 && (
            <Alert>
              <Info />
              <AlertTitle>{paymentsTitle}</AlertTitle>
              <AlertDescription>
                Quedan sin deuda asociada; el saldo de las cuentas no cambia.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </ConfirmDeleteDialog>
  );
}
