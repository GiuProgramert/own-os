import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { logout } from '@/lib/auth';

// These menus only work in the pages of _app/, which have a logged-in user.
const appRoute = getRouteApi('/_app');

/** Round button with the user's initial, for the top bar (design/pages/home.pen). */
export function UserMenu() {
  const { user } = appRoute.useRouteContext();
  const { status, handleLogout } = useLogout();

  return (
    <div className="flex items-center gap-2">
      {status === 'error' && <LogoutError />}
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={status === 'pending'}
          render={
            <Button
              variant="ghost"
              size="icon-lg"
              className="rounded-full bg-muted bg-clip-border font-semibold hover:bg-accent"
              aria-label="User menu"
            />
          }
        >
          {user.email.charAt(0).toUpperCase()}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" sideOffset={8} className="w-60">
          <DropdownMenuGroup>
            <DropdownMenuLabel className="truncate py-2 pl-8">{user.email}</DropdownMenuLabel>
          </DropdownMenuGroup>
          <DropdownMenuSeparator />
          <UserMenuItems onLogout={handleLogout} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

/** Row with the user's email, for the bottom of a sidebar (design/pages/app-layout.pen). */
export function SidebarUserMenu() {
  const { user } = appRoute.useRouteContext();
  const { status, handleLogout } = useLogout();

  return (
    <div className="flex flex-col gap-2">
      {status === 'error' && <LogoutError />}
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={status === 'pending'}
          className="flex w-full items-center justify-between gap-2 rounded-lg p-2 text-sm font-medium outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring disabled:opacity-50 aria-expanded:bg-sidebar-accent"
        >
          <span className="truncate">{user.email}</span>
          <ChevronsUpDown aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        </DropdownMenuTrigger>
        <DropdownMenuContent side="top">
          <UserMenuItems onLogout={handleLogout} />
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}

function useLogout() {
  const navigate = useNavigate();
  const [status, setStatus] = useState<'idle' | 'pending' | 'error'>('idle');

  async function handleLogout() {
    setStatus('pending');
    try {
      await logout();
      await navigate({ to: '/login' });
    } catch {
      setStatus('error');
    }
  }

  return { status, handleLogout };
}

function UserMenuItems({ onLogout }: { onLogout: () => Promise<void> }) {
  return (
    <>
      <DropdownMenuItem className="py-1.5 pl-8" render={<Link to="/about" />}>
        About
      </DropdownMenuItem>
      <DropdownMenuItem className="py-1.5 pl-8" onClick={() => void onLogout()}>
        Log out
      </DropdownMenuItem>
    </>
  );
}

function LogoutError() {
  return (
    <p role="alert" className="text-sm text-destructive">
      Couldn't log out. Try again.
    </p>
  );
}
