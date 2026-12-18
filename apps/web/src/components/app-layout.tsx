import { useState, type ReactNode } from "react";
import { Outlet, useMatchRoute } from "@tanstack/react-router";
import { Ellipsis, LayoutGrid, type LucideIcon } from "lucide-react";
import { MenuLink } from "@/components/menu-link";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";
import { SidebarUserMenu } from "@/components/user-menu";
import type {
  AppBottomNav,
  AppMenuItem,
  AppNavLink,
  AppSidebarSection,
  MenuHref,
} from "@/lib/app-menu";

interface AppLayoutProps {
  /** Entry of `APP_MENU`: gives the name, the icon and the app's first page. */
  app: AppMenuItem;
  sections: AppSidebarSection[];
  /** The app's links in the bottom bar on mobile. */
  bottomNav: AppBottomNav;
}

/**
 * Interface of an app: its sidebar next to its pages on desktop
 * (design/pages/app-layout.pen), and a bottom bar on mobile whose "More" button
 * opens the sidebar's links in a sheet. Use it as the component of the app's
 * layout route; each page under it renders an `AppPage`.
 */
export function AppLayout({ app, sections, bottomNav }: AppLayoutProps) {
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <aside className="sticky top-0 hidden h-svh w-64 shrink-0 flex-col gap-4 border-r border-sidebar-border bg-sidebar p-2 text-sidebar-foreground md:flex">
        <SidebarContent app={app} sections={sections} />
      </aside>

      <header className="flex h-16 shrink-0 items-center gap-2 border-b px-4 md:hidden">
        <app.icon aria-hidden className={app.iconClass} />
        <span className="truncate font-semibold">{app.label}</span>
      </header>

      {/* On mobile the bottom padding keeps the end of the page above the bottom bar. */}
      <main className="flex min-w-0 flex-1 flex-col gap-4 p-4 pb-[calc(6rem+env(safe-area-inset-bottom))] md:gap-6 md:p-6">
        <Outlet />
      </main>

      <BottomNav app={app} sections={sections} bottomNav={bottomNav} />
    </div>
  );
}

const BOTTOM_LINK_CLASS =
  "flex min-w-0 flex-1 flex-col items-center justify-center gap-1 rounded-lg text-xs text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset data-[status=active]:font-medium data-[status=active]:text-foreground";

/** Bottom bar on mobile, like a phone app's: Apps, the app's links and More. */
function BottomNav({ app, sections, bottomNav }: AppLayoutProps) {
  const [moreOpen, setMoreOpen] = useState(false);
  const matchRoute = useMatchRoute();
  const { start, main, end } = bottomNav;

  // "More" is the current tab when the page has no button of its own in the bar.
  const barLinks = [start, main, end].filter((link) => link !== undefined);
  const isOnBarPage = barLinks.some(
    ({ href }) => href !== "#" && matchRoute({ to: href, fuzzy: href !== app.href }) !== false,
  );
  const isMoreActive = moreOpen || !isOnBarPage;

  return (
    <nav
      aria-label={`${app.label} navigation`}
      className="fixed inset-x-0 bottom-0 z-40 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      <div className="flex h-16 items-stretch gap-1 px-2">
        <MenuLink href="/" exact className={BOTTOM_LINK_CLASS}>
          <LayoutGrid aria-hidden className="size-5" />
          <span>Apps</span>
        </MenuLink>
        {start && <BottomLink app={app} link={start} />}
        <MainBottomLink app={app} link={main} />
        {end && <BottomLink app={app} link={end} />}

        <Sheet open={moreOpen} onOpenChange={setMoreOpen}>
          <SheetTrigger
            className={BOTTOM_LINK_CLASS}
            data-status={isMoreActive ? "active" : undefined}
          >
            <Ellipsis aria-hidden className="size-5" />
            <span>More</span>
          </SheetTrigger>
          <SheetContent
            side="bottom"
            showCloseButton={false}
            aria-label={`${app.label} menu`}
            className="max-h-[85svh] gap-2 rounded-t-2xl bg-sidebar p-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))] text-sidebar-foreground"
          >
            <SidebarContent app={app} sections={sections} onNavigate={() => setMoreOpen(false)} />
          </SheetContent>
        </Sheet>
      </div>
    </nav>
  );
}

interface BottomLinkProps {
  app: AppMenuItem;
  link: AppNavLink;
}

function BottomLink({ app, link: { label, icon: Icon, href } }: BottomLinkProps) {
  return (
    <MenuLink href={href} exact={href === app.href} className={BOTTOM_LINK_CLASS}>
      <Icon aria-hidden className="size-5" />
      <span className="max-w-full truncate px-1">{label}</span>
    </MenuLink>
  );
}

/** The highlighted button in the middle of the bar, with its label only for screen readers. */
function MainBottomLink({ app, link: { label, icon: Icon, href } }: BottomLinkProps) {
  return (
    <MenuLink
      href={href}
      exact={href === app.href}
      aria-label={label}
      className="group flex flex-1 items-center justify-center outline-none"
    >
      <span className="grid h-11 w-14 place-items-center rounded-2xl bg-primary text-primary-foreground shadow-sm transition-shadow group-hover:bg-primary/90 group-focus-visible:ring-2 group-focus-visible:ring-ring group-focus-visible:ring-offset-2 group-focus-visible:ring-offset-background group-data-[status=active]:ring-4 group-data-[status=active]:ring-primary/25">
        <Icon aria-hidden className="size-6" />
      </span>
    </MenuLink>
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

interface SidebarContentProps {
  app: AppMenuItem;
  sections: AppSidebarSection[];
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
