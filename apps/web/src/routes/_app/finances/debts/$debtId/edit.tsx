import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { DebtForm } from "@/components/finances/debt-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";

export const Route = createFileRoute("/_app/finances/debts/$debtId/edit")({
  loader: async ({ params }) => {
    const [detail, types] = await Promise.all([
      financesApi.debt(params.debtId),
      financesApi.movementTypes(),
    ]);

    return { debt: detail.debt, types: types.types };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: EditDebt,
});

/** «Editar deuda»: the kind can't change; the finished mark is changed from the detail. */
function EditDebt() {
  const router = useRouter();
  const { debt, types } = Route.useLoaderData();
  const detailHref = `/finances/debts/${debt.id}`;
  const back = () => router.history.push(detailHref);

  return (
    <AppPage title="Editar deuda" back={<BackLink href={detailHref} onClick={back} />}>
      <DebtForm types={types} debt={debt} onSaved={back} onCancel={back} />
    </AppPage>
  );
}
