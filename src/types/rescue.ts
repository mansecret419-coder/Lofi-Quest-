import type { AuthProviderType, InventoryItem } from './game.ts';

/**
 * Five continuous areas forming the Frostpeak Rescue Mode expedition.
 */
export type RescueAreaId =
  | 'blocked_mountain_pass'
  | 'first_discovery'
  | 'lost_villagers'
  | 'echoing_caves'
  | 'final_escape';

export const RESCUE_AREA_ORDER: readonly RescueAreaId[] = [
  'blocked_mountain_pass',
  'first_discovery',
  'lost_villagers',
  'echoing_caves',
  'final_escape',
] as const;

export const RESCUE_MAX_BACKPACK_SLOTS = 5;
export const RESCUE_ENTRY_COST_COINS = 200;
export const RESCUE_ATTEMPTS_PER_ENTRY = 3;
export const RESCUE_MAX_HEARTS = 3;
export const RESCUE_EVENT_DURATION_HOURS = 120; // 5 days

export type RescueNpcId =
  | 'village_elder'
  | 'village_miner'
  | 'the_family'
  | 'mountain_explorer'
  | 'rescue_leader';

export type RescueNpcAssetMap = Record<RescueNpcId, boolean>;

export type RescueItemCategory = 'tool' | 'material' | 'medicine' | 'key_item' | 'supply';

export interface RescueBackpackSlot {
  itemId: string;
  name: string;
  quantity: number;
  category: RescueItemCategory;
}

export interface RescueDroppedItem {
  dropId: string;
  itemId: string;
  name: string;
  quantity: number;
  category: RescueItemCategory;
  area: RescueAreaId;
  x: number;
  y: number;
  droppedAt: string;
}

export interface RescueJournalEntry {
  id: string;
  kind: 'clue' | 'recipe';
  title: string;
  body: string;
  discoveredInArea: RescueAreaId;
  discoveredAt: string;
}

export interface RescueEventStatus {
  eventId: string;
  title: string;
  startTimestamp: number;
  endTimestamp: number;
  serverNow: number;
  remainingMs: number;
  active: boolean;
  durationHours: number;
}

export interface RescueActiveRun {
  runId: string;
  area: RescueAreaId;
  hearts: number;
  maxHearts: number;
  startedAt: string;
  lastHeartLostAt: string | null;
}

export interface RescueExpeditionState {
  activeEventId: string;
  rescueAttempts: number;
  entryPurchaseCount: number;
  unlockedAreas: RescueAreaId[];
  completedAreas: RescueAreaId[];
  currentArea: RescueAreaId;
  backpack: RescueBackpackSlot[];
  droppedItems: RescueDroppedItem[];
  journal: RescueJournalEntry[];
  puzzleStates: Record<string, Record<string, unknown>>;
  /** Villagers freed during an active run who have not yet safely arrived at shelter (cleared on failure). */
  awaitingShelterNpcIds: string[];
  /** Villagers whose arrival at the safe shelter is confirmed (preserved across mission failures). */
  shelterArrivedNpcIds: string[];
  hintUnlockCount: number;
  activeRun: RescueActiveRun | null;
  claimedRewardKeys: string[];
}

export interface RescueRewardTierConfig {
  key: string;
  scope: 'mission_part' | 'operation_complete';
  area?: RescueAreaId;
  configured: boolean;
  description: string;
  coins?: number;
  xp?: number;
  offchainPoints?: number;
  itemIds?: string[];
}

export interface RescueRewardConfig {
  configured: boolean;
  offChainOnly: true;
  note: string;
  tiers: RescueRewardTierConfig[];
}

export interface ActiveStoryRun {
  runId: string;
  levelId: string;
  mode: 'story' | 'rescue';
  startedAt: string;
  startedAtMs: number;
  expiresAtMs: number;
}

export interface VerifiedStoryRunSummary {
  runId: string;
  levelId: string;
  mode: 'story' | 'rescue';
  coins: number;
  durationSec: number;
  objectiveCount: number;
  score: number;
  completedAt: string;
  submittedToLeaderboard?: boolean;
}

export interface StoryRunStartResponse {
  ok: boolean;
  runId: string;
  levelId: string;
  mode: 'story' | 'rescue';
  startedAt: string;
  expiresAt: string;
}

export interface PendingStoryReward {
  rewardId: string;
  idempotencyKey: string;
  levelId: string;
  levelCode: string;
  levelTitle: string;
  mode: 'story' | 'rescue';
  won: boolean;
  coinsPending: number;
  xpPending: number;
  suiShardsPending: number;
  durationSec: number;
  completedAt: string;
}

export interface ClaimedStoryReward {
  rewardId: string;
  idempotencyKey: string;
  levelId: string;
  mode: 'story' | 'rescue';
  won: boolean;
  coinsGranted: number;
  xpGranted: number;
  suiShardsGranted: number;
  claimedAt: string;
  claimedByPlayerId: string;
}

export interface PlayerServerSnapshot {
  playerId: string;
  name: string;
  authProvider: AuthProviderType;
  walletAddress: string | null;
  zkLoginAddress: string | null;
  level: number;
  xp: number;
  xpToNext: number;
  coins: number;
  suiShardsCollected: number;
  unlockedCosmeticIds: string[];
  equippedCosmeticId: string;
  completedLevelIds: string[];
  unlockedLevelIds: string[];
  inventory: InventoryItem[];
  claimedDailyDay: number;
  lastDailyClaimDate: string | null;
  pendingStoryRewards?: PendingStoryReward[];
  claimedStoryRewards?: ClaimedStoryReward[];
  rescue: RescueExpeditionState;
}

export interface RescueStorageMetadata {
  engine: 'file-dev-only';
  durableOnEphemeralHost: false;
  warning: string;
}

export interface ServerSessionPayload {
  authenticated: boolean;
  player: PlayerServerSnapshot | null;
  sessionToken?: string;
  event: RescueEventStatus;
  rewardConfig: RescueRewardConfig;
  storage: RescueStorageMetadata;
}

export interface WalletAccountSummary {
  level: number;
  coins: number;
  completedStages: number;
  rescueAttempts: number;
  pendingCoins?: number;
  pendingXp?: number;
  pendingQuests?: number;
}

export interface StoryCompleteResponse {
  status: 'claimed' | 'pending_auth';
  player: PlayerServerSnapshot;
  coinsGranted: number;
  xpGranted: number;
  idempotentReplay: boolean;
  storyRunId?: string;
  pendingReward?: PendingStoryReward;
  pendingRewards?: PendingStoryReward[];
  totalPendingCoins?: number;
  totalPendingXp?: number;
}

export interface ClaimPendingRewardsResponse {
  ok: boolean;
  idempotentReplay: boolean;
  claimedCount: number;
  coinsGranted: number;
  xpGranted: number;
  suiShardsGranted: number;
  claimedRewards: ClaimedStoryReward[];
  remainingPendingRewards: PendingStoryReward[];
  player: PlayerServerSnapshot;
}

export interface WalletVerifyResponse {
  authenticated: boolean;
  upgradedGuest?: boolean;
  switchedToExistingWallet?: boolean;
  requiresSwitchConfirmation?: boolean;
  switchToken?: string;
  walletAddress?: string;
  guestSummary?: WalletAccountSummary;
  existingWalletSummary?: WalletAccountSummary;
  message?: string;
  player: PlayerServerSnapshot | null;
  sessionToken?: string;
  event: RescueEventStatus;
  rewardConfig: RescueRewardConfig;
  storage: RescueStorageMetadata;
}

export interface RescueEnterResponse {
  ok: boolean;
  idempotentReplay: boolean;
  message: string;
  player: PlayerServerSnapshot;
  event: RescueEventStatus;
}

export interface RescueRunStartResponse {
  ok: boolean;
  resumed: boolean;
  activeRun: RescueActiveRun;
  player: PlayerServerSnapshot;
  event: RescueEventStatus;
}

export interface RescueHeartUpdateResponse {
  ok: boolean;
  activeRun: RescueActiveRun;
  player: PlayerServerSnapshot;
}

export interface RescueFailureResponse {
  ok: boolean;
  idempotentReplay: boolean;
  attemptDeducted: boolean;
  remainingAttempts: number;
  restartsArea: RescueAreaId;
  message: string;
  player: PlayerServerSnapshot;
  event: RescueEventStatus;
}

export interface RescueRewardClaimResponse {
  ok: boolean;
  claimed: boolean;
  message: string;
  rewardKey: string;
  player: PlayerServerSnapshot;
}
