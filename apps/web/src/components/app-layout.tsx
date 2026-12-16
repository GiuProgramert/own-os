import { useState, type ReactNode } from "react";
import { Outlet } from "@tanstack/react-router";
import { LayoutGrid, Menu, type LucideIcon } from "lucide-react";
import { MenuLink } from "@/components/menu-link";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SidebarUserMenu } from "@/components/user-menu";
import type { AppMenuItem, AppSidebarSection, MenuHref } from "@/lib/app-menu";

interface AppLayoutProps {
  /** Entry of `APP_MENU`: gives the name, the icon and the app's first page. */
  app: AppMenuItem;
  sections: AppSidebarSection[];
}

/**
 * Interface of an app: its sidebar (a drawer on mobile) next to its pages
 * (design/pages/app-layout.pen). Use it as the component of the app's layout
 * route; each page under it renders an `AppPage`.
 */
export function AppLayout({ app, sections }: AppLayoutProps) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-4 border-r border-sidebar-border bg-sidebar p-2 text-sidebar-foreground md:flex">
        <SidebarContent app={app} sections={sections} />
      </aside>

      <header className="flex h-16 shrink-0 items-center gap-2 border-b pr-4 pl-2 md:hidden">
        <Sheet open={drawerOpen} onOpenChange={setDrawerOpen}>
          <SheetTrigger render={<Button variant="ghost" size="icon" aria-label="Open menu" />}>
            <Menu />
          </SheetTrigger>
          <SheetContent
            side="left"
            showCloseButton={false}
            aria-label={`${app.label} menu`}
            className="bg-sidebar p-2 text-sidebar-foreground data-[side=left]:w-64"
          >
            <SidebarContent app={app} sections={sections} onNavigate={() => setDrawerOpen(false)} />
          </SheetContent>
        </Sheet>
        <app.icon aria-hidden className={app.iconClass} />
        <span className="truncate font-semibold">{app.label}</span>
      </header>

      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 md:gap-6 md:p-6">
        <Outlet />
      </main>
    </div>
  );
}

interface AppPageProps {
  title: string;
  /** Line under the title. */
  description?: ReactNode;
  /** Buttons at the right of the title (below it on mobile). */
  actions?: ReactNode;
  /** Back link before the title, such as a `BackLink`. */
  back?: ReactNode;
  /** Next to the title, such as a view switch. */
  titleAddon?: ReactNode;
  children: ReactNode;
}

/** A page of an app: its title and content, inside `AppLayout`. */
export function AppPage({ title, description, actions, back, titleAddon, children }: AppPageProps) {
  return (
    <>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex min-w-0 flex-col gap-1">
          <div className="flex items-center gap-2">
            {back}
            <h1 className="text-2xl/9 font-medium">{title}</h1>
            {titleAddon}
          </div>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {children}
    </>
  );
}

interface SidebarContentProps extends AppLayoutProps {
  onNavigate?: () => void;
}

function SidebarContent({ app, sections, onNavigate }: SidebarContentProps) {
  return (
    <>
      <div className="flex items-center gap-2 p-2">
        <div className="grid size-8 shrink-0 place-items-center rounded-xl bg-sidebar-accent text-sidebar-accent-foreground">
          <app.icon aria-hidden className="size-4" />
        </div>
        <span className="truncate text-sm font-medium">{app.label}</span>
      </div>

      <nav aria-label={app.label} className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
        <SidebarLink label="All apps" icon={LayoutGrid} href="/" exact onClick={onNavigate} />
        {sections.map(({ title, items }) => (
          <div key={title} className="flex flex-col gap-0.5">
            <p className="p-2 text-xs font-medium text-muted-foreground">{title}</p>
            <ul aria-label={title} className="flex flex-col gap-0.5">
              {items.map((item) => (
                <li key={item.label}>
                  <SidebarLink
                    {...item}
                    // The app's first page is the parent of all the others.
                    exact={item.href === app.href}
                    onClick={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <SidebarUserMenu />
    </>
  );
}

interface SidebarLinkProps {
  label: string;
  icon: LucideIcon;
  href: MenuHref;
  exact: boolean;
  onClick?: () => void;
}

function SidebarLink({ label, icon: Icon, ...linkProps }: SidebarLinkProps) {
  return (
    <MenuLink
      className="flex items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none hover:bg-sidebar-accent focus-visible:ring-2 focus-visible:ring-sidebar-ring focus-visible:ring-inset data-[status=active]:bg-sidebar-accent"
      {...linkProps}
    >
      <Icon aria-hidden className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </MenuLink>
  );
}
