import { Logger, type ExecutionContext } from "@nestjs/common";
import { normalizeIp, type ThrottlerModuleOptions } from "@nestjs/throttler";
import { normalizeEmail } from "@repo/shared";
import type { Request } from "express";

const MINUTE_MS = 60 * 1000;

const logger = new Logger("LoginThrottle");

// The missing-header warning is logged once per process, not on every login.
let warnedMissingHeader = false;

// Limits on POST /auth/login, the only route with ThrottlerGuard. Every attempt counts, right or
// wrong, and the counters live in memory: a restart resets them. Past a limit the API answers 429
// until the block ends.
// - Per client IP: one client can't keep guessing, nor keep the CPU busy hashing with bcrypt.
// - Per email: guesses at one account spread over many IPs. Its downside: whoever knows an email
//   can lock that account out of logging in for a while.
export const LOGIN_THROTTLE: ThrottlerModuleOptions = {
  throttlers: [
    {
      name: "login-ip",
      ttl: MINUTE_MS,
      limit: 5,
      blockDuration: 15 * MINUTE_MS,
      getTracker: (_req, context) => clientIp(context),
    },
    {
      name: "login-email",
      ttl: 60 * MINUTE_MS,
      limit: 20,
      blockDuration: 60 * MINUTE_MS,
      getTracker: (_req, context) => loginEmail(context),
    },
  ],
  errorMessage: "Too many login attempts. Try again later.",
};

// Behind a proxy the connection comes from the proxy, so every client would share its IP.
// CLIENT_IP_HEADER names the header where the proxy puts the client's IP (X-Real-IP on Railway).
// Set it only if the proxy overwrites that header: otherwise clients could forge it.
function clientIp(context: ExecutionContext): string {
  const req = context.switchToHttp().getRequest<Request>();
  const header = process.env.CLIENT_IP_HEADER;
  const headerIp = header ? req.get(header)?.trim() : undefined;
  const ip = headerIp || req.ip || req.socket.remoteAddress || "unknown";

  if (header && !headerIp) warnMissingHeader(header, ip);

  return normalizeIp(ip);
}

// Without the header, the limit per IP counts the proxy's IP: every client shares one counter.
function warnMissingHeader(header: string, fallbackIp: string): void {
  if (warnedMissingHeader) return;

  warnedMissingHeader = true;
  logger.warn(
    `A login request has no ${header} header (CLIENT_IP_HEADER): using the connection's IP ` +
      `(${fallbackIp}). If the proxy doesn't set it, every client shares one login limit. ` +
      `Logged only once.`,
  );
}

function loginEmail(context: ExecutionContext): string {
  const req = context.switchToHttp().getRequest<Request>();
  const body = req.body as { email?: unknown } | undefined;
  const email = body?.email;

  return typeof email === "string" ? normalizeEmail(email) : "";
}
