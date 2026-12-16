import { formatGs } from "@/lib/finances/format";
import { cn } from "@/lib/utils";

/** From this share of the cap the bar turns amber (spec 5.10). */
const WARNING_PERCENT = 80;

interface BudgetProgressProps {
  spent: number;
  cap: number;
  /** The movement type's color, used while under 80 %. */
  color: string;
}

/** Spent against the cap: a bar (capped at 100 %), the amounts, and what's left or exceeded. */
export function BudgetProgress({ spent, cap, color }: BudgetProgressProps) {
  const percent = cap > 0 ? (spent / cap) * 100 : 0;
  const exceeded = spent > cap;
  const warning = !exceeded && percent >= WARNING_PERCENT;
  const width = `${Math.min(percent, 100)}%`;
  const remaining = cap - spent;

  return (
    <div className="flex min-w-48 flex-col gap-1.5">
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(Math.min(percent, 100))}
        aria-label={`${Math.round(percent)}% del tope`}
        className="h-2 overflow-hidden rounded-full bg-muted"
      >
        <div
          className={cn(
            "h-full rounded-full",
            exceeded && "bg-destructive",
            warning && "bg-secondary",
          )}
          // Under 80 % the bar has the type's color, which is data.
          style={{ width, backgroundColor: exceeded || warning ? undefined : color }}
        />
      </div>
      <div className="flex justify-between gap-3 text-xs text-muted-foreground">
        <span>
          {formatGs(spent)} / {formatGs(cap)}
        </span>
        <span className={cn(exceeded && "text-destructive")}>
          {exceeded ? `Excedido ${formatGs(-remaining)}` : `Restan ${formatGs(remaining)}`}
        </span>
      </div>
    </div>
  );
}
