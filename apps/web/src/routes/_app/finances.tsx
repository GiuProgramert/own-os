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
import { APP_MENU, type AppSidebarSection } from "@/lib/app-menu";

export const Route = createFileRoute("/_app/finances")({
  component: FinancesApp,
});

// Finance pages are in Spanish (docs/financial-app-specification.md); the
// own-os shell around them stays in English. Change each '#' to the page's
// path when it exists.
const SECTIONS: AppSidebarSection[] = [
  {
    title: "Menú",
    items: [
      { label: "Dashboard", icon: Gauge, href: "/finances" },
      { label: "Movimientos", icon: ArrowLeftRight, href: "/finances/movements" },
      { label: "Cuentas", icon: Landmark, href: "/finances/accounts" },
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

function FinancesApp() {
  return <AppLayout app={APP_MENU.finances} sections={SECTIONS} />;
}
