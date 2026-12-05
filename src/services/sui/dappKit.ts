import { createDAppKit } from '@mysten/dapp-kit-core';
import { SuiGrpcClient } from '@mysten/sui/grpc';
import { SuiNetwork } from '../../types/sui';

const GRPC_URLS: Record<SuiNetwork, string> = {
  testnet: 'https://fullnode.testnet.sui.io:443',
  mainnet: 'https://fullnode.mainnet.sui.io:443',
  devnet: 'https://fullnode.devnet.sui.io:443',
};

export function getConfiguredNetwork(): SuiNetwork {
  const raw = (import.meta.env.VITE_SUI_NETWORK || 'testnet').toLowerCase();
  if (raw === 'mainnet' || raw === 'devnet') return raw;
  return 'testnet';
}

export const defaultNetwork = getConfiguredNetwork();

export const dAppKit = createDAppKit({
  networks: ['testnet', 'mainnet', 'devnet'] as SuiNetwork[],
  defaultNetwork,
  autoConnect: true,
  slushWalletConfig: null,
  createClient: (network) =>
    new SuiGrpcClient({
      network,
      baseUrl: GRPC_URLS[network],
    }),
});

declare module '@mysten/dapp-kit-core' {
  interface Register {
    dAppKit: typeof dAppKit;
  }
}

export async function fetchLiveSuiBalance(address: string, network: SuiNetwork = defaultNetwork): Promise<{
  ok: boolean;
  suiFormatted: string;
  mist: string;
  error?: string;
}> {
  try {
    const client = dAppKit.getClient(network);
    const result = await client.getBalance({ owner: address });
    const mistStr = String(result.balance?.balance ?? '0');
    const mistVal = BigInt(mistStr || '0');
    const whole = mistVal / 1_000_000_000n;
    const frac = (mistVal % 1_000_000_000n).toString().padStart(9, '0').slice(0, 3);
    const formatted = frac === '000' ? whole.toString() : `${whole}.${frac}`.replace(/\.?0+$/, '');
    return {
      ok: true,
      suiFormatted: formatted,
      mist: mistStr,
    };
  } catch (err) {
    return {
      ok: false,
      suiFormatted: '0',
      mist: '0',
      error: err instanceof Error ? err.message : 'Unable to query Sui RPC balance.',
    };
  }
}

export function formatShortAddress(address: string | null | undefined): string {
  if (!address) return 'Not Connected';
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-4)}`;
}
