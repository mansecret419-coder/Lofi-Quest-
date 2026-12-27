import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { generateNonce, generateRandomness } from '@mysten/sui/zklogin';
import { ConfigStatusResponse } from '../../types/sui';
import { dAppKit, defaultNetwork } from './dappKit';

const ZKLOGIN_SESSION_KEY = 'lofi_quest_zklogin_ephemeral_v1';
const POPUP_TIMEOUT_MS = 3 * 60 * 1000;

export interface ZkLoginConfigCheck {
  googleReady: boolean;
  appleReady: boolean;
  proverReady: boolean;
  saltReady: boolean;
  enokiReady: boolean;
  redirectUri?: string;
  missing: string[];
}

export interface ZkLoginAuthResult {
  ok: boolean;
  started: boolean;
  address?: string;
  name?: string;
  email?: string;
  message: string;
  needsSetup?: boolean;
}

interface CachedEpoch {
  epoch: number;
  fetchedAt: number;
}

let cachedEpoch: CachedEpoch | null = null;
let epochInFlight: Promise<number> | null = null;

export function getZkLoginConfigCheck(
  configStatus?: ConfigStatusResponse | null,
): ZkLoginConfigCheck {
  const srv = configStatus?.zkLogin;
  if (srv) {
    const missing = [...srv.missing];
    const hasProvider = srv.googleConfigured || srv.appleConfigured;
    const baseReady = srv.proverConfigured && srv.saltConfigured && (srv.ready || hasProvider);
    return {
      googleReady: Boolean(srv.googleConfigured && baseReady),
      appleReady: Boolean(srv.appleConfigured && baseReady),
      proverReady: srv.proverConfigured,
      saltReady: srv.saltConfigured,
      enokiReady: srv.enokiConfigured,
      redirectUri: srv.redirectUri,
      missing,
    };
  }

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const appleClientId = import.meta.env.VITE_APPLE_CLIENT_ID?.trim() || '';
  const proverUrl = import.meta.env.VITE_ZKLOGIN_PROVER_URL?.trim() || '';
  const enokiKey = import.meta.env.VITE_ENOKI_API_KEY?.trim() || '';
  const network = (import.meta.env.VITE_SUI_NETWORK || 'testnet').toLowerCase();

  const missing: string[] = [];
  if (!googleClientId && !appleClientId) {
    missing.push('GOOGLE_CLIENT_ID (or APPLE_CLIENT_ID)');
  }
  const proverReady = Boolean(proverUrl || enokiKey || network !== 'mainnet');
  if (!proverReady) {
    missing.push('ENOKI_API_KEY or ZKLOGIN_PROVER_URL');
  }

  return {
    googleReady: Boolean(googleClientId && proverReady),
    appleReady: Boolean(appleClientId && proverReady),
    proverReady,
    saltReady: true,
    enokiReady: Boolean(enokiKey),
    missing,
  };
}

export async function prefetchSuiEpoch(): Promise<number> {
  if (cachedEpoch && Date.now() - cachedEpoch.fetchedAt < 5 * 60 * 1000) {
    return cachedEpoch.epoch;
  }
  if (epochInFlight) {
    return epochInFlight;
  }

  epochInFlight = (async () => {
    try {
      const client = dAppKit.getClient(defaultNetwork);
      const sysState = await client.getCurrentSystemState();
      const epoch = Number(sysState.systemState?.epoch ?? 0);
      if (Number.isFinite(epoch) && epoch >= 0) {
        cachedEpoch = { epoch, fetchedAt: Date.now() };
        return epoch;
      }
      return 0;
    } catch {
      return cachedEpoch?.epoch ?? 0;
    } finally {
      epochInFlight = null;
    }
  })();

  return epochInFlight;
}

export function clearZkLoginSession(): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.removeItem(ZKLOGIN_SESSION_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export async function beginZkLoginOAuth(
  provider: 'google' | 'apple',
  configStatus?: ConfigStatusResponse | null,
): Promise<ZkLoginAuthResult> {
  if (typeof window === 'undefined') {
    return {
      ok: false,
      started: false,
      message: 'zkLogin is only available in a browser environment.',
    };
  }

  const status = getZkLoginConfigCheck(configStatus);
  const isProviderReady = provider === 'google' ? status.googleReady : status.appleReady;

  if (!isProviderReady) {
    const label = provider === 'google' ? 'Google' : 'Apple';
    const detail = status.missing.length > 0 ? ` Missing: ${status.missing.join(', ')}.` : '';
    return {
      ok: false,
      started: false,
      needsSetup: true,
      message: `${label} zkLogin needs OAuth configuration before sign-in.${detail} Use Guest Mode or Connect Sui Wallet to play immediately.`,
    };
  }

  // Open popup synchronously during user gesture to avoid popup blockers
  const width = 500;
  const height = 640;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(
    'about:blank',
    'lofi_quest_zklogin',
    `width=${width},height=${height},left=${left},top=${top},resizable=yes,scrollbars=yes`,
  );

  if (!popup) {
    return {
      ok: false,
      started: false,
      message: 'Sign-in popup was blocked by your browser. Allow popups for this site and try again.',
    };
  }

  try {
    const currentEpoch = await prefetchSuiEpoch();
    const maxEpoch = currentEpoch + 2;

    const ephemeralKeypair = new Ed25519Keypair();
    const randomness = generateRandomness();
    const nonce = generateNonce(ephemeralKeypair.getPublicKey(), maxEpoch, randomness);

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
      try {
        popup.close();
      } catch {
        // Ignore close error
      }
      return {
        ok: false,
        started: false,
        needsSetup: startRes.status === 503 || Boolean(startJson.missing?.length),
        message: startJson.error || 'Unable to start zkLogin sign-in flow.',
      };
    }

    popup.location.href = startJson.url;

    const oauthResult = await new Promise<{
      idToken?: string;
      state?: string;
      error?: string;
    }>((resolve) => {
      let settled = false;

      const finish = (payload: { idToken?: string; state?: string; error?: string }) => {
        if (settled) return;
        settled = true;
        window.removeEventListener('message', onMessage);
        window.clearInterval(closedTimer);
        window.clearTimeout(timeoutTimer);
        resolve(payload);
      };

      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        const data = event.data as {
          type?: string;
          idToken?: string;
          state?: string;
          error?: string;
        } | null;
        if (!data || data.type !== 'ZKLOGIN_OAUTH_RESULT') return;
        finish({
          idToken: typeof data.idToken === 'string' ? data.idToken : '',
          state: typeof data.state === 'string' ? data.state : '',
          error: typeof data.error === 'string' ? data.error : '',
        });
      };

      const closedTimer = window.setInterval(() => {
        if (popup.closed) {
          finish({ error: 'Sign-in window was closed before completing authentication.' });
        }
      }, 450);

      const timeoutTimer = window.setTimeout(() => {
        try {
          popup.close();
        } catch {
          // Ignore close error
        }
        finish({ error: 'Sign-in timed out. Please try again.' });
      }, POPUP_TIMEOUT_MS);

      window.addEventListener('message', onMessage);
    });

    try {
      popup.close();
    } catch {
      // Ignore close error
    }

    if (oauthResult.error || !oauthResult.idToken) {
      return {
        ok: false,
        started: true,
        message: oauthResult.error || 'OAuth provider did not return an ID token.',
      };
    }

    const completeRes = await fetch('/api/zklogin/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      credentials: 'include',
      body: JSON.stringify({
        provider,
        idToken: oauthResult.idToken,
        state: oauthResult.state || '',
      }),
    });

    const completeJson = (await completeRes.json().catch(() => ({}))) as {
      ok?: boolean;
      address?: string;
      userSalt?: string;
      email?: string;
      name?: string;
      error?: string;
    };

    if (!completeRes.ok || !completeJson.ok || !completeJson.address) {
      return {
        ok: false,
        started: true,
        message: completeJson.error || 'Failed to verify zkLogin identity.',
      };
    }

    try {
      window.sessionStorage.setItem(
        ZKLOGIN_SESSION_KEY,
        JSON.stringify({
          provider,
          address: completeJson.address,
          userSalt: completeJson.userSalt,
          maxEpoch,
          randomness,
          secretKey: ephemeralKeypair.getSecretKey(),
          jwt: oauthResult.idToken,
          email: completeJson.email,
          name: completeJson.name,
        }),
      );
    } catch {
      // Ignore sessionStorage errors
    }

    return {
      ok: true,
      started: true,
      address: completeJson.address,
      name: completeJson.name,
      email: completeJson.email,
      message: 'Signed in with Sui zkLogin!',
    };
  } catch (err) {
    try {
      popup.close();
    } catch {
      // Ignore close error
    }
    return {
      ok: false,
      started: false,
      message: err instanceof Error ? err.message : 'Failed to initialize zkLogin session.',
    };
  }
}

export async function completeZkLoginFromUrlHash(): Promise<{
  provider: 'google' | 'apple';
  address: string;
} | null> {
  if (typeof window === 'undefined') return null;
  if (window.location.hash.includes('id_token=')) {
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
  }
  return null;
}
