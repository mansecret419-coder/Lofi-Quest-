import crypto from 'crypto';
import { verifyPersonalMessageSignature } from '@mysten/sui/verify';
import { COSMETIC_CATALOG } from '../../src/data/cosmetics';
import { EXPEDITION_AREAS, REQUIRED_RESCUED_NPC_IDS } from '../../src/data/frostpeakExpedition';
import { ALL_LEVELS, getLevelById } from '../../src/data/levels';
import { SURVIVAL_BATTLEGROUNDS } from '../../src/data/survivalBattlegrounds';
import { SURVIVAL_MAX_WAVES, SURVIVAL_REWARDS } from '../../src/data/survivalConfig';
import { AuthProviderType, InventoryItem } from '../../src/types/game';
import type {
  SurvivalBattlegroundId,
  SurvivalRunCompleteResponse,
  SurvivalRunStartResponse,
} from '../../src/types/survival';
import {
  ActiveStoryRun,
  ClaimedStoryReward,
  ClaimPendingRewardsResponse,
  PendingStoryReward,
  PlayerServerSnapshot,
  RESCUE_AREA_ORDER,
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RESCUE_EVENT_DURATION_HOURS,
  RESCUE_MAX_BACKPACK_SLOTS,
  RESCUE_MAX_HEARTS,
  RescueAreaId,
  RescueBackpackSlot,
  RescueDroppedItem,
  RescueEnterResponse,
  RescueEventStatus,
  RescueFailureResponse,
  RescueHeartUpdateResponse,
  RescueItemCategory,
  RescueJournalEntry,
  RescueRewardClaimResponse,
  RescueRunStartResponse,
  StoryCompleteResponse,
  StoryRunStartResponse,
  VerifiedStoryRunSummary,
  WalletAccountSummary,
} from '../../src/types/rescue';
import { RescueStorageRepository } from './repository';
import { getRescueRewardConfig } from './rewardConfig';
import {
  ActiveSurvivalRunRecord,
  CoinLedgerReason,
  createStorageError,
  PlayerServerRecord,
  RescueEventSchedule,
  RescueStatePatch,
  VerifiedSurvivalRunSummary,
} from './types';

export const DEFAULT_RESCUE_EVENT_ID = 'frostpeak-rescue-s1';
const EVENT_TITLE = 'Frostpeak Blizzard Rescue';
const EVENT_DURATION_MS = RESCUE_EVENT_DURATION_HOURS * 60 * 60 * 1000;
const MAX_IDEMPOTENCY_KEYS = 200;
const MAX_LEDGER_HISTORY = 250;
const MAX_STAGE_PICKUP_COINS = 600;
const MAX_SHARDS_PER_RUN = 15;
// Exact verified scene pickup limits (StoryScene: 215, RescueScene: 355, SUI Shards: 1)
const MAX_STAGE_COINS_STORY = 215;
const MAX_STAGE_COINS_RESCUE = 355;
const MAX_SUI_SHARDS_PER_RUN = 1;
const STORY_RUN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours
const MIN_STORY_WIN_ELAPSED_MS = 8_000; // Physics fastest possible traverse at 265px/s is >9.6s
const MIN_STORY_LOSS_ELAPSED_MS = 2_000; // 3 hearts with 1.15s invulnerability windows
const MAX_COMPLETED_STORY_RUN_IDS = 200;
const STORY_RUN_ID_RE = /^srun_[a-fA-F0-9]{16,64}$/;
const SURVIVAL_RUN_ID_RE = /^srv_[a-fA-F0-9]{16,64}$/;
const VALID_SURVIVAL_ARENAS = new Set<string>(SURVIVAL_BATTLEGROUNDS.map((b) => b.id));
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const SUI_ADDR_RE = /^0x[a-fA-F0-9]{64}$/;
const ORDERED_LEVEL_IDS = ALL_LEVELS.map((l) => l.id);
const VALID_CATEGORIES = new Set<RescueItemCategory>([
  'tool',
  'material',
  'medicine',
  'key_item',
  'supply',
]);

function computeUnlockedLevelIds(completedLevelIds: string[]): string[] {
  const completed = new Set(completedLevelIds);
  const unlocked: string[] = [ORDERED_LEVEL_IDS[0]];
  for (let i = 0; i < ORDERED_LEVEL_IDS.length - 1; i++) {
    if (completed.has(ORDERED_LEVEL_IDS[i])) {
      unlocked.push(ORDERED_LEVEL_IDS[i + 1]);
    } else {
      break;
    }
  }
  return unlocked;
}

function isLevelPlayableServer(completedLevelIds: string[], levelId: string): boolean {
  // Existing Mode Select allows launching Rescue Mode primary stage (2-1) directly.
  if (levelId === 'moonruins-1') return true;
  return computeUnlockedLevelIds(completedLevelIds).includes(levelId);
}

function applyXpAndCoins(
  record: PlayerServerRecord,
  xpGain: number,
  coinDelta: number,
  reason: CoinLedgerReason,
  refId: string
): PlayerServerRecord {
  let xp = record.xp + Math.max(0, Math.round(xpGain));
  let level = record.level;
  let xpToNext = record.xpToNext;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    xpToNext = Math.round(xpToNext * 1.35);
  }

  const nextCoins = Math.max(0, record.coins + Math.round(coinDelta));
  const ledgerEntry =
    coinDelta !== 0
      ? [
          {
            entryId: `ldg_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
            reason,
            deltaCoins: Math.round(coinDelta),
            balanceAfter: nextCoins,
            refId,
            createdAt: new Date().toISOString(),
          },
        ]
      : [];

  return {
    ...record,
    level,
    xp,
    xpToNext,
    coins: nextCoins,
    ledgerHistory: [...record.ledgerHistory, ...ledgerEntry].slice(-MAX_LEDGER_HISTORY),
    updatedAt: new Date().toISOString(),
  };
}

function recordIdempotency(
  record: PlayerServerRecord,
  key: string,
  outcome: unknown
): PlayerServerRecord {
  const nextKeys = [...record.processedIdempotencyKeys.filter((k) => k !== key), key];
  const droppedKeys = nextKeys.slice(0, Math.max(0, nextKeys.length - MAX_IDEMPOTENCY_KEYS));
  const keptKeys = nextKeys.slice(-MAX_IDEMPOTENCY_KEYS);
  const nextOutcomes = { ...record.idempotentOutcomes, [key]: outcome };
  for (const oldKey of droppedKeys) {
    delete nextOutcomes[oldKey];
  }
  return {
    ...record,
    processedIdempotencyKeys: keptKeys,
    idempotentOutcomes: nextOutcomes,
  };
}

function sanitizePlayerName(raw: unknown): string {
  if (typeof raw !== 'string') return 'LofiExplorer';
  const cleaned = raw.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20);
  return cleaned || 'LofiExplorer';
}

function sanitizeIdempotencyKey(raw: unknown, prefix = 'idem'): string {
  if (typeof raw !== 'string') {
    throw createStorageError('Missing idempotencyKey.', 400, 'MISSING_IDEMPOTENCY_KEY');
  }
  const cleaned = raw.trim();
  if (!/^[a-zA-Z0-9_:-]{4,96}$/.test(cleaned)) {
    throw createStorageError('Invalid idempotencyKey format.', 400, 'INVALID_IDEMPOTENCY_KEY');
  }
  return `${prefix}:${cleaned}`;
}

const MAX_PENDING_STORY_REWARDS = 500;
const MAX_CLAIMED_STORY_REWARDS = 1000;

function computeLeaderboardScore(objectiveCount: number, coins: number, durationSec: number): number {
  const timeBonus = Math.max(50, 600 - Math.round(durationSec) * 3);
  return Math.round(objectiveCount * 500 + coins * 10 + timeBonus);
}

function summarizePendingRewards(pending: PendingStoryReward[] = []): {
  totalPendingCoins: number;
  totalPendingXp: number;
} {
  let totalPendingCoins = 0;
  let totalPendingXp = 0;
  for (const item of pending) {
    totalPendingCoins += Math.max(0, Math.round(item.coinsPending));
    totalPendingXp += Math.max(0, Math.round(item.xpPending));
  }
  return { totalPendingCoins, totalPendingXp };
}

function applyStoryWinRelic(inventory: InventoryItem[], mode: 'story' | 'rescue'): InventoryItem[] {
  const rewardItemId = mode === 'story' ? 'ancient-frost-crystal' : 'village-warden-seal';
  const rewardItemName = mode === 'story' ? 'Ancient Frost Crystal' : 'Village Warden Seal';
  const rewardDesc =
    mode === 'story'
      ? 'Recovered from an ancient island crystal shrine.'
      : 'Awarded by grateful island villagers after rescue.';

  const existingItem = inventory.find((item) => item.id === rewardItemId);
  return existingItem
    ? inventory.map((item) =>
        item.id === rewardItemId ? { ...item, quantity: item.quantity + 1 } : item
      )
    : [
        ...inventory,
        {
          id: rewardItemId,
          name: rewardItemName,
          category: 'relic',
          quantity: 1,
          description: rewardDesc,
          source: 'server',
        },
      ];
}

function hasSignificantProgress(record: PlayerServerRecord): boolean {
  return (
    record.coins > 0 ||
    record.xp > 0 ||
    record.level > 1 ||
    record.completedLevelIds.length > 0 ||
    record.suiShardsCollected > 0 ||
    (record.pendingStoryRewards?.length ?? 0) > 0 ||
    record.rescue.entryPurchaseCount > 0 ||
    record.rescue.completedAreas.length > 0 ||
    record.rescue.claimedRewardKeys.length > 0
  );
}

function summarizePlayer(record: PlayerServerRecord): WalletAccountSummary {
  const pending = record.pendingStoryRewards || [];
  const { totalPendingCoins, totalPendingXp } = summarizePendingRewards(pending);
  return {
    level: record.level,
    coins: record.coins,
    completedStages: record.completedLevelIds.length,
    rescueAttempts: record.rescue.rescueAttempts,
    pendingCoins: totalPendingCoins,
    pendingXp: totalPendingXp,
    pendingQuests: pending.length,
  };
}

export function createInitialPlayerRecord(
  playerId: string,
  authProvider: AuthProviderType = 'guest',
  walletAddress: string | null = null,
  zkLoginAddress: string | null = null,
  eventId = DEFAULT_RESCUE_EVENT_ID
): PlayerServerRecord {
  const nowIso = new Date().toISOString();
  return {
    playerId,
    name: 'LofiExplorer',
    authProvider,
    walletAddress,
    zkLoginAddress,
    level: 1,
    xp: 0,
    xpToNext: 100,
    // Per Founder decision: initialize new authoritative server-side Coin balances at 0.
    // Browser localStorage Coins are NEVER trusted or auto-migrated.
    coins: 0,
    suiShardsCollected: 0,
    unlockedCosmeticIds: ['classic-explorer'],
    equippedCosmeticId: 'classic-explorer',
    completedLevelIds: [],
    unlockedLevelIds: ['frostpeak-1'],
    inventory: [
      {
        id: 'starter-backpack',
        name: 'Expedition Backpack',
        category: 'supply',
        quantity: 1,
        description: 'Essential frost-insulated pack carried by Lofi across the islands.',
        source: 'server',
      },
    ],
    claimedDailyDay: 0,
    lastDailyClaimDate: null,
    pendingStoryRewards: [],
    claimedStoryRewards: [],
    activeStoryRun: null,
    completedStoryRunIds: [],
    lastVerifiedRunsByLevel: {},
    rescue: {
      activeEventId: eventId,
      rescueAttempts: 0,
      entryPurchaseCount: 0,
      unlockedAreas: ['blocked_mountain_pass'],
      completedAreas: [],
      currentArea: 'blocked_mountain_pass',
      backpack: [],
      droppedItems: [],
      journal: [],
      puzzleStates: {},
      awaitingShelterNpcIds: [],
      shelterArrivedNpcIds: [],
      hintUnlockCount: 0,
      activeRun: null,
      claimedRewardKeys: [],
    },
    createdAt: nowIso,
    updatedAt: nowIso,
    sessionVersion: 1,
    processedIdempotencyKeys: [],
    ledgerHistory: [],
    idempotentOutcomes: {},
  };
}

export function toPlayerSnapshot(record: PlayerServerRecord): PlayerServerSnapshot {
  const shelterSet = new Set(record.rescue.shelterArrivedNpcIds || []);
  const awaiting = (record.rescue.awaitingShelterNpcIds || []).filter((id) => !shelterSet.has(id));
  return {
    playerId: record.playerId,
    name: record.name,
    authProvider: record.authProvider,
    walletAddress: record.walletAddress,
    zkLoginAddress: record.zkLoginAddress,
    level: record.level,
    xp: record.xp,
    xpToNext: record.xpToNext,
    coins: record.coins,
    suiShardsCollected: record.suiShardsCollected,
    unlockedCosmeticIds: [...record.unlockedCosmeticIds],
    equippedCosmeticId: record.equippedCosmeticId,
    completedLevelIds: [...record.completedLevelIds],
    unlockedLevelIds: computeUnlockedLevelIds(record.completedLevelIds),
    inventory: record.inventory.map((i) => ({ ...i })),
    claimedDailyDay: record.claimedDailyDay,
    lastDailyClaimDate: record.lastDailyClaimDate,
    pendingStoryRewards: (record.pendingStoryRewards || []).map((p) => ({ ...p })),
    claimedStoryRewards: (record.claimedStoryRewards || []).map((c) => ({ ...c })),
    rescue: {
      ...record.rescue,
      unlockedAreas: [...record.rescue.unlockedAreas],
      completedAreas: [...record.rescue.completedAreas],
      backpack: record.rescue.backpack.map((slot) => ({ ...slot })),
      droppedItems: record.rescue.droppedItems.map((drop) => ({ ...drop })),
      journal: record.rescue.journal.map((entry) => ({ ...entry })),
      puzzleStates: structuredClone(record.rescue.puzzleStates),
      awaitingShelterNpcIds: awaiting,
      shelterArrivedNpcIds: [...(record.rescue.shelterArrivedNpcIds || [])],
      activeRun: record.rescue.activeRun ? { ...record.rescue.activeRun } : null,
      claimedRewardKeys: [...record.rescue.claimedRewardKeys],
    },
  };
}

export class RescueService {
  constructor(private readonly repo: RescueStorageRepository) {}

  getStorageMetadata() {
    return this.repo.getStorageMetadata();
  }

  getRewardConfig() {
    return getRescueRewardConfig();
  }

  async getEventStatus(nowMs = Date.now()): Promise<RescueEventStatus> {
    let schedule = await this.repo.getEventSchedule(DEFAULT_RESCUE_EVENT_ID);
    const envStart = process.env.RESCUE_EVENT_START_ISO?.trim();
    const envEnd = process.env.RESCUE_EVENT_END_ISO?.trim();

    if (envStart && envEnd) {
      const startMs = Date.parse(envStart);
      const endMs = Date.parse(envEnd);
      if (Number.isFinite(startMs) && Number.isFinite(endMs) && endMs > startMs) {
        schedule = {
          eventId: DEFAULT_RESCUE_EVENT_ID,
          title: EVENT_TITLE,
          startTimestamp: startMs,
          endTimestamp: endMs,
          durationHours: Math.round((endMs - startMs) / 3_600_000),
          createdAt: new Date(startMs).toISOString(),
        };
      }
    }

    if (!schedule) {
      const startTimestamp = nowMs;
      const newSchedule: RescueEventSchedule = {
        eventId: DEFAULT_RESCUE_EVENT_ID,
        title: EVENT_TITLE,
        startTimestamp,
        endTimestamp: startTimestamp + EVENT_DURATION_MS,
        durationHours: RESCUE_EVENT_DURATION_HOURS,
        createdAt: new Date(startTimestamp).toISOString(),
      };
      schedule = await this.repo.saveEventSchedule(newSchedule);
    }

    const active = nowMs >= schedule.startTimestamp && nowMs < schedule.endTimestamp;
    const remainingMs = active ? Math.max(0, schedule.endTimestamp - nowMs) : 0;

    return {
      eventId: schedule.eventId,
      title: schedule.title,
      startTimestamp: schedule.startTimestamp,
      endTimestamp: schedule.endTimestamp,
      serverNow: nowMs,
      remainingMs,
      active,
      durationHours: schedule.durationHours,
    };
  }

  private expireAttemptsOnClose(record: PlayerServerRecord, event: RescueEventStatus): PlayerServerRecord {
    if (!event.active && (record.rescue.rescueAttempts > 0 || record.rescue.activeRun !== null)) {
      return {
        ...record,
        rescue: {
          ...record.rescue,
          rescueAttempts: 0,
          activeRun: null,
        },
        updatedAt: new Date().toISOString(),
      };
    }
    return record;
  }

  async createGuestSession(): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus }> {
    const event = await this.getEventStatus();
    const playerId = `guest_${crypto.randomUUID().replace(/-/g, '')}`;
    const record = createInitialPlayerRecord(playerId, 'guest', null, null, event.eventId);
    const saved = await this.repo.createPlayerRecord(record);
    return { player: toPlayerSnapshot(saved), event };
  }

  async getPlayerSession(playerId: string): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus } | null> {
    const event = await this.getEventStatus();
    const existing = await this.repo.getPlayerRecord(playerId);
    if (!existing) return null;

    if (!event.active && (existing.rescue.rescueAttempts > 0 || existing.rescue.activeRun !== null)) {
      const updated = await this.repo.mutatePlayerAtomic(playerId, (cur) => {
        const next = this.expireAttemptsOnClose(cur, event);
        return { next, result: next };
      });
      return { player: toPlayerSnapshot(updated), event };
    }

    return { player: toPlayerSnapshot(existing), event };
  }

  async getSessionVersion(playerId: string): Promise<number> {
    const existing = await this.repo.getPlayerRecord(playerId);
    return existing?.sessionVersion ?? 1;
  }

  async bumpSessionVersion(playerId: string): Promise<number> {
    const existing = await this.repo.getPlayerRecord(playerId);
    if (!existing) return 1;
    return this.repo.mutatePlayerAtomic<number>(playerId, (cur) => {
      const nextVersion = (cur.sessionVersion ?? 1) + 1;
      return {
        next: {
          ...cur,
          sessionVersion: nextVersion,
          updatedAt: new Date().toISOString(),
        },
        result: nextVersion,
      };
    });
  }

  async validateSessionToken(
    playerId: string,
    tokenVersion: number
  ): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus; sessionVersion: number } | null> {
    const event = await this.getEventStatus();
    const existing = await this.repo.getPlayerRecord(playerId);
    if (!existing) return null;
    const currentVersion = existing.sessionVersion ?? 1;
    if (tokenVersion !== currentVersion) {
      return null;
    }

    if (!event.active && (existing.rescue.rescueAttempts > 0 || existing.rescue.activeRun !== null)) {
      const updated = await this.repo.mutatePlayerAtomic(playerId, (cur) => {
        const next = this.expireAttemptsOnClose(cur, event);
        return { next, result: next };
      });
      return { player: toPlayerSnapshot(updated), event, sessionVersion: updated.sessionVersion ?? 1 };
    }

    return { player: toPlayerSnapshot(existing), event, sessionVersion: currentVersion };
  }

  async updateProfileMeta(
    playerId: string,
    name: string
  ): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus }> {
    const event = await this.getEventStatus();
    const updated = await this.repo.mutatePlayerAtomic(playerId, (cur) => {
      const next: PlayerServerRecord = {
        ...this.expireAttemptsOnClose(cur, event),
        name: sanitizePlayerName(name),
        updatedAt: new Date().toISOString(),
      };
      return { next, result: next };
    });
    return { player: toPlayerSnapshot(updated), event };
  }

  async createWalletChallenge(
    addressRaw: string,
    requestingPlayerId: string
  ): Promise<{
    challengeId: string;
    message: string;
    expiresAt: number;
  }> {
    const cleanPlayerId = typeof requestingPlayerId === 'string' ? requestingPlayerId.trim() : '';
    if (!cleanPlayerId) {
      throw createStorageError('Active player session is required before wallet challenge.', 401, 'UNAUTHENTICATED');
    }

    const address = typeof addressRaw === 'string' ? addressRaw.trim().toLowerCase() : '';
    if (!SUI_ADDR_RE.test(address)) {
      throw createStorageError('Invalid Sui wallet address.', 400, 'INVALID_WALLET');
    }

    const challengeId = `chl_${crypto.randomUUID().replace(/-/g, '')}`;
    const nonce = crypto.randomBytes(16).toString('hex');
    const now = Date.now();
    const expiresAt = now + CHALLENGE_TTL_MS;
    const message = [
      'LOFI QUEST Authentication',
      `Address: ${address}`,
      `Session: ${cleanPlayerId}`,
      `Nonce: ${nonce}`,
      `Issued: ${new Date(now).toISOString()}`,
      'Purpose: Verify wallet ownership for off-chain game progress & Rescue Mode.',
    ].join('\n');

    await this.repo.saveWalletChallenge({
      challengeId,
      playerId: cleanPlayerId,
      address,
      message,
      expiresAt,
      createdAt: new Date(now).toISOString(),
    });

    return { challengeId, message, expiresAt };
  }

  async verifyWalletSignatureAndBind(params: {
    challengeId: string;
    address: string;
    signature: string;
    currentPlayerId: string | null;
  }): Promise<
    | {
        requiresSwitchConfirmation: true;
        guestPlayerId: string;
        walletPlayerId: string;
        walletAddress: string;
        guestSummary: WalletAccountSummary;
        existingWalletSummary: WalletAccountSummary;
        event: RescueEventStatus;
      }
    | {
        requiresSwitchConfirmation: false;
        player: PlayerServerSnapshot;
        event: RescueEventStatus;
        upgradedGuest: boolean;
        switchedToExistingWallet: boolean;
      }
  > {
    const requestingPlayerId =
      typeof params.currentPlayerId === 'string' ? params.currentPlayerId.trim() : '';
    if (!requestingPlayerId) {
      throw createStorageError('No active authenticated player session.', 401, 'UNAUTHENTICATED');
    }

    const address = typeof params.address === 'string' ? params.address.trim().toLowerCase() : '';
    const signature = typeof params.signature === 'string' ? params.signature.trim() : '';
    if (!SUI_ADDR_RE.test(address) || !signature || signature.length > 2048) {
      throw createStorageError('Invalid wallet signature payload.', 400, 'INVALID_SIGNATURE_PAYLOAD');
    }

    const challenge = await this.repo.consumeWalletChallenge(params.challengeId);
    if (!challenge) {
      throw createStorageError('Wallet authentication challenge not found or already used.', 400, 'CHALLENGE_MISSING');
    }
    if (challenge.playerId !== requestingPlayerId) {
      throw createStorageError(
        'Wallet authentication challenge does not belong to the active session.',
        403,
        'CHALLENGE_SESSION_MISMATCH'
      );
    }
    if (challenge.address !== address) {
      throw createStorageError('Challenge address mismatch.', 403, 'CHALLENGE_ADDRESS_MISMATCH');
    }
    if (Date.now() > challenge.expiresAt) {
      throw createStorageError('Wallet authentication challenge expired.', 400, 'CHALLENGE_EXPIRED');
    }

    try {
      await verifyPersonalMessageSignature(new TextEncoder().encode(challenge.message), signature, {
        address,
        offline: true,
      });
    } catch {
      throw createStorageError('Wallet signature verification failed.', 401, 'INVALID_SIGNATURE');
    }

    const event = await this.getEventStatus();
    const mappedPlayerId = await this.repo.getWalletPlayerId(address);

    // If this wallet already owns a server record, check whether the active Guest has progress first.
    if (mappedPlayerId) {
      const existingWalletRecord = await this.repo.getPlayerRecord(mappedPlayerId);
      if (existingWalletRecord) {
        if (params.currentPlayerId && params.currentPlayerId !== mappedPlayerId) {
          const currentGuest = await this.repo.getPlayerRecord(params.currentPlayerId);
          if (
            currentGuest &&
            currentGuest.authProvider === 'guest' &&
            !currentGuest.walletAddress &&
            hasSignificantProgress(currentGuest)
          ) {
            return {
              requiresSwitchConfirmation: true,
              guestPlayerId: currentGuest.playerId,
              walletPlayerId: existingWalletRecord.playerId,
              walletAddress: address,
              guestSummary: summarizePlayer(currentGuest),
              existingWalletSummary: summarizePlayer(existingWalletRecord),
              event,
            };
          }
        }

        const restored = await this.getPlayerSession(mappedPlayerId);
        if (restored) {
          return {
            requiresSwitchConfirmation: false,
            ...restored,
            upgradedGuest: false,
            switchedToExistingWallet: mappedPlayerId !== params.currentPlayerId,
          };
        }
      }
    }

    // Non-destructive Guest -> Wallet upgrade if caller currently holds an unbound guest session.
    if (params.currentPlayerId) {
      const current = await this.repo.getPlayerRecord(params.currentPlayerId);
      if (current && current.authProvider === 'guest' && !current.walletAddress) {
        const upgraded = await this.repo.mutatePlayerAtomic(current.playerId, (cur) => {
          const next: PlayerServerRecord = {
            ...this.expireAttemptsOnClose(cur, event),
            authProvider: 'wallet',
            walletAddress: address,
            updatedAt: new Date().toISOString(),
          };
          return { next, result: next };
        });
        await this.repo.bindWalletToPlayer(address, upgraded.playerId);
        return {
          requiresSwitchConfirmation: false,
          player: toPlayerSnapshot(upgraded),
          event,
          upgradedGuest: true,
          switchedToExistingWallet: false,
        };
      }
    }

    // Otherwise create a brand new wallet-backed player record initialized at 0 Coins.
    const walletPlayerId = `wal_${crypto.randomUUID().replace(/-/g, '')}`;
    const created = createInitialPlayerRecord(walletPlayerId, 'wallet', address, null, event.eventId);
    await this.repo.createPlayerRecord(created);
    await this.repo.bindWalletToPlayer(address, walletPlayerId);
    return {
      requiresSwitchConfirmation: false,
      player: toPlayerSnapshot(created),
      event,
      upgradedGuest: false,
      switchedToExistingWallet: false,
    };
  }

  async confirmWalletSwitch(walletPlayerId: string): Promise<{
    player: PlayerServerSnapshot;
    event: RescueEventStatus;
    switchedToExistingWallet: true;
  }> {
    const restored = await this.getPlayerSession(walletPlayerId);
    if (!restored) {
      throw createStorageError('Existing wallet player record was not found.', 404, 'WALLET_RECORD_NOT_FOUND');
    }
    return {
      player: restored.player,
      event: restored.event,
      switchedToExistingWallet: true,
    };
  }

  async startStoryRun(
    playerId: string,
    levelId: string,
    mode: 'story' | 'rescue'
  ): Promise<StoryRunStartResponse> {
    const levelExists = ALL_LEVELS.some((l) => l.id === levelId);
    if (!levelExists) {
      throw createStorageError('Unknown levelId.', 400, 'INVALID_LEVEL');
    }
    const levelCfg = getLevelById(levelId);
    if (mode !== levelCfg.mode) {
      throw createStorageError('Level mode mismatch.', 400, 'MODE_MISMATCH');
    }

    return this.repo.mutatePlayerAtomic<StoryRunStartResponse>(playerId, (cur) => {
      if (!isLevelPlayableServer(cur.completedLevelIds, levelCfg.id)) {
        throw createStorageError('Stage is not unlocked yet.', 403, 'LEVEL_LOCKED');
      }

      const nowMs = Date.now();
      const activeStoryRun: ActiveStoryRun = {
        runId: `srun_${crypto.randomUUID().replace(/-/g, '')}`,
        levelId: levelCfg.id,
        mode: levelCfg.mode,
        startedAt: new Date(nowMs).toISOString(),
        startedAtMs: nowMs,
        expiresAtMs: nowMs + STORY_RUN_TTL_MS,
      };

      const next: PlayerServerRecord = {
        ...cur,
        activeStoryRun,
        updatedAt: new Date(nowMs).toISOString(),
      };

      return {
        next,
        result: {
          ok: true,
          runId: activeStoryRun.runId,
          levelId: activeStoryRun.levelId,
          mode: activeStoryRun.mode,
          startedAt: activeStoryRun.startedAt,
          expiresAt: new Date(activeStoryRun.expiresAtMs).toISOString(),
        },
      };
    });
  }

  private validateAndConsumeStoryRun(
    cur: PlayerServerRecord,
    levelCfg: ReturnType<typeof getLevelById>,
    payload: {
      storyRunId?: string;
      mode: 'story' | 'rescue';
      won: boolean;
      stageCoins: number;
      suiShardsEarned: number;
      durationSec: number;
    },
    requireServerRun: boolean
  ): {
    boundedStageCoins: number;
    boundedShards: number;
    authoritativeDurationSec: number;
    verifiedRunId: string | undefined;
    nextActiveStoryRun: ActiveStoryRun | null | undefined;
    nextCompletedStoryRunIds: string[] | undefined;
  } {
    const rawDuration = Math.round(Number(payload.durationSec));
    if (!Number.isFinite(rawDuration) || rawDuration < 1 || rawDuration > 36_000) {
      throw createStorageError('Invalid run duration.', 400, 'INVALID_DURATION');
    }

    const rawRunId = typeof payload.storyRunId === 'string' ? payload.storyRunId.trim() : '';
    const enforceRun = requireServerRun || rawRunId.length > 0;

    if (!enforceRun) {
      const rawStageCoins = Number(payload.stageCoins ?? 0);
      const boundedStageCoins = Number.isFinite(rawStageCoins)
        ? Math.max(0, Math.min(MAX_STAGE_PICKUP_COINS, Math.round(rawStageCoins)))
        : 0;
      const rawShards = Number(payload.suiShardsEarned ?? 0);
      const boundedShards = Number.isFinite(rawShards)
        ? Math.max(0, Math.min(MAX_SHARDS_PER_RUN, Math.round(rawShards)))
        : 0;
      return {
        boundedStageCoins,
        boundedShards,
        authoritativeDurationSec: rawDuration,
        verifiedRunId: undefined,
        nextActiveStoryRun: cur.activeStoryRun,
        nextCompletedStoryRunIds: cur.completedStoryRunIds,
      };
    }

    if (!STORY_RUN_ID_RE.test(rawRunId)) {
      throw createStorageError('Invalid or missing server stage runId.', 400, 'INVALID_STORY_RUN_ID');
    }

    const completedRuns = cur.completedStoryRunIds || [];
    if (completedRuns.includes(rawRunId)) {
      throw createStorageError('This run has already been completed and recorded.', 409, 'STORY_RUN_ALREADY_COMPLETED');
    }

    const activeRun = cur.activeStoryRun;
    if (!activeRun || activeRun.runId !== rawRunId) {
      throw createStorageError(
        'No matching active stage run was found on the server. Restart the stage to begin a tracked run.',
        400,
        'STORY_RUN_NOT_FOUND'
      );
    }

    if (activeRun.levelId !== levelCfg.id || activeRun.mode !== payload.mode) {
      throw createStorageError('Stage run does not match the submitted level or mode.', 400, 'STORY_RUN_MISMATCH');
    }

    const nowMs = Date.now();
    if (nowMs > activeRun.expiresAtMs) {
      throw createStorageError('Stage run expired before completion. Please replay the stage.', 400, 'STORY_RUN_EXPIRED');
    }

    const serverElapsedMs = nowMs - activeRun.startedAtMs;
    const minElapsedMs = payload.won ? MIN_STORY_WIN_ELAPSED_MS : MIN_STORY_LOSS_ELAPSED_MS;
    const minClientDurationSec = payload.won ? 7 : 1;
    const maxAllowedClientDurationSec = Math.ceil(Math.max(0, serverElapsedMs) / 1000) + 10;
    if (
      serverElapsedMs < minElapsedMs ||
      rawDuration < minClientDurationSec ||
      rawDuration > maxAllowedClientDurationSec
    ) {
      throw createStorageError(
        'Run completion timing failed server validation.',
        400,
        'RUN_TIMING_INVALID'
      );
    }

    const maxStageCoins =
      levelCfg.mode === 'story' ? MAX_STAGE_COINS_STORY : MAX_STAGE_COINS_RESCUE;
    const rawStageCoins = Number(payload.stageCoins ?? 0);
    if (
      !Number.isFinite(rawStageCoins) ||
      !Number.isInteger(rawStageCoins) ||
      rawStageCoins < 0 ||
      rawStageCoins > maxStageCoins
    ) {
      throw createStorageError(
        `Stage coin pickup count exceeds maximum possible pickups (${maxStageCoins}) for this stage.`,
        400,
        'INVALID_REWARD_EVIDENCE'
      );
    }

    const rawShards = Number(payload.suiShardsEarned ?? 0);
    if (
      !Number.isFinite(rawShards) ||
      !Number.isInteger(rawShards) ||
      rawShards < 0 ||
      rawShards > MAX_SUI_SHARDS_PER_RUN
    ) {
      throw createStorageError(
        `Stage Sui shard count exceeds maximum possible pickups (${MAX_SUI_SHARDS_PER_RUN}) for this stage.`,
        400,
        'INVALID_REWARD_EVIDENCE'
      );
    }

    const authoritativeDurationSec = Math.max(
      rawDuration,
      Math.max(minClientDurationSec, Math.floor(serverElapsedMs / 1000))
    );

    return {
      boundedStageCoins: rawStageCoins,
      boundedShards: rawShards,
      authoritativeDurationSec,
      verifiedRunId: rawRunId,
      nextActiveStoryRun: null,
      nextCompletedStoryRunIds: [...completedRuns, rawRunId].slice(-MAX_COMPLETED_STORY_RUN_IDS),
    };
  }

  async recordStoryComplete(
    playerId: string,
    payload: {
      idempotencyKey: string;
      storyRunId?: string;
      levelId: string;
      mode: 'story' | 'rescue';
      won: boolean;
      stageCoins: number;
      suiShardsEarned: number;
      durationSec: number;
    },
    opts: { requireServerRun?: boolean } = {}
  ): Promise<{
    player: PlayerServerSnapshot;
    coinsGranted: number;
    xpGranted: number;
    idempotentReplay: boolean;
    storyRunId?: string;
  }> {
    const idemKey = sanitizeIdempotencyKey(payload.idempotencyKey, 'story');
    const levelExists = ALL_LEVELS.some((l) => l.id === payload.levelId);
    if (!levelExists) {
      throw createStorageError('Unknown levelId.', 400, 'INVALID_LEVEL');
    }
    const levelCfg = getLevelById(payload.levelId);
    if (payload.mode !== levelCfg.mode) {
      throw createStorageError('Level mode mismatch.', 400, 'MODE_MISMATCH');
    }

    return this.repo.mutatePlayerAtomic<{
      player: PlayerServerSnapshot;
      coinsGranted: number;
      xpGranted: number;
      idempotentReplay: boolean;
      storyRunId?: string;
    }>(playerId, (cur) => {
      if (cur.processedIdempotencyKeys.includes(idemKey)) {
        const cached = (cur.idempotentOutcomes[idemKey] as {
          coinsGranted: number;
          xpGranted: number;
          storyRunId?: string;
        }) || {
          coinsGranted: 0,
          xpGranted: 0,
        };
        return {
          next: cur,
          result: {
            player: toPlayerSnapshot(cur),
            coinsGranted: cached.coinsGranted,
            xpGranted: cached.xpGranted,
            idempotentReplay: true,
            ...(cached.storyRunId ? { storyRunId: cached.storyRunId } : {}),
          },
        };
      }

      if (!isLevelPlayableServer(cur.completedLevelIds, levelCfg.id)) {
        throw createStorageError('Stage is not unlocked yet.', 403, 'LEVEL_LOCKED');
      }

      const validated = this.validateAndConsumeStoryRun(
        cur,
        levelCfg,
        payload,
        Boolean(opts.requireServerRun)
      );

      const bonusCoins = payload.won ? levelCfg.rewardCoins : 0;
      const coinsGranted = bonusCoins + validated.boundedStageCoins;
      const xpGranted = payload.won
        ? levelCfg.rewardXp + Math.round(validated.boundedStageCoins * 0.2)
        : Math.max(15, Math.round(validated.boundedStageCoins * 0.15));

      let next = applyXpAndCoins(cur, xpGranted, coinsGranted, 'story_complete', levelCfg.id);
      next.suiShardsCollected += validated.boundedShards;
      next.activeStoryRun = validated.nextActiveStoryRun ?? null;
      if (validated.nextCompletedStoryRunIds) {
        next.completedStoryRunIds = validated.nextCompletedStoryRunIds;
      }

      if (payload.won) {
        const completedSet = new Set([...next.completedLevelIds, levelCfg.id]);
        next.completedLevelIds = Array.from(completedSet);
        next.unlockedLevelIds = computeUnlockedLevelIds(next.completedLevelIds);
        next.inventory = applyStoryWinRelic(next.inventory, levelCfg.mode);

        if (validated.verifiedRunId) {
          const summary: VerifiedStoryRunSummary = {
            runId: validated.verifiedRunId,
            levelId: levelCfg.id,
            mode: levelCfg.mode,
            coins: coinsGranted,
            durationSec: validated.authoritativeDurationSec,
            objectiveCount: levelCfg.objectiveTotal,
            score: computeLeaderboardScore(
              levelCfg.objectiveTotal,
              coinsGranted,
              validated.authoritativeDurationSec
            ),
            completedAt: new Date().toISOString(),
            submittedToLeaderboard: false,
          };
          next.lastVerifiedRunsByLevel = {
            ...(next.lastVerifiedRunsByLevel || {}),
            [levelCfg.id]: summary,
          };
        }
      }

      next = recordIdempotency(next, idemKey, {
        coinsGranted,
        xpGranted,
        ...(validated.verifiedRunId ? { storyRunId: validated.verifiedRunId } : {}),
      });

      return {
        next,
        result: {
          player: toPlayerSnapshot(next),
          coinsGranted,
          xpGranted,
          idempotentReplay: false,
          ...(validated.verifiedRunId ? { storyRunId: validated.verifiedRunId } : {}),
        },
      };
    });
  }

  async recordPendingStoryReward(
    playerId: string,
    payload: {
      idempotencyKey: string;
      storyRunId?: string;
      levelId: string;
      mode: 'story' | 'rescue';
      won: boolean;
      stageCoins: number;
      suiShardsEarned: number;
      durationSec: number;
    },
    opts: { requireServerRun?: boolean } = {}
  ): Promise<StoryCompleteResponse> {
    const idemKey = sanitizeIdempotencyKey(payload.idempotencyKey, 'story');
    const levelExists = ALL_LEVELS.some((l) => l.id === payload.levelId);
    if (!levelExists) {
      throw createStorageError('Unknown levelId.', 400, 'INVALID_LEVEL');
    }
    const levelCfg = getLevelById(payload.levelId);
    if (payload.mode !== levelCfg.mode) {
      throw createStorageError('Level mode mismatch.', 400, 'MODE_MISMATCH');
    }

    return this.repo.mutatePlayerAtomic<StoryCompleteResponse>(playerId, (cur) => {
      const existingPendingList = cur.pendingStoryRewards || [];
      const existingClaimedList = cur.claimedStoryRewards || [];

      const alreadyPending = existingPendingList.find((p) => p.idempotencyKey === idemKey);
      if (alreadyPending) {
        const totals = summarizePendingRewards(existingPendingList);
        const cachedOutcome =
          (cur.idempotentOutcomes[idemKey] as { storyRunId?: string } | undefined) || {};
        return {
          next: cur,
          result: {
            status: 'pending_auth',
            player: toPlayerSnapshot(cur),
            coinsGranted: 0,
            xpGranted: 0,
            idempotentReplay: true,
            ...(cachedOutcome.storyRunId ? { storyRunId: cachedOutcome.storyRunId } : {}),
            pendingReward: { ...alreadyPending },
            pendingRewards: existingPendingList.map((p) => ({ ...p })),
            ...totals,
          },
        };
      }

      const alreadyClaimed = existingClaimedList.find((c) => c.idempotencyKey === idemKey);
      if (alreadyClaimed) {
        const totals = summarizePendingRewards(existingPendingList);
        return {
          next: cur,
          result: {
            status: 'claimed',
            player: toPlayerSnapshot(cur),
            coinsGranted: alreadyClaimed.coinsGranted,
            xpGranted: alreadyClaimed.xpGranted,
            idempotentReplay: true,
            pendingRewards: existingPendingList.map((p) => ({ ...p })),
            ...totals,
          },
        };
      }

      if (cur.processedIdempotencyKeys.includes(idemKey)) {
        const cached =
          (cur.idempotentOutcomes[idemKey] as {
            coinsGranted?: number;
            xpGranted?: number;
            storyRunId?: string;
          }) || {};
        const totals = summarizePendingRewards(existingPendingList);
        return {
          next: cur,
          result: {
            status: 'pending_auth',
            player: toPlayerSnapshot(cur),
            coinsGranted: Number(cached.coinsGranted ?? 0),
            xpGranted: Number(cached.xpGranted ?? 0),
            idempotentReplay: true,
            ...(cached.storyRunId ? { storyRunId: cached.storyRunId } : {}),
            pendingRewards: existingPendingList.map((p) => ({ ...p })),
            ...totals,
          },
        };
      }

      if (!isLevelPlayableServer(cur.completedLevelIds, levelCfg.id)) {
        throw createStorageError('Stage is not unlocked yet.', 403, 'LEVEL_LOCKED');
      }

      if (existingPendingList.length >= MAX_PENDING_STORY_REWARDS) {
        throw createStorageError(
          `Pending rewards storage limit (${MAX_PENDING_STORY_REWARDS}) reached. Sign in and claim your pending rewards before recording more.`,
          409,
          'PENDING_REWARDS_LIMIT_REACHED'
        );
      }

      const validated = this.validateAndConsumeStoryRun(
        cur,
        levelCfg,
        payload,
        Boolean(opts.requireServerRun)
      );

      const bonusCoins = payload.won ? levelCfg.rewardCoins : 0;
      const coinsPending = bonusCoins + validated.boundedStageCoins;
      const xpPending = payload.won
        ? levelCfg.rewardXp + Math.round(validated.boundedStageCoins * 0.2)
        : Math.max(15, Math.round(validated.boundedStageCoins * 0.15));

      const pendingReward: PendingStoryReward = {
        rewardId: `rew_${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`,
        idempotencyKey: idemKey,
        levelId: levelCfg.id,
        levelCode: levelCfg.code,
        levelTitle: levelCfg.title,
        mode: levelCfg.mode,
        won: payload.won,
        coinsPending,
        xpPending,
        suiShardsPending: validated.boundedShards,
        durationSec: validated.authoritativeDurationSec,
        completedAt: new Date().toISOString(),
      };

      const nextPendingList = [...existingPendingList, pendingReward];
      let nextCompleted = [...cur.completedLevelIds];
      if (payload.won) {
        nextCompleted = Array.from(new Set([...cur.completedLevelIds, levelCfg.id]));
      }

      let nextLastVerified = cur.lastVerifiedRunsByLevel;
      if (payload.won && validated.verifiedRunId) {
        nextLastVerified = {
          ...(cur.lastVerifiedRunsByLevel || {}),
          [levelCfg.id]: {
            runId: validated.verifiedRunId,
            levelId: levelCfg.id,
            mode: levelCfg.mode,
            coins: coinsPending,
            durationSec: validated.authoritativeDurationSec,
            objectiveCount: levelCfg.objectiveTotal,
            score: computeLeaderboardScore(
              levelCfg.objectiveTotal,
              coinsPending,
              validated.authoritativeDurationSec
            ),
            completedAt: pendingReward.completedAt,
            submittedToLeaderboard: false,
          },
        };
      }

      let next: PlayerServerRecord = {
        ...cur,
        completedLevelIds: nextCompleted,
        unlockedLevelIds: computeUnlockedLevelIds(nextCompleted),
        pendingStoryRewards: nextPendingList,
        activeStoryRun: validated.nextActiveStoryRun ?? null,
        ...(validated.nextCompletedStoryRunIds
          ? { completedStoryRunIds: validated.nextCompletedStoryRunIds }
          : {}),
        ...(nextLastVerified ? { lastVerifiedRunsByLevel: nextLastVerified } : {}),
        updatedAt: new Date().toISOString(),
      };
      next = recordIdempotency(next, idemKey, {
        status: 'pending_auth',
        rewardId: pendingReward.rewardId,
        coinsGranted: 0,
        xpGranted: 0,
        ...(validated.verifiedRunId ? { storyRunId: validated.verifiedRunId } : {}),
      });

      const totals = summarizePendingRewards(nextPendingList);
      return {
        next,
        result: {
          status: 'pending_auth',
          player: toPlayerSnapshot(next),
          coinsGranted: 0,
          xpGranted: 0,
          idempotentReplay: false,
          ...(validated.verifiedRunId ? { storyRunId: validated.verifiedRunId } : {}),
          pendingReward,
          pendingRewards: nextPendingList.map((p) => ({ ...p })),
          ...totals,
        },
      };
    });
  }

  async consumeVerifiedLeaderboardRun(
    playerId: string,
    params: {
      levelId: string;
      mode: 'story' | 'rescue';
      runId?: string;
    }
  ): Promise<{
    runId: string;
    playerName: string;
    authType: AuthProviderType;
    levelId: string;
    mode: 'story' | 'rescue';
    coins: number;
    durationSec: number;
    objectiveCount: number;
    score: number;
  }> {
    const levelExists = ALL_LEVELS.some((l) => l.id === params.levelId);
    if (!levelExists) {
      throw createStorageError('Invalid levelId.', 400, 'INVALID_LEVEL');
    }
    const levelCfg = getLevelById(params.levelId);
    if (params.mode !== levelCfg.mode) {
      throw createStorageError('Invalid mode for this level.', 400, 'MODE_MISMATCH');
    }

    return this.repo.mutatePlayerAtomic(playerId, (cur) => {
      const verified = cur.lastVerifiedRunsByLevel?.[levelCfg.id];
      if (!verified || verified.mode !== levelCfg.mode) {
        throw createStorageError(
          'Complete this stage in a verified server run before posting to the leaderboard.',
          403,
          'LEADERBOARD_UNVERIFIED_RUN'
        );
      }

      const requestedRunId = typeof params.runId === 'string' ? params.runId.trim() : '';
      if (requestedRunId && verified.runId !== requestedRunId) {
        throw createStorageError(
          'Leaderboard submission runId does not match your latest verified stage completion.',
          403,
          'LEADERBOARD_RUN_MISMATCH'
        );
      }

      if (verified.submittedToLeaderboard) {
        throw createStorageError(
          'This run score has already been submitted to the leaderboard.',
          409,
          'LEADERBOARD_DUPLICATE_RUN'
        );
      }

      const nextVerified: VerifiedStoryRunSummary = {
        ...verified,
        submittedToLeaderboard: true,
      };
      const next: PlayerServerRecord = {
        ...cur,
        lastVerifiedRunsByLevel: {
          ...(cur.lastVerifiedRunsByLevel || {}),
          [levelCfg.id]: nextVerified,
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        next,
        result: {
          runId: verified.runId,
          playerName: cur.name,
          authType: cur.authProvider,
          levelId: verified.levelId,
          mode: verified.mode,
          coins: verified.coins,
          durationSec: verified.durationSec,
          objectiveCount: verified.objectiveCount,
          score: verified.score,
        },
      };
    });
  }

  async claimPendingStoryRewards(
    playerId: string,
    options: { idempotencyKey?: string } = {}
  ): Promise<ClaimPendingRewardsResponse> {
    const claimIdemKey = options.idempotencyKey
      ? sanitizeIdempotencyKey(options.idempotencyKey, 'claim')
      : null;

    return this.repo.mutatePlayerAtomic<ClaimPendingRewardsResponse>(playerId, (cur) => {
      if (cur.authProvider === 'guest') {
        throw createStorageError(
          'Sign in with an authenticated account before claiming pending Story Mode rewards.',
          401,
          'AUTH_REQUIRED'
        );
      }

      if (claimIdemKey && cur.processedIdempotencyKeys.includes(claimIdemKey)) {
        const cached = (cur.idempotentOutcomes[claimIdemKey] as Partial<ClaimPendingRewardsResponse>) || {};
        return {
          next: cur,
          result: {
            ok: true,
            idempotentReplay: true,
            claimedCount: Number(cached.claimedCount ?? 0),
            coinsGranted: Number(cached.coinsGranted ?? 0),
            xpGranted: Number(cached.xpGranted ?? 0),
            suiShardsGranted: Number(cached.suiShardsGranted ?? 0),
            claimedRewards: Array.isArray(cached.claimedRewards) ? cached.claimedRewards : [],
            remainingPendingRewards: (cur.pendingStoryRewards || []).map((p) => ({ ...p })),
            player: toPlayerSnapshot(cur),
          },
        };
      }

      const existingPending = cur.pendingStoryRewards || [];
      const existingClaimed = cur.claimedStoryRewards || [];
      const claimedKeys = new Set(existingClaimed.map((c) => c.idempotencyKey));
      const claimedRewardIds = new Set(existingClaimed.map((c) => c.rewardId));

      const eligible = existingPending.filter(
        (p) => !claimedKeys.has(p.idempotencyKey) && !claimedRewardIds.has(p.rewardId)
      );

      if (eligible.length === 0) {
        const cleaned =
          existingPending.length > 0
            ? { ...cur, pendingStoryRewards: [], updatedAt: new Date().toISOString() }
            : cur;
        return {
          next: cleaned,
          result: {
            ok: true,
            idempotentReplay: false,
            claimedCount: 0,
            coinsGranted: 0,
            xpGranted: 0,
            suiShardsGranted: 0,
            claimedRewards: [],
            remainingPendingRewards: [],
            player: toPlayerSnapshot(cleaned),
          },
        };
      }

      let next: PlayerServerRecord = { ...cur };
      let totalCoinsGranted = 0;
      let totalXpGranted = 0;
      let totalShardsGranted = 0;
      const newlyClaimed: ClaimedStoryReward[] = [];
      const nowIso = new Date().toISOString();

      for (const item of eligible) {
        const levelExists = ALL_LEVELS.some((l) => l.id === item.levelId);
        if (!levelExists) continue;
        const levelCfg = getLevelById(item.levelId);

        const safeCoins = Math.max(0, Math.round(item.coinsPending));
        const safeXp = Math.max(0, Math.round(item.xpPending));
        const safeShards = Math.max(0, Math.round(item.suiShardsPending));

        next = applyXpAndCoins(next, safeXp, safeCoins, 'story_complete', levelCfg.id);
        next.suiShardsCollected += safeShards;

        if (item.won) {
          const completedSet = new Set([...next.completedLevelIds, levelCfg.id]);
          next.completedLevelIds = Array.from(completedSet);
          next.unlockedLevelIds = computeUnlockedLevelIds(next.completedLevelIds);
          next.inventory = applyStoryWinRelic(next.inventory, levelCfg.mode);
        }

        totalCoinsGranted += safeCoins;
        totalXpGranted += safeXp;
        totalShardsGranted += safeShards;

        newlyClaimed.push({
          rewardId: item.rewardId,
          idempotencyKey: item.idempotencyKey,
          levelId: levelCfg.id,
          mode: levelCfg.mode,
          won: item.won,
          coinsGranted: safeCoins,
          xpGranted: safeXp,
          suiShardsGranted: safeShards,
          claimedAt: nowIso,
          claimedByPlayerId: next.playerId,
        });
      }

      next = {
        ...next,
        pendingStoryRewards: [],
        claimedStoryRewards: [...existingClaimed, ...newlyClaimed].slice(-MAX_CLAIMED_STORY_REWARDS),
        updatedAt: nowIso,
      };

      const resultSummary = {
        claimedCount: newlyClaimed.length,
        coinsGranted: totalCoinsGranted,
        xpGranted: totalXpGranted,
        suiShardsGranted: totalShardsGranted,
        claimedRewards: newlyClaimed,
      };

      if (claimIdemKey) {
        next = recordIdempotency(next, claimIdemKey, resultSummary);
      }

      return {
        next,
        result: {
          ok: true,
          idempotentReplay: false,
          ...resultSummary,
          remainingPendingRewards: [],
          player: toPlayerSnapshot(next),
        },
      };
    });
  }

  async claimDailyReward(playerId: string): Promise<{
    claimed: boolean;
    rewardCoins: number;
    rewardXp: number;
    message: string;
    player: PlayerServerSnapshot;
  }> {
    const today = new Date().toISOString().slice(0, 10);
    return this.repo.mutatePlayerAtomic<{
      claimed: boolean;
      rewardCoins: number;
      rewardXp: number;
      message: string;
      player: PlayerServerSnapshot;
    }>(playerId, (cur) => {
      if (cur.lastDailyClaimDate === today) {
        return {
          next: cur,
          result: {
            claimed: false,
            rewardCoins: 0,
            rewardXp: 0,
            message: 'Daily Explorer Cache already claimed today. Come back tomorrow!',
            player: toPlayerSnapshot(cur),
          },
        };
      }

      // Preserve exact existing Daily Reward formula: 50 + day * 25 Coins, 25 + day * 10 XP
      const nextDay = (cur.claimedDailyDay % 7) + 1;
      const rewardCoins = 50 + nextDay * 25;
      const rewardXp = 25 + nextDay * 10;

      const updated = applyXpAndCoins(
        {
          ...cur,
          claimedDailyDay: nextDay,
          lastDailyClaimDate: today,
        },
        rewardXp,
        rewardCoins,
        'daily_reward',
        `day_${nextDay}_${today}`
      );

      return {
        next: updated,
        result: {
          claimed: true,
          rewardCoins,
          rewardXp,
          message: `Day ${nextDay} Explorer Cache claimed: +${rewardCoins} Coins & +${rewardXp} XP!`,
          player: toPlayerSnapshot(updated),
        },
      };
    });
  }

  async unlockCosmetic(
    playerId: string,
    cosmeticId: string
  ): Promise<{ success: boolean; message: string; player: PlayerServerSnapshot }> {
    const skin = COSMETIC_CATALOG.find((c) => c.id === cosmeticId);
    if (!skin) {
      throw createStorageError('Cosmetic item not found.', 404, 'COSMETIC_NOT_FOUND');
    }
    if (skin.source === 'onchain') {
      const session = await this.getPlayerSession(playerId);
      if (!session) {
        throw createStorageError('Player session record not found.', 404, 'PLAYER_NOT_FOUND');
      }
      return {
        success: false,
        message: 'This collectible requires live Sui Kiosk purchase configuration.',
        player: session.player,
      };
    }

    return this.repo.mutatePlayerAtomic<{
      success: boolean;
      message: string;
      player: PlayerServerSnapshot;
    }>(playerId, (cur) => {
      if (cur.unlockedCosmeticIds.includes(cosmeticId)) {
        const equipped: PlayerServerRecord = {
          ...cur,
          equippedCosmeticId: cosmeticId,
          updatedAt: new Date().toISOString(),
        };
        return {
          next: equipped,
          result: {
            success: true,
            message: `${skin.name} equipped.`,
            player: toPlayerSnapshot(equipped),
          },
        };
      }

      const cost = skin.priceCoins ?? 0;
      if (cur.coins < cost) {
        return {
          next: cur,
          result: {
            success: false,
            message: `Need ${cost - cur.coins} more Coins to unlock ${skin.name}.`,
            player: toPlayerSnapshot(cur),
          },
        };
      }

      const updated = applyXpAndCoins(
        {
          ...cur,
          unlockedCosmeticIds: [...cur.unlockedCosmeticIds, cosmeticId],
          equippedCosmeticId: cosmeticId,
        },
        0,
        -cost,
        'cosmetic_unlock',
        cosmeticId
      );

      return {
        next: updated,
        result: {
          success: true,
          message: `Unlocked and equipped ${skin.name}!`,
          player: toPlayerSnapshot(updated),
        },
      };
    });
  }

  async purchaseRescueEntry(
    playerId: string,
    idempotencyKeyRaw: string
  ): Promise<RescueEnterResponse> {
    const idemKey = sanitizeIdempotencyKey(idempotencyKeyRaw, 'enter');
    const event = await this.getEventStatus();
    if (!event.active) {
      throw createStorageError(
        'The 5-day Rescue Mode event has ended. Entry and re-entry are closed.',
        403,
        'EVENT_CLOSED'
      );
    }

    return this.repo.mutatePlayerAtomic<RescueEnterResponse>(playerId, (rawCur) => {
      const cur = this.expireAttemptsOnClose(rawCur, event);
      if (cur.processedIdempotencyKeys.includes(idemKey)) {
        return {
          next: cur,
          result: {
            ok: true,
            idempotentReplay: true,
            message: 'Rescue Mode entry already processed.',
            player: toPlayerSnapshot(cur),
            event,
          },
        };
      }

      // Per Founder clarification: re-entry purchase allowed strictly when rescueAttempts === 0
      if (cur.rescue.rescueAttempts !== 0) {
        throw createStorageError(
          `Cannot purchase Rescue entry while ${cur.rescue.rescueAttempts} Rescue Attempt(s) remain.`,
          409,
          'ATTEMPTS_REMAINING'
        );
      }

      if (cur.coins < RESCUE_ENTRY_COST_COINS) {
        throw createStorageError(
          `Need ${RESCUE_ENTRY_COST_COINS} Gameplay Coins to enter Rescue Mode (current balance: ${cur.coins}).`,
          400,
          'INSUFFICIENT_COINS'
        );
      }

      let next = applyXpAndCoins(
        cur,
        0,
        -RESCUE_ENTRY_COST_COINS,
        'rescue_entry_purchase',
        `${event.eventId}_entry_${cur.rescue.entryPurchaseCount + 1}`
      );
      next = {
        ...next,
        rescue: {
          ...next.rescue,
          activeEventId: event.eventId,
          rescueAttempts: RESCUE_ATTEMPTS_PER_ENTRY,
          entryPurchaseCount: next.rescue.entryPurchaseCount + 1,
        },
      };
      next = recordIdempotency(next, idemKey, { attempts: RESCUE_ATTEMPTS_PER_ENTRY });

      return {
        next,
        result: {
          ok: true,
          idempotentReplay: false,
          message: `Entered Frostpeak Rescue Mode (-${RESCUE_ENTRY_COST_COINS} Coins, +${RESCUE_ATTEMPTS_PER_ENTRY} Rescue Attempts).`,
          player: toPlayerSnapshot(next),
          event,
        },
      };
    });
  }

  async startRescueRun(playerId: string, area: RescueAreaId): Promise<RescueRunStartResponse> {
    if (!RESCUE_AREA_ORDER.includes(area)) {
      throw createStorageError('Invalid Rescue Mode area.', 400, 'INVALID_AREA');
    }

    const event = await this.getEventStatus();
    if (!event.active) {
      throw createStorageError('Rescue Mode event is closed.', 403, 'EVENT_CLOSED');
    }

    return this.repo.mutatePlayerAtomic<RescueRunStartResponse>(playerId, (rawCur) => {
      const cur = this.expireAttemptsOnClose(rawCur, event);
      if (cur.rescue.rescueAttempts <= 0) {
        throw createStorageError(
          'No Rescue Attempts remaining. Purchase an entry for 200 Gameplay Coins.',
          403,
          'NO_ATTEMPTS'
        );
      }

      if (!cur.rescue.unlockedAreas.includes(area)) {
        throw createStorageError('Requested Rescue area is not unlocked yet.', 403, 'AREA_LOCKED');
      }

      // Resume existing active run for the same area safely (e.g. after network/client crash).
      // Technical failures NEVER deduct an attempt.
      if (
        cur.rescue.activeRun &&
        cur.rescue.activeRun.area === area &&
        cur.rescue.activeRun.hearts > 0
      ) {
        const next: PlayerServerRecord = {
          ...cur,
          rescue: {
            ...cur.rescue,
            currentArea: area,
          },
          updatedAt: new Date().toISOString(),
        };
        return {
          next,
          result: {
            ok: true,
            resumed: true,
            activeRun: next.rescue.activeRun!,
            player: toPlayerSnapshot(next),
            event,
          },
        };
      }

      const activeRun = {
        runId: `run_${crypto.randomUUID().replace(/-/g, '')}`,
        area,
        hearts: RESCUE_MAX_HEARTS,
        maxHearts: RESCUE_MAX_HEARTS,
        startedAt: new Date().toISOString(),
        lastHeartLostAt: null,
      };

      const next: PlayerServerRecord = {
        ...cur,
        rescue: {
          ...cur.rescue,
          currentArea: area,
          activeRun,
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        next,
        result: {
          ok: true,
          resumed: false,
          activeRun,
          player: toPlayerSnapshot(next),
          event,
        },
      };
    });
  }

  async recordHeartLoss(
    playerId: string,
    runId: string,
    fromHearts: number,
    toHearts: number
  ): Promise<RescueHeartUpdateResponse> {
    const event = await this.getEventStatus();
    if (!event.active) {
      throw createStorageError('Rescue Mode event is closed.', 403, 'EVENT_CLOSED');
    }

    return this.repo.mutatePlayerAtomic(playerId, (rawCur) => {
      const cur = this.expireAttemptsOnClose(rawCur, event);
      const activeRun = cur.rescue.activeRun;
      if (!activeRun || activeRun.runId !== runId) {
        throw createStorageError('Active Rescue runId not found or mismatch.', 409, 'INVALID_RUN');
      }

      if (
        !Number.isInteger(fromHearts) ||
        !Number.isInteger(toHearts) ||
        toHearts !== fromHearts - 1 ||
        toHearts < 1 ||
        fromHearts > activeRun.maxHearts
      ) {
        throw createStorageError(
          'Invalid heart-state transition. Losing all hearts must call /api/rescue/run/fail.',
          400,
          'INVALID_HEART_TRANSITION'
        );
      }

      // Idempotent retry / stale earlier transition: if server already recorded this or lower hearts,
      // return cleanly without regressing heart count or throwing a spurious error.
      if (activeRun.hearts <= toHearts) {
        return {
          next: cur,
          result: {
            ok: true,
            activeRun,
            player: toPlayerSnapshot(cur),
          },
        };
      }

      if (fromHearts !== activeRun.hearts) {
        throw createStorageError(
          `Heart transition ${fromHearts}->${toHearts} rejected while server tracks ${activeRun.hearts} Hearts.`,
          409,
          'INVALID_HEART_TRANSITION'
        );
      }

      const updatedRun = {
        ...activeRun,
        hearts: toHearts,
        lastHeartLostAt: new Date().toISOString(),
      };

      const next: PlayerServerRecord = {
        ...cur,
        rescue: {
          ...cur.rescue,
          activeRun: updatedRun,
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        next,
        result: {
          ok: true,
          activeRun: updatedRun,
          player: toPlayerSnapshot(next),
        },
      };
    });
  }

  async confirmMissionFailure(
    playerId: string,
    runId: string,
    idempotencyKeyRaw: string,
    priorHeartTransition?: { fromHearts: number; toHearts: number }
  ): Promise<RescueFailureResponse> {
    const idemKey = sanitizeIdempotencyKey(idempotencyKeyRaw, 'fail');
    const event = await this.getEventStatus();

    return this.repo.mutatePlayerAtomic<RescueFailureResponse>(playerId, (rawCur) => {
      const cur = this.expireAttemptsOnClose(rawCur, event);
      if (cur.processedIdempotencyKeys.includes(idemKey)) {
        const cached = (cur.idempotentOutcomes[idemKey] as {
          remainingAttempts: number;
          restartsArea: RescueAreaId;
        }) || {
          remainingAttempts: cur.rescue.rescueAttempts,
          restartsArea: cur.rescue.currentArea,
        };
        return {
          next: cur,
          result: {
            ok: true,
            idempotentReplay: true,
            attemptDeducted: false,
            remainingAttempts: cached.remainingAttempts,
            restartsArea: cached.restartsArea,
            message: 'Failure deduction already processed.',
            player: toPlayerSnapshot(cur),
            event,
          },
        };
      }

      if (!event.active) {
        throw createStorageError('Rescue Mode event is closed.', 403, 'EVENT_CLOSED');
      }

      const activeRun = cur.rescue.activeRun;
      if (!activeRun || activeRun.runId !== runId) {
        throw createStorageError('Active Rescue runId not found or mismatch.', 409, 'INVALID_RUN');
      }

      // Enforce heart-state depletion:
      // Normal path: server already tracks 1 Heart -> final 1->0 defeat.
      // Resilient catch-up path: if a 2->1 heart request was dropped in transit, allow atomic 2->1->0 catch-up
      // when priorHeartTransition explicitly confirms { fromHearts: 2, toHearts: 1 }.
      const canRecoverDroppedSecondHeart =
        activeRun.hearts === 2 &&
        priorHeartTransition?.fromHearts === 2 &&
        priorHeartTransition?.toHearts === 1;

      if (activeRun.hearts !== 1 && !canRecoverDroppedSecondHeart) {
        throw createStorageError(
          `Cannot confirm defeat while server tracks ${activeRun.hearts} Hearts remaining.`,
          409,
          'INVALID_HEART_TRANSITION'
        );
      }

      if (cur.rescue.rescueAttempts <= 0) {
        throw createStorageError('No Rescue Attempts available to deduct.', 409, 'NO_ATTEMPTS');
      }

      const failedArea = activeRun.area;
      const remainingAttempts = Math.max(0, cur.rescue.rescueAttempts - 1);

      // Restart ONLY the failed mission part's transient puzzle state and clear villagers still awaiting shelter;
      // NEVER reset completedAreas, claimedRewardKeys, journal clues/recipes, or confirmed shelterArrivedNpcIds.
      // Also reset 3-tier progressive hints for the new Rescue Attempt.
      const nextPuzzleStates = { ...cur.rescue.puzzleStates };
      if (!cur.rescue.completedAreas.includes(failedArea)) {
        delete nextPuzzleStates[failedArea];
      }
      delete nextPuzzleStates._hints;

      let next: PlayerServerRecord = {
        ...cur,
        rescue: {
          ...cur.rescue,
          rescueAttempts: remainingAttempts,
          currentArea: failedArea,
          activeRun: null,
          awaitingShelterNpcIds: [],
          hintUnlockCount: 0,
          puzzleStates: nextPuzzleStates,
        },
        updatedAt: new Date().toISOString(),
      };

      next = recordIdempotency(next, idemKey, {
        remainingAttempts,
        restartsArea: failedArea,
      });

      return {
        next,
        result: {
          ok: true,
          idempotentReplay: false,
          attemptDeducted: true,
          remainingAttempts,
          restartsArea: failedArea,
          message:
            remainingAttempts > 0
              ? `All 3 Hearts lost in ${failedArea}. 1 Rescue Attempt deducted (${remainingAttempts} remaining).`
              : `All 3 Hearts lost in ${failedArea}. 0 Rescue Attempts remain — re-enter for 200 Coins while the event is active.`,
          player: toPlayerSnapshot(next),
          event,
        },
      };
    });
  }

  async saveExpeditionState(
    playerId: string,
    patch: RescueStatePatch,
    options: { requireAuth?: boolean; requireEntry?: boolean } = {}
  ): Promise<{ player: PlayerServerSnapshot; event: RescueEventStatus }> {
    const event = await this.getEventStatus();
    if (!event.active) {
      throw createStorageError('Rescue Mode event is closed.', 403, 'EVENT_CLOSED');
    }

    if (patch.backpack !== undefined) {
      if (!Array.isArray(patch.backpack) || patch.backpack.length > RESCUE_MAX_BACKPACK_SLOTS) {
        throw createStorageError(
          `Backpack capacity cannot exceed ${RESCUE_MAX_BACKPACK_SLOTS} slots.`,
          400,
          'BACKPACK_OVER_CAPACITY'
        );
      }
    }

    return this.repo.mutatePlayerAtomic(playerId, (rawCur) => {
      const cur = this.expireAttemptsOnClose(rawCur, event);

      if (options.requireAuth && cur.authProvider === 'guest') {
        throw createStorageError(
          'Authentication is required to save Rescue Mode expedition progress.',
          401,
          'AUTH_REQUIRED'
        );
      }
      if (
        options.requireEntry &&
        cur.rescue.entryPurchaseCount <= 0 &&
        cur.rescue.rescueAttempts <= 0
      ) {
        throw createStorageError(
          'Rescue Mode entry must be purchased before saving expedition progress.',
          403,
          'RESCUE_ENTRY_REQUIRED'
        );
      }

      const sanitizedBackpack: RescueBackpackSlot[] =
        patch.backpack !== undefined
          ? patch.backpack.map((slot) => {
              if (!slot || typeof slot.itemId !== 'string' || typeof slot.name !== 'string') {
                throw createStorageError('Invalid backpack slot entry.', 400, 'INVALID_BACKPACK');
              }
              const qty = Math.round(Number(slot.quantity));
              if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
                throw createStorageError('Invalid backpack item quantity.', 400, 'INVALID_BACKPACK');
              }
              if (!VALID_CATEGORIES.has(slot.category)) {
                throw createStorageError('Invalid backpack item category.', 400, 'INVALID_BACKPACK');
              }
              return {
                itemId: slot.itemId.trim().slice(0, 64),
                name: slot.name.trim().slice(0, 64),
                quantity: qty,
                category: slot.category,
              };
            })
          : cur.rescue.backpack;

      const sanitizedDrops: RescueDroppedItem[] =
        patch.droppedItems !== undefined
          ? patch.droppedItems.slice(0, 50).map((drop) => {
              if (
                !drop ||
                !RESCUE_AREA_ORDER.includes(drop.area) ||
                !Number.isFinite(drop.x) ||
                !Number.isFinite(drop.y) ||
                !VALID_CATEGORIES.has(drop.category)
              ) {
                throw createStorageError('Invalid dropped item payload.', 400, 'INVALID_DROP');
              }
              return {
                dropId: String(drop.dropId).slice(0, 64),
                itemId: String(drop.itemId).slice(0, 64),
                name: String(drop.name).slice(0, 64),
                quantity: Math.max(1, Math.min(99, Math.round(Number(drop.quantity) || 1))),
                category: drop.category,
                area: drop.area,
                x: Math.round(drop.x),
                y: Math.round(drop.y),
                droppedAt: typeof drop.droppedAt === 'string' ? drop.droppedAt.slice(0, 40) : new Date().toISOString(),
              };
            })
          : cur.rescue.droppedItems;

      const sanitizedJournal: RescueJournalEntry[] = (() => {
        if (patch.journal === undefined) return cur.rescue.journal;
        const deduped = new Map<string, RescueJournalEntry>();
        for (const entry of patch.journal.slice(0, 100)) {
          if (
            !entry ||
            (entry.kind !== 'clue' && entry.kind !== 'recipe') ||
            !RESCUE_AREA_ORDER.includes(entry.discoveredInArea)
          ) {
            throw createStorageError('Invalid journal entry.', 400, 'INVALID_JOURNAL');
          }
          const cleanId = String(entry.id).slice(0, 64);
          if (!cleanId || deduped.has(cleanId)) continue;
          deduped.set(cleanId, {
            id: cleanId,
            kind: entry.kind,
            title: String(entry.title).slice(0, 80),
            body: String(entry.body).slice(0, 400),
            discoveredInArea: entry.discoveredInArea,
            discoveredAt:
              typeof entry.discoveredAt === 'string'
                ? entry.discoveredAt.slice(0, 40)
                : new Date().toISOString(),
          });
        }
        return Array.from(deduped.values());
      })();

      const nextPuzzles: Record<string, Record<string, unknown>> = (() => {
        if (!patch.puzzleStates || typeof patch.puzzleStates !== 'object' || Array.isArray(patch.puzzleStates)) {
          return cur.rescue.puzzleStates;
        }
        const merged = { ...cur.rescue.puzzleStates };
        const entries = Object.entries(patch.puzzleStates).slice(0, 24);
        for (const [k, v] of entries) {
          if (!v || typeof v !== 'object' || Array.isArray(v)) {
            throw createStorageError('Invalid puzzleStates entry.', 400, 'INVALID_PUZZLE_STATE');
          }
          const safeKey = String(k).slice(0, 48);
          if (JSON.stringify(v).length > 8192) {
            throw createStorageError('Puzzle state entry too large.', 400, 'PUZZLE_STATE_TOO_LARGE');
          }
          if (safeKey === '_obstacles') {
            const prevObs = (cur.rescue.puzzleStates._obstacles || {}) as Record<string, unknown>;
            const prevIds = Array.isArray(prevObs.resolvedIds) ? prevObs.resolvedIds.filter((x): x is string => typeof x === 'string') : [];
            const nextIds = Array.isArray(v.resolvedIds) ? v.resolvedIds.filter((x): x is string => typeof x === 'string') : [];
            const prevByItem =
              prevObs.resolvedByItem && typeof prevObs.resolvedByItem === 'object' && !Array.isArray(prevObs.resolvedByItem)
                ? (prevObs.resolvedByItem as Record<string, unknown>)
                : {};
            const nextByItem =
              v.resolvedByItem && typeof v.resolvedByItem === 'object' && !Array.isArray(v.resolvedByItem)
                ? (v.resolvedByItem as Record<string, unknown>)
                : {};
            merged._obstacles = {
              resolvedIds: Array.from(new Set([...prevIds, ...nextIds])),
              resolvedByItem: { ...prevByItem, ...nextByItem },
            };
          } else if (safeKey === '_expedition') {
            const prevExp = (cur.rescue.puzzleStates._expedition || {}) as Record<string, unknown>;
            const prevSnares = Array.isArray(prevExp.resolvedSnares) ? prevExp.resolvedSnares.filter((x): x is string => typeof x === 'string') : [];
            const nextSnares = Array.isArray(v.resolvedSnares) ? v.resolvedSnares.filter((x): x is string => typeof x === 'string') : [];
            const prevPickups = Array.isArray(prevExp.collectedPickups) ? prevExp.collectedPickups.filter((x): x is string => typeof x === 'string') : [];
            const nextPickups = Array.isArray(v.collectedPickups) ? v.collectedPickups.filter((x): x is string => typeof x === 'string') : [];
            merged._expedition = {
              resolvedSnares: Array.from(new Set([...prevSnares, ...nextSnares])),
              collectedPickups: Array.from(new Set([...prevPickups, ...nextPickups])),
            };
          } else {
            merged[safeKey] = v;
          }
        }
        return merged;
      })();

      const resolvedObstacles = new Set<string>(
        Array.isArray((nextPuzzles._obstacles as Record<string, unknown> | undefined)?.resolvedIds)
          ? ((nextPuzzles._obstacles as Record<string, unknown>).resolvedIds as unknown[]).filter(
              (x): x is string => typeof x === 'string'
            )
          : []
      );
      const resolvedSnares = new Set<string>(
        Array.isArray((nextPuzzles._expedition as Record<string, unknown> | undefined)?.resolvedSnares)
          ? ((nextPuzzles._expedition as Record<string, unknown>).resolvedSnares as unknown[]).filter(
              (x): x is string => typeof x === 'string'
            )
          : []
      );

      // Confirmed shelter arrivals are monotonic; awaitingShelterNpcIds tracks only transient un-sheltered villagers.
      const nextShelter = Array.isArray(patch.shelterArrivedNpcIds)
        ? Array.from(
            new Set([
              ...(cur.rescue.shelterArrivedNpcIds || []),
              ...patch.shelterArrivedNpcIds.map((s) => String(s).slice(0, 48)),
            ])
          )
        : cur.rescue.shelterArrivedNpcIds || [];
      const shelterSet = new Set(nextShelter);

      const nextAwaiting = Array.isArray(patch.awaitingShelterNpcIds)
        ? Array.from(
            new Set(
              patch.awaitingShelterNpcIds
                .map((s) => String(s).slice(0, 48))
                .filter((id) => id.length > 0 && !shelterSet.has(id))
            )
          )
        : (cur.rescue.awaitingShelterNpcIds || []).filter((id) => !shelterSet.has(id));

      // Completed & unlocked areas are monotonic and validated against area objectives.
      const nextCompletedSet = new Set<RescueAreaId>(cur.rescue.completedAreas);
      if (Array.isArray(patch.completedAreas)) {
        for (const area of patch.completedAreas) {
          if (!RESCUE_AREA_ORDER.includes(area)) continue;
          if (!cur.rescue.completedAreas.includes(area)) {
            if (
              area === 'final_escape' &&
              !REQUIRED_RESCUED_NPC_IDS.every((npcId) => shelterSet.has(npcId))
            ) {
              throw createStorageError(
                'All required villagers must reach confirmed shelter before completing Final Escape.',
                400,
                'FINAL_ESCAPE_REQUIREMENTS_UNMET'
              );
            }
            const areaCfg = EXPEDITION_AREAS[area];
            const missingObstacle = areaCfg.requiredObstacles.some((obsId) => !resolvedObstacles.has(obsId));
            const missingSnare = Boolean(areaCfg.requiredSnareId && !resolvedSnares.has(areaCfg.requiredSnareId));
            const missingNpc = Boolean(areaCfg.requiredNpcArrival && !shelterSet.has(areaCfg.requiredNpcArrival));
            if (missingObstacle || missingSnare || missingNpc) {
              throw createStorageError(
                `Area objectives for ${areaCfg.title} must be resolved before marking it complete.`,
                400,
                area === 'final_escape' ? 'FINAL_ESCAPE_REQUIREMENTS_UNMET' : 'AREA_REQUIREMENTS_UNMET'
              );
            }
          }
          nextCompletedSet.add(area);
        }
      }

      const nextUnlockedSet = new Set<RescueAreaId>(cur.rescue.unlockedAreas);
      if (Array.isArray(patch.unlockedAreas)) {
        for (const area of patch.unlockedAreas) {
          if (!RESCUE_AREA_ORDER.includes(area)) continue;
          const idx = RESCUE_AREA_ORDER.indexOf(area);
          const priorAreasUnlocked = RESCUE_AREA_ORDER.slice(0, idx).every((prev) =>
            nextUnlockedSet.has(prev) || patch.unlockedAreas!.includes(prev)
          );
          if (!priorAreasUnlocked) {
            throw createStorageError(
              'Frostpeak areas must be unlocked sequentially.',
              400,
              'AREA_SEQUENCE_INVALID'
            );
          }
          nextUnlockedSet.add(area);
        }
      }

      const nextCurrentArea =
        patch.currentArea &&
        RESCUE_AREA_ORDER.includes(patch.currentArea) &&
        nextUnlockedSet.has(patch.currentArea)
          ? patch.currentArea
          : cur.rescue.currentArea;

      const nextHintCount =
        typeof patch.hintUnlockCount === 'number' && Number.isFinite(patch.hintUnlockCount)
          ? Math.max(cur.rescue.hintUnlockCount, Math.round(patch.hintUnlockCount))
          : cur.rescue.hintUnlockCount;

      const next: PlayerServerRecord = {
        ...cur,
        rescue: {
          ...cur.rescue,
          currentArea: nextCurrentArea,
          unlockedAreas: Array.from(nextUnlockedSet),
          completedAreas: Array.from(nextCompletedSet),
          backpack: sanitizedBackpack,
          droppedItems: sanitizedDrops,
          journal: sanitizedJournal,
          puzzleStates: nextPuzzles,
          awaitingShelterNpcIds: nextAwaiting,
          shelterArrivedNpcIds: nextShelter,
          hintUnlockCount: nextHintCount,
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        next,
        result: {
          player: toPlayerSnapshot(next),
          event,
        },
      };
    });
  }

  async claimRescueReward(
    playerId: string,
    rewardKeyRaw: string,
    idempotencyKeyRaw: string
  ): Promise<RescueRewardClaimResponse> {
    const rewardKey = typeof rewardKeyRaw === 'string' ? rewardKeyRaw.trim() : '';
    const idemKey = sanitizeIdempotencyKey(idempotencyKeyRaw, 'reward');
    const config = getRescueRewardConfig();
    const tier = config.tiers.find((t) => t.key === rewardKey);
    if (!tier) {
      throw createStorageError('Unknown Rescue Mode reward key.', 404, 'UNKNOWN_REWARD_KEY');
    }

    return this.repo.mutatePlayerAtomic<RescueRewardClaimResponse>(playerId, (cur) => {
      if (cur.rescue.claimedRewardKeys.includes(rewardKey) || cur.processedIdempotencyKeys.includes(idemKey)) {
        return {
          next: cur,
          result: {
            ok: false,
            claimed: false,
            message: 'This Rescue Mode reward has already been claimed.',
            rewardKey,
            player: toPlayerSnapshot(cur),
          },
        };
      }

      if (!config.configured || !tier.configured) {
        throw createStorageError(
          'Rescue Mode reward quantities and items have not been finalized by the Founder yet.',
          501,
          'REWARDS_UNCONFIGURED'
        );
      }

      if (cur.authProvider === 'guest') {
        throw createStorageError(
          'Authentication is required before claiming Rescue Mode rewards.',
          401,
          'AUTH_REQUIRED'
        );
      }

      if (cur.rescue.entryPurchaseCount <= 0) {
        throw createStorageError(
          'Rescue Mode entry must be purchased before claiming Rescue rewards.',
          403,
          'RESCUE_ENTRY_REQUIRED'
        );
      }

      if (tier.area && !cur.rescue.completedAreas.includes(tier.area)) {
        throw createStorageError(
          `Complete ${EXPEDITION_AREAS[tier.area].title} before claiming this reward.`,
          403,
          'REWARD_REQUIREMENTS_UNMET'
        );
      }

      if (tier.key === 'full_operation') {
        const allAreasCleared = RESCUE_AREA_ORDER.every((areaId) =>
          cur.rescue.completedAreas.includes(areaId)
        );
        const allSheltered = REQUIRED_RESCUED_NPC_IDS.every((npcId) =>
          cur.rescue.shelterArrivedNpcIds.includes(npcId)
        );
        if (!allAreasCleared || !allSheltered) {
          throw createStorageError(
            'All 5 Frostpeak areas and all required villager shelters must be completed before claiming the operation reward.',
            403,
            'REWARD_REQUIREMENTS_UNMET'
          );
        }
      }

      const xpDelta = tier.xp ?? 0;
      const coinDelta = tier.coins ?? 0;
      let next = applyXpAndCoins(cur, xpDelta, coinDelta, 'rescue_reward', rewardKey);
      next = {
        ...next,
        rescue: {
          ...next.rescue,
          claimedRewardKeys: [...next.rescue.claimedRewardKeys, rewardKey],
        },
      };
      next = recordIdempotency(next, idemKey, { rewardKey, claimed: true });

      return {
        next,
        result: {
          ok: true,
          claimed: true,
          message: `Claimed ${tier.description}`,
          rewardKey,
          player: toPlayerSnapshot(next),
        },
      };
    });
  }

  /* ------------------------------------------------------------------ */
  /* SURVIVAL MODE RUN LIFECYCLE, REWARDS & LEADERBOARD                 */
  /* ------------------------------------------------------------------ */
  async startSurvivalRun(
    playerId: string,
    battlegroundIdRaw: string
  ): Promise<SurvivalRunStartResponse> {
    const battlegroundId = String(battlegroundIdRaw || '').trim() as SurvivalBattlegroundId;
    if (!VALID_SURVIVAL_ARENAS.has(battlegroundId)) {
      throw createStorageError('Unknown Survival battleground.', 400, 'INVALID_BATTLEGROUND');
    }

    return this.repo.mutatePlayerAtomic<SurvivalRunStartResponse>(playerId, (cur) => {
      const nowMs = Date.now();
      const activeSurvivalRun: ActiveSurvivalRunRecord = {
        runId: `srv_${crypto.randomUUID().replace(/-/g, '')}`,
        battlegroundId,
        startedAt: new Date(nowMs).toISOString(),
        startedAtMs: nowMs,
        expiresAtMs: nowMs + SURVIVAL_REWARDS.runExpiryMs,
      };
      const next: PlayerServerRecord = {
        ...cur,
        activeSurvivalRun,
        updatedAt: new Date(nowMs).toISOString(),
      };
      return {
        next,
        result: {
          ok: true,
          runId: activeSurvivalRun.runId,
          battlegroundId: activeSurvivalRun.battlegroundId,
          startedAt: activeSurvivalRun.startedAt,
          expiresAt: new Date(activeSurvivalRun.expiresAtMs).toISOString(),
        },
      };
    });
  }

  async completeSurvivalRun(
    playerId: string,
    payload: {
      idempotencyKey: string;
      runId: string;
      battlegroundId: SurvivalBattlegroundId;
      won: boolean;
      wavesCleared: number;
      totalCalmed: number;
      beastsCalmed: number;
      heartsRemaining: number;
      durationSec: number;
    }
  ): Promise<SurvivalRunCompleteResponse> {
    const idemKey = sanitizeIdempotencyKey(payload.idempotencyKey, 'survival');
    if (!VALID_SURVIVAL_ARENAS.has(payload.battlegroundId)) {
      throw createStorageError('Unknown Survival battleground.', 400, 'INVALID_BATTLEGROUND');
    }

    return this.repo.mutatePlayerAtomic<SurvivalRunCompleteResponse>(playerId, (cur) => {
      if (cur.processedIdempotencyKeys.includes(idemKey)) {
        const cached = (cur.idempotentOutcomes[idemKey] as Partial<SurvivalRunCompleteResponse>) || {};
        return {
          next: cur,
          result: {
            status: cached.status === 'pending_auth' ? 'pending_auth' : 'claimed',
            runId: cached.runId || payload.runId,
            score: Number(cached.score ?? 0),
            coinsGranted: Number(cached.coinsGranted ?? 0),
            xpGranted: Number(cached.xpGranted ?? 0),
            coinsPending: cached.coinsPending,
            xpPending: cached.xpPending,
            idempotentReplay: true,
            player: toPlayerSnapshot(cur),
          },
        };
      }

      const rawRunId = String(payload.runId || '').trim();
      if (!SURVIVAL_RUN_ID_RE.test(rawRunId)) {
        throw createStorageError('Invalid Survival runId.', 400, 'INVALID_SURVIVAL_RUN_ID');
      }

      const completedIds = cur.completedSurvivalRunIds || [];
      if (completedIds.includes(rawRunId)) {
        throw createStorageError('Survival run already completed.', 409, 'SURVIVAL_RUN_ALREADY_COMPLETED');
      }

      const activeRun = cur.activeSurvivalRun;
      if (!activeRun || activeRun.runId !== rawRunId) {
        throw createStorageError(
          'No matching active Survival run found. Start a fresh arena run.',
          400,
          'SURVIVAL_RUN_NOT_FOUND'
        );
      }
      if (activeRun.battlegroundId !== payload.battlegroundId) {
        throw createStorageError('Survival battleground mismatch.', 400, 'SURVIVAL_ARENA_MISMATCH');
      }

      const nowMs = Date.now();
      if (nowMs > activeRun.expiresAtMs) {
        throw createStorageError('Survival run expired.', 400, 'SURVIVAL_RUN_EXPIRED');
      }

      const serverElapsedMs = nowMs - activeRun.startedAtMs;
      if (serverElapsedMs < SURVIVAL_REWARDS.minRunDurationMs) {
        throw createStorageError('Survival run timing failed validation.', 400, 'RUN_TIMING_INVALID');
      }

      const wavesCleared = Math.max(0, Math.min(SURVIVAL_MAX_WAVES, Math.floor(Number(payload.wavesCleared) || 0)));
      const won = Boolean(payload.won) && wavesCleared >= SURVIVAL_MAX_WAVES;
      const maxReasonableCalmed = Math.max(30, wavesCleared * 130 + 60);
      const totalCalmed = Math.max(0, Math.min(maxReasonableCalmed, Math.floor(Number(payload.totalCalmed) || 0)));
      const maxReasonableBeasts = Math.max(0, Math.floor(wavesCleared / 5) * 7 + 7);
      const beastsCalmed = Math.max(0, Math.min(maxReasonableBeasts, Math.floor(Number(payload.beastsCalmed) || 0)));
      const heartsRemaining = Math.max(0, Math.min(3, Math.floor(Number(payload.heartsRemaining) || 0)));
      const durationSec = Math.max(
        1,
        Math.min(21_600, Math.max(Math.round(Number(payload.durationSec) || 1), Math.floor(serverElapsedMs / 1000)))
      );

      // Authoritative server-computed coins, XP & score (never trust client totals)
      const coinsEarned =
        wavesCleared * SURVIVAL_REWARDS.coinsPerWaveCleared +
        beastsCalmed * SURVIVAL_REWARDS.coinsPerBeastCalmed +
        (won ? SURVIVAL_REWARDS.wave100ClearBonusCoins : 0);
      const xpEarned =
        wavesCleared * SURVIVAL_REWARDS.xpPerWaveCleared +
        beastsCalmed * SURVIVAL_REWARDS.xpPerBeastCalmed +
        (won ? SURVIVAL_REWARDS.wave100ClearBonusXp : 0);
      const score =
        wavesCleared * SURVIVAL_REWARDS.scorePerWave +
        totalCalmed * SURVIVAL_REWARDS.scorePerCalmed +
        beastsCalmed * SURVIVAL_REWARDS.scorePerBeast +
        (won ? heartsRemaining * SURVIVAL_REWARDS.scorePerHeartRemaining : 0);

      const summary: VerifiedSurvivalRunSummary = {
        runId: rawRunId,
        battlegroundId: payload.battlegroundId,
        wavesCleared,
        totalCalmed,
        beastsCalmed,
        coins: coinsEarned,
        durationSec,
        score,
        completedAt: new Date(nowMs).toISOString(),
        submittedToLeaderboard: false,
      };

      const isGuest = cur.authProvider === 'guest';
      let next: PlayerServerRecord = isGuest
        ? { ...cur }
        : applyXpAndCoins(cur, xpEarned, coinsEarned, 'survival_complete', payload.battlegroundId);

      next = {
        ...next,
        activeSurvivalRun: null,
        completedSurvivalRunIds: [...completedIds, rawRunId].slice(-MAX_COMPLETED_STORY_RUN_IDS),
        lastVerifiedSurvivalByArena: {
          ...(next.lastVerifiedSurvivalByArena || {}),
          [payload.battlegroundId]: summary,
        },
        updatedAt: new Date(nowMs).toISOString(),
      };

      const outcome: Omit<SurvivalRunCompleteResponse, 'player' | 'idempotentReplay'> = isGuest
        ? {
            status: 'pending_auth',
            runId: rawRunId,
            score,
            coinsGranted: 0,
            xpGranted: 0,
            coinsPending: coinsEarned,
            xpPending: xpEarned,
          }
        : {
            status: 'claimed',
            runId: rawRunId,
            score,
            coinsGranted: coinsEarned,
            xpGranted: xpEarned,
          };

      next = recordIdempotency(next, idemKey, outcome);

      return {
        next,
        result: {
          ...outcome,
          idempotentReplay: false,
          player: toPlayerSnapshot(next),
        },
      };
    });
  }

  async consumeVerifiedSurvivalLeaderboardRun(
    playerId: string,
    params: { battlegroundId: string; runId?: string }
  ): Promise<{
    runId: string;
    playerName: string;
    authType: AuthProviderType;
    levelId: string;
    mode: 'survival';
    coins: number;
    durationSec: number;
    score: number;
  }> {
    if (!VALID_SURVIVAL_ARENAS.has(params.battlegroundId)) {
      throw createStorageError('Invalid Survival battleground.', 400, 'INVALID_BATTLEGROUND');
    }

    return this.repo.mutatePlayerAtomic(playerId, (cur) => {
      const verified = cur.lastVerifiedSurvivalByArena?.[params.battlegroundId];
      if (!verified) {
        throw createStorageError(
          'Complete a verified Survival run before posting to the leaderboard.',
          403,
          'LEADERBOARD_UNVERIFIED_RUN'
        );
      }

      const requestedRunId = typeof params.runId === 'string' ? params.runId.trim() : '';
      if (requestedRunId && verified.runId !== requestedRunId) {
        throw createStorageError(
          'Leaderboard runId does not match your latest verified Survival run.',
          403,
          'LEADERBOARD_RUN_MISMATCH'
        );
      }

      if (verified.submittedToLeaderboard) {
        throw createStorageError(
          'This Survival run score has already been submitted.',
          409,
          'LEADERBOARD_DUPLICATE_RUN'
        );
      }

      const next: PlayerServerRecord = {
        ...cur,
        lastVerifiedSurvivalByArena: {
          ...(cur.lastVerifiedSurvivalByArena || {}),
          [params.battlegroundId]: {
            ...verified,
            submittedToLeaderboard: true,
          },
        },
        updatedAt: new Date().toISOString(),
      };

      return {
        next,
        result: {
          runId: verified.runId,
          playerName: cur.name,
          authType: cur.authProvider,
          levelId: verified.battlegroundId,
          mode: 'survival' as const,
          coins: verified.coins,
          durationSec: verified.durationSec,
          score: verified.score,
        },
      };
    });
  }
}
