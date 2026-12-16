import { useState, type SubmitEvent } from "react";
import {
  paraguayMonth,
  validateBudget,
  type BudgetRequest,
  type BudgetStatusResponse,
  type FieldErrors,
  type MovementTypeResponse,
} from "@repo/shared";
import { Info, LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { ColorSelect } from "@/components/finances/color-select";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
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
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { errorText, financesApi } from "@/lib/finances/api";
import type { EditableBudget } from "@/lib/finances/budgets";
import { formatGs, formatMonth, formatMonthName } from "@/lib/finances/format";
import { selectableMovementTypes } from "@/lib/finances/options";
import { fieldA11y } from "@/lib/form";

interface BudgetDialogProps {
  open: boolean;
  onClose: () => void;
  /** The budget to edit; creates one without it. */
  budget?: EditableBudget;
  types: MovementTypeResponse[];
  /** Types that already have a budget: a user has one per type. */
  budgetedTypeIds: string[];
  onSaved: () => void;
}

/** «Nuevo presupuesto» / «Editar presupuesto» (spec 5.10). */
export function BudgetDialog({ open, onClose, ...props }: BudgetDialogProps) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <BudgetForm {...props} onClose={onClose} />
      </DialogContent>
    </Dialog>
  );
}

type FormState = { movementTypeId: string | null; amount: number | null; isActive: boolean };

function BudgetForm({
  budget,
  types,
  budgetedTypeIds,
  onSaved,
  onClose,
}: Omit<BudgetDialogProps, "open" | "onClose"> & { onClose: () => void }) {
  const [form, setForm] = useState<FormState>({
    movementTypeId: budget?.movementTypeId ?? null,
    amount: budget?.amount ?? null,
    isActive: budget?.isActive ?? true,
  });
  const [errors, setErrors] = useState<FieldErrors<BudgetRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const takenTypes = selectableMovementTypes(types).filter(
    (type) => budgetedTypeIds.includes(type.id) && type.id !== budget?.movementTypeId,
  );
  const availableTypes = selectableMovementTypes(types).filter(
    (type) => !takenTypes.includes(type),
  );
  const options = availableTypes.map((type) => ({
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

    const body = { ...form, isActive: budget ? form.isActive : undefined } as BudgetRequest;
    const invalid = validateBudget(body);

    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);

    try {
      if (budget) await financesApi.updateBudget(budget.id, body);
      else await financesApi.createBudget(body);

      onSaved();
      onClose();
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  const currentMonth = formatMonth(paraguayMonth(), { lower: true });
  const capHelp = budget
    ? `El nuevo tope aplica a ${currentMonth} y a los meses siguientes; los meses anteriores conservan el suyo.`
    : takenTypes.length > 0
      ? `Solo puede haber un presupuesto por tipo. Tipos que ya tienen uno: ${takenTypes.map((type) => type.name).join(", ")}.`
      : "Solo puede haber un presupuesto por tipo.";

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
      <DialogHeader>
        <DialogTitle>{budget ? "Editar presupuesto" : "Nuevo presupuesto"}</DialogTitle>
        <DialogDescription>
          {budget
            ? budget.movementTypeName
            : "Tope mensual para un tipo de movimiento. Empieza a registrarse este mes."}
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo guardar el presupuesto" message={serverError} />

      <FormField id="budget-type" label="Tipo de movimiento" error={errors.movementTypeId}>
        <ColorSelect
          {...fieldA11y("budget-type", errors.movementTypeId)}
          invalid={!!errors.movementTypeId}
          options={options}
          value={form.movementTypeId}
          placeholder="Elegí un tipo"
          disabled={saving}
          onChange={(id) => set("movementTypeId", id)}
        />
      </FormField>
      <div className="flex flex-col gap-1.5">
        <AmountInput
          id="budget-amount"
          label="Tope mensual (Gs.)"
          value={form.amount}
          error={errors.amount}
          disabled={saving}
          onChange={(amount) => set("amount", amount)}
        />
        <p className="text-xs text-muted-foreground">{capHelp}</p>
      </div>
      {budget && (
        <div className="flex flex-col gap-1.5">
          <Label>
            <Switch
              checked={form.isActive}
              disabled={saving}
              onCheckedChange={(checked) => set("isActive", checked)}
            />
            Activo
          </Label>
          <p className="text-xs text-muted-foreground">
            Pausar un presupuesto (desmarcarlo) conserva todo su histórico; eliminarlo lo borra.
          </p>
        </div>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {budget ? "Guardar" : "Crear"}
        </Button>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
          Cancelar
        </DialogClose>
      </div>
    </form>
  );
}

/** «Eliminar presupuesto»: the history goes with it. */
export function DeleteBudgetDialog({
  budget,
  onClose,
  onDeleted,
}: {
  budget: BudgetStatusResponse | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const recorded = budget?.recordedMonths;
  const recordedText = recorded ? `${recorded.count} (${monthRange(recorded)})` : "0";

  return (
    <ConfirmDeleteDialog
      open={budget !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar presupuesto"
      description={`¿Estás seguro de que querés eliminar el presupuesto de "${budget?.movementType.name ?? ""}"?`}
      confirmLabel="Eliminar presupuesto"
      onConfirm={async () => {
        if (!budget) return;

        await financesApi.deleteBudget(budget.id);
        onDeleted();
      }}
    >
      {budget && (
        <>
          <RecordSummary
            lines={[
              ["Tope actual", formatGs(budget.currentAmount)],
              ["Meses registrados", recordedText],
            ]}
          />
          <Alert>
            <Info />
            <AlertTitle>Se borra todo el histórico mensual</AlertTitle>
            <AlertDescription>
              No se puede deshacer. Si solo querés dejar de usarlo sin perder el histórico, pausalo
              desde la edición.
            </AlertDescription>
          </Alert>
        </>
      )}
    </ConfirmDeleteDialog>
  );
}

/** «julio – diciembre 2026», or «diciembre 2026» for a single month. */
function monthRange({ first, last }: { first: string; last: string }): string {
  if (first === last) return formatMonth(first, { lower: true });

  const sameYear = first.slice(0, 4) === last.slice(0, 4);
  const start = sameYear ? formatMonthName(first) : formatMonth(first, { lower: true });

  return `${start} – ${formatMonth(last, { lower: true })}`;
}
