import { API_PREFIX } from '@repo/shared';

/** The API answered with an error status. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number) {
    super(`HTTP ${status}`);
    this.status = status;
  }
}

/** Calls the API (`path` without the prefix: `/auth/me`) and throws `ApiError` on an error status. */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`/${API_PREFIX}${path}`, init);
  if (!res.ok) throw new ApiError(res.status);
  return res;
}
