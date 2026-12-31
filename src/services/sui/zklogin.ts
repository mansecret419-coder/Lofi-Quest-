import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { generateNonce, generateRandomness } from '@mysten/sui/zklogin';
import { ConfigStatusResponse } from '../../types/sui';
import { dAppKit, defaultNetwork, isValidSuiAddress } from './dappKit';

const ZKLOGIN_SESSION_KEY = 'lofi_quest_zklogin_ephemeral_v1';
const EPOCH_CACHE_TTL_MS = 5 * 60 * 1000;
const OAUTH_POPUP_TIMEOUT_MS = 5 * 60 * 1000;

export interface ZkLoginConfigCheck {
  googleReady: boolean;
  proverReady: boolean;
  saltReady: boolean;
  enokiReady: boolean;
  missing: string[];
}

export interface ZkLoginAuthResult {
  ok: boolean;
  address?: string;
  name?: string;
  email?: string;
  saltSource?: string;
  message: string;
  needsSetup?: boolean;
}

interface StoredEphemeralSession {
  provider: 'google';
  maxEpoch: number;
  randomness: string;
  secretKey: string;
  createdAt: number;
}

let cachedEpoch: { value: number; fetchedAt: number } | null = null;
let epochInflight: Promise<number> | null = null;

async function fetchCurrentSuiEpoch(): Promise<number> {
  const now = Date.now();
  if (cachedEpoch && now - cachedEpoch.fetchedAt < EPOCH_CACHE_TTL_MS) {
    return cachedEpoch.value;
  }
  if (epochInflight) {
    return epochInflight;
  }

  epochInflight = (async () => {
    const client = dAppKit.getClient(defaultNetwork);
    const sysState = await client.getCurrentSystemState();
    const epoch = Number(sysState.systemState?.epoch ?? 0);
    const safeEpoch = Number.isFinite(epoch) && epoch >= 0 ? epoch : 0;
    cachedEpoch = { value: safeEpoch, fetchedAt: Date.now() };
    return safeEpoch;
  })();

  try {
    return await epochInflight;
  } finally {
    epochInflight = null;
  }
}

/**
 * Warms up the current Sui epoch cache in the background so opening the OAuth
 * popup stays inside the browser's user-gesture window.
 */
export function prefetchSuiEpoch(): void {
  if (typeof window === 'undefined') return;
  void fetchCurrentSuiEpoch().catch(() => {
    // Non-fatal: beginZkLoginOAuth will retry if needed
  });
}

export function clearZkLoginSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ZKLOGIN_SESSION_KEY);
  } catch {
    // Ignore storage cleanup errors
  }
}

export function getZkLoginConfigCheck(
  configStatus?: ConfigStatusResponse | null,
): ZkLoginConfigCheck {
  if (configStatus?.zkLogin) {
    const z = configStatus.zkLogin;
    const proverReady = Boolean(z.proverConfigured || z.enokiConfigured || z.defaultProverActive);
    const saltReady = Boolean(z.saltConfigured);
    const networkNeedsPersistentSalt = configStatus.network === 'mainnet';
    const saltReadyForNetwork =
      !networkNeedsPersistentSalt ||
      Boolean(z.enokiConfigured || z.masterSaltConfigured || z.saltMode === 'custom_salt_service');

    return {
      googleReady: Boolean(z.googleConfigured && proverReady && saltReadyForNetwork),
      proverReady,
      saltReady: saltReady && saltReadyForNetwork,
      enokiReady: Boolean(z.enokiConfigured),
      missing: Array.isArray(z.missing) ? z.missing : [],
    };
  }

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const proverUrl = import.meta.env.VITE_ZKLOGIN_PROVER_URL?.trim() || '';
  const saltUrl = import.meta.env.VITE_ZKLOGIN_SALT_URL?.trim() || '';
  const enokiKey = import.meta.env.VITE_ENOKI_API_KEY?.trim() || '';

  const missing: string[] = [];
  if (!googleClientId) {
    missing.push('GOOGLE_CLIENT_ID');
  }
  const proverReady = Boolean(proverUrl || enokiKey || defaultNetwork !== 'mainnet');
  if (!proverReady) {
    missing.push('ENOKI_API_KEY or ZKLOGIN_PROVER_URL');
  }

  return {
    googleReady: Boolean(googleClientId && proverReady),
    proverReady,
    saltReady: Boolean(saltUrl || enokiKey || defaultNetwork !== 'mainnet'),
    enokiReady: Boolean(enokiKey),
    missing,
  };
}

function waitForPopupOAuthResult(popup: Window): Promise<{
  idToken?: string;
  state?: string;
  error?: string;
}> {
  return new Promise((resolve) => {
    let settled = false;

    const cleanup = () => {
      window.removeEventListener('message', onMessage);
      window.clearInterval(closedPoll);
      window.clearTimeout(timeoutId);
    };

    const finish = (result: { idToken?: string; state?: string; error?: string }) => {
      if (settled) return;
      settled = true;
      cleanup();
      try {
        if (!popup.closed) popup.close();
      } catch {
        // Ignore cross-origin close errors
      }
      resolve(result);
    };

    const onMessage = (event: MessageEvent) => {
      if (event.origin !== window.location.origin) return;
      if (event.source !== popup) return;
      const data = event.data as Record<string, unknown> | null;
      if (!data || data.type !== 'ZKLOGIN_OAUTH_RESULT') return;

      finish({
        idToken: typeof data.idToken === 'string' ? data.idToken : undefined,
        state: typeof data.state === 'string' ? data.state : undefined,
        error: typeof data.error === 'string' ? data.error : undefined,
      });
    };

    const closedPoll = window.setInterval(() => {
      if (popup.closed) {
        finish({ error: 'Sign-in window was closed before completing.' });
      }
    }, 500);

    const timeoutId = window.setTimeout(() => {
      finish({ error: 'Sign-in timed out. Please try again.' });
    }, OAUTH_POPUP_TIMEOUT_MS);

    window.addEventListener('message', onMessage);
  });
}

export async function beginZkLoginOAuth(
  configStatus?: ConfigStatusResponse | null,
): Promise<ZkLoginAuthResult> {
  if (typeof window === 'undefined') {
    return { ok: false, message: 'zkLogin is only available in the browser.' };
  }

  const provider = 'google' as const;
  const providerLabel = 'Google';
  const status = getZkLoginConfigCheck(configStatus);

  if (!status.googleReady) {
    const missingText =
      status.missing.length > 0 ? ` (${status.missing.join(', ')})` : '';
    return {
      ok: false,
      needsSetup: true,
      message: `Google zkLogin is not configured yet${missingText}. Open the setup guide to configure OAuth credentials and copy the callback URL, or continue with Google sign-in / Guest Mode.`,
    };
  }

  // Open popup synchronously during the click gesture to avoid popup blockers
  const width = 520;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    'about:blank',
    'lofi_quest_zklogin',
    `popup=yes,width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
  );

  if (!popup) {
    return {
      ok: false,
      message: 'Popup was blocked by your browser. Please allow popups for this site and try again.',
    };
  }

  try {
    const currentEpoch = await fetchCurrentSuiEpoch();
    const maxEpoch = currentEpoch + 2;

    const ephemeralKeypair = new Ed25519Keypair();
    const randomness = generateRandomness();
    const nonce = generateNonce(ephemeralKeypair.getPublicKey(), maxEpoch, randomness);

    const ephemeralSession: StoredEphemeralSession = {
      provider,
      maxEpoch,
      randomness,
      secretKey: ephemeralKeypair.getSecretKey(),
      createdAt: Date.now(),
    };
    window.sessionStorage.setItem(ZKLOGIN_SESSION_KEY, JSON.stringify(ephemeralSession));

    const startRes = await fetch('/api/zklogin/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({ provider, nonce }),
    });
    const startJson = (await startRes.json().catch(() => ({}))) as {
      url?: string;
      error?: string;
      missing?: string[];
    };

    if (!startRes.ok || !startJson.url) {
      popup.close();
      clearZkLoginSession();
      const staticHostHint =
        startRes.status === 404
          ? 'The /api/zklogin backend route is not reachable on this host. Make sure the Express backend server is deployed (static-only Vercel hosting cannot run /api/zklogin/*).'
          : null;
      return {
        ok: false,
        needsSetup: startRes.status === 404 || startRes.status === 503 || Boolean(startJson.missing?.length),
        message: startJson.error || staticHostHint || `Failed to start ${providerLabel} zkLogin.`,
      };
    }

    popup.location.href = startJson.url;

    const oauthResult = await waitForPopupOAuthResult(popup);
    if (oauthResult.error) {
      clearZkLoginSession();
      return { ok: false, message: oauthResult.error };
    }
    if (!oauthResult.idToken || !oauthResult.state) {
      clearZkLoginSession();
      return {
        ok: false,
        message: `${providerLabel} did not return a valid sign-in token. Please try again.`,
      };
    }

    const completeRes = await fetch('/api/zklogin/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        provider,
        idToken: oauthResult.idToken,
        state: oauthResult.state,
      }),
    });
    const completeJson = (await completeRes.json().catch(() => ({}))) as {
      ok?: boolean;
      address?: string;
      name?: string;
      email?: string;
      saltSource?: string;
      error?: string;
    };

    // Clear ephemeral secret after completion so credentials do not linger in storage
    clearZkLoginSession();

    if (!completeRes.ok || !completeJson.ok || !completeJson.address) {
      return {
        ok: false,
        message: completeJson.error || `Failed to verify ${providerLabel} zkLogin token.`,
      };
    }

    if (!isValidSuiAddress(completeJson.address)) {
      return {
        ok: false,
        message: 'zkLogin returned an invalid Sui wallet address. Please retry.',
      };
    }

    return {
      ok: true,
      address: completeJson.address,
      name: completeJson.name,
      email: completeJson.email,
      saltSource: completeJson.saltSource,
      message: 'Connected Sui wallet via Google zkLogin!',
    };
  } catch (err) {
    try {
      if (!popup.closed) popup.close();
    } catch {
      // ignore close errors
    }
    clearZkLoginSession();
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Failed to initialize zkLogin session.',
    };
  }
}

/**
 * Legacy hash-cleanup helper. zkLogin now completes securely inside the
 * popup + server-verified /api/zklogin/complete flow; any leftover OAuth hash
 * fragment is stripped from the address bar without trusting unverified tokens.
 */
export async function completeZkLoginFromUrlHash(): Promise<{
  provider: 'google';
  address: string;
} | null> {
  if (typeof window === 'undefined') return null;
  if (window.location.hash.includes('id_token=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    clearZkLoginSession();
  }
  return null;
}
