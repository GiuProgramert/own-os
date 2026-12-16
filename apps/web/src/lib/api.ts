import { API_PREFIX } from "@repo/shared";

/** The API answered with an error status. `message` is the server's, when it sent one. */
export class ApiError extends Error {
  readonly status: number;

  constructor(status: number, message?: string) {
    super(message ?? `HTTP ${status}`);
    this.status = status;
  }
}

/** Calls the API (`path` without the prefix: `/auth/me`) and throws `ApiError` on an error status. */
export async function apiFetch(path: string, init?: RequestInit): Promise<Response> {
  const res = await fetch(`/${API_PREFIX}${path}`, init);
  if (!res.ok) throw new ApiError(res.status, await errorMessage(res));

  return res;
}

/** GETs `path` and returns its JSON body. */
export async function apiGet<T>(path: string): Promise<T> {
  const res = await apiFetch(path);

  return (await res.json()) as T;
}

/** Sends `body` as JSON and returns the response's JSON body (`undefined` for 204). */
export async function apiSend<T = void>(
  method: "POST" | "PUT" | "DELETE",
  path: string,
  body?: unknown,
): Promise<T> {
  const res = await apiFetch(path, {
    method,
    headers: body === undefined ? undefined : { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  return (res.status === 204 ? undefined : await res.json()) as T;
}

// Nest's error bodies are `{ statusCode, message, error }`.
async function errorMessage(res: Response): Promise<string | undefined> {
  try {
    const body = (await res.json()) as { message?: unknown };

    return typeof body.message === "string" ? body.message : undefined;
  } catch {
    return undefined;
  }
}
