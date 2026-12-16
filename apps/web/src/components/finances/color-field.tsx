import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
import { Input } from "@/components/ui/input";

interface ColorFieldProps {
  id: string;
  value: string;
  error?: string;
  disabled?: boolean;
  onChange: (value: string) => void;
}

/** «Color»: a color picker and its `#RRGGBB` code. */
export function ColorField({ id, value, error, disabled, onChange }: ColorFieldProps) {
  const pickerValue = /^#[0-9A-Fa-f]{6}$/.test(value) ? value.toLowerCase() : "#000000";

  return (
    <FormField id={id} label="Color" error={error}>
      <div className="flex gap-2">
        <input
          type="color"
          aria-label="Elegir color"
          className="h-10 w-10 shrink-0 cursor-pointer rounded-lg border border-input bg-background p-1 disabled:cursor-not-allowed"
          value={pickerValue}
          disabled={disabled}
          onChange={(event) => onChange(event.target.value.toUpperCase())}
        />
        <Input
          {...fieldA11y(id, error)}
          value={value}
          maxLength={7}
          disabled={disabled}
          spellCheck={false}
          onChange={(event) => onChange(event.target.value)}
        />
      </div>
    </FormField>
  );
}
