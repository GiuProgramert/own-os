// Options of the account and movement type selectors (spec 5.0).
import {
  SYSTEM_MOVEMENT_TYPE_IDS,
  type AccountResponse,
  type MovementTypeResponse,
} from "@repo/shared";

/** An option of `ColorSelect`. */
export interface ColorOption {
  value: string;
  label: string;
  /** Dot before the label; none for options like «Todas las cuentas». */
  color?: string;
  /** Heading of the option's group; consecutive options share it. */
  group?: string;
}

/**
 * Options of an account selector (spec 5.0): bank accounts first, then
 * investments, grouped when there are investments.
 */
export function accountOptions(
  accounts: AccountResponse[],
  { all = false, exclude }: { all?: boolean; exclude?: string | null } = {},
): ColorOption[] {
  const hasInvestments = accounts.some((account) => account.kind !== "bank");
  const option = (account: AccountResponse): ColorOption => ({
    value: account.id,
    label: account.name,
    color: account.color,
    group: hasInvestments ? (account.kind === "bank" ? "Cuentas" : "Inversiones") : undefined,
  });
  const visible = accounts.filter((account) => account.id !== exclude);

  return [
    ...(all ? [{ value: "all", label: "Todas las cuentas" }] : []),
    ...visible.filter((account) => account.kind === "bank").map(option),
    ...visible.filter((account) => account.kind !== "bank").map(option),
  ];
}

/** Options of a movement type filter: «Todos los tipos» and every type but «Transferencia». */
export function movementTypeFilterOptions(types: MovementTypeResponse[]): ColorOption[] {
  return [
    { value: "all", label: "Todos los tipos" },
    ...selectableMovementTypes(types).map((type) => ({
      value: type.id,
      label: type.name,
      color: type.color,
    })),
  ];
}

/** Types offered in selectors: all but «Transferencia», which only transfers use (spec 2.8). */
export function selectableMovementTypes(types: MovementTypeResponse[]): MovementTypeResponse[] {
  return types.filter((type) => type.id !== SYSTEM_MOVEMENT_TYPE_IDS.transfer);
}
