import type { LinkProps } from "@tanstack/react-router";
import {
  Bell,
  CalendarDays,
  Folder,
  NotebookPen,
  Repeat,
  Settings,
  SquareCheckBig,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

/** A page of this app, or '#' if it doesn't exist yet. */
export type MenuHref = NonNullable<LinkProps["to"]> | "#";

export interface AppMenuItem {
  label: string;
  icon: LucideIcon;
  /** Color class of the icon, written out in full so that Tailwind finds it. */
  iconClass: string;
  href: MenuHref;
}

/** A link to a page of an app, in its sidebar or its bottom bar (`AppLayout`). */
export interface AppNavLink {
  label: string;
  icon: LucideIcon;
  href: MenuHref;
}

/** A titled group of links in the sidebar of an app (`AppLayout`). */
export interface AppSidebarSection {
  title: string;
  items: AppNavLink[];
}

/**
 * The app's links in its bottom bar on mobile (`AppLayout`), between "Apps" (the home page)
 * and "More" (every link of the sidebar). Pick the most used pages, which should also be
 * in the sidebar.
 */
export interface AppBottomNav {
  /** Left of `main`. */
  start?: AppNavLink;
  /** Highlighted button in the middle. */
  main: AppNavLink;
  /** Right of `main`. */
  end?: AppNavLink;
}

/** The apps on the home page, in display order. Edit this list to change the menu. */
export const APP_MENU = {
  tasks: { label: "Tasks", icon: SquareCheckBig, iconClass: "text-chart-1", href: "#" },
  notes: { label: "Notes", icon: NotebookPen, iconClass: "text-chart-2", href: "#" },
  calendar: { label: "Calendar", icon: CalendarDays, iconClass: "text-chart-4", href: "#" },
  finances: { label: "Finances", icon: Wallet, iconClass: "text-chart-3", href: "/finances" },
  habits: { label: "Habits", icon: Repeat, iconClass: "text-chart-4", href: "#" },
  files: { label: "Files", icon: Folder, iconClass: "text-chart-1", href: "#" },
  contacts: { label: "Contacts", icon: Users, iconClass: "text-chart-2", href: "#" },
  notifications: {
    label: "Notifications",
    icon: Bell,
    iconClass: "text-chart-5",
    href: "/notifications",
  },
  settings: { label: "Settings", icon: Settings, iconClass: "text-muted-foreground", href: "#" },
} satisfies Record<string, AppMenuItem>;
