import { createFileRoute, notFound, useRouter } from "@tanstack/react-router";
import { isUuid } from "@repo/shared";
import { AppPage } from "@/components/app-layout";
import { BackLink } from "@/components/finances/back-link";
import { InvestmentForm } from "@/components/finances/investment-form";
import { PageError, PagePending } from "@/components/finances/page-states";
import { financesApi } from "@/lib/finances/api";

interface NewInvestmentSearch {
  /** A bank account to convert into an investment («Convertir en inversión»). */
  convert?: string;
}

export const Route = createFileRoute("/_app/finances/investments/new")({
  validateSearch: (search: Record<string, unknown>): NewInvestmentSearch => ({
    convert: isUuid(search.convert) ? search.convert : undefined,
  }),
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const accounts = await financesApi.accounts();
    const convertAccount = deps.convert
      ? accounts.find((account) => account.id === deps.convert && account.kind === "bank")
      : undefined;

    // Converting an account that isn't one of the user's bank accounts: not found.
    // eslint-disable-next-line @typescript-eslint/only-throw-error
    if (deps.convert && !convertAccount) throw notFound();

    return { accounts, convertAccount };
  },
  pendingComponent: PagePending,
  errorComponent: PageError,
  component: NewInvestment,
});

/** «Nueva inversión» or «Convertir en inversión» (spec 5.12): full page, a long form. */
function NewInvestment() {
  const router = useRouter();
  const { accounts, convertAccount } = Route.useLoaderData();
  const backHref = convertAccount ? "/finances/accounts" : "/finances/investments";
  const back = () => router.history.push(backHref);

  return (
    <AppPage
      title={convertAccount ? "Convertir en inversión" : "Nueva inversión"}
      back={<BackLink href={backHref} onClick={back} />}
      description={
        convertAccount
          ? `«${convertAccount.name}» pasa a ser una inversión: conserva sus movimientos y su saldo, y no se mueve dinero.`
          : "Un CDA nuevo mueve el capital desde la cuenta de origen el día de inicio."
      }
    >
      <InvestmentForm
        accounts={accounts}
        convertAccount={convertAccount}
        onSaved={() => void router.navigate({ to: "/finances/investments" })}
        onCancel={back}
      />
    </AppPage>
  );
}
