/** How long a login lasts: 30 days. */
export const SESSION_DURATION_MS = 30 * 24 * 60 * 60 * 1000;

/** Request body of `POST /api/auth/login`. */
export interface LoginRequest {
  email: string;
  password: string;
}

/** The logged-in user: response body of `POST /api/auth/login` and `GET /api/auth/me`. */
export interface CurrentUserResponse {
  id: number;
  email: string;
}
