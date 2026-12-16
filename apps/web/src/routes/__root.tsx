import { createRootRoute, Link, Outlet } from "@tanstack/react-router";

// Wraps every page. The navigation is in _app.tsx: login and similar pages
// don't have it.
export const Route = createRootRoute({
  component: Outlet,
  notFoundComponent: NotFound,
});

function NotFound() {
  return (
    <main className="grid min-h-svh place-content-center gap-4 p-8">
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link to="/" className="underline">
        Back home
      </Link>
    </main>
  );
}
