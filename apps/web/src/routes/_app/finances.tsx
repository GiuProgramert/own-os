import { createFileRoute } from '@tanstack/react-router';
import {
  ArrowLeftRight,
  ChartColumn,
  ChartPie,
  Coins,
  Gauge,
  Landmark,
  Shapes,
  Tags,
  TrendingUp,
} from 'lucide-react';
import { AppLayout } from '@/components/app-layout';
import { APP_MENU, type AppSidebarSection } from '@/lib/app-menu';

export const Route = createFileRoute('/_app/finances')({
  component: FinancesApp,
});

/** Sidebar of the app. Change each '#' to the page's path when it exists. */
const SECTIONS: AppSidebarSection[] = [
  {
    title: 'Menu',
    items: [
      { label: 'Dashboard', icon: Gauge, href: '/finances' },
      { label: 'Transactions', icon: ArrowLeftRight, href: '#' },
      { label: 'Accounts', icon: Landmark, href: '#' },
      { label: 'Budgets', icon: ChartPie, href: '#' },
    ],
  },
  {
    title: 'Reports',
    items: [
      { label: 'Income and expenses', icon: ChartColumn, href: '#' },
      { label: 'Spending by category', icon: Tags, href: '#' },
      { label: 'Net worth', icon: TrendingUp, href: '#' },
    ],
  },
  {
    title: 'Configuration',
    items: [
      { label: 'Categories', icon: Shapes, href: '#' },
      { label: 'Currencies', icon: Coins, href: '#' },
    ],
  },
];

function FinancesApp() {
  return <AppLayout app={APP_MENU.finances} sections={SECTIONS} />;
}
