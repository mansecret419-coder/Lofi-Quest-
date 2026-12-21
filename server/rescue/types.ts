import {
  ActiveStoryRun,
  ClaimedStoryReward,
  PendingStoryReward,
  PlayerServerSnapshot,
  RescueEventStatus,
  RescueExpeditionState,
  VerifiedStoryRunSummary,
} from '../../src/types/rescue';

export type CoinLedgerReason =
  | 'story_complete'
  | 'survival_complete'
  | 'daily_reward'
  | 'cosmetic_unlock'
  | 'rescue_entry_purchase'
  | 'rescue_reward';

export interface ActiveSurvivalRunRecord {
  runId: string;
  battlegroundId: 'frostpeak_island' | 'frozen_tundra' | 'frostfall';
  startedAt: string;
  startedAtMs: number;
  expiresAtMs: number;
}

export interface VerifiedSurvivalRunSummary {
  runId: string;
  battlegroundId: 'frostpeak_island' | 'frozen_tundra' | 'frostfall';
  wavesCleared: number;
  totalCalmed: number;
  beastsCalmed: number;
  coins: number;
  durationSec: number;
  score: number;
  completedAt: string;
  submittedToLeaderboard?: boolean;
}

export interface CoinLedgerEntry {
  entryId: string;
  reason: CoinLedgerReason;
  deltaCoins: number;
  balanceAfter: number;
  refId: string;
  createdAt: string;
}

export interface PlayerServerRecord extends PlayerServerSnapshot {
  createdAt: string;
  updatedAt: string;
  /** Monotonic token version incremented on disconnect/revocation so prior HMAC tokens fail immediately. */
  sessionVersion?: number;
  /** Unclaimed Story Mode rewards queued while playing as Guest. */
  pendingStoryRewards?: PendingStoryReward[];
  /** Bounded audit record of permanently claimed pending Story rewards. */
  claimedStoryRewards?: ClaimedStoryReward[];
  /** Server-issued active Story/Stage run awaiting completion. */
  activeStoryRun?: ActiveStoryRun | null;
  /** Recent completed server Story run IDs to guarantee one-time consumption. */
  completedStoryRunIds?: string[];
  /** Most recent server-verified winning run per levelId for authenticated leaderboard posting. */
  lastVerifiedRunsByLevel?: Record<string, VerifiedStoryRunSummary>;
  /** Server-issued active Survival run awaiting completion. */
  activeSurvivalRun?: ActiveSurvivalRunRecord | null;
  /** Recent completed Survival run IDs to guarantee one-time consumption. */
  completedSurvivalRunIds?: string[];
  /** Most recent server-verified Survival run per battlegroundId for leaderboard posting. */
  lastVerifiedSurvivalByArena?: Record<string, VerifiedSurvivalRunSummary>;
  /** Bounded ring of recently processed idempotency keys to prevent duplicate credits/deductions. */
  processedIdempotencyKeys: string[];
  /** Bounded audit trail of Coin ledger changes for this player. */
  ledgerHistory: CoinLedgerEntry[];
  /** Cached idempotent results keyed by idempotencyKey for safe retries. */
  idempotentOutcomes: Record<string, unknown>;
}

export interface RescueEventSchedule {
  eventId: string;
  title: string;
  startTimestamp: number;
  endTimestamp: number;
  durationHours: number;
  createdAt: string;
}

export interface WalletChallengeRecord {
  challengeId: string;
  playerId: string;
  address: string;
  message: string;
  expiresAt: number;
  createdAt: string;
}

export interface StorageRepoError extends Error {
  statusCode?: number;
  code?: string;
}

export function createStorageError(message: string, statusCode = 400, code = 'BAD_REQUEST'): StorageRepoError {
  const err = new Error(message) as StorageRepoError;
  err.statusCode = statusCode;
  err.code = code;
  return err;
}

export type RescueStatePatch = Partial<
  Pick<
    RescueExpeditionState,
    | 'currentArea'
    | 'unlockedAreas'
    | 'completedAreas'
    | 'backpack'
    | 'droppedItems'
    | 'journal'
    | 'puzzleStates'
    | 'awaitingShelterNpcIds'
    | 'shelterArrivedNpcIds'
    | 'hintUnlockCount'
  >
>;

export type EventStatusBuilder = (schedule: RescueEventSchedule, nowMs?: number) => RescueEventStatus;
