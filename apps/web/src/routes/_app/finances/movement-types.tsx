import { useEffect, useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import type { MovementTypeResponse, MovementTypeUsageResponse } from "@repo/shared";
import { Info, Lock, Pencil, Plus, Tags, Trash2 } from "lucide-react";
import { AppPage } from "@/components/app-layout";
import { ColorDot } from "@/components/finances/color-dot";
import { ConfirmDeleteDialog } from "@/components/finances/confirm-delete-dialog";
import { EmptyState } from "@/components/finances/empty-state";
import {
  ListCard,
  ListCards,
  ListTable,
  RowActionButtons,
  type RowAction,
} from "@/components/finances/list-layout";
import { MovementTypeDialog } from "@/components/finances/movement-type-dialog";
import { FormError, PageError, PagePending } from "@/components/finances/page-states";
import { RecordSummary } from "@/components/finances/record-summary";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { errorText, financesApi } from "@/lib/finances/api";
import { formatGs, formatInstantDay } from "@/lib/finances/format";

export const Route = createFileRoute("/_app/finances/movement-types")({
  loader: () => financesApi.movementTypes(),
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: MovementTypes,
});

type DialogState =
  | { kind: "create" }
  | { kind: "edit"; type: MovementTypeResponse }
  | { kind: "delete"; type: MovementTypeResponse }
  | null;

/**
 * «Tipos de movimiento» (spec 5.4, design/pages/finances-movement-types.pen).
 * Only the app owner can change the catalogue; everyone else sees it read-only
 * (fixes spec 7.10).
 */
function MovementTypes() {
  const router = useRouter();
  const { canManage, types } = Route.useLoaderData();
  const [dialog, setDialog] = useState<DialogState>(null);
  const reload = () => void router.invalidate();

  const actions = (type: MovementTypeResponse): RowAction[] =>
    canManage && !type.isSystem
      ? [
          { label: "Editar tipo", icon: Pencil, onClick: () => setDialog({ kind: "edit", type }) },
          {
            label: "Eliminar tipo",
            icon: Trash2,
            destructive: true,
            onClick: () => setDialog({ kind: "delete", type }),
          },
        ]
      : [];

  return (
    <AppPage
      title="Tipos de movimiento"
      description="Catálogo compartido por todos los usuarios para clasificar movimientos, presupuestos y deudas."
      actions={
        canManage && (
          <Button onClick={() => setDialog({ kind: "create" })}>
            <Plus />
            Nuevo tipo
          </Button>
        )
      }
    >
      {!canManage && (
        <Alert>
          <Info />
          <AlertTitle>Solo lectura</AlertTitle>
          <AlertDescription>
            El catálogo lo administra el dueño de la app. Podés usar estos tipos en tus movimientos,
            presupuestos y deudas, pero no crearlos, editarlos ni eliminarlos.
          </AlertDescription>
        </Alert>
      )}

      {types.length === 0 ? (
        <EmptyState icon={Tags}>No hay tipos aún.</EmptyState>
      ) : (
        <>
          <ListTable>
            <TableHeader>
              <TableRow>
                <TableHead>Nombre</TableHead>
                <TableHead>Descripción</TableHead>
                <TableHead>Creado</TableHead>
                <TableHead>Actualizado</TableHead>
                {canManage && <TableHead className="w-0">Acciones</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {types.map((type) => (
                <TableRow key={type.id}>
                  <TableCell>
                    <TypeName type={type} />
                  </TableCell>
                  <TableCell className="max-w-xs whitespace-normal text-muted-foreground">
                    {type.description}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatInstantDay(type.createdAt)}
                  </TableCell>
                  <TableCell className="text-muted-foreground">
                    {formatInstantDay(type.updatedAt)}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      {type.isSystem ? (
                        <span className="flex items-center gap-1.5 px-2 text-xs text-muted-foreground">
                          <Lock aria-hidden className="size-3.5" />
                          Protegido
                        </span>
                      ) : (
                        <RowActionButtons actions={actions(type)} />
                      )}
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </ListTable>

          <ListCards>
            {types.map((type) => (
              <ListCard key={type.id} actions={actions(type)} className="gap-1">
                <span className="flex items-center gap-2 pr-8 font-medium">
                  <ColorDot color={type.color} />
                  {type.name}
                </span>
                <p className="text-xs text-muted-foreground">
                  {[type.description, type.excludeFromExpenseCharts && "Excluido de gráficos"]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              </ListCard>
            ))}
          </ListCards>
        </>
      )}

      <MovementTypeDialog
        open={dialog?.kind === "create" || dialog?.kind === "edit"}
        onOpenChange={(open) => !open && setDialog(null)}
        type={dialog?.kind === "edit" ? dialog.type : undefined}
        onSaved={reload}
      />
      <DeleteMovementTypeDialog
        type={dialog?.kind === "delete" ? dialog.type : null}
        onClose={() => setDialog(null)}
        onDeleted={reload}
      />
    </AppPage>
  );
}

function TypeName({ type }: { type: MovementTypeResponse }) {
  return (
    <span className="flex items-center gap-2 font-medium">
      <ColorDot color={type.color} />
      {type.name}
      {type.excludeFromExpenseCharts && <Badge variant="outline">Excluido de gráficos</Badge>}
      {type.isSystem && <Badge variant="secondary">Sistema</Badge>}
    </span>
  );
}

/**
 * Deleting a type: blocked while movements or debts use it; otherwise warns
 * that the user's budget of the type goes with it (fixes spec 7.10).
 */
function DeleteMovementTypeDialog({
  type,
  onClose,
  onDeleted,
}: {
  type: MovementTypeResponse | null;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [usage, setUsage] = useState<{
    id: string;
    data?: MovementTypeUsageResponse;
    error?: string;
  } | null>(null);

  useEffect(() => {
    if (!type) return;

    let cancelled = false;
    financesApi.movementTypeUsage(type.id).then(
      (data) => !cancelled && setUsage({ id: type.id, data }),
      (error: unknown) => !cancelled && setUsage({ id: type.id, error: errorText(error) }),
    );

    return () => {
      cancelled = true;
    };
  }, [type]);

  const current = usage?.id === type?.id ? usage : null;
  const data = current?.data;
  const summary = data && (
    <RecordSummary
      lines={[
        ["Movimientos que lo usan", data.movementCount],
        ["Deudas que lo usan", data.debtCount],
        ["Presupuestos", data.budget ? `1 (${formatGs(data.budget.amount)} por mes)` : 0],
      ]}
    />
  );

  if (type && data && (data.movementCount > 0 || data.debtCount > 0)) {
    const users = [
      data.movementCount > 0 &&
        `${data.movementCount} ${data.movementCount === 1 ? "movimiento" : "movimientos"}`,
      data.debtCount > 0 && `${data.debtCount} ${data.debtCount === 1 ? "deuda" : "deudas"}`,
    ]
      .filter(Boolean)
      .join(" y ");

    return (
      <Dialog open onOpenChange={(open) => !open && onClose()}>
        <DialogContent showCloseButton={false} className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>No se puede eliminar «{type.name}»</DialogTitle>
            <DialogDescription>
              Lo usan {users}. Cambiales el tipo antes de eliminarlo.
            </DialogDescription>
          </DialogHeader>
          {summary}
          <div>
            <DialogClose render={<Button variant="outline" />}>Entendido</DialogClose>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <ConfirmDeleteDialog
      open={type !== null}
      onOpenChange={(open) => !open && onClose()}
      title="Eliminar tipo de movimiento"
      description={`¿Estás seguro de que querés eliminar el tipo de movimiento "${type?.name ?? ""}"?`}
      confirmLabel="Eliminar tipo"
      onConfirm={async () => {
        if (!type) return;

        await financesApi.deleteMovementType(type.id);
        onDeleted();
      }}
    >
      {data ? (
        <>
          {summary}
          {data.budget && (
            <Alert>
              <Info />
              <AlertTitle>También se elimina tu presupuesto de «{type?.name}»</AlertTitle>
              <AlertDescription>
                Se borra con todo su histórico mensual. Si solo querés dejar de usarlo, pausá el
                presupuesto desde Presupuestos.
              </AlertDescription>
            </Alert>
          )}
        </>
      ) : current?.error ? (
        <FormError title="No se pudo cargar el tipo" message={current.error} />
      ) : (
        <PagePending />
      )}
    </ConfirmDeleteDialog>
  );
}
