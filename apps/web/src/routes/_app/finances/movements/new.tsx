import { createFileRoute, useRouter } from "@tanstack/react-router";
import { isUuid } from "@repo/shared";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { MovementForm } from "@/components/finances/movement-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";

interface NewMovementSearch {
  /** Account of the movements filter the form was opened from. */
  account?: string;
}

export const Route = createFileRoute("/_app/finances/movements/new")({
  validateSearch: (search: Record<string, unknown>): NewMovementSearch => ({
    account: isUuid(search.account) ? search.account : undefined,
  }),
  loader: async () => {
    const [accounts, types] = await Promise.all([
      financesApi.accounts(),
      financesApi.movementTypes(),
    ]);

    return { accounts, types };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: NewMovement,
});

/** «Nuevo movimiento»: full page, it's a long form (design/pages/finances-movements.pen). */
function NewMovement() {
  const router = useRouter();
  const search = Route.useSearch();
  const { accounts, types } = Route.useLoaderData();

  // The filter's account, or else the primary one (spec 5.5).
  const fromFilter = accounts.find((account) => account.id === search.account);
  const primary = accounts.find((account) => account.isPrimary && account.kind === "bank");
  const account = fromFilter ?? primary;
  const backHref = `/finances/movements?account=${search.account ?? "all"}`;
  const back = () => router.history.push(backHref);

  return (
    <AppPage
      title="Nuevo movimiento"
      back={<BackLink href={backHref} onClick={back} />}
      description={
        fromFilter
          ? `Se carga en ${fromFilter.name}, la cuenta del filtro desde el que lo abriste.`
          : primary
            ? `Se carga en ${primary.name}, tu cuenta principal.`
            : undefined
      }
    >
      <MovementForm
        accounts={accounts}
        types={types.types}
        canCreateTypes={types.canManage}
        defaultAccountId={account?.id}
        // Back to the movements of the account it was created in (spec 5.5).
        onSaved={(movement) =>
          void router.navigate({
            to: "/finances/movements",
            search: { account: movement.account.id },
          })
        }
        onCancel={back}
      />
    </AppPage>
  );
}
