import { createRootRoute, Link, Outlet } from '@tanstack/react-router';

export const Route = createRootRoute({
  component: RootLayout,
  notFoundComponent: NotFound,
});

// Link adds the "active" class when its route matches the current URL.
const navLinkClass = 'hover:underline [&.active]:font-bold';

// Layout shared by every page: the matched route renders in <Outlet />.
function RootLayout() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="w-full max-w-2xl p-8">
        <nav className="mb-6 flex gap-4">
          <Link to="/" className={navLinkClass}>
            Home
          </Link>
          <Link to="/about" className={navLinkClass}>
            About
          </Link>
        </nav>
        <main className="space-y-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function NotFound() {
  return (
    <>
      <h1 className="text-3xl font-bold">Page not found</h1>
      <Link to="/" className="underline">
        Back home
      </Link>
    </>
  );
}
