import type { MovementResponse } from "@repo/shared";
import { Link } from "@tanstack/react-router";
import { ArrowLeftRight, Pencil, Trash2 } from "lucide-react";
import { ColorDot, ColorLabel } from "@/components/finances/color-dot";
import { RecordSummary } from "@/components/finances/record-summary";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { hasTime, longDayLabel } from "@/lib/finances/calendar";
import { formatGs } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

interface MovementDetailDialogProps {
  movement: MovementResponse | null;
  onClose: () => void;
  onEdit: (movement: MovementResponse) => void;
  onDelete: (movement: MovementResponse) => void;
}

/** A movement opened from the calendar (spec 5.6). */
export function MovementDetailDialog({
  movement,
  onClose,
  onEdit,
  onDelete,
}: MovementDetailDialogProps) {
  if (!movement) return <Dialog open={false} />;

  const time = hasTime(movement.date) ? movement.date.slice(11, 16) : "Sin hora";
  const signed = movement.type === "credit" ? movement.amount : -movement.amount;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ColorDot color={movement.movementType.color} className="size-3" />
            {movement.description}
          </DialogTitle>
          <DialogDescription>
            {longDayLabel(movement.date.slice(0, 10))} · {time}
          </DialogDescription>
        </DialogHeader>
        <p
          className={cn(
            "text-2xl font-medium",
            movement.type === "credit" ? "text-chart-3" : "text-destructive",
          )}
        >
          {formatGs(signed, { signed: true })}
        </p>
        <RecordSummary
          lines={[
            [
              "Cuenta",
              <ColorLabel
                key="account"
                color={movement.account.color}
                name={movement.account.name}
              />,
            ],
            [
              "Tipo de movimiento",
              <ColorLabel
                key="type"
                color={movement.movementType.color}
                name={movement.movementType.name}
              />,
            ],
            ["Naturaleza", movement.type === "credit" ? "Crédito" : "Débito"],
          ]}
        />
        {movement.transferId && (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <ArrowLeftRight className="size-4" />
            Transferencia
          </p>
        )}
        {movement.debt && (
          <p className="text-sm">
            Pago de{" "}
            <Link
              to="/finances/debts/$debtId"
              params={{ debtId: movement.debt.id }}
              className="text-primary underline-offset-4 hover:underline"
            >
              {movement.debt.name}
            </Link>
          </p>
        )}
        <div className="flex gap-2">
          <Button onClick={() => onEdit(movement)}>
            <Pencil />
            Editar
          </Button>
          <Button variant="destructive" onClick={() => onDelete(movement)}>
            <Trash2 />
            Eliminar
          </Button>
          <DialogClose render={<Button variant="outline" className="ml-auto" />}>
            Cerrar
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
