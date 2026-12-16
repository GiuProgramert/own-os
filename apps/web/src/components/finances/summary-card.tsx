import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SummaryCardProps {
  title: string;
  value: ReactNode;
  /** Classes of the value, such as its color. */
  valueClassName?: string;
  help?: ReactNode;
}

/** A total or a highlighted value at the top of a page. */
export function SummaryCard({ title, value, valueClassName, help }: SummaryCardProps) {
  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <p className={cn("truncate text-2xl font-medium md:text-3xl", valueClassName)}>{value}</p>
        {help && <p className="text-xs text-muted-foreground">{help}</p>}
      </CardContent>
    </Card>
  );
}
