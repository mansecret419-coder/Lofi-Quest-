import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { NextFunction, Request, Response } from 'express';

const COOKIE_NAME = 'lofi_session';
const SESSION_TTL_SEC = 30 * 24 * 60 * 60; // 30 days

const MIN_PROD_SECRET_LEN = 32;
const MIN_DEV_SECRET_LEN = 16;
const WALLET_SWITCH_TTL_SEC = 5 * 60;

// Runtime-generated random secret when SESSION_SECRET is unset (never a hardcoded string).
let runtimeGeneratedSecret: Buffer | null = null;
let warningLogged = false;

function resolvePrivateSecretPath(): string {
  const configuredDir = process.env.RESCUE_DATA_DIR?.trim();
  const baseDir = configuredDir || path.resolve(process.cwd(), '.lofi-quest-data');
  return path.join(baseDir, '.session-secret');
}

export function assertSessionConfig(): void {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.SESSION_SECRET?.trim() || '';
  const minLen = isProd ? MIN_PROD_SECRET_LEN : MIN_DEV_SECRET_LEN;

  if (configured.length >= minLen) {
    return;
  }

  if (isProd && configured.length > 0 && configured.length < MIN_PROD_SECRET_LEN) {
    throw new Error(
      `SESSION_SECRET must be at least ${MIN_PROD_SECRET_LEN} characters in production (got ${configured.length}).`
    );
  }

  if (!warningLogged) {
    warningLogged = true;
    console.warn(
      isProd
        ? '[runtime-secret] SESSION_SECRET is unset in production; using an instance-local 256-bit runtime secret (set SESSION_SECRET >= 32 chars for multi-instance persistence).'
        : '[dev-only] SESSION_SECRET is unset or shorter than 16 chars; using an ephemeral dev signing secret. Set SESSION_SECRET (>= 32 chars) for production.'
    );
  }
}

function getOrCreateRuntimeSecret(): Buffer {
  if (runtimeGeneratedSecret) {
    return runtimeGeneratedSecret;
  }
  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    // In production without SESSION_SECRET, keep the 256-bit key strictly in process memory (never in shared /tmp).
    runtimeGeneratedSecret = crypto.randomBytes(32);
    return runtimeGeneratedSecret;
  }
  const secretPath = resolvePrivateSecretPath();
  try {
    fs.mkdirSync(path.dirname(secretPath), { recursive: true, mode: 0o700 });
    if (fs.existsSync(secretPath)) {
      const hex = fs.readFileSync(secretPath, 'utf8').trim();
      if (/^[a-f0-9]{64}$/i.test(hex)) {
        runtimeGeneratedSecret = Buffer.from(hex, 'hex');
        return runtimeGeneratedSecret;
      }
    }
    const fresh = crypto.randomBytes(32);
    fs.writeFileSync(secretPath, fresh.toString('hex'), { encoding: 'utf8', mode: 0o600 });
    runtimeGeneratedSecret = fresh;
    return runtimeGeneratedSecret;
  } catch {
    runtimeGeneratedSecret = crypto.randomBytes(32);
    return runtimeGeneratedSecret;
  }
}

function getSigningKey(): Buffer {
  const isProd = process.env.NODE_ENV === 'production';
  const configured = process.env.SESSION_SECRET?.trim() || '';
  const minLen = isProd ? MIN_PROD_SECRET_LEN : MIN_DEV_SECRET_LEN;

  if (configured.length >= minLen) {
    return crypto.createHash('sha256').update(configured).digest();
  }

  if (isProd && configured.length > 0) {
    throw new Error(
      `SESSION_SECRET must be at least ${MIN_PROD_SECRET_LEN} characters in production (got ${configured.length}).`
    );
  }

  assertSessionConfig();
  return getOrCreateRuntimeSecret();
}

interface SessionTokenPayload {
  pid: string;
  v?: number;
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

export function signSessionToken(playerId: string, sessionVersion = 1): string {
  const nowSec = Math.floor(Date.now() / 1000);
  const payload: SessionTokenPayload = {
    pid: playerId,
    v: Number.isInteger(sessionVersion) && sessionVersion > 0 ? sessionVersion : 1,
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

function readBearerToken(req: Request): string | null {
  const auth = req.headers.authorization;
  if (typeof auth !== 'string') return null;
  const match = auth.match(/^Bearer\s+([^\s]+)$/i);
  return match ? match[1].trim() : null;
}

export interface VerifiedSessionToken {
  playerId: string;
  sessionVersion: number;
}

export function readSessionToken(req: Request): VerifiedSessionToken | null {
  const cookies = parseCookies(req);
  const rawCookieToken = cookies[COOKIE_NAME];
  const verifiedCookie = rawCookieToken ? verifySessionToken(rawCookieToken) : null;

  const rawBearerToken = readBearerToken(req);
  const verifiedBearer = rawBearerToken ? verifySessionToken(rawBearerToken) : null;

  const normalize = (p: SessionTokenPayload): VerifiedSessionToken => ({
    playerId: p.pid,
    sessionVersion: typeof p.v === 'number' && Number.isInteger(p.v) && p.v > 0 ? p.v : 1,
  });

  if (verifiedCookie && verifiedBearer) {
    if (verifiedCookie.pid === verifiedBearer.pid) {
      return verifiedBearer.iat >= verifiedCookie.iat
        ? normalize(verifiedBearer)
        : normalize(verifiedCookie);
    }
    return verifiedBearer.iat >= verifiedCookie.iat
      ? normalize(verifiedBearer)
      : normalize(verifiedCookie);
  }
  if (verifiedBearer) return normalize(verifiedBearer);
  if (verifiedCookie) return normalize(verifiedCookie);
  return null;
}

export function readSessionPlayerId(req: Request): string | null {
  return readSessionToken(req)?.playerId ?? null;
}

export function isHttpsRequest(req: Request): boolean {
  if (req.secure) return true;
  const forwardedProto = String(req.headers['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (forwardedProto === 'https') return true;
  const forwarded = String(req.headers.forwarded || '').toLowerCase();
  if (/proto=https\b/.test(forwarded)) return true;
  if (String(req.headers['x-forwarded-ssl'] || '').trim().toLowerCase() === 'on') return true;
  return false;
}

export function setSessionCookie(
  req: Request,
  res: Response,
  playerId: string,
  sessionVersion = 1
): string {
  const token = signSessionToken(playerId, sessionVersion);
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
  return token;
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
