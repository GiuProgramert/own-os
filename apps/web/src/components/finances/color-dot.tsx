import { cn } from "@/lib/utils";

/** The color of an account or a movement type. It's data, so it's an inline style. */
export function ColorDot({ color, className }: { color: string; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn("inline-block size-2 shrink-0 rounded-full", className)}
      style={{ backgroundColor: color }}
    />
  );
}

/** A name with its color dot. */
export function ColorLabel({ color, name }: { color: string; name: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <ColorDot color={color} />
      <span className="truncate">{name}</span>
    </span>
  );
}
