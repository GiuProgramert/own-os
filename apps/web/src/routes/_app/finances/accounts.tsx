import { useEffect, useState, type SubmitEvent } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import {
  validateAccount,
  type AccountDeletionSummaryResponse,
  type AccountRequest,
  type AccountResponse,
  type FieldErrors,
} from "@repo/shared";
import { Info, Landmark, LoaderCircle, Pencil, Plus, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorDot } from "@/components/finances/color-dot";
import { ColorField } from "@/components/finances/color-field";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { EmptyState } from "@/components/finances/empty-state";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionButtons,
  type RowAction,
} from "@/components/finances/list-layout";
import { FormError, PageError, PagePending } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { SummaryCard } from "@/components/finances/summary-card";
import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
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
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatGs, formatInstantDay } from "@/lib/finances/format";

export const Route = createFileRoute("/_app/finances/accounts")({
  loader: () => financesApi.accounts(),
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: Accounts,
});

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; account: AccountResponse }
  | { kind: "delete"; account: AccountResponse }
  | null;

/** «Cuentas» (spec 5.3, design/pages/finances-accounts.pen): bank accounts only. */
function Accounts() {
  const router = useRouter();
  const accounts = Route.useLoaderData().filter((account) => account.kind === "bank");
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();

  const total = accounts.reduce((sum, account) => sum + account.currentBalance, 0);
  const primary = accounts.find((account) => account.isPrimary);
  const newAccount = (
    <Button onClick={() => setDialog({ kind: "create" })}>
      <Plus />
      Nueva cuenta
    </Button>
  );
  const actions = (account: AccountResponse): RowAction[] => [
    { label: "Editar cuenta", icon: Pencil, onClick: () => setDialog({ kind: "edit", account }) },
    {
      label: "Eliminar cuenta",
      icon: Trash2,
      destructive: true,
      onClick: () => setDialog({ kind: "delete", account }),
    },
  ];

  return (
    <AppPage
      title="Cuentas"
      description="Cuentas bancarias, billeteras y efectivo. Las inversiones están en Inversiones."
      actions={accounts.length > 0 && newAccount}
    >
      {accounts.length === 0 ? (
        <EmptyState icon={Landmark} action={newAccount}>
          No hay cuentas aún. Creá la primera para empezar a cargar movimientos: nace con saldo Gs.
          0 y el saldo inicial se carga como un crédito.
        </EmptyState>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2">
            <SummaryCard
              title="Total disponible"
              value={formatGs(total)}
              help={`Suma de los saldos actuales de ${accounts.length === 1 ? "la cuenta" : `las ${accounts.length} cuentas`}.`}
            />
            <SummaryCard
              title="Cuenta principal"
              value={primary?.name ?? "Ninguna"}
              valueClassName={primary ? undefined : "text-muted-foreground"}
              help="Preseleccionada en filtros y al cargar movimientos."
            />
          </div>

          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Saldo actual</TableHead>
                <TableHead>Creada</TableHead>
                <TableHead>Actualizada</TableHead>
                <TableHead className="w-0">Acciones</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {accounts.map((account) => (
                <TableRow key={account.id}>
                  <TableCell>
                    <AccountName account={account} />
                  </TableCell>
                  <TableCell className="font-medium">{formatGs(account.currentBalance)}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatInstantDay(account.createdAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatInstantDay(account.updatedAt)}
                  </TableCell>
                  <TableCell>
                    <RowActionButtons actions={actions(account)} />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </ListTable>

          <ListCards>
            {accounts.map((account) => (
              <ListCard key={account.id} actions={actions(account)} className="gap-2">
                <AccountName account={account} />
                <p className="text-2xl font-medium">{formatGs(account.currentBalance)}</p>
                <p className="text-xs text-muted-foreground">
                  Creada {formatInstantDay(account.createdAt)} · Actualizada{" "}
                  {formatInstantDay(account.updatedAt)}
                </p>
              </ListCard>
            ))}
          </ListCards>
        </>
      )}

      <AccountDialog
        open={dialog?.kind === "create" || dialog?.kind === "edit"}
        account={dialog?.kind === "edit" ? dialog.account : undefined}
        onClose={() => setDialog(null)}
        onSaved={reload}
      />
      <DeleteAccountDialog
        account={dialog?.kind === "delete" ? dialog.account : null}
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

function AccountName({ account }: { account: AccountResponse }) {
  return (
    <span className="flex min-w-0 items-center gap-2 pr-8 font-medium md:pr-0">
      <ColorDot color={account.color} />
      <span className="truncate">{account.name}</span>
      {account.isPrimary && <Badge variant="secondary">Principal</Badge>}
    </span>
  );
}

/** «Nueva cuenta» / «Editar cuenta». */
function AccountDialog({
  open,
  account,
  onClose,
  onSaved,
}: {
  open: boolean;
  account?: AccountResponse;
  onClose: () => void;
  onSaved: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <AccountForm account={account} onClose={onClose} onSaved={onSaved} />
      </DialogContent>
    </Dialog>
  );
}

function AccountForm({
  account,
  onClose,
  onSaved,
}: {
  account?: AccountResponse;
  onClose: () => void;
  onSaved: () => void;
}) {
  const [form, setForm] = useState<AccountRequest>({
    name: account?.name ?? "",
    color: account?.color ?? "#000000",
    isPrimary: account?.isPrimary ?? false,
  });
  const [errors, setErrors] = useState<FieldErrors<AccountRequest>>({});
  const [serverError, setServerError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  function set<K extends keyof AccountRequest>(key: K, value: AccountRequest[K]) {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    const invalid = validateAccount(form);
    setErrors(invalid);
    if (Object.keys(invalid).length) return;

    setSaving(true);
    setServerError(null);
    try {
      if (account) await financesApi.updateAccount(account.id, form);
      else await financesApi.createAccount(form);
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
        <DialogTitle>{account ? "Editar cuenta" : "Nueva cuenta"}</DialogTitle>
        <DialogDescription>
          {account
            ? "El saldo se calcula con los movimientos: no se edita."
            : "Nace con saldo Gs. 0: el saldo inicial se carga como un movimiento de crédito."}
        </DialogDescription>
      </DialogHeader>

      <FormError title="No se pudo guardar la cuenta" message={serverError} />

      <FormField id="account-name" label="Nombre" error={errors.name}>
        <Input
          {...fieldA11y("account-name", errors.name)}
          value={form.name}
          maxLength={100}
          disabled={saving}
          onChange={(event) => set("name", event.target.value)}
        />
      </FormField>
      <ColorField
        id="account-color"
        value={form.color}
        error={errors.color}
        disabled={saving}
        onChange={(color) => set("color", color)}
      />
      {account && (
        <FormField id="account-balance" label="Saldo actual">
          <Input id="account-balance" value={formatGs(account.currentBalance)} readOnly disabled />
        </FormField>
      )}
      <div className="flex flex-col gap-1.5">
        <Label>
          <Checkbox
            checked={form.isPrimary}
            disabled={saving}
            onCheckedChange={(checked) => set("isPrimary", checked)}
          />
          Cuenta principal
        </Label>
        <p className="text-xs text-muted-foreground">
          Queda preseleccionada al filtrar movimientos y al cargar uno nuevo. Podés marcar más de
          una: se usa la primera por orden alfabético.
        </p>
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={saving}>
          {saving && <LoaderCircle className="animate-spin" />}
          {account ? "Guardar" : saving ? "Creando..." : "Crear"}
        </Button>
        <DialogClose render={<Button type="button" variant="outline" disabled={saving} />}>
          Cancelar
        </DialogClose>
      </div>
    </form>
  );
}

/**
 * «Eliminar cuenta»: says what goes with it (fixes spec 7.9). Its movements
 * are deleted, and so is the other leg of its transfers (fixes spec 7.8).
 */
function DeleteAccountDialog({
  account,
  onClose,
  onDeleted,
}: {
  account: AccountResponse | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [summary, setSummary] = useState<{
    id: string;
    data?: AccountDeletionSummaryResponse;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!account) return;

    let cancelled = false;
    financesApi.accountDeletionSummary(account.id).then(
      (data) => !cancelled && setSummary({ id: account.id, data }),
      (error: unknown) => !cancelled && setSummary({ id: account.id, error: errorText(error) }),
    );

    return () => {
      cancelled = true;
    };
  }, [account]);

  const current = summary?.id === account?.id ? summary : null;
  const counts = current?.data;

  return (
    <ConfirmDeleteDialog
      open={account !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar cuenta"
      description={`¿Estás seguro de que deseas eliminar la cuenta "${account?.name ?? ""}"?`}
      confirmLabel="Eliminar cuenta"
      onConfirm={async () => {
        if (!account) return;

        await financesApi.deleteAccount(account.id);
        onDeleted();
      }}
    >
      {account && counts ? (
        <>
          <RecordSummary
            lines={[
              ["Saldo actual", formatGs(account.currentBalance)],
              ["Movimientos", counts.movementCount],
              ["Transferencias con otras cuentas", counts.transferCount],
            ]}
          />
          {counts.movementCount > 0 && (
            <Alert>
              <Info />
              <AlertTitle>
                {counts.movementCount === 1
                  ? "Se elimina también su movimiento"
                  : `Se eliminan también sus ${counts.movementCount} movimientos`}
              </AlertTitle>
              <AlertDescription>
                El saldo deja de contar en el patrimonio y no se puede deshacer.
                {counts.transferCount > 0 &&
                  (counts.transferCount === 1
                    ? " La transferencia también se elimina de la otra cuenta."
                    : ` Las ${counts.transferCount} transferencias también se eliminan de la otra cuenta.`)}
              </AlertDescription>
            </Alert>
          )}
        </>
      ) : current?.error ? (
        <FormError title="No se pudo cargar la cuenta" message={current.error} />
      ) : (
        <PagePending />
      )}
    </ConfirmDeleteDialog>
  );
}
