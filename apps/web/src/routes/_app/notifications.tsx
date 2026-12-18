import { createFileRoute } from "@tanstack/react-router";
import { Smartphone } from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import {
  APP_MENU,
  type AppBottomNav,
  type AppNavLink,
  type AppSidebarSection,
} from "@/lib/app-menu";

export const Route = createFileRoute("/_app/notifications")({
  component: NotificationsApp,
});

const DEVICES: AppNavLink = { label: "Devices", icon: Smartphone, href: "/notifications" };

const SECTIONS: AppSidebarSection[] = [{ title: "Menu", items: [DEVICES] }];

const BOTTOM_NAV: AppBottomNav = { main: DEVICES };

function NotificationsApp() {
  return <AppLayout app={APP_MENU.notifications} sections={SECTIONS} bottomNav={BOTTOM_NAV} />;
}
