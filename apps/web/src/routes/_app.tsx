import { createFileRoute, Outlet, redirect } from '@tanstack/react-router';
import { getCurrentUser } from '@/lib/auth';

// Pages in _app/ need a logged-in user. "_app" isn't part of the URL. The check
// runs on every navigation, so an expired session is noticed. The layouts are
// below it: _home.tsx for the home page, and one per app (AppLayout).
export const Route = createFileRoute('/_app')({
  beforeLoad: async ({ location }) => {
    const user = await getCurrentUser();
    if (!user) {
      // The router expects redirects to be thrown, and they aren't Error objects.
      // eslint-disable-next-line @typescript-eslint/only-throw-error
      throw redirect({
        to: '/login',
        search: { redirect: location.href === '/' ? undefined : location.href },
      });
    }
    return { user };
  },
  component: Outlet,
});
