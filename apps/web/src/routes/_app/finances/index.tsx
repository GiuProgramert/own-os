import { createFileRoute } from "@tanstack/react-router";
import { AppPage } from "@/components/app-layout";

export const Route = createFileRoute("/_app/finances/")({
  component: Dashboard,
});

function Dashboard() {
  return (
    <AppPage title="Dashboard">
      <p className="grid flex-1 place-items-center rounded-xl border border-dashed border-input text-sm text-muted-foreground">
        Todavía no hay nada acá.
      </p>
    </AppPage>
  );
}
