import type { CookieOptions, Request, Response } from 'express';

const COOKIE_NAME = 'session';

// httpOnly: scripts can't read the token. SameSite=Lax: other sites can't send
// it with their POST requests (CSRF). Secure: only over HTTPS (browsers also
// accept it on http://localhost), so not in dev, where the app may be opened
// from another device by IP.
function cookieOptions(): CookieOptions {
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
  };
}

export function setSessionCookie(res: Response, token: string, expires: Date): void {
  res.cookie(COOKIE_NAME, token, { ...cookieOptions(), expires });
}

export function clearSessionCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, cookieOptions());
}

export function readSessionCookie(req: Request): string | undefined {
  const prefix = `${COOKIE_NAME}=`;
  return req.headers.cookie
    ?.split(';')
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(prefix))
    ?.slice(prefix.length);
}
