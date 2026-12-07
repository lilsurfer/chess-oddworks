import {
  computeDailyUkPassword,
  constantTimeEqual,
  getClientIp,
  getCookie,
  notFoundResponse,
  sha256Hex,
  signSessionToken,
  verifySessionToken,
} from './crypto';
import { Env } from './types';

export const ADMIN_COOKIE_NAME = 'cf_obs_session';
const DEFAULT_DEV_SECRET = 'local-dev-secret-change-in-production-chess-oddworks-2026';

export function getSessionSecret(env: Env, request: Request): string {
  if (env.ADMIN_SESSION_SECRET && env.ADMIN_SESSION_SECRET.trim().length > 0) {
    return env.ADMIN_SESSION_SECRET;
  }
  const hostname = new URL(request.url).hostname;
  if (hostname === '127.0.0.1' || hostname === 'localhost') {
    return DEFAULT_DEV_SECRET;
  }
  return '';
}

export async function requireAdminSession(
  request: Request,
  env: Env
): Promise<{ ok: true; secret: string } | { ok: false; response: Response }> {
  if (request.method !== 'POST') {
    return { ok: false, response: notFoundResponse() };
  }

  const secret = getSessionSecret(env, request);
  if (!secret) {
    return { ok: false, response: notFoundResponse() };
  }

  const token = getCookie(request, ADMIN_COOKIE_NAME);
  if (!token) {
    return { ok: false, response: notFoundResponse() };
  }

  const valid = await verifySessionToken(token, secret);
  if (!valid) {
    return { ok: false, response: notFoundResponse() };
  }

  return { ok: true, secret };
}

interface RateLimitRow {
  ip_hash: string;
  failed_attempts: number;
  window_started_at: string;
  locked_until: string | null;
}

export async function verifyAdminLogin(
  request: Request,
  env: Env,
  submittedPassword: string
): Promise<{ ok: true; cookieHeader: string } | { ok: false; response: Response }> {
  if (request.method !== 'POST') {
    return { ok: false, response: notFoundResponse() };
  }

  const secret = getSessionSecret(env, request);
  if (!secret) {
    return { ok: false, response: notFoundResponse() };
  }

  const ip = getClientIp(request);
  const ipHash = await sha256Hex(`${secret}:auth:${ip}`);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const windowMs = 15 * 60 * 1000;

  const row = await env.DB.prepare(`SELECT * FROM auth_rate_limits WHERE ip_hash = ?`)
    .bind(ipHash)
    .first<RateLimitRow>();

  if (row?.locked_until && Date.parse(row.locked_until) > nowMs) {
    return { ok: false, response: notFoundResponse() };
  }

  const expected = computeDailyUkPassword(new Date(nowMs));
  const matches = await constantTimeEqual(submittedPassword.trim(), expected);

  if (!matches) {
    const windowExpired = !row || nowMs - Date.parse(row.window_started_at) > windowMs;
    const nextAttempts = windowExpired ? 1 : row.failed_attempts + 1;
    const nextWindowStart = windowExpired ? nowIso : row.window_started_at;
    const lockedUntil = nextAttempts >= 5 ? new Date(nowMs + windowMs).toISOString() : null;

    await env.DB.prepare(
      `INSERT INTO auth_rate_limits (ip_hash, failed_attempts, window_started_at, locked_until)
       VALUES (?, ?, ?, ?)
       ON CONFLICT(ip_hash) DO UPDATE SET
         failed_attempts = excluded.failed_attempts,
         window_started_at = excluded.window_started_at,
         locked_until = excluded.locked_until`
    )
      .bind(ipHash, nextAttempts, nextWindowStart, lockedUntil)
      .run();

    return { ok: false, response: notFoundResponse() };
  }

  // Clear rate limit on valid login
  await env.DB.prepare(`DELETE FROM auth_rate_limits WHERE ip_hash = ?`).bind(ipHash).run();

  const token = await signSessionToken(secret, 43200);
  const isHttps = new URL(request.url).protocol === 'https:';
  const cookieFlags = [
    `${ADMIN_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=43200',
  ];
  if (isHttps) {
    cookieFlags.push('Secure');
  }

  return { ok: true, cookieHeader: cookieFlags.join('; ') };
}

export function buildLogoutCookieHeader(request: Request): string {
  const isHttps = new URL(request.url).protocol === 'https:';
  const flags = [
    `${ADMIN_COOKIE_NAME}=`,
    'Path=/',
    'HttpOnly',
    'SameSite=Strict',
    'Max-Age=0',
  ];
  if (isHttps) {
    flags.push('Secure');
  }
  return flags.join('; ');
}
