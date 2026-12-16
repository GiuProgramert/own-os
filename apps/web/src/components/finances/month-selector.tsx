import { addMonths, paraguayMonth } from "@repo/shared";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { formatMonth } from "@/lib/finances/format";

interface MonthSelectorProps {
  /** `YYYY-MM`. */
  month: string;
  onChange: (month: string) => void;
}

/** Previous month, the month, next month and «Mes actual» (spec 5.10). */
export function MonthSelector({ month, onChange }: MonthSelectorProps) {
  const currentMonth = paraguayMonth();
  const isCurrentMonth = month === currentMonth;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button
        variant="outline"
        size="icon"
        className="size-10"
        aria-label="Mes anterior"
        onClick={() => onChange(addMonths(month, -1))}
      >
        <ChevronLeft />
      </Button>
      <output
        aria-live="polite"
        className="flex h-10 w-44 items-center rounded-lg border border-input bg-background px-3 text-sm"
      >
        {formatMonth(month)}
      </output>
      <Button
        variant="outline"
        size="icon"
        className="size-10"
        aria-label="Mes siguiente"
        onClick={() => onChange(addMonths(month, 1))}
      >
        <ChevronRight />
      </Button>
      <Button variant="ghost" disabled={isCurrentMonth} onClick={() => onChange(currentMonth)}>
        Mes actual
      </Button>
    </div>
  );
}
