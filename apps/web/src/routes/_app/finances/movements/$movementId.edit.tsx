import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { MovementForm } from "@/components/finances/movement-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";
import { safeFinancesReturn } from "@/lib/finances/navigation";

interface EditMovementSearch {
  /** Page to return to after saving: only Finances pages are accepted. */
  returnTo?: string;
}

export const Route = createFileRoute("/_app/finances/movements/$movementId/edit")({
  validateSearch: (search: Record<string, unknown>): EditMovementSearch => ({
    returnTo: safeFinancesReturn(search.returnTo),
  }),
  loader: async ({ params }) => {
    const [movement, accounts, types] = await Promise.all([
      financesApi.movement(params.movementId),
      financesApi.accounts(),
      financesApi.movementTypes(),
    ]);
    // A transfer leg is edited as a transfer, from the list.
    if (movement.transferId) {
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw redirect({ to: "/finances/movements", search: { account: movement.account.id } });
    }

    return { movement, accounts, types };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: EditMovement,
});

/** «Editar movimiento»: only its six fields are written (spec 6.16). */
function EditMovement() {
  const router = useRouter();
  const { returnTo } = Route.useSearch();
  const { movement, accounts, types } = Route.useLoaderData();
  const backHref = returnTo ?? `/finances/movements?account=${movement.account.id}`;
  const back = () => router.history.push(backHref);

  return (
    <AppPage title="Editar movimiento" back={<BackLink href={backHref} onClick={back} />}>
      <MovementForm
        accounts={accounts}
        types={types.types}
        canCreateTypes={types.canManage}
        movement={movement}
        onSaved={back}
        onCancel={back}
      />
    </AppPage>
  );
}
