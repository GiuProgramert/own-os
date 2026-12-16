import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { DebtForm } from "@/components/finances/debt-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";

export const Route = createFileRoute("/_app/finances/debts/new")({
  loader: async () => financesApi.movementTypes(),
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: NewDebt,
});

/** «Nueva deuda»: full page, it's a long form. */
function NewDebt() {
  const router = useRouter();
  const { types } = Route.useLoaderData();
  const back = () => router.history.push("/finances/debts");

  return (
    <AppPage
      title="Nueva deuda"
      back={<BackLink href="/finances/debts" onClick={back} />}
      description="Un servicio (luz, internet, alquiler) o una compra en cuotas."
    >
      <DebtForm
        types={types}
        onSaved={(debt) =>
          void router.navigate({ to: "/finances/debts/$debtId", params: { debtId: debt.id } })
        }
        onCancel={back}
      />
    </AppPage>
  );
}
