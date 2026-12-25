import crypto from 'crypto';
import express from 'express';
import { jwtToAddress } from '@mysten/sui/zklogin';

export type ZkLoginProvider = 'google' | 'apple';
export type ZkLoginSaltMode =
  | 'enoki'
  | 'custom_salt_service'
  | 'server_hmac'
  | 'ephemeral_dev_salt';

export interface ZkLoginServerConfig {
  network: 'testnet' | 'mainnet' | 'devnet';
  googleConfigured: boolean;
  appleConfigured: boolean;
  enokiConfigured: boolean;
  proverConfigured: boolean;
  saltConfigured: boolean;
  masterSaltConfigured: boolean;
  defaultProverActive: boolean;
  saltMode: ZkLoginSaltMode;
  redirectUri: string;
  appUrl: string;
  ready: boolean;
  missing: string[];
}

interface PendingZkLoginState {
  provider: ZkLoginProvider;
  zkNonce: string;
  nonceHash: string;
  createdAt: number;
}

interface JwkKey {
  kty: string;
  kid?: string;
  alg?: string;
  use?: string;
  n?: string;
  e?: string;
}

interface JwksCacheEntry {
  keys: JwkKey[];
  fetchedAt: number;
}

export interface VerifiedOidcClaims {
  iss: string;
  sub: string;
  aud: string;
  exp: number;
  nonce: string;
  email?: string;
  name?: string;
}

const STATE_COOKIE_NAME = 'zklogin_state_nonce';
const STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const MAX_PENDING_STATES = 500;
const JWKS_TTL_MS = 60 * 60 * 1000; // 1 hour
const DEFAULT_DEV_PROVER_URL = 'https://prover-dev.mystenlabs.com/v1';

const JWKS_ENDPOINTS: Record<ZkLoginProvider, string> = {
  google: 'https://www.googleapis.com/oauth2/v3/certs',
  apple: 'https://appleid.apple.com/auth/keys',
};

const VALID_ISSUERS: Record<ZkLoginProvider, string[]> = {
  google: ['https://accounts.google.com', 'accounts.google.com'],
  apple: ['https://appleid.apple.com'],
};

const globalStore = globalThis as typeof globalThis & {
  __lofiZkLoginStates?: Map<string, PendingZkLoginState>;
  __lofiZkLoginJwks?: Map<ZkLoginProvider, JwksCacheEntry>;
  __lofiZkLoginEphemeralSaltKey?: string;
};

function getPendingStatesMap(): Map<string, PendingZkLoginState> {
  if (!globalStore.__lofiZkLoginStates) {
    globalStore.__lofiZkLoginStates = new Map<string, PendingZkLoginState>();
  }
  return globalStore.__lofiZkLoginStates;
}

function getJwksCacheMap(): Map<ZkLoginProvider, JwksCacheEntry> {
  if (!globalStore.__lofiZkLoginJwks) {
    globalStore.__lofiZkLoginJwks = new Map<ZkLoginProvider, JwksCacheEntry>();
  }
  return globalStore.__lofiZkLoginJwks;
}

function getEphemeralSaltSecret(): string {
  if (!globalStore.__lofiZkLoginEphemeralSaltKey) {
    globalStore.__lofiZkLoginEphemeralSaltKey = crypto.randomBytes(32).toString('hex');
  }
  return globalStore.__lofiZkLoginEphemeralSaltKey;
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function timingSafeHexEqual(aHex: string, bHex: string): boolean {
  const a = Buffer.from(aHex, 'utf8');
  const b = Buffer.from(bHex, 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export function parseCookieHeader(cookieHeader?: string): Record<string, string> {
  const result: Record<string, string> = {};
  if (!cookieHeader) return result;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const key = part.slice(0, idx).trim();
    const val = part.slice(idx + 1).trim();
    if (!key) continue;
    try {
      result[key] = decodeURIComponent(val);
    } catch {
      result[key] = val;
    }
  }
  return result;
}

export function getAppUrl(env: NodeJS.ProcessEnv = process.env): string {
  const raw = env.APP_URL?.trim();
  if (raw && /^https?:\/\//i.test(raw)) {
    return raw.replace(/\/+$/, '');
  }
  const port = env.PORT?.trim() || '3000';
  return `http://localhost:${port}`;
}

export function getZkLoginRedirectUri(env: NodeJS.ProcessEnv = process.env): string {
  return `${getAppUrl(env)}/auth/zklogin/callback`;
}

function getGoogleClientId(env: NodeJS.ProcessEnv = process.env): string {
  return (env.GOOGLE_CLIENT_ID || env.VITE_GOOGLE_CLIENT_ID || '').trim();
}

function getAppleClientId(env: NodeJS.ProcessEnv = process.env): string {
  return (env.APPLE_CLIENT_ID || env.VITE_APPLE_CLIENT_ID || '').trim();
}

function getEnokiApiKey(env: NodeJS.ProcessEnv = process.env): string {
  return (env.ENOKI_API_KEY || env.VITE_ENOKI_API_KEY || '').trim();
}

function getCustomSaltUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.ZKLOGIN_SALT_URL || env.VITE_ZKLOGIN_SALT_URL || '').trim();
}

function getCustomProverUrl(env: NodeJS.ProcessEnv = process.env): string {
  return (env.ZKLOGIN_PROVER_URL || env.VITE_ZKLOGIN_PROVER_URL || '').trim();
}

function getMasterSaltSecret(env: NodeJS.ProcessEnv = process.env): string {
  return (env.ZKLOGIN_MASTER_SALT_SECRET || '').trim();
}

export function getZkLoginServerConfig(env: NodeJS.ProcessEnv = process.env): ZkLoginServerConfig {
  const networkRaw = (env.SUI_NETWORK || env.VITE_SUI_NETWORK || 'testnet').toLowerCase();
  const network = networkRaw === 'mainnet' || networkRaw === 'devnet' ? networkRaw : 'testnet';

  const googleConfigured = Boolean(getGoogleClientId(env));
  const appleConfigured = Boolean(getAppleClientId(env));
  const enokiConfigured = Boolean(getEnokiApiKey(env));
  const proverUrlConfigured = Boolean(getCustomProverUrl(env));
  const customSaltConfigured = Boolean(getCustomSaltUrl(env));
  const masterSaltConfigured = Boolean(getMasterSaltSecret(env));
  const defaultProverActive = !enokiConfigured && !proverUrlConfigured && network !== 'mainnet';

  const saltMode: ZkLoginSaltMode = enokiConfigured
    ? 'enoki'
    : customSaltConfigured
      ? 'custom_salt_service'
      : masterSaltConfigured
        ? 'server_hmac'
        : 'ephemeral_dev_salt';

  const proverReady = enokiConfigured || proverUrlConfigured || defaultProverActive;
  const saltReady = true; // Server HMAC salt fallback ensures zero-friction testnet onboarding
  const missing: string[] = [];

  if (!googleConfigured && !appleConfigured) {
    missing.push('GOOGLE_CLIENT_ID (or APPLE_CLIENT_ID)');
  }
  if (!proverReady) {
    missing.push('ENOKI_API_KEY or ZKLOGIN_PROVER_URL (required on mainnet)');
  }
  if (network === 'mainnet' && !enokiConfigured && !customSaltConfigured && !masterSaltConfigured) {
    missing.push('ZKLOGIN_MASTER_SALT_SECRET (or ENOKI_API_KEY) for persistent mainnet addresses');
  }

  const appUrl = getAppUrl(env);
  const redirectUri = getZkLoginRedirectUri(env);

  const ready =
    (googleConfigured || appleConfigured) &&
    proverReady &&
    (network !== 'mainnet' || enokiConfigured || customSaltConfigured || masterSaltConfigured);

  return {
    network,
    googleConfigured,
    appleConfigured,
    enokiConfigured,
    proverConfigured: proverReady,
    saltConfigured: saltReady,
    masterSaltConfigured,
    defaultProverActive,
    saltMode,
    redirectUri,
    appUrl,
    ready,
    missing,
  };
}

export function createZkLoginState(
  provider: ZkLoginProvider,
  zkNonce: string,
  now = Date.now(),
): { state: string; browserNonce: string } {
  const store = getPendingStatesMap();

  // Prune expired entries before adding new state
  for (const [key, entry] of store.entries()) {
    if (now - entry.createdAt > STATE_TTL_MS) {
      store.delete(key);
    }
  }
  while (store.size >= MAX_PENDING_STATES) {
    const oldest = store.keys().next().value;
    if (!oldest) break;
    store.delete(oldest);
  }

  const state = crypto.randomBytes(24).toString('base64url');
  const browserNonce = crypto.randomBytes(24).toString('base64url');
  store.set(state, {
    provider,
    zkNonce,
    nonceHash: sha256Hex(browserNonce),
    createdAt: now,
  });

  return { state, browserNonce };
}

export function consumeZkLoginState(
  state: string,
  browserNonce: string | undefined,
  expectedProvider: ZkLoginProvider,
  now = Date.now(),
): { ok: true; zkNonce: string } | { ok: false; error: string } {
  if (!state || typeof state !== 'string' || state.length > 256) {
    return { ok: false, error: 'Missing or malformed OAuth state parameter.' };
  }
  if (!browserNonce || typeof browserNonce !== 'string') {
    return { ok: false, error: 'Missing browser session cookie for OAuth state verification.' };
  }

  const store = getPendingStatesMap();
  const entry = store.get(state);
  if (!entry) {
    return { ok: false, error: 'OAuth state is invalid, expired, or already used. Please sign in again.' };
  }

  // Single-use consumption
  store.delete(state);

  if (now - entry.createdAt > STATE_TTL_MS) {
    return { ok: false, error: 'OAuth sign-in session expired. Please try again.' };
  }
  if (entry.provider !== expectedProvider) {
    return { ok: false, error: 'OAuth provider mismatch.' };
  }
  if (!timingSafeHexEqual(sha256Hex(browserNonce), entry.nonceHash)) {
    return { ok: false, error: 'OAuth state cookie binding check failed (CSRF protection).' };
  }

  return { ok: true, zkNonce: entry.zkNonce };
}

/**
 * Derives a deterministic 128-bit unsigned integer salt string compatible with Sui zkLogin.
 * Matches Sui's requirement that userSalt be a <=16-byte positive BigInt decimal string.
 */
export function deriveDeterministicUserSalt(
  iss: string,
  aud: string,
  sub: string,
  masterSecret: string,
): string {
  const hmac = crypto
    .createHmac('sha256', masterSecret)
    .update(`${iss}\0${aud}\0${sub}`, 'utf8')
    .digest();
  // Take first 16 bytes (128 bits) and ensure strictly positive non-zero value
  const hex128 = hmac.subarray(0, 16).toString('hex');
  const val = BigInt(`0x${hex128}`);
  return (val === 0n ? 1n : val).toString(10);
}

function base64UrlToBuffer(input: string): Buffer {
  const normalized = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (normalized.length % 4)) % 4;
  return Buffer.from(normalized + '='.repeat(padLen), 'base64');
}

export function decodeJwtParts(jwt: string): {
  header: Record<string, unknown>;
  payload: Record<string, unknown>;
  signingInput: string;
  signature: Buffer;
} {
  const segments = jwt.split('.');
  if (segments.length !== 3) {
    throw new Error('Malformed JWT structure.');
  }
  const [headerB64, payloadB64, sigB64] = segments;
  if (!headerB64 || !payloadB64 || !sigB64) {
    throw new Error('Incomplete JWT segments.');
  }
  const header = JSON.parse(base64UrlToBuffer(headerB64).toString('utf8')) as Record<string, unknown>;
  const payload = JSON.parse(base64UrlToBuffer(payloadB64).toString('utf8')) as Record<string, unknown>;
  const signature = base64UrlToBuffer(sigB64);

  return {
    header,
    payload,
    signingInput: `${headerB64}.${payloadB64}`,
    signature,
  };
}

export function verifyOidcJwtSignatureWithJwk(jwt: string, jwk: JwkKey): boolean {
  const { header, signingInput, signature } = decodeJwtParts(jwt);
  if (header.alg !== 'RS256') {
    return false;
  }
  if (jwk.kty !== 'RSA' || !jwk.n || !jwk.e) {
    return false;
  }
  const publicKey = crypto.createPublicKey({
    key: {
      kty: 'RSA',
      n: jwk.n,
      e: jwk.e,
    },
    format: 'jwk',
  });

  return crypto.verify('RSA-SHA256', Buffer.from(signingInput, 'utf8'), publicKey, signature);
}

export function validateOidcClaims(
  payload: Record<string, unknown>,
  options: {
    provider: ZkLoginProvider;
    expectedClientId: string;
    expectedNonce: string;
    nowSec?: number;
  },
): VerifiedOidcClaims {
  const nowSec = options.nowSec ?? Math.floor(Date.now() / 1000);
  const iss = typeof payload.iss === 'string' ? payload.iss : '';
  const sub = typeof payload.sub === 'string' ? payload.sub : '';
  const nonce = typeof payload.nonce === 'string' ? payload.nonce : '';
  const exp = typeof payload.exp === 'number' ? payload.exp : 0;

  const rawAud = payload.aud;
  let aud = '';
  if (typeof rawAud === 'string') {
    aud = rawAud;
  } else if (Array.isArray(rawAud) && rawAud.includes(options.expectedClientId)) {
    aud = options.expectedClientId;
  }

  if (!VALID_ISSUERS[options.provider].includes(iss)) {
    throw new Error('Token issuer (iss) does not match selected provider.');
  }
  if (!aud || aud !== options.expectedClientId) {
    throw new Error('Token audience (aud) does not match configured OAuth Client ID.');
  }
  if (!sub) {
    throw new Error('Token is missing required subject (sub) claim.');
  }
  if (!Number.isFinite(exp) || exp <= nowSec - 30) {
    throw new Error('ID token has expired.');
  }
  if (!nonce || nonce !== options.expectedNonce) {
    throw new Error('Token nonce does not match ephemeral zkLogin session.');
  }

  return {
    iss,
    sub,
    aud,
    exp,
    nonce,
    email: typeof payload.email === 'string' ? payload.email : undefined,
    name: typeof payload.name === 'string' ? payload.name : undefined,
  };
}

async function fetchProviderJwks(provider: ZkLoginProvider, forceRefresh = false): Promise<JwkKey[]> {
  const cache = getJwksCacheMap();
  const existing = cache.get(provider);
  if (!forceRefresh && existing && Date.now() - existing.fetchedAt < JWKS_TTL_MS) {
    return existing.keys;
  }

  const endpoint = JWKS_ENDPOINTS[provider];
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(endpoint, { signal: controller.signal });
    if (!res.ok) {
      throw new Error(`Failed to fetch ${provider} JWKS (HTTP ${res.status}).`);
    }
    const data = (await res.json()) as { keys?: JwkKey[] };
    if (!Array.isArray(data.keys) || data.keys.length === 0) {
      throw new Error(`Invalid JWKS response from ${provider}.`);
    }
    cache.set(provider, { keys: data.keys, fetchedAt: Date.now() });
    return data.keys;
  } finally {
    clearTimeout(timer);
  }
}

async function verifyProviderIdToken(
  provider: ZkLoginProvider,
  idToken: string,
  expectedClientId: string,
  expectedNonce: string,
): Promise<VerifiedOidcClaims> {
  const { header, payload } = decodeJwtParts(idToken);
  const kid = typeof header.kid === 'string' ? header.kid : '';
  if (header.alg !== 'RS256') {
    throw new Error('Unsupported OIDC signing algorithm.');
  }

  let keys = await fetchProviderJwks(provider, false);
  let matchingKey = kid ? keys.find((k) => k.kid === kid) : keys[0];

  if (!matchingKey) {
    // Key rotation fallback: refresh JWKS once
    keys = await fetchProviderJwks(provider, true);
    matchingKey = kid ? keys.find((k) => k.kid === kid) : keys[0];
  }

  if (!matchingKey) {
    throw new Error('Could not find matching signing key in provider JWKS.');
  }

  const signatureOk = verifyOidcJwtSignatureWithJwk(idToken, matchingKey);
  if (!signatureOk) {
    throw new Error('OIDC ID token cryptographic signature verification failed.');
  }

  return validateOidcClaims(payload, {
    provider,
    expectedClientId,
    expectedNonce,
  });
}

function isAllowedExternalHttpsUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

async function resolveUserSaltAndAddress(
  idToken: string,
  claims: VerifiedOidcClaims,
  env: NodeJS.ProcessEnv = process.env,
): Promise<{ userSalt: string; address: string; saltSource: ZkLoginSaltMode }> {
  const enokiKey = getEnokiApiKey(env);
  if (enokiKey) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const enokiRes = await fetch('https://api.enoki.mystenlabs.com/v1/zklogin', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${enokiKey}`,
          'zklogin-jwt': idToken,
        },
        signal: controller.signal,
      });
      if (!enokiRes.ok) {
        throw new Error(`Enoki zkLogin salt lookup failed (HTTP ${enokiRes.status}).`);
      }
      const json = (await enokiRes.json()) as {
        data?: { salt?: string; address?: string };
        salt?: string;
        address?: string;
      };
      const salt = json.data?.salt || json.salt;
      const address = json.data?.address || json.address || (salt ? jwtToAddress(idToken, salt, false) : '');
      if (!salt || !address) {
        throw new Error('Enoki response missing salt or address.');
      }
      return { userSalt: salt, address, saltSource: 'enoki' };
    } finally {
      clearTimeout(timer);
    }
  }

  const customSaltUrl = getCustomSaltUrl(env);
  if (customSaltUrl) {
    if (!isAllowedExternalHttpsUrl(customSaltUrl)) {
      throw new Error('Configured ZKLOGIN_SALT_URL must use HTTPS.');
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10_000);
    try {
      const saltRes = await fetch(customSaltUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token: idToken }),
        signal: controller.signal,
      });
      if (!saltRes.ok) {
        throw new Error(`Salt service lookup failed (HTTP ${saltRes.status}).`);
      }
      const json = (await saltRes.json()) as { salt?: string };
      if (!json.salt) {
        throw new Error('Salt service returned an empty salt.');
      }
      const address = jwtToAddress(idToken, json.salt, false);
      return { userSalt: json.salt, address, saltSource: 'custom_salt_service' };
    } finally {
      clearTimeout(timer);
    }
  }

  const masterSecret = getMasterSaltSecret(env);
  const effectiveSecret = masterSecret || getEphemeralSaltSecret();
  const userSalt = deriveDeterministicUserSalt(claims.iss, claims.aud, claims.sub, effectiveSecret);
  const address = jwtToAddress(idToken, userSalt, false);
  return {
    userSalt,
    address,
    saltSource: masterSecret ? 'server_hmac' : 'ephemeral_dev_salt',
  };
}

function escapeJsonForScript(value: unknown): string {
  return JSON.stringify(value).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026');
}

export function renderZkLoginCallbackHtml(postPayload?: {
  idToken?: string;
  state?: string;
  error?: string;
  errorDescription?: string;
}): string {
  const serverPayloadJson = postPayload ? escapeJsonForScript(postPayload) : 'null';
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>Completing Sui zkLogin...</title>
  <style>
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #07152b;
      color: #e0f2fe;
      font-family: system-ui, -apple-system, sans-serif;
      text-align: center;
      padding: 24px;
    }
    .card {
      max-width: 380px;
      padding: 24px;
      border-radius: 16px;
      background: #0d2140;
      border: 1px solid rgba(56, 189, 248, 0.35);
    }
    h1 { font-size: 18px; margin: 0 0 8px; }
    p { font-size: 13px; color: #bae6fd; margin: 0; line-height: 1.5; }
  </style>
</head>
<body>
  <div class="card">
    <h1 id="title">Completing Sui zkLogin...</h1>
    <p id="msg">Returning securely to LOFI QUEST. This window will close automatically.</p>
  </div>
  <script>
    (function () {
      var serverPayload = ${serverPayloadJson};
      var hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
      var queryParams = new URLSearchParams(window.location.search);

      var idToken = (serverPayload && serverPayload.idToken) || hashParams.get('id_token') || queryParams.get('id_token') || '';
      var state = (serverPayload && serverPayload.state) || hashParams.get('state') || queryParams.get('state') || '';
      var error = (serverPayload && serverPayload.error) || hashParams.get('error') || queryParams.get('error') || '';
      var errorDescription = (serverPayload && serverPayload.errorDescription) || hashParams.get('error_description') || queryParams.get('error_description') || '';

      try {
        window.history.replaceState(null, '', window.location.pathname);
      } catch (e) {}

      var message = {
        type: 'ZKLOGIN_OAUTH_RESULT',
        idToken: idToken,
        state: state,
        error: errorDescription || error || ''
      };

      if (window.opener && !window.opener.closed) {
        window.opener.postMessage(message, window.location.origin);
        window.close();
        setTimeout(function () {
          document.getElementById('title').textContent = 'Sign-in complete';
          document.getElementById('msg').textContent = 'You can now close this tab and return to LOFI QUEST.';
        }, 400);
      } else {
        document.getElementById('title').textContent = error ? 'Sign-in cancelled' : 'Sign-in received';
        document.getElementById('msg').textContent = 'Please close this window and start zkLogin from the LOFI QUEST window.';
      }
    })();
  </script>
</body>
</html>`;
}

function buildStateCookieHeader(value: string, maxAgeSec: number, isHttps: boolean): string {
  const parts = [
    `${STATE_COOKIE_NAME}=${encodeURIComponent(value)}`,
    'HttpOnly',
    'Path=/api/zklogin',
    `Max-Age=${maxAgeSec}`,
  ];
  if (isHttps) {
    parts.push('Secure', 'SameSite=None');
  } else {
    parts.push('SameSite=Lax');
  }
  return parts.join('; ');
}

function isRequestHttps(req: express.Request): boolean {
  if (req.secure) return true;
  const fwdProto = req.headers['x-forwarded-proto'];
  if (typeof fwdProto === 'string' && fwdProto.split(',')[0].trim() === 'https') {
    return true;
  }
  return getAppUrl().startsWith('https://');
}

export function mountZkLoginRoutes(
  app: express.Express,
  isRateLimited: (key: string, maxRequests: number, windowMs: number) => boolean,
): void {
  // Non-secret runtime configuration & callback URL info
  app.get('/api/zklogin/config', (_req, res) => {
    res.json(getZkLoginServerConfig());
  });

  // Start OAuth flow: creates browser-bound CSRF state cookie and returns provider authorize URL
  app.post('/api/zklogin/start', (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`zkstart:${clientIp}`, 30, 60_000)) {
      res.status(429).json({ error: 'Too many sign-in attempts. Please wait a moment.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const provider = body?.provider;
    const nonce = typeof body?.nonce === 'string' ? body.nonce.trim() : '';

    if (provider !== 'google' && provider !== 'apple') {
      res.status(400).json({ error: 'Unsupported zkLogin provider.' });
      return;
    }
    if (!nonce || nonce.length < 10 || nonce.length > 128 || !/^[A-Za-z0-9_-]+$/.test(nonce)) {
      res.status(400).json({ error: 'Invalid ephemeral zkLogin nonce.' });
      return;
    }

    const clientId = provider === 'google' ? getGoogleClientId() : getAppleClientId();
    const config = getZkLoginServerConfig();
    if (!clientId) {
      const envName = provider === 'google' ? 'GOOGLE_CLIENT_ID' : 'APPLE_CLIENT_ID';
      res.status(503).json({
        error: `${provider === 'google' ? 'Google' : 'Apple'} zkLogin is not configured yet. Add ${envName} in Settings > Secrets and register the callback URL.`,
        missing: [envName],
        redirectUri: config.redirectUri,
      });
      return;
    }

    const { state, browserNonce } = createZkLoginState(provider, nonce);
    const isHttps = isRequestHttps(req);
    res.setHeader('Set-Cookie', buildStateCookieHeader(browserNonce, Math.floor(STATE_TTL_MS / 1000), isHttps));

    const redirectUri = config.redirectUri;
    let authUrl: URL;
    if (provider === 'google') {
      authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'id_token');
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('state', state);
      authUrl.searchParams.set('prompt', 'select_account');
    } else {
      authUrl = new URL('https://appleid.apple.com/auth/authorize');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('response_type', 'id_token');
      authUrl.searchParams.set('response_mode', 'form_post');
      authUrl.searchParams.set('scope', 'openid email');
      authUrl.searchParams.set('nonce', nonce);
      authUrl.searchParams.set('state', state);
    }

    res.json({
      url: authUrl.toString(),
      redirectUri,
      provider,
    });
  });

  // OAuth Callback (register BOTH with and without trailing slash)
  app.get(['/auth/zklogin/callback', '/auth/zklogin/callback/'], (_req, res) => {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.status(200).send(renderZkLoginCallbackHtml());
  });

  // Apple form_post callback support
  app.post(
    ['/auth/zklogin/callback', '/auth/zklogin/callback/'],
    express.urlencoded({ extended: false, limit: '32kb' }),
    (req, res) => {
      const body = (req.body || {}) as Record<string, unknown>;
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.status(200).send(
        renderZkLoginCallbackHtml({
          idToken: typeof body.id_token === 'string' ? body.id_token : '',
          state: typeof body.state === 'string' ? body.state : '',
          error: typeof body.error === 'string' ? body.error : '',
          errorDescription: typeof body.error_description === 'string' ? body.error_description : '',
        }),
      );
    },
  );

  // Verify CSRF state + OIDC JWT signature/claims + derive Sui zkLogin address
  app.post('/api/zklogin/complete', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`zkcomplete:${clientIp}`, 20, 60_000)) {
      res.status(429).json({ ok: false, error: 'Too many verification attempts. Please wait a moment.' });
      return;
    }

    const isHttps = isRequestHttps(req);
    const clearCookie = () => {
      res.setHeader('Set-Cookie', buildStateCookieHeader('', 0, isHttps));
    };

    const body = req.body as Record<string, unknown>;
    const provider = body?.provider;
    const idToken = typeof body?.idToken === 'string' ? body.idToken.trim() : '';
    const state = typeof body?.state === 'string' ? body.state.trim() : '';

    if (provider !== 'google' && provider !== 'apple') {
      clearCookie();
      res.status(400).json({ ok: false, error: 'Invalid zkLogin provider.' });
      return;
    }
    if (!idToken || idToken.length > 16_384) {
      clearCookie();
      res.status(400).json({ ok: false, error: 'Missing or invalid OIDC ID token.' });
      return;
    }

    const cookies = parseCookieHeader(req.headers.cookie);
    const stateCheck = consumeZkLoginState(state, cookies[STATE_COOKIE_NAME], provider);
    clearCookie();

    if (!stateCheck.ok) {
      res.status(400).json({ ok: false, error: stateCheck.error });
      return;
    }

    const clientId = provider === 'google' ? getGoogleClientId() : getAppleClientId();
    if (!clientId) {
      res.status(503).json({ ok: false, error: 'OAuth client ID is not configured on the server.' });
      return;
    }

    try {
      const claims = await verifyProviderIdToken(provider, idToken, clientId, stateCheck.zkNonce);
      const { userSalt, address, saltSource } = await resolveUserSaltAndAddress(idToken, claims);
      const serverConfig = getZkLoginServerConfig();

      res.json({
        ok: true,
        provider,
        address,
        userSalt,
        saltSource,
        email: claims.email,
        name: claims.name,
        sub: claims.sub,
        proverReady: serverConfig.proverConfigured,
        network: serverConfig.network,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'zkLogin verification failed.';
      res.status(401).json({ ok: false, error: msg });
    }
  });

  // Optional ZK Proof proxy so full onchain zkLogin transaction signing works without exposing Enoki keys
  app.post('/api/zklogin/proof', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (isRateLimited(`zkproof:${clientIp}`, 10, 60_000)) {
      res.status(429).json({ ok: false, error: 'Proof rate limit exceeded. Please wait a moment.' });
      return;
    }

    const body = req.body as Record<string, unknown>;
    const jwt = typeof body?.jwt === 'string' ? body.jwt.trim() : '';
    const extendedEphemeralPublicKey =
      typeof body?.extendedEphemeralPublicKey === 'string' ? body.extendedEphemeralPublicKey.trim() : '';
    const maxEpoch = Number(body?.maxEpoch);
    const jwtRandomness = typeof body?.jwtRandomness === 'string' ? body.jwtRandomness.trim() : '';
    const salt = typeof body?.salt === 'string' ? body.salt.trim() : '';
    const keyClaimName = typeof body?.keyClaimName === 'string' ? body.keyClaimName.trim() : 'sub';

    if (!jwt || !extendedEphemeralPublicKey || !Number.isFinite(maxEpoch) || !jwtRandomness || !salt) {
      res.status(400).json({ ok: false, error: 'Missing required ZK proof parameters.' });
      return;
    }

    const config = getZkLoginServerConfig();
    const enokiKey = getEnokiApiKey();
    const customProver = getCustomProverUrl();

    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 25_000);
      try {
        if (enokiKey) {
          const enokiRes = await fetch('https://api.enoki.mystenlabs.com/v1/zklogin/zkp', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${enokiKey}`,
              'zklogin-jwt': jwt,
            },
            body: JSON.stringify({
              network: config.network,
              ephemeralPublicKey: extendedEphemeralPublicKey,
              maxEpoch,
              randomness: jwtRandomness,
            }),
            signal: controller.signal,
          });
          const data = await enokiRes.json().catch(() => ({}));
          if (!enokiRes.ok) {
            res.status(enokiRes.status).json({ ok: false, error: 'Enoki ZK prover rejected request.', detail: data });
            return;
          }
          res.json({ ok: true, proof: (data as { data?: unknown }).data ?? data });
          return;
        }

        const proverEndpoint = customProver || (config.network !== 'mainnet' ? DEFAULT_DEV_PROVER_URL : '');
        if (!proverEndpoint || !isAllowedExternalHttpsUrl(proverEndpoint)) {
          res.status(503).json({
            ok: false,
            error: 'No ZK prover configured. Set ENOKI_API_KEY or ZKLOGIN_PROVER_URL.',
          });
          return;
        }

        const proverRes = await fetch(proverEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            jwt,
            extendedEphemeralPublicKey,
            maxEpoch: String(maxEpoch),
            jwtRandomness,
            salt,
            keyClaimName,
          }),
          signal: controller.signal,
        });
        const data = await proverRes.json().catch(() => ({}));
        if (!proverRes.ok) {
          res.status(proverRes.status).json({ ok: false, error: 'ZK prover request failed.', detail: data });
          return;
        }
        res.json({ ok: true, proof: data });
      } finally {
        clearTimeout(timer);
      }
    } catch (err) {
      res.status(502).json({
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to reach ZK prover service.',
      });
    }
  });
}
