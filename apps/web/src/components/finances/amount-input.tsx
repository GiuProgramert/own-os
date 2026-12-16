import { useState, type KeyboardEvent } from "react";
import { Calculator } from "lucide-react";
import { FormField } from "@/components/form-field";
import { fieldA11y } from "@/lib/form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { calculate, isExpression } from "@/lib/finances/calculator";
import { formatNumber } from "@/lib/finances/format";

interface AmountInputProps {
  id: string;
  label?: string;
  /** The resolved amount; `null` while empty or while a calculation isn't valid. */
  value: number | null;
  error?: string;
  disabled?: boolean;
  /** Shown but not editable, such as a fixed debt installment. */
  readOnly?: boolean;
  onChange: (value: number | null) => void;
}

const KEYS = [
  { label: "+", insert: " + ", name: "Sumar" },
  { label: "−", insert: " − ", name: "Restar" },
  { label: "×", insert: " × ", name: "Multiplicar" },
  { label: "÷", insert: " ÷ ", name: "Dividir" },
  { label: "(", insert: "(", name: "Abrir paréntesis" },
  { label: ")", insert: ")", name: "Cerrar paréntesis" },
];

/**
 * Amount field (spec 5.0): thousands separators while typing, and a calculator
 * that starts with `=`, with an operator after a number or with the button.
 * Enter or leaving the field resolves the calculation; Escape returns to the
 * previous amount. Remount it (`key`) to reset it.
 */
export function AmountInput({
  id,
  label = "Monto",
  value,
  error,
  disabled,
  readOnly,
  onChange,
}: AmountInputProps) {
  const [text, setText] = useState(value === null ? "" : formatNumber(value));
  /** Amount before the calculation started, for Escape. `undefined` outside calculation mode. */
  const [previous, setPrevious] = useState<number | null | undefined>(undefined);
  const calculating = previous !== undefined;
  const result = calculating ? calculate(text) : null;

  function update(raw: string) {
    if (calculating || isExpression(raw)) {
      if (!calculating) setPrevious(value);
      setText(raw);
      const next = calculate(raw);
      // Never the previous amount while calculating, so it isn't saved by mistake.
      onChange(next.ok ? next.value : null);

      return;
    }
    const digits = raw.replace(/\D/g, "").replace(/^0+/, "");
    const amount = digits ? Number(digits) : null;
    setText(amount === null ? "" : formatNumber(amount));
    onChange(amount);
  }

  function resolve() {
    if (!calculating) return;

    const next = calculate(text);
    if (!next.ok) return;

    setText(formatNumber(next.value));
    setPrevious(undefined);
    onChange(next.value);
  }

  function cancel() {
    setText(previous == null ? "" : formatNumber(previous));
    onChange(previous ?? null);
    setPrevious(undefined);
  }

  function startCalculation() {
    setPrevious(value);
    setText(`= ${text}`);
    document.getElementById(id)?.focus();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!calculating) return;
    if (event.key === "Enter") {
      event.preventDefault();
      resolve();
    } else if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      cancel();
    }
  }

  const help = calculating
    ? result?.ok
      ? `= ${formatNumber(result.value)} · Enter o salir del campo resuelve el cálculo; Escape vuelve al monto anterior.`
      : (result?.error ?? "")
    : undefined;

  return (
    <FormField id={id} label={label} error={error} help={help}>
      <div className="flex gap-2">
        <Input
          {...fieldA11y(id, error)}
          inputMode={calculating ? "text" : "numeric"}
          autoComplete="off"
          value={text}
          disabled={disabled}
          readOnly={readOnly}
          onChange={(event) => update(event.target.value)}
          onBlur={resolve}
          onKeyDown={handleKeyDown}
        />
        {!readOnly && (
          <Button
            type="button"
            size="icon-lg"
            variant={calculating ? "secondary" : "outline"}
            className="size-10"
            aria-label="Calculadora"
            aria-pressed={calculating}
            disabled={disabled}
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => (calculating ? resolve() : startCalculation())}
          >
            <Calculator />
          </Button>
        )}
      </div>
      {calculating && (
        <div className="flex flex-wrap items-center gap-1">
          {KEYS.map((key) => (
            <Button
              key={key.name}
              type="button"
              variant="outline"
              size="icon"
              aria-label={key.name}
              // Keeps the focus in the field, so the calculation isn't resolved.
              onMouseDown={(event) => event.preventDefault()}
              onClick={() => update(text + key.insert)}
            >
              {key.label}
            </Button>
          ))}
          <Button
            type="button"
            variant="outline"
            size="icon"
            aria-label="Calcular"
            onMouseDown={(event) => event.preventDefault()}
            onClick={resolve}
          >
            =
          </Button>
          <Button
            type="button"
            variant="ghost"
            onMouseDown={(event) => event.preventDefault()}
            onClick={cancel}
          >
            Cancelar cálculo
          </Button>
        </div>
      )}
    </FormField>
  );
}
