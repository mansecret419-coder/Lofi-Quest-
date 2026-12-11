import type { RescueStorageMetadata } from '../../src/types/rescue.ts';
import type {
  PlayerServerRecord,
  RescueEventSchedule,
  WalletChallengeRecord,
} from './types.ts';

/**
 * Database-agnostic persistence boundary for Lofi Quest sessions, Coin ledger,
 * and Frostpeak Rescue Mode expedition records.
 *
 * Phase 2 implements this interface with `FileRescueStorageRepository` strictly
 * as a temporary development solution. Migrating to a permanent database
 * (e.g., PostgreSQL / Cloud SQL or Firestore with server credentials) only
 * requires implementing this interface and swapping the repository instance.
 *
 * IMPORTANT: Local file-backed storage is NOT durable on ephemeral cloud
 * hosting and MUST NOT be treated as production-ready persistence or complete
 * anti-cheat protection.
 */
export interface RescueStorageRepository {
  getStorageMetadata(): RescueStorageMetadata;

  getEventSchedule(eventId: string): Promise<RescueEventSchedule | null>;
  saveEventSchedule(schedule: RescueEventSchedule): Promise<RescueEventSchedule>;

  getPlayerRecord(playerId: string): Promise<PlayerServerRecord | null>;
  createPlayerRecord(record: PlayerServerRecord): Promise<PlayerServerRecord>;
  mutatePlayerAtomic<T>(
    playerId: string,
    mutator: (current: PlayerServerRecord) => Promise<{ next: PlayerServerRecord; result: T }> | { next: PlayerServerRecord; result: T }
  ): Promise<T>;

  getWalletPlayerId(walletAddress: string): Promise<string | null>;
  bindWalletToPlayer(walletAddress: string, playerId: string): Promise<void>;

  saveWalletChallenge(challenge: WalletChallengeRecord): Promise<void>;
  consumeWalletChallenge(challengeId: string): Promise<WalletChallengeRecord | null>;
}
