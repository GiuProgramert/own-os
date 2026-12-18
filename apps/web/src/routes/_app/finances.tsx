import { createFileRoute } from "@tanstack/react-router";
import {
  ArrowLeftRight,
  ChartPie,
  Gauge,
  Landmark,
  ReceiptText,
  Tags,
  TrendingUp,
} from "lucide-react";
import { AppLayout } from "@/components/app-layout";
import {
  APP_MENU,
  type AppBottomNav,
  type AppNavLink,
  type AppSidebarSection,
} from "@/lib/app-menu";

export const Route = createFileRoute("/_app/finances")({
  component: FinancesApp,
});

// Finance pages are in Spanish (docs/financial-app-specification.md); the
// own-os shell around them stays in English. Change each '#' to the page's
// path when it exists.
const DASHBOARD: AppNavLink = { label: "Dashboard", icon: Gauge, href: "/finances" };
const MOVEMENTS: AppNavLink = {
  label: "Movimientos",
  icon: ArrowLeftRight,
  href: "/finances/movements",
};
const ACCOUNTS: AppNavLink = { label: "Cuentas", icon: Landmark, href: "/finances/accounts" };

const SECTIONS: AppSidebarSection[] = [
  {
    title: "Menú",
    items: [
      DASHBOARD,
      MOVEMENTS,
      ACCOUNTS,
      { label: "Presupuestos", icon: ChartPie, href: "/finances/budgets" },
      { label: "Deudas", icon: ReceiptText, href: "/finances/debts" },
      { label: "Inversiones", icon: TrendingUp, href: "/finances/investments" },
    ],
  },
  {
    title: "Configuración",
    items: [{ label: "Tipos de movimiento", icon: Tags, href: "/finances/movement-types" }],
  },
];

// Movements are what gets entered most, so they are the button in the middle.
const BOTTOM_NAV: AppBottomNav = { start: DASHBOARD, main: MOVEMENTS, end: ACCOUNTS };

function FinancesApp() {
  return <AppLayout app={APP_MENU.finances} sections={SECTIONS} bottomNav={BOTTOM_NAV} />;
}
