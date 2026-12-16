import type { FieldErrors } from "@repo/shared";

/** The first message of a shared validator's result, or `undefined` if the body is valid. */
export function firstError<T>(errors: FieldErrors<T>): string | undefined {
  return Object.values<string | undefined>(errors).find(Boolean);
}
