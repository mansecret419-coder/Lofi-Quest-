import { KIOSK_PREVIEW_ITEMS } from '../../data/cosmetics';
import { KioskListingItem, SponsorTransactionRequest, SponsorTransactionResponse } from '../../types/sui';
import { dAppKit, defaultNetwork } from './dappKit';

export interface KioskLoadResult {
  configured: boolean;
  missing: string[];
  listings: KioskListingItem[];
  error?: string;
}

export function getKioskEnvStatus() {
  const packageId = import.meta.env.VITE_LOFI_PACKAGE_ID?.trim() || '';
  const kioskId = import.meta.env.VITE_KIOSK_ID?.trim() || '';
  const transferPolicyId = import.meta.env.VITE_TRANSFER_POLICY_ID?.trim() || '';

  const missing: string[] = [];
  if (!packageId) missing.push('VITE_LOFI_PACKAGE_ID');
  if (!kioskId) missing.push('VITE_KIOSK_ID');
  if (!transferPolicyId) missing.push('VITE_TRANSFER_POLICY_ID');

  return {
    packageId,
    kioskId,
    transferPolicyId,
    configured: missing.length === 0,
    missing,
  };
}

export async function loadKioskListings(
  previewItems: KioskListingItem[] = KIOSK_PREVIEW_ITEMS
): Promise<KioskLoadResult> {
  const status = getKioskEnvStatus();
  if (!status.configured) {
    return {
      configured: false,
      missing: status.missing,
      listings: previewItems,
    };
  }

  try {
    const client = dAppKit.getClient(defaultNetwork);
    const dynamicFields = await client.listDynamicFields({
      parentId: status.kioskId,
      limit: 20,
    });

    const listings: KioskListingItem[] = (dynamicFields.dynamicFields || [])
      .filter((field) => field.type?.toLowerCase().includes('listing'))
      .map((field, index) => ({
        itemId: field.fieldId || `kiosk-item-${index}`,
        name: `Kiosk Collectible #${index + 1}`,
        description: `Onchain Kiosk item under package ${status.packageId.slice(0, 10)}...`,
        priceMist: '0',
        priceSuiDisplay: 'Onchain Listed',
        sellerAddress: status.kioskId,
        source: 'onchain' as const,
      }));

    return {
      configured: true,
      missing: [],
      listings: listings.length > 0 ? listings : [],
    };
  } catch (err) {
    return {
      configured: true,
      missing: [],
      listings: [],
      error: err instanceof Error ? err.message : 'Failed to query Sui Kiosk dynamic fields.',
    };
  }
}

export async function requestSponsoredTransaction(
  payload: SponsorTransactionRequest
): Promise<SponsorTransactionResponse> {
  const endpoint = import.meta.env.VITE_SPONSOR_ENDPOINT?.trim() || '/api/sponsor';
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const data = (await res.json()) as SponsorTransactionResponse;
  return data;
}
