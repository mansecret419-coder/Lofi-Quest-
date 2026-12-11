import type {
  PlayerServerSnapshot,
  RescueEventStatus,
  RescueExpeditionState,
  RescueStorageMetadata,
} from '../../src/types/rescue.ts';

export type CoinLedgerReason =
  | 'story_complete'
  | 'daily_reward'
  | 'cosmetic_unlock'
  | 'rescue_entry_purchase'
  | 'rescue_reward';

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
