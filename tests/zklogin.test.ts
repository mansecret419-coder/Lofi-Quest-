import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import express from 'express';
import { jwtToAddress } from '@mysten/sui/zklogin';
import {
  consumeZkLoginState,
  createZkLoginState,
  deriveDeterministicUserSalt,
  getAppUrl,
  getZkLoginRedirectUri,
  getZkLoginServerConfig,
  mountZkLoginRoutes,
  parseCookieHeader,
  renderZkLoginCallbackHtml,
  validateOidcClaims,
  verifyOidcJwtSignatureWithJwk,
} from '../server/zklogin';

function toBase64Url(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function createSignedRs256Jwt(
  payload: Record<string, unknown>,
  privateKey: crypto.KeyObject,
  kid = 'test-key-1',
): string {
  const header = { alg: 'RS256', typ: 'JWT', kid };
  const headerPart = toBase64Url(JSON.stringify(header));
  const payloadPart = toBase64Url(JSON.stringify(payload));
  const signingInput = `${headerPart}.${payloadPart}`;
  const sig = crypto.sign('RSA-SHA256', Buffer.from(signingInput, 'utf8'), privateKey);
  return `${signingInput}.${toBase64Url(sig)}`;
}

test('getAppUrl and getZkLoginRedirectUri strip trailing slashes from APP_URL', () => {
  assert.equal(
    getAppUrl({ APP_URL: 'https://example-app.run.app///' } as NodeJS.ProcessEnv),
    'https://example-app.run.app',
  );
  assert.equal(
    getZkLoginRedirectUri({ APP_URL: 'https://example-app.run.app/' } as NodeJS.ProcessEnv),
    'https://example-app.run.app/auth/zklogin/callback',
  );
  assert.equal(
    getZkLoginRedirectUri({ PORT: '3000' } as NodeJS.ProcessEnv),
    'http://localhost:3000/auth/zklogin/callback',
  );
});

test('getZkLoginServerConfig accurately computes readiness for testnet and mainnet', () => {
  const unconfigured = getZkLoginServerConfig({ SUI_NETWORK: 'testnet' } as NodeJS.ProcessEnv);
  assert.equal(unconfigured.ready, false);
  assert.equal(unconfigured.googleConfigured, false);
  assert.equal(unconfigured.defaultProverActive, true);

  const testnetGoogleOnly = getZkLoginServerConfig({
    SUI_NETWORK: 'testnet',
    GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
  } as NodeJS.ProcessEnv);
  assert.equal(testnetGoogleOnly.ready, true);
  assert.equal(testnetGoogleOnly.googleConfigured, true);
  assert.equal(testnetGoogleOnly.saltMode, 'ephemeral_dev_salt');

  const mainnetNeedsProverAndSalt = getZkLoginServerConfig({
    SUI_NETWORK: 'mainnet',
    GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
  } as NodeJS.ProcessEnv);
  assert.equal(mainnetNeedsProverAndSalt.ready, false);

  const mainnetWithEnoki = getZkLoginServerConfig({
    SUI_NETWORK: 'mainnet',
    GOOGLE_CLIENT_ID: '12345.apps.googleusercontent.com',
    ENOKI_API_KEY: 'enoki_live_test',
  } as NodeJS.ProcessEnv);
  assert.equal(mainnetWithEnoki.ready, true);
  assert.equal(mainnetWithEnoki.saltMode, 'enoki');
});

test('browser-bound CSRF state validates once and rejects replay, wrong cookie, wrong provider, and expiry', () => {
  const now = 1_700_000_000_000;
  const { state, browserNonce } = createZkLoginState('google', 'ephemeral_nonce_abc123', now);

  const okRes = consumeZkLoginState(state, browserNonce, 'google', now + 5_000);
  assert.equal(okRes.ok, true);
  if (okRes.ok) {
    assert.equal(okRes.zkNonce, 'ephemeral_nonce_abc123');
  }

  // Single-use replay rejection
  const replayRes = consumeZkLoginState(state, browserNonce, 'google', now + 6_000);
  assert.equal(replayRes.ok, false);

  // Wrong cookie rejection (CSRF)
  const s2 = createZkLoginState('google', 'nonce_2', now);
  const wrongCookie = consumeZkLoginState(s2.state, 'forged_cookie', 'google', now + 1_000);
  assert.equal(wrongCookie.ok, false);

  // Provider mismatch rejection
  const s3 = createZkLoginState('apple', 'nonce_3', now);
  const wrongProvider = consumeZkLoginState(s3.state, s3.browserNonce, 'google', now + 1_000);
  assert.equal(wrongProvider.ok, false);

  // Expiry rejection (> 10 minutes)
  const s4 = createZkLoginState('google', 'nonce_4', now);
  const expired = consumeZkLoginState(s4.state, s4.browserNonce, 'google', now + 11 * 60 * 1000);
  assert.equal(expired.ok, false);
});

test('deriveDeterministicUserSalt produces deterministic 128-bit Sui zkLogin salt compatible with jwtToAddress', () => {
  const { privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const saltA1 = deriveDeterministicUserSalt(
    'https://accounts.google.com',
    'client-1',
    'sub-user-1',
    'super-secret-master-salt',
  );
  const saltA2 = deriveDeterministicUserSalt(
    'https://accounts.google.com',
    'client-1',
    'sub-user-1',
    'super-secret-master-salt',
  );
  const saltB = deriveDeterministicUserSalt(
    'https://accounts.google.com',
    'client-1',
    'sub-user-2',
    'super-secret-master-salt',
  );

  assert.equal(saltA1, saltA2);
  assert.notEqual(saltA1, saltB);
  assert.ok(BigInt(saltA1) > 0n);
  assert.ok(BigInt(saltA1) < (1n << 128n));

  const jwt = createSignedRs256Jwt(
    {
      iss: 'https://accounts.google.com',
      aud: 'client-1',
      sub: 'sub-user-1',
      exp: Math.floor(Date.now() / 1000) + 3600,
      nonce: 'testnonce',
    },
    privateKey,
  );
  const suiAddress = jwtToAddress(jwt, saltA1, false);
  assert.match(suiAddress, /^0x[a-f0-9]{64}$/);
});

test('RS256 JWT signature verification and OIDC claim validation enforce integrity and nonce binding', () => {
  const { privateKey, publicKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
  const jwk = publicKey.export({ format: 'jwk' }) as { kty: string; n: string; e: string };

  const nowSec = 1_750_000_000;
  const payload = {
    iss: 'https://accounts.google.com',
    aud: 'my-google-client-id',
    sub: '1092837465',
    exp: nowSec + 300,
    nonce: 'bound-zk-nonce-xyz',
    email: 'explorer@example.com',
    name: 'Alpine Explorer',
  };
  const jwt = createSignedRs256Jwt(payload, privateKey);

  assert.equal(verifyOidcJwtSignatureWithJwk(jwt, jwk), true);

  // Tamper with payload
  const parts = jwt.split('.');
  const tamperedPayload = toBase64Url(JSON.stringify({ ...payload, sub: 'attacker-sub' }));
  const tamperedJwt = `${parts[0]}.${tamperedPayload}.${parts[2]}`;
  assert.equal(verifyOidcJwtSignatureWithJwk(tamperedJwt, jwk), false);

  // Claim checks pass for matching values
  const claims = validateOidcClaims(payload, {
    provider: 'google',
    expectedClientId: 'my-google-client-id',
    expectedNonce: 'bound-zk-nonce-xyz',
    nowSec,
  });
  assert.equal(claims.sub, '1092837465');
  assert.equal(claims.email, 'explorer@example.com');

  // Wrong audience fails
  assert.throws(() =>
    validateOidcClaims(payload, {
      provider: 'google',
      expectedClientId: 'different-client-id',
      expectedNonce: 'bound-zk-nonce-xyz',
      nowSec,
    }),
  );

  // Wrong nonce fails
  assert.throws(() =>
    validateOidcClaims(payload, {
      provider: 'google',
      expectedClientId: 'my-google-client-id',
      expectedNonce: 'different-nonce',
      nowSec,
    }),
  );

  // Expired token fails
  assert.throws(() =>
    validateOidcClaims(payload, {
      provider: 'google',
      expectedClientId: 'my-google-client-id',
      expectedNonce: 'bound-zk-nonce-xyz',
      nowSec: nowSec + 500,
    }),
  );
});

test('renderZkLoginCallbackHtml escapes script tags and enforces window.location.origin', () => {
  const html = renderZkLoginCallbackHtml({
    error: '</script><script>alert(1)</script>',
  });
  assert.ok(!html.includes('</script><script>alert(1)'));
  assert.ok(html.includes('window.location.origin'));
  assert.ok(!html.includes("postMessage(message, '*')"));
});

test('parseCookieHeader parses cookies cleanly', () => {
  const cookies = parseCookieHeader('foo=bar; zklogin_state_nonce=abc%20123; theme=dark');
  assert.equal(cookies.foo, 'bar');
  assert.equal(cookies.zklogin_state_nonce, 'abc 123');
  assert.equal(cookies.theme, 'dark');
});

test('Express zkLogin routes handle start, callback (with/without slash), and reject forged complete', async () => {
  const prevGoogle = process.env.GOOGLE_CLIENT_ID;
  const prevAppUrl = process.env.APP_URL;

  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json());
  mountZkLoginRoutes(app, () => false);

  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const baseUrl = `http://127.0.0.1:${address.port}`;

  try {
    process.env.APP_URL = 'https://ais-dev-example.run.app';
    delete process.env.GOOGLE_CLIENT_ID;

    // 1. Start returns 503 when GOOGLE_CLIENT_ID is unset
    const unconfiguredRes = await fetch(`${baseUrl}/api/zklogin/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ provider: 'google', nonce: 'AbCdEfGhIjKlMnOpQrStUv' }),
    });
    assert.equal(unconfiguredRes.status, 503);

    // 2. Start returns Google OAuth URL + browser-bound cookie when GOOGLE_CLIENT_ID is set
    process.env.GOOGLE_CLIENT_ID = 'test-client-123.apps.googleusercontent.com';
    const startRes = await fetch(`${baseUrl}/api/zklogin/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-forwarded-proto': 'https' },
      body: JSON.stringify({ provider: 'google', nonce: 'AbCdEfGhIjKlMnOpQrStUv' }),
    });
    assert.equal(startRes.status, 200);
    const setCookie = startRes.headers.get('set-cookie') || '';
    assert.ok(setCookie.includes('zklogin_state_nonce='));
    assert.ok(setCookie.includes('HttpOnly'));
    assert.ok(setCookie.includes('SameSite=None'));
    assert.ok(setCookie.includes('Secure'));
    assert.ok(!setCookie.includes('Partitioned'));

    const startJson = (await startRes.json()) as { url: string; redirectUri: string };
    assert.ok(startJson.url.startsWith('https://accounts.google.com/o/oauth2/v2/auth?'));
    assert.equal(startJson.redirectUri, 'https://ais-dev-example.run.app/auth/zklogin/callback');
    assert.ok(startJson.url.includes(encodeURIComponent(startJson.redirectUri)));

    // 3. Callback routes (both without and with trailing slash) return 200 HTML
    const cb1 = await fetch(`${baseUrl}/auth/zklogin/callback`);
    assert.equal(cb1.status, 200);
    assert.ok((cb1.headers.get('content-type') || '').includes('text/html'));

    const cb2 = await fetch(`${baseUrl}/auth/zklogin/callback/`);
    assert.equal(cb2.status, 200);

    // 4. Complete rejects forged state without cookie
    const forgedComplete = await fetch(`${baseUrl}/api/zklogin/complete`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        provider: 'google',
        idToken: 'header.payload.signature',
        state: 'forged-state',
      }),
    });
    assert.equal(forgedComplete.status, 400);
  } finally {
    if (prevGoogle === undefined) delete process.env.GOOGLE_CLIENT_ID;
    else process.env.GOOGLE_CLIENT_ID = prevGoogle;
    if (prevAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = prevAppUrl;
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
