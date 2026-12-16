import { createFileRoute, Link, Outlet } from "@tanstack/react-router";
import { UserMenu } from "@/components/user-menu";

// Layout of the pages outside any app: the home page and About. "_home" isn't
// part of the URL.
export const Route = createFileRoute("/_app/_home")({
  component: HomeLayout,
});

function HomeLayout() {
  return (
    <div className="flex min-h-svh flex-col">
      <header className="flex h-16 items-center justify-between px-4 sm:px-6">
        <Link to="/" className="font-semibold">
          own-os
        </Link>
        <UserMenu />
      </header>
      <main className="mx-auto w-full max-w-180 px-4 py-10 sm:px-6 sm:py-24">
        <Outlet />
      </main>
    </div>
  );
}
