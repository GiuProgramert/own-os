import { useState, type SubmitEvent } from "react";
import {
  validateMovementType,
  type FieldErrors,
  type MovementTypeRequest,
  type MovementTypeResponse,
} from "@repo/shared";
import { LoaderCircle } from "lucide-react";
import { ColorField } from "@/components/finances/color-field";
import { FormError } from "@/components/finances/page-states";
import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { errorText, financesApi } from "@/lib/finances/api";

interface MovementTypeDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The type to edit; creates a new one without it. */
  type?: MovementTypeResponse;
  /** Name of a new type, such as the text searched in the movement form. */
  initialName?: string;
  /** Text under the title. */
  description?: string;
  onSaved: (type: MovementTypeResponse) => void;
}

/** «Nuevo tipo de movimiento» / «Editar tipo de movimiento». */
export function MovementTypeDialog({ open, onOpenChange, ...props }: MovementTypeDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <MovementTypeForm {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function MovementTypeForm({
  type,
  initialName,
  description,
  onSaved,
  onClose,
}: Omit<MovementTypeDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const [form, setForm] = useState<MovementTypeRequest>({
    name: type?.name ?? initialName ?? "",
    description: type?.description ?? "",
    color: type?.color ?? "#6B7280",
    excludeFromExpenseCharts: type?.excludeFromExpenseCharts ?? false,
  });
  const [errors, setErrors] = useState<FieldErrors<MovementTypeRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof MovementTypeRequest>(key: K, value: MovementTypeRequest[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    // The dialog is in a portal, but React events still bubble to the form
    // that opened it, such as the movement form (spec 6.26).
    event.stopPropagation();
    const invalid = validateMovementType(form);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);
    try {
      const saved = type
        ? await financesApi.updateMovementType(type.id, form)
        : await financesApi.createMovementType(form);
      onSaved(saved);
      onClose();
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
      <DialogHeader>
        <DialogTitle>{type ? "Editar tipo de movimiento" : "Nuevo tipo de movimiento"}</DialogTitle>
        <DialogDescription>
          {description ??
            "El catálogo es compartido: el tipo queda disponible para todos los usuarios."}
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo guardar el tipo" message={serverError} />

      <FormField id="type-name" label="Nombre" error={errors.name}>
        <Input
          {...fieldA11y("type-name", errors.name)}
          value={form.name}
          maxLength={100}
          disabled={saving}
          onChange={(event) => set("name", event.target.value)}
        />
      </FormField>
      <FormField id="type-description" label="Descripción" error={errors.description}>
        <Textarea
          {...fieldA11y("type-description", errors.description)}
          value={form.description}
          maxLength={255}
          disabled={saving}
          onChange={(event) => set("description", event.target.value)}
        />
      </FormField>
      <ColorField
        id="type-color"
        value={form.color}
        error={errors.color}
        disabled={saving}
        onChange={(color) => set("color", color)}
      />
      <div className="flex flex-col gap-1.5">
        <Label>
          <Checkbox
            checked={form.excludeFromExpenseCharts}
            disabled={saving}
            onCheckedChange={(checked) => set("excludeFromExpenseCharts", checked)}
          />
          Excluir de los gráficos de gastos
        </Label>
        <p className="text-xs text-muted-foreground">
          No aparece en «Gastos por tipo» ni en «Gastos diarios por tipo». Sigue contando en saldos,
          egresos y flujo mensual.
        </p>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {type ? "Guardar" : "Crear"}
        </Button>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
          Cancelar
        </DialogClose>
      </div>
    </form>
  );
}
