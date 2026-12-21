import {
  ClaimPendingRewardsResponse,
  PlayerServerSnapshot,
  RescueAreaId,
  RescueEnterResponse,
  RescueEventStatus,
  RescueFailureResponse,
  RescueHeartUpdateResponse,
  RescueNpcAssetMap,
  RescueRewardClaimResponse,
  RescueRewardConfig,
  RescueRunStartResponse,
  RescueStorageMetadata,
  ServerSessionPayload,
  StoryCompleteResponse,
  StoryRunStartResponse,
  WalletVerifyResponse,
} from '../../types/rescue';
import type { LeaderboardEntry } from '../../types/game';
import type {
  SurvivalBattlegroundId,
  SurvivalRunCompleteResponse,
  SurvivalRunStartResponse,
} from '../../types/survival';

export class ApiHttpError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code?: string
  ) {
    super(message);
    this.name = 'ApiHttpError';
  }
}

async function sleep(ms: number): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, ms));
}

function isTransientError(err: unknown): boolean {
  if (err instanceof ApiHttpError) {
    return err.status >= 500 || err.status === 429;
  }
  return true; // Network / fetch rejection
}

async function withTransientRetry<T>(fn: () => Promise<T>, maxRetries = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (!isTransientError(err) || attempt === maxRetries) {
        throw err;
      }
      await sleep(250 * (attempt + 1));
    }
  }
  throw lastErr;
}

const CSRF_HEADERS: Record<string, string> = {
  'Content-Type': 'application/json',
  'X-Requested-With': 'LofiQuest',
};

// Signed session token held in JS memory only (never stored in localStorage or sessionStorage).
// Ensures authenticated API requests work inside cross-site iframes even when third-party cookies are blocked,
// while the HttpOnly lofi_session cookie continues to persist sessions across page reloads.
let inMemorySessionToken: string | null = null;
let inFlightEnsureGuestPromise: Promise<ServerSessionPayload> | null = null;

function syncSessionTokenFromResponse(payload: {
  authenticated?: boolean;
  requiresSwitchConfirmation?: boolean;
  sessionToken?: string;
}): void {
  if (payload.authenticated && typeof payload.sessionToken === 'string' && payload.sessionToken) {
    inMemorySessionToken = payload.sessionToken;
  } else if (payload.authenticated === false && !payload.requiresSwitchConfirmation) {
    inMemorySessionToken = null;
  }
}

export function createIdempotencyKey(prefix = 'req'): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '')
      : `${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
  return `${prefix}_${rand}`;
}

async function apiJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(url, {
    credentials: 'include',
    ...init,
    headers: {
      ...(init.body ? CSRF_HEADERS : { 'X-Requested-With': 'LofiQuest' }),
      ...(inMemorySessionToken ? { Authorization: `Bearer ${inMemorySessionToken}` } : {}),
      ...(init.headers || {}),
    },
  });

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const errObj = data && typeof data === 'object' ? (data as { error?: unknown; code?: unknown }) : null;
    const msg =
      errObj && typeof errObj.error === 'string' ? errObj.error : `Request failed (${res.status})`;
    const code = errObj && typeof errObj.code === 'string' ? errObj.code : undefined;
    throw new ApiHttpError(msg, res.status, code);
  }

  return data as T;
}

export async function fetchSessionMe(): Promise<ServerSessionPayload> {
  const payload = await withTransientRetry(
    () => apiJson<ServerSessionPayload>('/api/session/me', { method: 'GET' }),
    2
  );
  syncSessionTokenFromResponse(payload);
  return payload;
}

export async function ensureGuestSession(): Promise<ServerSessionPayload> {
  if (inFlightEnsureGuestPromise) {
    return inFlightEnsureGuestPromise;
  }

  inFlightEnsureGuestPromise = (async () => {
    const me = await fetchSessionMe();
    if (me.authenticated && me.player) {
      return me;
    }
    const created = await withTransientRetry(
      () =>
        apiJson<ServerSessionPayload>('/api/session/guest', {
          method: 'POST',
          body: JSON.stringify({}),
        }),
      2
    );
    syncSessionTokenFromResponse(created);
    return created;
  })().finally(() => {
    inFlightEnsureGuestPromise = null;
  });

  return inFlightEnsureGuestPromise;
}

export async function disconnectToFreshGuestSession(): Promise<ServerSessionPayload> {
  const payload = await apiJson<ServerSessionPayload>('/api/session/disconnect-to-guest', {
    method: 'POST',
    body: JSON.stringify({}),
  });
  syncSessionTokenFromResponse(payload);
  return payload;
}

export async function updateServerProfileName(name: string): Promise<{
  authenticated: boolean;
  player: PlayerServerSnapshot;
  event: RescueEventStatus;
}> {
  return apiJson('/api/session/profile', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function requestWalletChallenge(address: string): Promise<{
  challengeId: string;
  message: string;
  expiresAt: number;
}> {
  return apiJson('/api/session/wallet/challenge', {
    method: 'POST',
    body: JSON.stringify({ address }),
  });
}

export async function verifyWalletChallenge(params: {
  challengeId: string;
  address: string;
  signature: string;
}): Promise<WalletVerifyResponse> {
  const payload = await apiJson<WalletVerifyResponse>('/api/session/wallet/verify', {
    method: 'POST',
    body: JSON.stringify(params),
  });
  syncSessionTokenFromResponse(payload);
  return payload;
}

export async function confirmWalletSwitch(switchToken: string): Promise<WalletVerifyResponse> {
  const payload = await apiJson<WalletVerifyResponse>('/api/session/wallet/confirm-switch', {
    method: 'POST',
    body: JSON.stringify({ switchToken }),
  });
  syncSessionTokenFromResponse(payload);
  return payload;
}

export async function startStoryRun(params: {
  levelId: string;
  mode: 'story' | 'rescue';
}): Promise<StoryRunStartResponse> {
  return withTransientRetry(
    () =>
      apiJson<StoryRunStartResponse>('/api/economy/story-start', {
        method: 'POST',
        body: JSON.stringify(params),
      }),
    2
  );
}

export async function syncStoryComplete(params: {
  idempotencyKey: string;
  storyRunId: string;
  levelId: string;
  mode: 'story' | 'rescue';
  won: boolean;
  stageCoins: number;
  suiShardsEarned: number;
  durationSec: number;
}): Promise<StoryCompleteResponse> {
  return apiJson('/api/economy/story-complete', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitLeaderboardScore(params: {
  levelId: string;
  mode: 'story' | 'rescue';
  runId?: string;
}): Promise<{ entry: LeaderboardEntry }> {
  return apiJson('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function startSurvivalRun(
  battlegroundId: SurvivalBattlegroundId
): Promise<SurvivalRunStartResponse> {
  return withTransientRetry(
    () =>
      apiJson<SurvivalRunStartResponse>('/api/survival/start', {
        method: 'POST',
        body: JSON.stringify({ battlegroundId }),
      }),
    2
  );
}

export async function completeSurvivalRun(params: {
  idempotencyKey: string;
  runId: string;
  battlegroundId: SurvivalBattlegroundId;
  won: boolean;
  wavesCleared: number;
  totalCalmed: number;
  beastsCalmed: number;
  heartsRemaining: number;
  durationSec: number;
}): Promise<SurvivalRunCompleteResponse> {
  return apiJson<SurvivalRunCompleteResponse>('/api/survival/complete', {
    method: 'POST',
    body: JSON.stringify(params),
  });
}

export async function submitSurvivalLeaderboardScore(params: {
  battlegroundId: SurvivalBattlegroundId;
  runId?: string;
}): Promise<{ entry: LeaderboardEntry }> {
  return apiJson('/api/leaderboard', {
    method: 'POST',
    body: JSON.stringify({
      mode: 'survival',
      levelId: params.battlegroundId,
      runId: params.runId,
    }),
  });
}

export async function claimServerPendingRewards(
  idempotencyKey = createIdempotencyKey('claim')
): Promise<ClaimPendingRewardsResponse> {
  return withTransientRetry(
    () =>
      apiJson<ClaimPendingRewardsResponse>('/api/economy/claim-pending-rewards', {
        method: 'POST',
        body: JSON.stringify({ idempotencyKey }),
      }),
    1
  );
}

export async function claimServerDailyReward(): Promise<{
  claimed: boolean;
  rewardCoins: number;
  rewardXp: number;
  message: string;
  player: PlayerServerSnapshot;
}> {
  return apiJson('/api/economy/daily-claim', {
    method: 'POST',
    body: JSON.stringify({}),
  });
}

export async function unlockServerCosmetic(cosmeticId: string): Promise<{
  success: boolean;
  message: string;
  player: PlayerServerSnapshot;
}> {
  return apiJson('/api/economy/cosmetic-unlock', {
    method: 'POST',
    body: JSON.stringify({ cosmeticId }),
  });
}

export async function fetchRescueStatus(): Promise<{
  authenticated: boolean;
  event: RescueEventStatus;
  rescue: PlayerServerSnapshot['rescue'] | null;
  coins: number | null;
  rewardConfig: RescueRewardConfig;
  storage: RescueStorageMetadata;
}> {
  return apiJson('/api/rescue/status', { method: 'GET' });
}

export async function fetchRescueNpcAssets(): Promise<{ assets: RescueNpcAssetMap }> {
  return apiJson('/api/rescue/npc-assets', { method: 'GET' });
}

export async function enterRescueEvent(idempotencyKey = createIdempotencyKey('enter')): Promise<RescueEnterResponse> {
  return apiJson<RescueEnterResponse>('/api/rescue/enter', {
    method: 'POST',
    body: JSON.stringify({ idempotencyKey }),
  });
}

export async function startRescueMissionRun(area: RescueAreaId): Promise<RescueRunStartResponse> {
  return apiJson<RescueRunStartResponse>('/api/rescue/run/start', {
    method: 'POST',
    body: JSON.stringify({ area }),
  });
}

export async function reportRescueHeartLoss(params: {
  runId: string;
  fromHearts: number;
  toHearts: number;
}): Promise<RescueHeartUpdateResponse> {
  return withTransientRetry(
    () =>
      apiJson<RescueHeartUpdateResponse>('/api/rescue/run/heart', {
        method: 'POST',
        body: JSON.stringify(params),
      }),
    2
  );
}

export async function confirmRescueMissionFailure(params: {
  runId: string;
  idempotencyKey?: string;
  priorHeartTransition?: { fromHearts: number; toHearts: number };
}): Promise<RescueFailureResponse> {
  const fixedIdempotencyKey = params.idempotencyKey || createIdempotencyKey('fail');
  const send = (priorHeartTransition?: { fromHearts: number; toHearts: number }) =>
    withTransientRetry(
      () =>
        apiJson<RescueFailureResponse>('/api/rescue/run/fail', {
          method: 'POST',
          body: JSON.stringify({
            runId: params.runId,
            idempotencyKey: fixedIdempotencyKey,
            ...(priorHeartTransition ? { priorHeartTransition } : {}),
          }),
        }),
      2
    );

  try {
    return await send(params.priorHeartTransition);
  } catch (err) {
    // If a preceding 2->1 heart update was dropped in transit, atomically catch up 2->1->0
    // using the exact same idempotencyKey so attempts are never double-deducted.
    if (
      !params.priorHeartTransition &&
      err instanceof ApiHttpError &&
      err.status === 409 &&
      err.code === 'INVALID_HEART_TRANSITION'
    ) {
      return send({ fromHearts: 2, toHearts: 1 });
    }
    throw err;
  }
}

export async function saveRescueExpeditionPatch(
  patch: Partial<PlayerServerSnapshot['rescue']>
): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus }> {
  return apiJson('/api/rescue/state', {
    method: 'PUT',
    body: JSON.stringify(patch),
  });
}

export async function claimRescueRewardTier(
  rewardKey: string,
  idempotencyKey = createIdempotencyKey('reward')
): Promise<RescueRewardClaimResponse> {
  return apiJson<RescueRewardClaimResponse>('/api/rescue/reward/claim', {
    method: 'POST',
    body: JSON.stringify({ rewardKey, idempotencyKey }),
  });
}
