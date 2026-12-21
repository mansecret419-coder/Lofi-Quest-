import type { PendingStoryReward } from './rescue';

export type ScreenId =
  | 'loading'
  | 'login'
  | 'lobby'
  | 'modeSelect'
  | 'frostpeakRescueEntry'
  | 'frostpeakFieldKit'
  | 'frostpeakExpedition'
  | 'worldMap'
  | 'gameplay'
  | 'communityHub'
  | 'memeStudio'
  | 'ctTranslator'
  | 'settings'
  | 'survivalSelect'
  | 'survivalGameplay';

export type GameMode = 'story' | 'rescue';

export type AuthProviderType = 'guest' | 'google' | 'apple' | 'wallet';

export type AudioCategoryKey =
  | 'footsteps'
  | 'jump'
  | 'combat'
  | 'enemy'
  | 'damage'
  | 'collect'
  | 'environment'
  | 'ui';

export interface AudioCategorySetting {
  enabled: boolean;
  volume: number;
}

export type AudioCategoryMap = Record<AudioCategoryKey, AudioCategorySetting>;

export interface PlayerCosmetic {
  id: string;
  name: string;
  description: string;
  scarfColor: string;
  scarfAccent: string;
  backpackColor: string;
  unlocked: boolean;
  source: 'local' | 'onchain';
  priceCoins?: number;
  priceSui?: string;
}

export interface InventoryItem {
  id: string;
  name: string;
  category: 'relic' | 'cosmetic' | 'supply' | 'badge';
  quantity: number;
  description: string;
  source: 'local' | 'server' | 'onchain';
  objectId?: string;
}

export interface PlayerSettings {
  soundEnabled: boolean;
  masterVolume: number;
  musicEnabled: boolean;
  musicVolume: number;
  sfxVolume: number;
  audioCategories: AudioCategoryMap;
  reducedMotion: boolean;
  showTouchControls: 'auto' | 'always' | 'keyboard_only';
}

export interface PlayerProfile {
  name: string;
  level: number;
  xp: number;
  xpToNext: number;
  coins: number;
  suiShardsCollected: number;
  authProvider: AuthProviderType;
  walletAddress: string | null;
  zkLoginAddress: string | null;
  equippedCosmeticId: string;
  unlockedCosmeticIds: string[];
  unlockedLevelIds: string[];
  completedLevelIds: string[];
  inventory: InventoryItem[];
  claimedDailyDay: number;
  lastDailyClaimDate: string | null;
  pendingStoryRewards?: PendingStoryReward[];
  settings: PlayerSettings;
}

export interface RunResult {
  levelId: string;
  mode: GameMode;
  levelName: string;
  won: boolean;
  reason?: string;
  coinsEarned: number;
  suiShardsEarned: number;
  xpEarned: number;
  objectiveCount: number;
  objectiveTotal: number;
  durationSec: number;
  heartsRemaining: number;
}

export interface RunSyncStatus {
  state: 'idle' | 'syncing' | 'pending_claim' | 'claim_retry' | 'synced' | 'error';
  storyRunId?: string;
  coinsGranted?: number;
  xpGranted?: number;
  coinsPending?: number;
  xpPending?: number;
  totalPendingCoins?: number;
  totalPendingXp?: number;
  pendingCount?: number;
  claimedCount?: number;
  message?: string;
}

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  mode: GameMode | 'survival';
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: AuthProviderType;
  verification: 'Offchain Verified';
  createdAt: string;
}

export interface HudSnapshot {
  hearts: number;
  maxHearts: number;
  coins: number;
  suiShards: number;
  objectiveCount: number;
  objectiveTotal: number;
  objectiveLabel: string;
  hintText: string | null;
  speechBubble: { speaker: string; text: string } | null;
  elapsedSec: number;
  paused: boolean;
}
