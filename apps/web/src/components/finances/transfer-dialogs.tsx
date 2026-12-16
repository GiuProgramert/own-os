import { useEffect, useState, type SubmitEvent } from "react";
import {
  paraguayNow,
  validateTransfer,
  type AccountResponse,
  type FieldErrors,
  type TransferRequest,
  type TransferResponse,
} from "@repo/shared";
import { LoaderCircle } from "lucide-react";
import { AmountInput } from "@/components/finances/amount-input";
import { DateTimePicker } from "@/components/finances/date-picker";
import { ColorSelect } from "@/components/finances/color-select";
import { accountOptions } from "@/lib/finances/options";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { FormError, PagePending } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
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
import { formatGs } from "@/lib/finances/format";

/** Loads a transfer while `id` is set. */
function useTransfer(id: string | null) {
  const [state, setState] = useState<{
    id: string;
    transfer?: TransferResponse;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!id) return;

    let cancelled = false;
    financesApi.transfer(id).then(
      (transfer) => !cancelled && setState({ id, transfer }),
      (error: unknown) => !cancelled && setState({ id, error: errorText(error) }),
    );

    return () => {
      cancelled = true;
    };
  }, [id]);

  return state?.id === id ? state : null;
}

interface TransferDialogProps {
  /** `'new'` to create a transfer, a transfer id to edit it, `null` when closed. */
  target: string | null;
  onClose: () => void;
  accounts: AccountResponse[];
  /** Source account of a new transfer. */
  defaultFromAccountId?: string | null;
  /** Values of a new transfer, such as a CDA's maturity (spec 5.12). */
  defaults?: Partial<Pick<TransferRequest, "toAccountId" | "amount" | "description">>;
  onSaved: () => void;
}

/** «Nueva transferencia» / «Editar transferencia» (spec 5.9). */
export function TransferDialog({ target, onClose, ...props }: TransferDialogProps) {
  const editId = target && target !== "new" ? target : null;
  const loaded = useTransfer(editId);

  return (
    <Dialog open={target !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-lg">
        {editId && !loaded?.transfer ? (
          loaded?.error ? (
            <FormError title="No se pudo abrir la transferencia" message={loaded.error} />
          ) : (
            <PagePending />
          )
        ) : (
          <TransferForm {...props} transfer={loaded?.transfer} onClose={onClose} />
        )}
      </DialogContent>
    </Dialog>
  );
}

type TransferForm = Omit<TransferRequest, "amount" | "fromAccountId" | "toAccountId"> & {
  amount: number | null;
  fromAccountId: string | null;
  toAccountId: string | null;
};

function TransferForm({
  accounts,
  defaultFromAccountId,
  defaults,
  transfer,
  onSaved,
  onClose,
}: Omit<TransferDialogProps, "target" | "onClose"> & {
  transfer?: TransferResponse;
  onClose: () => void;
}) {
  const [form, setForm] = useState<TransferForm>({
    date: transfer?.date ?? paraguayNow(),
    description: transfer?.description ?? defaults?.description ?? "",
    amount: transfer?.amount ?? defaults?.amount ?? null,
    fromAccountId: transfer?.fromAccount.id ?? defaultFromAccountId ?? null,
    toAccountId: transfer?.toAccount.id ?? defaults?.toAccountId ?? null,
  });
  const [errors, setErrors] = useState<FieldErrors<TransferRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof TransferForm>(key: K, value: TransferForm[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    event.stopPropagation();
    const body = form as TransferRequest;
    const invalid = validateTransfer(body);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);
    try {
      if (transfer) await financesApi.updateTransfer(transfer.id, body);
      else await financesApi.createTransfer(body);
      onSaved();
      onClose();
    } catch (error) {
      setServerError(errorText(error));
      setSaving(false);
    }
  }

  return (
    <form noValidate className="flex flex-col gap-4" onSubmit={(event) => void handleSubmit(event)}>
      <DialogHeader>
        <DialogTitle>{transfer ? "Editar transferencia" : "Nueva transferencia"}</DialogTitle>
        <DialogDescription>
          Traspaso entre cuentas propias: no cuenta como ingreso ni egreso.
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo guardar la transferencia" message={serverError} />

      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="transfer-from" label="Cuenta de origen" error={errors.fromAccountId}>
          <ColorSelect
            {...fieldA11y("transfer-from", errors.fromAccountId)}
            invalid={!!errors.fromAccountId}
            options={accountOptions(accounts, { exclude: form.toAccountId })}
            value={form.fromAccountId}
            placeholder="Elegí una cuenta"
            disabled={saving}
            onChange={(id) => set("fromAccountId", id)}
          />
        </FormField>
        <FormField id="transfer-to" label="Cuenta de destino" error={errors.toAccountId}>
          <ColorSelect
            {...fieldA11y("transfer-to", errors.toAccountId)}
            invalid={!!errors.toAccountId}
            options={accountOptions(accounts, { exclude: form.fromAccountId })}
            value={form.toAccountId}
            placeholder="Elegí una cuenta"
            disabled={saving}
            onChange={(id) => set("toAccountId", id)}
          />
        </FormField>
        <AmountInput
          id="transfer-amount"
          value={form.amount}
          error={errors.amount}
          disabled={saving}
          onChange={(amount) => set("amount", amount)}
        />
        <FormField id="transfer-date" label="Fecha" error={errors.date}>
          <DateTimePicker
            {...fieldA11y("transfer-date", errors.date)}
            invalid={!!errors.date}
            value={form.date}
            disabled={saving}
            onChange={(date) => set("date", date)}
          />
        </FormField>
      </div>
      <FormField id="transfer-description" label="Descripción" error={errors.description}>
        <Input
          {...fieldA11y("transfer-description", errors.description)}
          value={form.description}
          maxLength={255}
          disabled={saving}
          onChange={(event) => set("description", event.target.value)}
        />
      </FormField>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {transfer ? "Guardar" : "Crear"}
        </Button>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
          Cancelar
        </DialogClose>
      </div>
    </form>
  );
}

/** «Eliminar transferencia»: deletes both legs. */
export function DeleteTransferDialog({
  transferId,
  onClose,
  onDeleted,
}: {
  transferId: string | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const loaded = useTransfer(transferId);
  const transfer = loaded?.transfer;

  return (
    <ConfirmDeleteDialog
      open={transferId !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar transferencia"
      description="¿Estás seguro de que deseas eliminar la siguiente transferencia?"
      onConfirm={async () => {
        if (!transferId) return;

        await financesApi.deleteTransfer(transferId);
        onDeleted();
      }}
    >
      {transfer ? (
        <RecordSummary
          lines={[
            ["Descripción", transfer.description],
            ["Monto", formatGs(transfer.amount)],
            ["Cuentas", `${transfer.fromAccount.name} → ${transfer.toAccount.name}`],
          ]}
        />
      ) : loaded?.error ? (
        <FormError title="No se pudo abrir la transferencia" message={loaded.error} />
      ) : (
        <PagePending />
      )}
    </ConfirmDeleteDialog>
  );
}
