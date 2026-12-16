/** Accessibility props of a control inside `FormField`. */
export function fieldA11y(id: string, error?: string) {
  return { id, "aria-invalid": !!error, "aria-describedby": error ? `${id}-error` : undefined };
}
