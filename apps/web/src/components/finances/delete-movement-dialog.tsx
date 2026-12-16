import { Info } from "lucide-react";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { RecordSummary } from "@/components/finances/record-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { financesApi } from "@/lib/finances/api";
import { formatGs } from "@/lib/finances/format";

/** What the confirmation shows of a movement. */
interface DeletableMovement {
  id: string;
  description: string;
  amount: number;
  accountName: string;
  /** Name of the debt it pays, if it's a payment. */
  debtName: string | null;
}

/** «Eliminar movimiento» (not for transfer legs); warns when it's a debt payment. */
export function DeleteMovementDialog({
  movement,
  onClose,
  onDeleted,
}: {
  movement: DeletableMovement | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const lines: [string, string][] = movement
    ? [
        ["Descripción", movement.description],
        ["Monto", formatGs(movement.amount)],
        ["Cuenta", movement.accountName],
      ]
    : [];

  if (movement?.debtName) lines.push(["Pago de la deuda", movement.debtName]);

  return (
    <ConfirmDeleteDialog
      open={movement !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar movimiento"
      description="¿Estás seguro de que deseas eliminar el siguiente movimiento?"
      onConfirm={async () => {
        if (!movement) return;

        await financesApi.deleteMovement(movement.id);
        onDeleted();
      }}
    >
      {movement && (
        <>
          <RecordSummary lines={lines} />
          {movement.debtName && (
            <Alert>
              <Info />
              <AlertTitle>Es el pago de una deuda</AlertTitle>
              <AlertDescription>
                Al eliminarlo, «{movement.debtName}» recalcula sus cuotas y su próximo vencimiento.
                El saldo de la cuenta se corrige solo.
              </AlertDescription>
            </Alert>
          )}
        </>
      )}
    </ConfirmDeleteDialog>
  );
}
