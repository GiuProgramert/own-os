import { useState } from 'react';
import { createFileRoute, Link, Outlet, redirect } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { getCurrentUser, logout } from '@/lib/auth';

// Pages in _app/ need a logged-in user and share this layout. "_app" isn't part
// of the URL. The check runs on every navigation, so an expired session is noticed.
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    if (await getCurrentUser()) return;
    redirect({
      throw: true,
      to: '/login',
      search: { redirect: location.href === '/' ? undefined : location.href },
    });
  },
  component: AppLayout,
});

// Link adds the "active" class when its route matches the current URL.
const navLinkClass = 'hover:underline [&.active]:font-bold';

function AppLayout() {
  return (
    <div className="grid min-h-screen place-items-center">
      <div className="w-full max-w-2xl p-8">
        <nav className="mb-6 flex items-center gap-4">
          <Link to="/" className={navLinkClass}>
            Home
          </Link>
          <Link to="/about" className={navLinkClass}>
            About
          </Link>
          <LogoutButton />
        </nav>
        <main className="space-y-4">
          <Outlet />
        </main>
      </div>
    </div>
  );
}

function LogoutButton() {
  const navigate = Route.useNavigate();
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle');

  async function handleClick() {
    setStatus('pending');
    try {
      await logout();
      await navigate({ to: '/login' });
    } catch {
      setStatus('error');
    }
  }

  return (
    <div className="ml-auto flex items-center gap-2">
      {status === 'error' && (
        <p role="alert" className="text-sm text-destructive">
          Couldn't log out. Try again.
        </p>
      )}
      <Button
        variant="ghost"
        disabled={status === 'pending'}
        onClick={() => void handleClick()}
      >
        Log out
      </Button>
    </div>
  );
}
