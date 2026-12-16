import type { ReactNode } from "react";

/** Label/value lines describing a record, in delete confirmations. */
export function RecordSummary({ lines }: { lines: [label: string, value: ReactNode][] }) {
  return (
    <dl className="flex flex-col gap-2 rounded-lg bg-muted p-4 text-sm">
      {lines.map(([label, value]) => (
        <div key={label} className="flex justify-between gap-4">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="text-right font-medium">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
