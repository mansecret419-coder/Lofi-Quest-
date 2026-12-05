export interface WalrusSaveStatus {
  configured: boolean;
  saved: boolean;
  blobId?: string;
  message: string;
}

export function isWalrusConfigured(): boolean {
  const pub = import.meta.env.VITE_WALRUS_PUBLISHER_URL?.trim();
  const agg = import.meta.env.VITE_WALRUS_AGGREGATOR_URL?.trim();
  return Boolean(pub && agg);
}

export async function uploadSaveToWalrus(payload: unknown): Promise<WalrusSaveStatus> {
  const publisherUrl = import.meta.env.VITE_WALRUS_PUBLISHER_URL?.trim();
  const aggregatorUrl = import.meta.env.VITE_WALRUS_AGGREGATOR_URL?.trim();

  if (!publisherUrl || !aggregatorUrl) {
    return {
      configured: false,
      saved: false,
      message:
        'Walrus decentralized storage is optional and currently unconfigured (set VITE_WALRUS_PUBLISHER_URL and VITE_WALRUS_AGGREGATOR_URL).',
    };
  }

  try {
    const res = await fetch(`${publisherUrl.replace(/\/$/, '')}/v1/blobs`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      return {
        configured: true,
        saved: false,
        message: `Walrus upload failed with HTTP ${res.status}.`,
      };
    }
    const json = (await res.json()) as {
      newlyCreated?: { blobObject?: { blobId?: string } };
      alreadyCertified?: { blobId?: string };
    };
    const blobId = json?.newlyCreated?.blobObject?.blobId || json?.alreadyCertified?.blobId;
    return {
      configured: true,
      saved: Boolean(blobId),
      blobId,
      message: blobId ? `Saved snapshot to Walrus blob ${blobId}.` : 'Walrus returned no blob ID.',
    };
  } catch (err) {
    return {
      configured: true,
      saved: false,
      message: err instanceof Error ? err.message : 'Walrus network error.',
    };
  }
}
