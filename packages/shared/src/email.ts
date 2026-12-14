/** Whether `email` looks like an address with a full domain (`ana@example.com`). */
export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(email);
}

/** The form in which emails are stored and compared: `" Ana@Example.com"` → `"ana@example.com"`. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}
