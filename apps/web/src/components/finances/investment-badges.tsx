import type { InvestmentResponse } from "@repo/shared";
import { Badge } from "@/components/ui/badge";
import { investmentFlags } from "@/lib/finances/investments";

/** «Finalizado», «Vencido», «Cobro pendiente» and «Falta valor cuota», as they apply. */
export function InvestmentBadges({
  investment,
  today,
}: {
  investment: InvestmentResponse;
  today: string;
}) {
  const flags = investmentFlags(investment, today);

  return (
    <>
      {flags.closed && <Badge variant="outline">Finalizado</Badge>}
      {flags.matured && <Badge variant="destructive">Vencido</Badge>}
      {flags.collectionDue && <Badge variant="secondary">Cobro pendiente</Badge>}
      {flags.missingUnitValue && <Badge variant="destructive">Falta valor cuota</Badge>}
    </>
  );
}
