import { useState, type SubmitEvent } from "react";
import {
  paraguayNow,
  validateMovement,
  type AccountResponse,
  type FieldErrors,
  type MovementNature,
  type MovementRequest,
  type MovementResponse,
  type MovementTypeResponse,
} from "@repo/shared";
import { CircleCheck, Info, LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { DateTimePicker } from "@/components/finances/date-picker";
import { ColorSelect } from "@/components/finances/color-select";
import { accountOptions } from "@/lib/finances/options";
import { MovementTypeCombobox } from "@/components/finances/movement-type-combobox";
import { FormError } from "@/components/finances/page-states";
import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { errorText, financesApi } from "@/lib/finances/api";

type FormState = Omit<MovementRequest, "amount" | "accountId" | "movementTypeId"> & {
  amount: number | null;
  accountId: string | null;
  movementTypeId: string | null;
};

interface MovementFormProps {
  accounts: AccountResponse[];
  types: MovementTypeResponse[];
  /** Whether the user can create movement types from the form (the app owner). */
  canCreateTypes: boolean;
  /** The movement to edit; creates one without it. */
  movement?: MovementResponse;
  /** Account of a new movement. */
  defaultAccountId?: string | null;
  /** After saving; receives the saved movement. */
  onSaved: (movement: MovementResponse) => void;
  onCancel: () => void;
}

function emptyForm(accountId: string | null): FormState {
  return {
    date: paraguayNow(),
    description: "",
    amount: null,
    type: "debit",
    accountId,
    movementTypeId: null,
  };
}

/** «Nuevo movimiento» / «Editar movimiento» (spec 5.5). */
export function MovementForm({
  accounts,
  types: initialTypes,
  canCreateTypes,
  movement,
  defaultAccountId,
  onSaved,
  onCancel,
}: MovementFormProps) {
  const [types, setTypes] = useState(initialTypes);
  const [form, setForm] = useState<FormState>(() =>
    movement
      ? {
          date: movement.date,
          description: movement.description,
          amount: movement.amount,
          type: movement.type,
          accountId: movement.account.id,
          movementTypeId: movement.movementType.id,
        }
      : emptyForm(defaultAccountId ?? null),
  );
  const [errors, setErrors] = useState<FieldErrors<MovementRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Remounts the amount and type fields when the form is cleared. */
  const [formKey, setFormKey] = useState(0);

  function set<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function save(addAnother: boolean) {
    const body = form as MovementRequest;
    const invalid = validateMovement(body);
    setErrors(invalid);
    setNotice(null);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);
    try {
      const saved = movement
        ? await financesApi.updateMovement(movement.id, body)
        : await financesApi.createMovement(body);
      if (addAnother) {
        // Same account, everything else cleared (spec 5.5), and a confirmation (fixes 7.29).
        setForm(emptyForm(saved.account.id));
        setFormKey((key) => key + 1);
        setNotice(`Movimiento «${saved.description}» creado.`);
        setSaving(false);
      } else {
        onSaved(saved);
      }
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    void save(false);
  }

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,42rem)_minmax(0,1fr)]">
      <Card>
        <CardContent>
          <form noValidate className="flex flex-col gap-5" onSubmit={handleSubmit}>
            <FormError title="No se pudo guardar el movimiento" message={serverError} />
            {notice && (
              <Alert>
                <CircleCheck />
                <AlertTitle>{notice}</AlertTitle>
              </Alert>
            )}

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="movement-date" label="Fecha" error={errors.date}>
                <DateTimePicker
                  {...fieldA11y("movement-date", errors.date)}
                  invalid={!!errors.date}
                  value={form.date}
                  disabled={saving}
                  onChange={(date) => set("date", date)}
                />
              </FormField>
              <div className="flex flex-col gap-1.5">
                <span id="movement-nature" className="text-sm font-medium">
                  Naturaleza
                </span>
                <RadioGroup
                  aria-labelledby="movement-nature"
                  value={form.type}
                  disabled={saving}
                  className="flex h-10 items-center gap-6"
                  onValueChange={(value) => set("type", value as MovementNature)}
                >
                  <Label>
                    <RadioGroupItem value="debit" />
                    Débito
                  </Label>
                  <Label>
                    <RadioGroupItem value="credit" />
                    Crédito
                  </Label>
                </RadioGroup>
              </div>
            </div>

            <FormField id="movement-description" label="Descripción" error={errors.description}>
              <Input
                {...fieldA11y("movement-description", errors.description)}
                value={form.description}
                maxLength={255}
                disabled={saving}
                onChange={(event) => set("description", event.target.value)}
              />
            </FormField>

            <AmountInput
              key={`amount-${formKey}`}
              id="movement-amount"
              value={form.amount}
              error={errors.amount}
              disabled={saving}
              onChange={(amount) => set("amount", amount)}
            />

            <div className="grid gap-5 sm:grid-cols-2">
              <FormField id="movement-account" label="Cuenta" error={errors.accountId}>
                <ColorSelect
                  {...fieldA11y("movement-account", errors.accountId)}
                  invalid={!!errors.accountId}
                  options={accountOptions(accounts)}
                  value={form.accountId}
                  placeholder="Elegí una cuenta"
                  disabled={saving}
                  onChange={(id) => set("accountId", id)}
                />
              </FormField>
              <FormField
                id="movement-type"
                label="Tipo de movimiento"
                error={errors.movementTypeId}
              >
                <MovementTypeCombobox
                  key={`type-${formKey}`}
                  id="movement-type"
                  types={types}
                  value={form.movementTypeId}
                  canCreate={canCreateTypes}
                  invalid={!!errors.movementTypeId}
                  disabled={saving}
                  onChange={(id) => set("movementTypeId", id)}
                  onCreated={(type) => {
                    setTypes((current) =>
                      [...current, type].sort((a, b) => a.name.localeCompare(b.name)),
                    );
                    setNotice("Tipo de movimiento creado");
                  }}
                />
              </FormField>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button type="submit" disabled={saving}>
                {saving && <LoaderCircle className="animate-spin" />}
                {movement ? "Guardar" : "Crear"}
              </Button>
              {!movement && (
                <Button
                  type="button"
                  variant="outline"
                  disabled={saving}
                  onClick={() => void save(true)}
                >
                  Crear y agregar otro
                </Button>
              )}
              <Button type="button" variant="ghost" disabled={saving} onClick={onCancel}>
                Cancelar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {canCreateTypes && (
        <Alert className="bg-card">
          <Info />
          <AlertTitle>Crear un tipo desde acá</AlertTitle>
          <AlertDescription>
            Escribí un nombre que no exista en «Tipo de movimiento» y elegí «Crear»: abre «Nuevo
            tipo de movimiento» con el nombre cargado y, al crearlo, queda seleccionado en el
            movimiento.
          </AlertDescription>
        </Alert>
      )}
    </div>
  );
}
