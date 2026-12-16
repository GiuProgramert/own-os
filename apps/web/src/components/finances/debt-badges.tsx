import type { DebtMonthStatus, DebtResponse } from "@repo/shared";
import { Badge } from "@/components/ui/badge";

const MONTH_STATUS = {
  paid: { label: "Pagada", variant: "default" },
  pending: { label: "Pendiente", variant: "outline" },
  overdue: { label: "Vencida", variant: "destructive" },
} as const;

/** «Pagada», «Pendiente» or «Vencida» in a month. */
export function DebtMonthStatusBadge({ status }: { status: DebtMonthStatus }) {
  const { label, variant } = MONTH_STATUS[status];

  return <Badge variant={variant}>{label}</Badge>;
}

/** «Finalizada» or «Activa». */
export function DebtStatusBadge({ debt }: { debt: DebtResponse }) {
  if (debt.isFinished) return <Badge variant="secondary">Finalizada</Badge>;

  return <Badge variant="outline">Activa</Badge>;
}
