import { createFileRoute } from '@tanstack/react-router';
import { MenuLink } from '@/components/menu-link';
import { Card } from '@/components/ui/card';
import { APP_MENU, type AppMenuItem } from '@/lib/app-menu';
import { cn } from '@/lib/utils';

export const Route = createFileRoute('/_app/_home/')({
  component: Home,
});

/** App menu (design/pages/home.pen). Its entries are in src/lib/app-menu.ts. */
function Home() {
  return (
    <>
      <h1 className="sr-only">Apps</h1>
      <ul className="grid grid-cols-3 gap-x-2 gap-y-8 sm:grid-cols-4 sm:gap-x-8 sm:gap-y-10">
        {Object.values(APP_MENU).map((item) => (
          <li key={item.label} className="flex justify-center">
            <AppLink {...item} />
          </li>
        ))}
      </ul>
    </>
  );
}

function AppLink({ label, icon: Icon, iconClass, href }: AppMenuItem) {
  return (
    <MenuLink href={href} className="group flex flex-col items-center gap-3 outline-none">
      <Card className="size-22 items-center justify-center py-0 transition-all group-hover:bg-accent group-focus-visible:border-ring group-focus-visible:ring-3 group-focus-visible:ring-ring/50">
        <Icon aria-hidden className={cn('size-10', iconClass)} />
      </Card>
      <span className="text-center text-sm font-medium">{label}</span>
    </MenuLink>
  );
}
