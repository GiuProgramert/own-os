import { createFileRoute, useRouter } from "@tanstack/react-router";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { InvestmentForm } from "@/components/finances/investment-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";

export const Route = createFileRoute("/_app/finances/investments/$investmentId/edit")({
  loader: async ({ params }) => {
    const [detail, accounts] = await Promise.all([
      financesApi.investment(params.investmentId),
      financesApi.accounts(),
    ]);

    return { investment: detail.investment, accounts };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: EditInvestment,
});

/** «Editar inversión»: the kind can't change, and editing moves no money. */
function EditInvestment() {
  const router = useRouter();
  const { investment, accounts } = Route.useLoaderData();
  const detailHref = `/finances/investments/${investment.id}`;
  const back = () => router.history.push(detailHref);

  return (
    <AppPage title="Editar inversión" back={<BackLink href={detailHref} onClick={back} />}>
      <InvestmentForm accounts={accounts} investment={investment} onSaved={back} onCancel={back} />
    </AppPage>
  );
}
