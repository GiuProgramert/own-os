import type { CurrentUserResponse, LoginRequest } from '@repo/shared';
import { ApiError, apiFetch } from './api';

// The session is an httpOnly cookie: the browser sends it with every request
// and this code can't read it, so the API is asked who is logged in.

/** Returns `null` if nobody is logged in. */
export async function getCurrentUser(): Promise<CurrentUserResponse | null> {
  try {
    const res = await apiFetch('/auth/me');
    return (await res.json()) as CurrentUserResponse;
  } catch (error) {
    if (error instanceof ApiError && error.status === 401) return null;
    throw error;
  }
}

/** Throws an `ApiError` with status 401 if the email or password is wrong. */
export async function login(credentials: LoginRequest): Promise<void> {
  await apiFetch('/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  });
}

export async function logout(): Promise<void> {
  await apiFetch('/auth/logout', { method: 'POST' });
}
