import type { ReactNode } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";

interface SummaryCardProps {
  title: string;
  value: ReactNode;
  /** Classes of the value, such as its color. */
  valueClassName?: string;
  help?: ReactNode;
  /** `sm` for rows of many cards, so long amounts fit. */
  size?: "default" | "sm";
}

/** A total or a highlighted value at the top of a page. */
export function SummaryCard({
  title,
  value,
  valueClassName,
  help,
  size = "default",
}: SummaryCardProps) {
  // Compact cards wrap long amounts instead of cutting them.
  const valueSize = size === "sm" ? "text-xl break-words" : "truncate text-2xl md:text-3xl";

  return (
    <Card className="gap-4">
      <CardHeader>
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-1">
        <p className={cn("font-medium", valueSize, valueClassName)}>{value}</p>
        {help && <p className="text-xs text-muted-foreground">{help}</p>}
      </CardContent>
    </Card>
  );
}
