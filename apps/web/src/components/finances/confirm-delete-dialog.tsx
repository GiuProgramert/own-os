import { useState, type ReactNode } from "react";
import { LoaderCircle, Trash2 } from "lucide-react";
import { FormError } from "@/components/finances/page-states";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { errorText } from "@/lib/finances/api";

interface ConfirmDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  /** The question, such as «¿Estás seguro…?». */
  description: ReactNode;
  confirmLabel?: string;
  /** Deletes the record; a thrown error is shown in the dialog. */
  onConfirm: () => Promise<void>;
  /** The record's summary and warnings. */
  children?: ReactNode;
}

/** Confirmation before deleting a record (spec 5.0, «Eliminación»). */
export function ConfirmDeleteDialog({ open, onOpenChange, ...props }: ConfirmDeleteDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent showCloseButton={false} className="sm:max-w-md">
        <ConfirmDeleteContent {...props} onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  );
}

function ConfirmDeleteContent({
  title,
  description,
  confirmLabel = "Eliminar",
  onConfirm,
  onClose,
  children,
}: Omit<ConfirmDeleteDialogProps, "open" | "onOpenChange"> & { onClose: () => void }) {
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function confirm() {
    setDeleting(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(errorText(err));
      setDeleting(false);
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{description}</DialogDescription>
      </DialogHeader>
      {children}
      <FormError title="No se pudo eliminar" message={error} />
      <div className="flex gap-2">
        <Button variant="destructive" disabled={deleting} onClick={() => void confirm()}>
          {deleting ? <LoaderCircle className="animate-spin" /> : <Trash2 />}
          {confirmLabel}
        </Button>
        <DialogClose render={<Button variant="outline" disabled={deleting} />}>
          Cancelar
        </DialogClose>
      </div>
    </div>
  );
}
