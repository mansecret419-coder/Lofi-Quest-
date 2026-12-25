export type SuiNetwork = 'testnet' | 'mainnet' | 'devnet';

export interface ConfigStatusResponse {
  network: SuiNetwork;
  zkLogin: {
    googleConfigured: boolean;
    appleConfigured: boolean;
    proverConfigured: boolean;
    saltConfigured: boolean;
    enokiConfigured: boolean;
    masterSaltConfigured?: boolean;
    defaultProverActive?: boolean;
    saltMode?: 'enoki' | 'custom_salt_service' | 'server_hmac' | 'ephemeral_dev_salt';
    redirectUri?: string;
    ready: boolean;
    missing: string[];
  };
  kiosk: {
    packageConfigured: boolean;
    kioskConfigured: boolean;
    transferPolicyConfigured: boolean;
    ready: boolean;
    missing: string[];
  };
  sponsor: {
    configured: boolean;
    maxGasBudget: number;
    allowlistConfigured: boolean;
    missing: string[];
  };
  walrus: {
    configured: boolean;
    missing: string[];
  };
}

export interface KioskListingItem {
  itemId: string;
  name: string;
  description: string;
  priceMist: string;
  priceSuiDisplay: string;
  cosmeticId?: string;
  sellerAddress: string;
  source: 'onchain' | 'catalog_preview';
}

export interface SponsorTransactionRequest {
  sender: string;
  target: string;
  txBytesBase64: string;
  gasBudget?: number;
}

export interface SponsorTransactionResponse {
  configured: boolean;
  sponsored: boolean;
  reason?: string;
  digest?: string;
  missing?: string[];
}
