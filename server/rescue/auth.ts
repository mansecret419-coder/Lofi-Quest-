import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';

const COOKIE_NAME = 'lofi_session';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

const MIN_PROD_SECRET_LEN = 32;
const MIN_DEV_SECRET_LEN = 16;
const WALLET_SWITCH_TTL_SEC = 5 * 60;

// Development-only ephemeral fallback when SESSION_SECRET is unset (never committed to .env.example).
let devEphemeralSecret: Buffer | null = null;
let devWarningLogged = false;

export function assertSessionConfig(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.SESSION_SECRET?.trim() || '';

  if (isProd) {
    if (configured.length < MIN_PROD_SECRET_LEN) {
      throw new Error(
        `FATAL: SESSION_SECRET must be set to a persistent secret of at least ${MIN_PROD_SECRET_LEN} characters when NODE_ENV=production.`
      );
    }
    return;
  }

  if (configured.length >= MIN_DEV_SECRET_LEN) {
    return;
  }

  if (!devWarningLogged) {
    devWarningLogged = true;
    console.warn(
      '[dev-only] SESSION_SECRET is unset or shorter than 16 chars; using an ephemeral in-memory dev signing secret (sessions reset on server restart). Set SESSION_SECRET (>= 32 chars) for production.'
    );
  }
}

function getSigningKey(): Buffer {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.SESSION_SECRET?.trim() || '';

  if (isProd) {
    if (configured.length < MIN_PROD_SECRET_LEN) {
      throw new Error(
        `FATAL: SESSION_SECRET must be set to a persistent secret of at least ${MIN_PROD_SECRET_LEN} characters in production.`
      );
    }
    return crypto.createHash('sha256').update(configured).digest();
  }

  if (configured.length >= MIN_DEV_SECRET_LEN) {
    return crypto.createHash('sha256').update(configured).digest();
  }

  assertSessionConfig();
  if (!devEphemeralSecret) {
    devEphemeralSecret = crypto.randomBytes(32);
  }
  return devEphemeralSecret;
}

interface SessionTokenPayload {
  pid: string;
  iat: number;
  exp: number;
}

function toBase64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/g, '');
}

function fromBase64Url(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((input.length + 3) % 4);
  return Buffer.from(padded, 'base64');
}

export function signSessionToken(playerId: string): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    pid: playerId,
    iat: nowSec,
    exp: nowSec + SESSION_TTL_SEC,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encodedPayload).digest();
  return `${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifySessionToken(token: string): SessionTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = crypto.createHmac('sha256', getSigningKey()).update(encodedPayload).digest();
  let actualSig: Buffer;
  try {
    actualSig = fromBase64Url(encodedSig);
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as SessionTokenPayload;
    if (!parsed || typeof parsed.pid !== 'string' || typeof parsed.exp !== 'number') {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export interface WalletSwitchTokenPayload {
  kind: 'wallet_switch';
  guestPlayerId: string;
  walletPlayerId: string;
  walletAddress: string;
  iat: number;
  exp: number;
}

export function signWalletSwitchToken(params: {
  guestPlayerId: string;
  walletPlayerId: string;
  walletAddress: string;
}): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: WalletSwitchTokenPayload = {
    kind: 'wallet_switch',
    guestPlayerId: params.guestPlayerId,
    walletPlayerId: params.walletPlayerId,
    walletAddress: params.walletAddress,
    iat: nowSec,
    exp: nowSec + WALLET_SWITCH_TTL_SEC,
  };
  const encodedPayload = toBase64Url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', getSigningKey()).update(encodedPayload).digest();
  return `${encodedPayload}.${toBase64Url(sig)}`;
}

export function verifyWalletSwitchToken(token: string): WalletSwitchTokenPayload | null {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encodedPayload, encodedSig] = parts;
  if (!encodedPayload || !encodedSig) return null;

  const expectedSig = crypto.createHmac('sha256', getSigningKey()).update(encodedPayload).digest();
  let actualSig: Buffer;
  try {
    actualSig = fromBase64Url(encodedSig);
  } catch {
    return null;
  }
  if (actualSig.length !== expectedSig.length || !crypto.timingSafeEqual(actualSig, expectedSig)) {
    return null;
  }

  try {
    const parsed = JSON.parse(fromBase64Url(encodedPayload).toString('utf8')) as WalletSwitchTokenPayload;
    if (
      !parsed ||
      parsed.kind !== 'wallet_switch' ||
      typeof parsed.guestPlayerId !== 'string' ||
      typeof parsed.walletPlayerId !== 'string' ||
      typeof parsed.walletAddress !== 'string' ||
      typeof parsed.exp !== 'number'
    ) {
      return null;
    }
    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function parseCookies(req: Request): Record<string, string> {
  const header = req.headers.cookie;
  if (!header) return {};
  const result: Record<string, string> = {};
  for (const part of header.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function readSessionPlayerId(req: Request): string | null {
  const cookies = parseCookies(req);
  const rawToken = cookies[COOKIE_NAME];
  if (!rawToken) return null;
  const verified = verifySessionToken(rawToken);
  return verified ? verified.pid : null;
}

function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwarded = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  return forwarded === 'https';
}

export function setSessionCookie(req: Request, res: Response, playerId: string): void {
  const token = signSessionToken(playerId);
  const https = isHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    `Max-Age=${SESSION_TTL_SEC}`,
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

export function clearSessionCookie(req: Request, res: Response): void {
  const https = isHttpsRequest(req);
  const attrs = [
    `${COOKIE_NAME}=`,
    'HttpOnly',
    'Path=/',
    'Max-Age=0',
    https ? 'SameSite=None' : 'SameSite=Lax',
  ];
  if (https) {
    attrs.push('Secure', 'Partitioned');
  }
  res.setHeader('Set-Cookie', attrs.join('; '));
}

/**
 * CSRF protection for cookie-authenticated mutating routes.
 * Requires `X-Requested-With: LofiQuest` and, if `Origin` is present, validates
 * that it matches `X-Forwarded-Host`, `Host`, or `ALLOWED_ORIGIN`.
 */
export function requireCsrfGuard(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const xRequestedWith = String(req.headers['x-requested-with'] || '');
  if (xRequestedWith !== 'LofiQuest') {
    res.status(403).json({ error: 'Missing required X-Requested-With CSRF header.' });
    return;
  }

  const originHeader = typeof req.headers.origin === 'string' ? req.headers.origin.trim() : '';
  if (originHeader) {
    try {
      const originHost = new URL(originHeader).host.toLowerCase();
      const forwardedHost = String(req.headers['x-forwarded-host'] || '')
        .split(',')[0]
        .trim()
        .toLowerCase();
      const hostHeader = String(req.headers.host || '').trim().toLowerCase();
      const allowedOriginEnv = process.env.ALLOWED_ORIGIN?.trim();
      const allowedEnvHost = allowedOriginEnv ? new URL(allowedOriginEnv).host.toLowerCase() : '';

      const matches =
        (forwardedHost && originHost === forwardedHost) ||
        (hostHeader && originHost === hostHeader) ||
        (allowedEnvHost && originHost === allowedEnvHost);

      if (!matches) {
        res.status(403).json({ error: 'Cross-origin mutation rejected.' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Malformed Origin header.' });
      return;
    }
  }

  next();
}
