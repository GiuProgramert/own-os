import { useState, type SubmitEvent } from "react";
import {
  addMonthsToDay,
  paraguayToday,
  validateDebt,
  type DebtAmountMode,
  type DebtKind,
  type DebtRequest,
  type DebtResponse,
  type FieldErrors,
  type MovementTypeResponse,
} from "@repo/shared";
import { LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { ColorSelect } from "@/components/finances/color-select";
import { DatePicker } from "@/components/finances/date-picker";
import { FormError } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { FormField } from "@/components/form-field";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatDebtAmount, scheduledNextDueDate } from "@/lib/finances/debts";
import { formatDay } from "@/lib/finances/format";
import { selectableMovementTypes } from "@/lib/finances/options";
import { fieldA11y } from "@/lib/form";

type FormState = Omit<
  DebtRequest,
  "amount" | "movementTypeId" | "totalInstallments" | "pendingInstallments"
> & {
  amount: number | null;
  movementTypeId: string | null;
  /** Number fields as typed. */
  totalInstallments: string;
  pendingInstallments: string;
};

interface DebtFormProps {
  types: MovementTypeResponse[];
  /** The debt to edit; creates one without it. */
  debt?: DebtResponse;
  onSaved: (debt: DebtResponse) => void;
  onCancel: () => void;
}

function initialForm(debt?: DebtResponse): FormState {
  if (!debt) {
    return {
      name: "",
      kind: "service",
      amountMode: "fixed",
      amount: null,
      movementTypeId: null,
      nextDueDate: paraguayToday(),
      totalInstallments: "",
      pendingInstallments: "",
    };
  }

  const remaining = (debt.totalInstallments ?? 0) - (debt.paidInstallments ?? 0);

  return {
    name: debt.name,
    kind: debt.kind,
    amountMode: debt.amountMode,
    amount: debt.amount,
    movementTypeId: debt.movementType.id,
    nextDueDate: scheduledNextDueDate(debt),
    totalInstallments: debt.totalInstallments === null ? "" : String(debt.totalInstallments),
    pendingInstallments: debt.kind === "installments" ? String(Math.max(remaining, 0)) : "",
  };
}

/** A whole number typed in a field, or `undefined`. */
function parseCount(text: string): number | undefined {
  return /^\d+$/.test(text.trim()) ? Number(text) : undefined;
}

/** «Nueva deuda» / «Editar deuda» (spec 5.11). */
export function DebtForm({ types, debt, onSaved, onCancel }: DebtFormProps) {
  const [form, setForm] = useState<FormState>(() => initialForm(debt));
  const [errors, setErrors] = useState<FieldErrors<DebtRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const isInstallments = form.kind === "installments";
  const total = parseCount(form.totalInstallments);
  const pending = parseCount(form.pendingInstallments);
  // Editing: payments recorded in the app also count as paid.
  const recordedPayments = debt?.paymentCount ?? 0;
  const options = selectableMovementTypes(types).map((type) => ({
    value: type.id,
    label: type.name,
    color: type.color,
  }));

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();

    const body = {
      ...form,
      totalInstallments: isInstallments ? total : undefined,
      pendingInstallments: isInstallments ? pending : undefined,
    } as DebtRequest;
    const invalid = validateDebt(body, { editing: !!debt });

    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);

    try {
      const saved = debt
        ? await financesApi.updateDebt(debt.id, body)
        : await financesApi.createDebt(body);

      onSaved(saved);
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  const alreadyPaid = total !== undefined && pending !== undefined ? total - pending : null;
  const pendingHelp =
    alreadyPaid !== null && alreadyPaid >= 0
      ? debt
        ? `${alreadyPaid} de ${total} ya pagadas (${recordedPayments} registradas en la app).`
        : `${alreadyPaid} de ${total} ya pagadas antes de cargarla.`
      : undefined;
  const showSummary =
    isInstallments && form.amount !== null && pending !== undefined && pending > 0;
  const lastDue =
    showSummary && form.nextDueDate ? addMonthsToDay(form.nextDueDate, (pending ?? 1) - 1) : null;

  return (
    <Card className="max-w-2xl">
      <CardContent>
        <form
          noValidate
          className="flex flex-col gap-5"
          onSubmit={(event) => void handleSubmit(event)}
        >
          <FormError title="No se pudo guardar la deuda" message={serverError} />

          <FormField id="debt-name" label="Nombre" error={errors.name}>
            <Input
              {...fieldA11y("debt-name", errors.name)}
              value={form.name}
              maxLength={100}
              disabled={saving}
              onChange={(event) => set("name", event.target.value)}
            />
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <Choice
              id="debt-kind"
              label="Tipo"
              value={form.kind}
              // The kind can't change: to change it, delete the debt and create it again.
              disabled={saving || !!debt}
              options={[
                ["service", "Servicio"],
                ["installments", "En cuotas"],
              ]}
              onChange={(value) => set("kind", value as DebtKind)}
            />
            <Choice
              id="debt-mode"
              label="Modalidad"
              value={form.amountMode}
              disabled={saving}
              options={[
                ["fixed", "Monto fijo"],
                ["variable", "Monto variable"],
              ]}
              onChange={(value) => set("amountMode", value as DebtAmountMode)}
            />
            <AmountInput
              id="debt-amount"
              label={form.amountMode === "variable" ? "Monto base (aproximado)" : "Monto"}
              value={form.amount}
              error={errors.amount}
              disabled={saving}
              onChange={(amount) => set("amount", amount)}
            />
            <FormField id="debt-type" label="Tipo de movimiento" error={errors.movementTypeId}>
              <ColorSelect
                {...fieldA11y("debt-type", errors.movementTypeId)}
                invalid={!!errors.movementTypeId}
                options={options}
                value={form.movementTypeId}
                placeholder="Elegí un tipo"
                disabled={saving}
                onChange={(id) => set("movementTypeId", id)}
              />
            </FormField>
          </div>

          <FormField
            id="debt-due"
            label="Próximo vencimiento"
            error={errors.nextDueDate}
            help="La próxima cuota o factura que vas a pagar. Las siguientes vencen el mismo día de cada mes."
          >
            <DatePicker
              {...fieldA11y("debt-due", errors.nextDueDate)}
              invalid={!!errors.nextDueDate}
              className="sm:w-64"
              value={form.nextDueDate}
              disabled={saving}
              onChange={(day) => set("nextDueDate", day)}
            />
          </FormField>

          {isInstallments && (
            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="debt-total" label="Total de cuotas" error={errors.totalInstallments}>
                <Input
                  {...fieldA11y("debt-total", errors.totalInstallments)}
                  inputMode="numeric"
                  value={form.totalInstallments}
                  disabled={saving}
                  onChange={(event) => set("totalInstallments", event.target.value)}
                />
              </FormField>
              <FormField
                id="debt-pending"
                label="Cuotas pendientes"
                error={errors.pendingInstallments}
                help={pendingHelp}
              >
                <Input
                  {...fieldA11y("debt-pending", errors.pendingInstallments)}
                  inputMode="numeric"
                  value={form.pendingInstallments}
                  disabled={saving}
                  onChange={(event) => set("pendingInstallments", event.target.value)}
                />
              </FormField>
            </div>
          )}

          {showSummary && form.amount !== null && (
            <RecordSummary
              lines={[
                [
                  "Por pagar",
                  formatDebtAmount(form.amount * (pending ?? 0), { amountMode: form.amountMode }),
                ],
                ["Última cuota", lastDue ? formatDay(lastDue) : "—"],
              ]}
            />
          )}

          <div className="flex gap-2">
            <Button type="submit" disabled={saving}>
              {saving && <LoaderCircle className="animate-spin" />}
              {debt ? "Guardar" : "Crear"}
            </Button>
            <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>
              Cancelar
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}

function Choice({
  id,
  label,
  value,
  options,
  disabled,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  options: [value: string, label: string][];
  disabled: boolean;
  onChange: (value: string) => void;
}) {
  return (
    <div className="flex flex-col gap-1.5">
      <span id={id} className="text-sm font-medium">
        {label}
      </span>
      <RadioGroup
        aria-labelledby={id}
        value={value}
        disabled={disabled}
        className="flex h-10 items-center gap-6"
        onValueChange={(next) => onChange(String(next))}
      >
        {options.map(([optionValue, optionLabel]) => (
          <Label key={optionValue}>
            <RadioGroupItem value={optionValue} />
            {optionLabel}
          </Label>
        ))}
      </RadioGroup>
    </div>
  );
}
