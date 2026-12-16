import { useEffect, useState } from "react";
import type { AccountDeletionSummaryResponse } from "@repo/shared";
import { Info } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { FormError, PagePending } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatGs } from "@/lib/finances/format";

/**
 * «Eliminar cuenta»: says what goes with it (fixes spec 7.9). Its movements
 * are deleted, and so is the other leg of its transfers (fixes spec 7.8).
 */
export function DeleteAccountDialog({
  account,
  kind,
  onClose,
  onDeleted,
}: {
  account: { id: string; name: string; currentBalance: number } | null;
  /** A bank account or an investment: only the wording changes. */
  kind: "account" | "investment";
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
  const title = kind === "account" ? "Eliminar cuenta" : "Eliminar inversión";
  const noun = kind === "account" ? "la cuenta" : "la inversión";
  const counts = current?.data;

  return (
    <ConfirmDeleteDialog
      open={account !== null}
      onOpenChange={(open) => !open && onClose()}
      title={title}
      description={`¿Estás seguro de que deseas eliminar ${noun} "${account?.name ?? ""}"?`}
      confirmLabel={title}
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
