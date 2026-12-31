export type ScreenId = 'loading' | 'login' | 'lobby' | 'modeSelect' | 'worldMap' | 'gameplay' | 'admin' | 'christmasEvent';

export type GameMode = 'story' | 'rescue';

export type AuthProviderType = 'guest' | 'google' | 'apple' | 'wallet';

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
  musicVolume: number;
  sfxVolume: number;
  reducedMotion: boolean;
  showTouchControls: 'auto' | 'always' | 'keyboard_only';
}

export type AccountStatus = 'active' | 'suspended';

export type CloudSyncStatus = 'local' | 'syncing' | 'synced' | 'offline' | 'error' | 'suspended';

export interface PlayerStats {
  gamesPlayed: number;
  wins: number;
  losses: number;
  bestScore: number;
  totalCoinsEarned: number;
  totalSuiShardsEarned: number;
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
  settings: PlayerSettings;
  // Optional cloud account & tracking fields (populated for Google accounts / migrated saves)
  uid?: string | null;
  playerId?: string | null;
  guestId?: string | null;
  email?: string | null;
  photoUrl?: string | null;
  accountStatus?: AccountStatus;
  totalPlaytimeSec?: number;
  achievements?: string[];
  stats?: PlayerStats;
  syncVersion?: number;
  lastSyncedAt?: string | null;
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

export interface LeaderboardEntry {
  id: string;
  playerName: string;
  mode: GameMode;
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: AuthProviderType;
  verification: 'Offchain Submitted' | 'Offchain Verified';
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
  hintDurationMs?: number;
  hintSeq?: number;
  speechBubble: { speaker: string; text: string } | null;
  speechDurationMs?: number;
  speechSeq?: number;
  bossHud?: {
    name: string;
    hp: number;
    maxHp: number;
    phaseLabel?: string;
  } | null;
  elapsedSec: number;
  paused: boolean;
  runEnded?: boolean;
}
