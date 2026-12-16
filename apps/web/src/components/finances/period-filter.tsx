import { periodRange, type PeriodPreset } from "@repo/shared";
import { DatePicker } from "@/components/finances/date-picker";
import { FormField } from "@/components/form-field";
import { cn } from "@/lib/utils";

const PERIODS: { preset: PeriodPreset; label: string }[] = [
  { preset: "currentMonth", label: "Mes actual" },
  { preset: "previousMonth", label: "Mes anterior" },
  { preset: "last3Months", label: "Últimos 3 meses" },
  { preset: "thisYear", label: "Este año" },
];

interface PeriodProps {
  /** `YYYY-MM-DD`, or empty. */
  from?: string;
  to?: string;
  onChange: (period: { from?: string; to?: string }) => void;
}

/** «Período»: «Mes actual», «Mes anterior», «Últimos 3 meses», «Este año»; the matching one is highlighted. */
export function PeriodButtons({ from, to, onChange }: PeriodProps) {
  const activePeriod = PERIODS.find(({ preset }) => {
    const range = periodRange(preset);

    return range.from === from && range.to === to;
  })?.preset;

  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <span className="text-sm font-medium">Período</span>
      <div
        role="group"
        aria-label="Período"
        className="flex w-fit max-w-full flex-wrap gap-1 rounded-lg bg-muted p-1"
      >
        {PERIODS.map(({ preset, label }) => (
          <button
            key={preset}
            type="button"
            aria-pressed={activePeriod === preset}
            className={cn(
              "h-8 rounded-md px-3 text-sm text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring",
              activePeriod === preset && "bg-card font-medium text-foreground shadow-xs",
            )}
            onClick={() => onChange(periodRange(preset))}
          >
            {label}
          </button>
        ))}
      </div>
    </div>
  );
}

/** «Desde» / «Hasta» date fields, each clearable. */
export function DateRangeFields({
  from,
  to,
  onChange,
  idPrefix = "filter",
}: PeriodProps & { idPrefix?: string }) {
  return (
    <>
      <FormField id={`${idPrefix}-from`} label="Desde" className="w-44">
        <DatePicker
          id={`${idPrefix}-from`}
          clearable
          value={from ?? ""}
          onChange={(day) => onChange({ from: day || undefined, to })}
        />
      </FormField>
      <FormField id={`${idPrefix}-to`} label="Hasta" className="w-44">
        <DatePicker
          id={`${idPrefix}-to`}
          clearable
          value={to ?? ""}
          onChange={(day) => onChange({ from, to: day || undefined })}
        />
      </FormField>
    </>
  );
}
