// The amount field's calculator (spec 5.0): + − × ÷ and parentheses, with an
// own interpreter, so text is never run as code (spec 6.27). Only the final
// result is rounded.
import { MAX_AMOUNT } from "@repo/shared";

export type CalculationResult = { ok: true; value: number } | { ok: false; error: string };

const INCOMPLETE = "Cálculo incompleto";

type Token = { kind: "number"; value: number } | { kind: "op"; value: string };

function tokenize(expression: string): Token[] | null {
  const tokens: Token[] = [];
  // Thousands dots are formatting; a comma is the decimal separator.
  const text = expression.replace(/^\s*=/, "").replace(/\./g, "").replace(/,/g, ".");
  for (let i = 0; i < text.length;) {
    const char = text[i];
    if (/\s/.test(char)) {
      i++;
    } else if (/[0-9.]/.test(char)) {
      let end = i;
      while (end < text.length && /[0-9.]/.test(text[end])) end++;
      const value = Number(text.slice(i, end));
      if (Number.isNaN(value)) return null;

      tokens.push({ kind: "number", value });
      i = end;
    } else if ("+-−*×x/÷()".includes(char)) {
      const op = { "−": "-", "×": "*", x: "*", "÷": "/" }[char] ?? char;
      tokens.push({ kind: "op", value: op });
      i++;
    } else {
      return null;
    }
  }

  return tokens;
}

/** Recursive descent: expression = term (± term)*, term = factor (×÷ factor)*. */
function parse(tokens: Token[]): number | "division_by_zero" | null {
  let pos = 0;
  const peek = () => tokens[pos];

  function factor(): number | null {
    const token = peek();
    if (!token) return null;
    if (token.kind === "op" && token.value === "-") {
      pos++;
      const value = factor();

      return value === null ? null : -value;
    }
    if (token.kind === "op" && token.value === "(") {
      pos++;
      const value = expression();
      const close = peek();
      if (value === null || close?.kind !== "op" || close.value !== ")") return null;

      pos++;

      return value;
    }
    if (token.kind === "number") {
      pos++;

      return token.value;
    }

    return null;
  }

  function term(): number | null {
    let value = factor();
    while (value !== null) {
      const token = peek();
      if (token?.kind !== "op" || (token.value !== "*" && token.value !== "/")) break;
      pos++;
      const right = factor();
      if (right === null) return null;
      if (token.value === "/" && right === 0) throw new DivisionByZero();

      value = token.value === "*" ? value * right : value / right;
    }

    return value;
  }

  function expression(): number | null {
    let value = term();
    while (value !== null) {
      const token = peek();
      if (token?.kind !== "op" || (token.value !== "+" && token.value !== "-")) break;
      pos++;
      const right = term();
      if (right === null) return null;

      value = token.value === "+" ? value + right : value - right;
    }

    return value;
  }

  try {
    const value = expression();

    return value === null || pos !== tokens.length ? null : value;
  } catch (error) {
    if (error instanceof DivisionByZero) return "division_by_zero";

    throw error;
  }
}

class DivisionByZero extends Error {}

/** Evaluates an amount expression like `= 125.000 + 60.000 × 2`. */
export function calculate(expression: string): CalculationResult {
  const tokens = tokenize(expression);
  if (!tokens || tokens.length === 0) return { ok: false, error: INCOMPLETE };

  const value = parse(tokens);
  if (value === null) return { ok: false, error: INCOMPLETE };
  if (value === "division_by_zero") return { ok: false, error: "No se puede dividir por cero" };

  const rounded = Math.round(value);
  if (rounded <= 0) return { ok: false, error: "El resultado debe ser mayor a cero" };
  if (rounded > MAX_AMOUNT) return { ok: false, error: "El resultado es demasiado grande" };

  return { ok: true, value: rounded };
}

/** Whether the text is a calculation rather than a plain amount. */
export function isExpression(text: string): boolean {
  return /^\s*=/.test(text) || /\d\s*[+\-−*×x/÷(]|[()]/.test(text);
}
