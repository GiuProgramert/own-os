import type { ReactNode } from "react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface FormFieldProps {
  /** Id of the control, for the label and the error. */
  id: string;
  label: ReactNode;
  error?: string;
  /** Help text under the control. */
  help?: ReactNode;
  className?: string;
  /** The control: give it `id`, and `aria-invalid`/`aria-describedby` from `fieldA11y` (`@/lib/form`). */
  children: ReactNode;
}

/** A labeled form control with its help and error below. */
export function FormField({ id, label, error, help, className, children }: FormFieldProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <Label htmlFor={id} className={cn(error && "text-destructive")}>
        {label}
      </Label>
      {children}
      {help && !error && <p className="text-xs text-muted-foreground">{help}</p>}
      {error && (
        <p id={`${id}-error`} className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
