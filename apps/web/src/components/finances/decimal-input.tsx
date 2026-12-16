import { useState, type ClipboardEvent, type FormEvent } from "react";
import { Input } from "@/components/ui/input";
import { formatDecimal, parseDecimal } from "@/lib/finances/investments";

const MAX_DECIMALS = 6;

interface DecimalInputProps {
  id: string;
  value: number | null;
  invalid?: boolean;
  disabled?: boolean;
  "aria-describedby"?: string;
  className?: string;
  onChange: (value: number | null) => void;
}

/** Puts thousands dots in the integer part and keeps at most 6 decimals: `2.640,5`. */
function formatTyped(text: string): string {
  const [integerPart, ...rest] = text.replace(/[^\d,]/g, "").split(",");
  const digits = integerPart.replace(/^0+(?=\d)/, "");
  const integer = digits ? formatDecimal(Number(digits), 0) : "";
  const hasComma = rest.length > 0;
  const decimals = rest.join("").slice(0, MAX_DECIMALS);

  return hasComma ? `${integer || "0"},${decimals}` : integer;
}

/**
 * Decimal field (spec 5.0) for unit values and rates: `es-PY` format, the
 * `.` key types the decimal comma, up to 6 decimals; pasted `1250.5` reads as
 * a decimal point. Empty is `null`. Remount it (`key`) to reset it.
 */
export function DecimalInput({ value, onChange, ...props }: DecimalInputProps) {
  const [text, setText] = useState(value === null ? "" : formatDecimal(value, MAX_DECIMALS));

  function update(next: string) {
    const formatted = formatTyped(next);

    setText(formatted);
    onChange(parseDecimal(formatted));
  }

  /**
   * Text being typed or inserted, before the field changes: a lone «.» (the
   * keypad's decimal key, or a phone keyboard's) is the decimal comma; longer
   * inserted text is read like a paste.
   */
  function handleBeforeInput(event: FormEvent<HTMLInputElement>) {
    const data = (event.nativeEvent as InputEvent).data;

    if (!data) return;

    if (data === ".") {
      event.preventDefault();

      if (!text.includes(",")) update(`${text},`);

      return;
    }

    if (data.length > 1) {
      const inserted = parseDecimal(data);

      if (inserted === null) return;

      event.preventDefault();
      setText(formatDecimal(inserted, MAX_DECIMALS));
      onChange(inserted);
    }
  }

  function handlePaste(event: ClipboardEvent<HTMLInputElement>) {
    const pasted = parseDecimal(event.clipboardData.getData("text"));

    if (pasted === null) return;

    event.preventDefault();
    setText(formatDecimal(pasted, MAX_DECIMALS));
    onChange(pasted);
  }

  return (
    <Input
      id={props.id}
      inputMode="decimal"
      autoComplete="off"
      aria-invalid={props.invalid}
      aria-describedby={props["aria-describedby"]}
      className={props.className}
      disabled={props.disabled}
      value={text}
      onChange={(event) => update(event.target.value)}
      onBeforeInput={handleBeforeInput}
      onPaste={handlePaste}
    />
  );
}
