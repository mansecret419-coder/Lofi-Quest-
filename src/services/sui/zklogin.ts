import { Ed25519Keypair } from '@mysten/sui/keypairs/ed25519';
import { generateNonce, generateRandomness, jwtToAddress } from '@mysten/sui/zklogin';
import { dAppKit, defaultNetwork } from './dappKit';

const ZKLOGIN_SESSION_KEY = 'lofi_quest_zklogin_ephemeral_v1';

export interface ZkLoginConfigCheck {
  googleReady: boolean;
  appleReady: boolean;
  proverReady: boolean;
  saltReady: boolean;
  enokiReady: boolean;
  missing: string[];
}

export function getZkLoginConfigCheck(): ZkLoginConfigCheck {
  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
  const appleClientId = import.meta.env.VITE_APPLE_CLIENT_ID?.trim() || '';
  const proverUrl = import.meta.env.VITE_ZKLOGIN_PROVER_URL?.trim() || '';
  const saltUrl = import.meta.env.VITE_ZKLOGIN_SALT_URL?.trim() || '';
  const enokiKey = import.meta.env.VITE_ENOKI_API_KEY?.trim() || '';

  const missing: string[] = [];
  if (!googleClientId) missing.push('VITE_GOOGLE_CLIENT_ID (for Google zkLogin)');
  if (!appleClientId) missing.push('VITE_APPLE_CLIENT_ID (for Apple zkLogin)');
  if (!enokiKey && !proverUrl) missing.push('VITE_ZKLOGIN_PROVER_URL or VITE_ENOKI_API_KEY');
  if (!enokiKey && !saltUrl) missing.push('VITE_ZKLOGIN_SALT_URL or VITE_ENOKI_API_KEY');

  return {
    googleReady: Boolean(googleClientId && (enokiKey || (proverUrl && saltUrl))),
    appleReady: Boolean(appleClientId && (enokiKey || (proverUrl && saltUrl))),
    proverReady: Boolean(proverUrl || enokiKey),
    saltReady: Boolean(saltUrl || enokiKey),
    enokiReady: Boolean(enokiKey),
    missing,
  };
}

export async function beginZkLoginOAuth(provider: 'google' | 'apple'): Promise<{
  started: boolean;
  message: string;
}> {
  const status = getZkLoginConfigCheck();
  const isProviderReady = provider === 'google' ? status.googleReady : status.appleReady;

  if (!isProviderReady) {
    return {
      started: false,
      message: `${provider === 'google' ? 'Google' : 'Apple'} zkLogin requires OAuth client & prover/salt configuration (${status.missing.join(', ')}). Use Guest Mode or Connect Sui Wallet to play immediately.`,
    };
  }

  try {
    const client = dAppKit.getClient(defaultNetwork);
    const sysState = await client.getCurrentSystemState();
    const currentEpoch = Number(sysState.systemState?.epoch ?? 0);
    const maxEpoch = currentEpoch + 2;

    const ephemeralKeypair = new Ed25519Keypair();
    const randomness = generateRandomness();
    const nonce = generateNonce(ephemeralKeypair.getPublicKey(), maxEpoch, randomness);

    window.sessionStorage.setItem(
      ZKLOGIN_SESSION_KEY,
      JSON.stringify({
        provider,
        maxEpoch,
        randomness,
        secretKey: ephemeralKeypair.getSecretKey(),
      })
    );

    const redirectUri = `${window.location.origin}/`;
    if (provider === 'google') {
      const clientId = import.meta.env.VITE_GOOGLE_CLIENT_ID!.trim();
      const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('response_type', 'id_token');
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('scope', 'openid email profile');
      authUrl.searchParams.set('nonce', nonce);
      window.location.assign(authUrl.toString());
    } else {
      const clientId = import.meta.env.VITE_APPLE_CLIENT_ID!.trim();
      const authUrl = new URL('https://appleid.apple.com/auth/authorize');
      authUrl.searchParams.set('client_id', clientId);
      authUrl.searchParams.set('response_type', 'id_token');
      authUrl.searchParams.set('response_mode', 'fragment');
      authUrl.searchParams.set('redirect_uri', redirectUri);
      authUrl.searchParams.set('scope', 'name email');
      authUrl.searchParams.set('nonce', nonce);
      window.location.assign(authUrl.toString());
    }

    return { started: true, message: 'Redirecting to OAuth provider...' };
  } catch (err) {
    return {
      started: false,
      message: err instanceof Error ? err.message : 'Failed to initialize zkLogin session.',
    };
  }
}

export async function completeZkLoginFromUrlHash(): Promise<{
  provider: 'google' | 'apple';
  address: string;
} | null> {
  if (typeof window === 'undefined' || !window.location.hash.includes('id_token=')) {
    return null;
  }

  const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
  const jwt = hashParams.get('id_token');
  const savedRaw = window.sessionStorage.getItem(ZKLOGIN_SESSION_KEY);
  window.history.replaceState(null, '', window.location.pathname + window.location.search);

  if (!jwt || !savedRaw) return null;

  try {
    const saved = JSON.parse(savedRaw) as { provider: 'google' | 'apple' };
    const saltUrl = import.meta.env.VITE_ZKLOGIN_SALT_URL?.trim();
    if (!saltUrl) {
      return null;
    }
    const saltRes = await fetch(saltUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: jwt }),
    });
    if (!saltRes.ok) return null;
    const { salt } = (await saltRes.json()) as { salt?: string };
    if (!salt) return null;

    const address = jwtToAddress(jwt, salt, false);
    return { provider: saved.provider, address };
  } catch {
    return null;
  }
}
