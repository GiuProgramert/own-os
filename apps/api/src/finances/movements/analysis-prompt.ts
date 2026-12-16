// The «Analizar con IA» text (spec 5.7): a prompt for the user to copy into
// their own AI assistant. The app never calls a model.
import type { DebtResponse, MovementResponse, MovementsTotals } from "@repo/shared";

const integerFormat = new Intl.NumberFormat("es-PY", { maximumFractionDigits: 0 });

function gs(amount: number): string {
  return `Gs. ${integerFormat.format(amount)}`;
}

function day(value: string): string {
  return `${value.slice(8, 10)}/${value.slice(5, 7)}/${value.slice(0, 4)}`;
}

function dateTime(value: string): string {
  const time = value.slice(11, 16);

  return time === "00:00" ? day(value) : `${day(value)} ${time}`;
}

/** Text in a table cell: `|` and line breaks would break the table. */
function cell(text: string): string {
  return text
    .replace(/\|/g, "/")
    .replace(/[\r\n]+/g, " ")
    .trim();
}

export interface AnalysisPromptInput {
  from: string;
  to: string;
  /** Account name, or `null` for all accounts. */
  accountName: string | null;
  /** Movement type name, or `null` for all types. */
  typeName: string | null;
  movements: MovementResponse[];
  /** Movements in the period, which may be more than the ones included. */
  count: number;
  truncated: boolean;
  totals: MovementsTotals;
  /** The debts some movement pays. */
  debts: DebtResponse[];
}

export function buildAnalysisPrompt(input: AnalysisPromptInput): string {
  const lines: string[] = [];
  const byAccount = input.accountName !== null;
  const net = input.totals.income - input.totals.expense;

  lines.push(
    "Sos un asesor de finanzas personales. Respondé en español.",
    "",
    "## Qué quiero que analices",
    "- Un resumen del período y a dónde va el dinero por tipo.",
    "- Gastos recurrentes o pequeños gastos frecuentes.",
    "- Deudas: cuánto se fue en pagos y cuánto falta.",
    "- Recomendaciones concretas.",
    "",
    "## Cómo leer los datos",
    "- Los montos están en guaraníes, sin decimales, con punto como separador de miles.",
    "- Crédito = entra dinero a la cuenta; Débito = sale dinero.",
    "- La marca «(transferencia entre cuentas propias)» indica un traspaso entre mis cuentas: no es ingreso ni gasto. Un movimiento sin esa marca es real aunque su descripción diga «transferencia».",
    "- La columna «Deuda» indica que el movimiento es un pago de esa deuda.",
    "",
    "## Filtros",
    `- Período: ${day(input.from)} al ${day(input.to)}.`,
    `- Cuenta: ${input.accountName ?? "Todas las cuentas"}.`,
    `- Tipo: ${input.typeName ?? "Todos los tipos"}.`,
    `- Movimientos incluidos: ${input.movements.length}.`,
  );

  if (input.truncated) {
    lines.push(
      `- El período tiene ${input.count} movimientos: la tabla incluye solo los primeros ${input.movements.length}, pero los totales son completos.`,
    );
  }

  lines.push(
    "",
    "## Totales del período",
    `- Ingresos: ${gs(input.totals.income)}.`,
    `- Egresos: ${gs(input.totals.expense)}.`,
    `- Balance neto: ${gs(net)}.`,
    byAccount
      ? "- Incluyen las transferencias entre cuentas propias, porque se filtró por una cuenta."
      : "- No incluyen las transferencias entre cuentas propias.",
    "",
    "## Movimientos",
    "| Fecha | Descripción | Cuenta | Tipo de movimiento | Naturaleza | Monto | Deuda |",
    "| --- | --- | --- | --- | --- | --- | --- |",
  );

  for (const movement of input.movements) {
    const nature = movement.type === "credit" ? "Crédito" : "Débito";
    // The mark comes only from being a transfer leg, never from the description.
    const mark = movement.transferId ? " (transferencia entre cuentas propias)" : "";
    const row = [
      dateTime(movement.date),
      cell(movement.description),
      cell(movement.account.name),
      cell(movement.movementType.name),
      `${nature}${mark}`,
      integerFormat.format(movement.amount),
      movement.debt ? cell(movement.debt.name) : "—",
    ];

    lines.push(`| ${row.join(" | ")} |`);
  }

  if (input.debts.length > 0) {
    lines.push("", "## Deudas involucradas");

    for (const debt of input.debts) {
      lines.push(`- ${cell(debt.name)}: ${debtSummary(debt)}`);
    }
  }

  return lines.join("\n");
}

function debtSummary(debt: DebtResponse): string {
  const parts: string[] = [];

  if (debt.kind === "installments") {
    parts.push(
      `En cuotas, cuota de ${gs(debt.amount)}, ${debt.paidInstallments}/${debt.totalInstallments} cuotas pagadas, faltan ${gs(debt.toPay ?? 0)}.`,
    );
  } else {
    const variable = debt.amountMode === "variable" ? ", monto variable" : "";

    parts.push(`Servicio, ${gs(debt.amount)} por período${variable}.`);
  }

  parts.push(
    debt.isFinished || !debt.nextDueDate
      ? "Finalizada."
      : `Próximo vencimiento: ${day(debt.nextDueDate)}.`,
  );

  return parts.join(" ");
}
