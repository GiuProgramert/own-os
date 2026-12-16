import { useState } from "react";
import type { MovementTypeResponse } from "@repo/shared";
import { Plus } from "lucide-react";
import { ColorLabel } from "@/components/finances/color-dot";
import { selectableMovementTypes } from "@/lib/finances/options";
import { MovementTypeDialog } from "@/components/finances/movement-type-dialog";
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from "@/components/ui/combobox";

interface MovementTypeComboboxProps {
  id: string;
  types: MovementTypeResponse[];
  value: string | null;
  /** Whether the user can create types (the app owner). */
  canCreate: boolean;
  invalid?: boolean;
  disabled?: boolean;
  onChange: (id: string) => void;
  /** A type was created from here: add it to `types`; it's also selected. */
  onCreated: (type: MovementTypeResponse) => void;
}

/** Ignores case and accents, like the search of the original app. */
function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

/**
 * «Tipo de movimiento» of the movement form (spec 5.5): searchable, and if the
 * text matches no type, the app owner can create it from here.
 */
export function MovementTypeCombobox({
  id,
  types,
  value,
  canCreate,
  invalid,
  disabled,
  onChange,
  onCreated,
}: MovementTypeComboboxProps) {
  const items = selectableMovementTypes(types);
  const selected = items.find((type) => type.id === value) ?? null;
  const [query, setQuery] = useState(selected?.name ?? "");
  const [creating, setCreating] = useState<string | null>(null);

  const search = normalize(query);
  const exactMatch = items.some((type) => normalize(type.name) === search);
  const offerCreate = canCreate && search !== "" && !exactMatch;

  return (
    <>
      <Combobox<MovementTypeResponse>
        items={items}
        value={selected}
        itemToStringLabel={(type) => type.name}
        isItemEqualToValue={(a, b) => a.id === b.id}
        filter={(type, text) => normalize(type.name).includes(normalize(text))}
        onInputValueChange={setQuery}
        onValueChange={(type) => {
          if (type) onChange(type.id);
        }}
        disabled={disabled}
      >
        <ComboboxInput
          id={id}
          placeholder="Buscar tipo…"
          aria-invalid={invalid}
          className="w-full"
          disabled={disabled}
        />
        <ComboboxContent>
          <ComboboxEmpty>No se encontraron tipos</ComboboxEmpty>
          <ComboboxList>
            {(type: MovementTypeResponse) => (
              <ComboboxItem key={type.id} value={type}>
                <ColorLabel color={type.color} name={type.name} />
              </ComboboxItem>
            )}
          </ComboboxList>
          {offerCreate && (
            <div className="border-t p-1">
              <button
                type="button"
                className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-sm outline-none hover:bg-accent focus-visible:bg-accent"
                onClick={() => setCreating(query.trim())}
              >
                <Plus aria-hidden className="size-4" />
                Crear «{query.trim()}»
              </button>
            </div>
          )}
        </ComboboxContent>
      </Combobox>

      <MovementTypeDialog
        open={creating !== null}
        onOpenChange={(open) => {
          if (!open) setCreating(null);
        }}
        initialName={creating ?? ""}
        description="Al crearlo queda seleccionado en el movimiento."
        onSaved={(type) => {
          onCreated(type);
          onChange(type.id);
          setQuery(type.name);
        }}
      />
    </>
  );
}
