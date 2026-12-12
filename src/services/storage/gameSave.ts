import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { ALL_LEVELS, STORY_PRIMARY_LEVEL } from '../../data/levels';
import {
  AudioCategoryKey,
  AudioCategoryMap,
  AuthProviderType,
  InventoryItem,
  PlayerProfile,
  PlayerSettings,
  RunResult,
} from '../../types/game';
import { LevelConfig } from '../../types/levels';
import { PlayerServerSnapshot } from '../../types/rescue';

const STORAGE_KEY = 'lofi_quest_save_v1';

export const ORDERED_LEVEL_IDS: string[] = ALL_LEVELS.map((lvl) => lvl.id);

export const DEFAULT_AUDIO_CATEGORIES: AudioCategoryMap = {
  footsteps: { enabled: true, volume: 0.8 },
  jump: { enabled: true, volume: 0.85 },
  combat: { enabled: true, volume: 0.9 },
  enemy: { enabled: true, volume: 0.8 },
  damage: { enabled: true, volume: 0.9 },
  collect: { enabled: true, volume: 0.85 },
  environment: { enabled: true, volume: 0.75 },
  ui: { enabled: true, volume: 0.75 },
};

export const DEFAULT_SETTINGS: PlayerSettings = {
  soundEnabled: true,
  masterVolume: 0.85,
  musicEnabled: true,
  musicVolume: 0.55,
  sfxVolume: 0.8,
  audioCategories: {
    footsteps: { ...DEFAULT_AUDIO_CATEGORIES.footsteps },
    jump: { ...DEFAULT_AUDIO_CATEGORIES.jump },
    combat: { ...DEFAULT_AUDIO_CATEGORIES.combat },
    enemy: { ...DEFAULT_AUDIO_CATEGORIES.enemy },
    damage: { ...DEFAULT_AUDIO_CATEGORIES.damage },
    collect: { ...DEFAULT_AUDIO_CATEGORIES.collect },
    environment: { ...DEFAULT_AUDIO_CATEGORIES.environment },
    ui: { ...DEFAULT_AUDIO_CATEGORIES.ui },
  },
  reducedMotion: false,
  showTouchControls: 'auto',
};

function clampUnit(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.max(0, Math.min(1, value))
    : fallback;
}

export function mergeSettingsWithDefaults(raw?: Partial<PlayerSettings> | null): PlayerSettings {
  const input = raw || {};
  const rawCats = (input.audioCategories || {}) as Partial<AudioCategoryMap>;
  const audioCategories = {} as AudioCategoryMap;
  (Object.keys(DEFAULT_AUDIO_CATEGORIES) as AudioCategoryKey[]).forEach((key) => {
    const def = DEFAULT_AUDIO_CATEGORIES[key];
    const cur = rawCats[key];
    audioCategories[key] = {
      enabled: typeof cur?.enabled === 'boolean' ? cur.enabled : def.enabled,
      volume: clampUnit(cur?.volume, def.volume),
    };
  });

  return {
    soundEnabled: typeof input.soundEnabled === 'boolean' ? input.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    masterVolume: clampUnit(input.masterVolume, DEFAULT_SETTINGS.masterVolume),
    musicEnabled: typeof input.musicEnabled === 'boolean' ? input.musicEnabled : DEFAULT_SETTINGS.musicEnabled,
    musicVolume: clampUnit(input.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampUnit(input.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    audioCategories,
    reducedMotion: typeof input.reducedMotion === 'boolean' ? input.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    showTouchControls:
      input.showTouchControls === 'always' ||
      input.showTouchControls === 'keyboard_only' ||
      input.showTouchControls === 'auto'
        ? input.showTouchControls
        : DEFAULT_SETTINGS.showTouchControls,
  };
}

/**
 * Sequential progression rule across all 3 islands (1-1..1-5 -> 2-1..2-5 -> 3-1..3-5).
 * Completing all 5 levels on Frostpeak Island unlocks Frozen Tundra (2-1).
 * Completing all 5 levels on Frozen Tundra unlocks Frostfall (3-1).
 */
export function computeUnlockedLevelIds(completedLevelIds: string[]): string[] {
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

export function isLevelUnlocked(profile: PlayerProfile, levelId: string): boolean {
  return computeUnlockedLevelIds(profile.completedLevelIds).includes(levelId);
}

export function getNextPlayableLevel(profile: PlayerProfile): LevelConfig {
  const unlockedIds = computeUnlockedLevelIds(profile.completedLevelIds);
  const completed = new Set(profile.completedLevelIds);

  // Return the furthest unlocked level that has not yet been completed (Lofi's frontier stage)
  for (let i = unlockedIds.length - 1; i >= 0; i--) {
    const id = unlockedIds[i];
    if (!completed.has(id)) {
      return ALL_LEVELS.find((l) => l.id === id) || STORY_PRIMARY_LEVEL;
    }
  }

  // All 15 stages completed: highlight final summit stage (3-5)
  const lastId = unlockedIds[unlockedIds.length - 1] || ORDERED_LEVEL_IDS[0];
  return ALL_LEVELS.find((l) => l.id === lastId) || STORY_PRIMARY_LEVEL;
}

export function getNextLevelAfter(levelId: string): LevelConfig | null {
  const idx = ORDERED_LEVEL_IDS.indexOf(levelId);
  if (idx < 0 || idx >= ALL_LEVELS.length - 1) return null;
  return ALL_LEVELS[idx + 1];
}

export function createDefaultProfile(): PlayerProfile {
  return {
    name: 'LofiExplorer',
    level: 1,
    xp: 0,
    xpToNext: 100,
    coins: 0,
    suiShardsCollected: 0,
    authProvider: 'guest',
    walletAddress: null,
    zkLoginAddress: null,
    equippedCosmeticId: 'classic-explorer',
    unlockedCosmeticIds: ['classic-explorer'],
    unlockedLevelIds: ['frostpeak-1'],
    completedLevelIds: [],
    inventory: [
      {
        id: 'starter-backpack',
        name: 'Expedition Backpack',
        category: 'supply',
        quantity: 1,
        description: 'Essential frost-insulated pack carried by Lofi across the islands.',
        source: 'local',
      },
    ],
    claimedDailyDay: 0,
    lastDailyClaimDate: null,
    pendingStoryRewards: [],
    settings: { ...DEFAULT_SETTINGS },
  };
}

export function loadProfile(): PlayerProfile {
  if (typeof window === 'undefined') return createDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createDefaultProfile();
    // Preserve local audio/control settings and display name only;
    // authoritative coins, levels, and progression are hydrated from the server ledger.
    return {
      ...defaults,
      name: typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim().slice(0, 20) : defaults.name,
      settings: mergeSettingsWithDefaults(parsed.settings),
    };
  } catch {
    return createDefaultProfile();
  }
}

export function mergeServerSnapshotIntoProfile(
  current: PlayerProfile,
  server: PlayerServerSnapshot
): PlayerProfile {
  const merged: PlayerProfile = {
    ...current,
    name: server.name,
    level: server.level,
    xp: server.xp,
    xpToNext: server.xpToNext,
    coins: server.coins,
    suiShardsCollected: server.suiShardsCollected,
    authProvider: server.authProvider,
    walletAddress: server.walletAddress,
    zkLoginAddress: server.zkLoginAddress,
    equippedCosmeticId: server.equippedCosmeticId,
    unlockedCosmeticIds: [...server.unlockedCosmeticIds],
    unlockedLevelIds: [...server.unlockedLevelIds],
    completedLevelIds: [...server.completedLevelIds],
    inventory: server.inventory.map((i) => ({ ...i })),
    claimedDailyDay: server.claimedDailyDay,
    lastDailyClaimDate: server.lastDailyClaimDate,
    pendingStoryRewards: (server.pendingStoryRewards || []).map((p) => ({ ...p })),
  };
  saveProfile(merged);
  return merged;
}

export function saveProfile(profile: PlayerProfile): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota issues cleanly
  }
}

export function addXpAndCoins(profile: PlayerProfile, xpGain: number, coinGain: number): PlayerProfile {
  let xp = profile.xp + Math.max(0, Math.round(xpGain));
  let level = profile.level;
  let xpToNext = profile.xpToNext;

  while (xp >= xpToNext) {
    xp -= xpToNext;
    level += 1;
    xpToNext = Math.round(xpToNext * 1.35);
  }

  return {
    ...profile,
    level,
    xp,
    xpToNext,
    coins: profile.coins + Math.max(0, Math.round(coinGain)),
  };
}

export function applyRunResult(profile: PlayerProfile, result: RunResult): PlayerProfile {
  let updated = addXpAndCoins(profile, result.xpEarned, result.coinsEarned);
  updated = {
    ...updated,
    suiShardsCollected: updated.suiShardsCollected + Math.max(0, result.suiShardsEarned),
  };

  if (result.won) {
    const completedSet = new Set([...updated.completedLevelIds, result.levelId]);
    updated.completedLevelIds = Array.from(completedSet);
    updated.unlockedLevelIds = computeUnlockedLevelIds(updated.completedLevelIds);

    const rewardItemId = result.mode === 'story' ? 'ancient-frost-crystal' : 'village-warden-seal';
    const rewardItemName = result.mode === 'story' ? 'Ancient Frost Crystal' : 'Village Warden Seal';
    const rewardDesc =
      result.mode === 'story'
        ? 'Recovered from an ancient island crystal shrine.'
        : 'Awarded by grateful island villagers after rescue.';

    const existing = updated.inventory.find((item) => item.id === rewardItemId);
    let nextInventory: InventoryItem[];
    if (existing) {
      nextInventory = updated.inventory.map((item) =>
        item.id === rewardItemId ? { ...item, quantity: item.quantity + 1 } : item
      );
    } else {
      nextInventory = [
        ...updated.inventory,
        {
          id: rewardItemId,
          name: rewardItemName,
          category: 'relic',
          quantity: 1,
          description: rewardDesc,
          source: 'local',
        },
      ];
    }
    updated.inventory = nextInventory;
  }

  saveProfile(updated);
  return updated;
}

export function unlockLocalCosmetic(profile: PlayerProfile, cosmeticId: string): {
  profile: PlayerProfile;
  success: boolean;
  message: string;
} {
  const skin = COSMETIC_CATALOG.find((c) => c.id === cosmeticId);
  if (!skin) {
    return { profile, success: false, message: 'Cosmetic item not found.' };
  }
  if (skin.source === 'onchain') {
    return {
      profile,
      success: false,
      message: 'This collectible requires live Sui Kiosk purchase configuration.',
    };
  }
  if (profile.unlockedCosmeticIds.includes(cosmeticId)) {
    const equipped = { ...profile, equippedCosmeticId: cosmeticId };
    saveProfile(equipped);
    return { profile: equipped, success: true, message: `${skin.name} equipped.` };
  }
  const cost = skin.priceCoins ?? 0;
  if (profile.coins < cost) {
    return {
      profile,
      success: false,
      message: `Need ${cost - profile.coins} more Coins to unlock ${skin.name}.`,
    };
  }
  const next: PlayerProfile = {
    ...profile,
    coins: profile.coins - cost,
    unlockedCosmeticIds: [...profile.unlockedCosmeticIds, cosmeticId],
    equippedCosmeticId: cosmeticId,
  };
  saveProfile(next);
  return { profile: next, success: true, message: `Unlocked and equipped ${skin.name}!` };
}

export function claimDailyReward(profile: PlayerProfile): {
  profile: PlayerProfile;
  claimed: boolean;
  rewardCoins: number;
  message: string;
} {
  const today = new Date().toISOString().slice(0, 10);
  if (profile.lastDailyClaimDate === today) {
    return {
      profile,
      claimed: false,
      rewardCoins: 0,
      message: 'Daily Explorer Cache already claimed today. Come back tomorrow!',
    };
  }
  const nextDay = (profile.claimedDailyDay % 7) + 1;
  const rewardCoins = 50 + nextDay * 25;
  const rewardXp = 25 + nextDay * 10;
  const updated = addXpAndCoins(
    {
      ...profile,
      claimedDailyDay: nextDay,
      lastDailyClaimDate: today,
    },
    rewardXp,
    rewardCoins
  );
  saveProfile(updated);
  return {
    profile: updated,
    claimed: true,
    rewardCoins,
    message: `Day ${nextDay} Explorer Cache claimed: +${rewardCoins} Coins & +${rewardXp} XP!`,
  };
}

/**
 * Non-destructive upgrade: preserves all local coins, XP, inventory, and completed levels
 * when linking a Guest session to a real Sui Wallet or zkLogin identity.
 */
export function upgradeGuestAccount(
  profile: PlayerProfile,
  provider: AuthProviderType,
  address: string | null
): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    authProvider: provider,
    walletAddress: provider === 'wallet' ? address : profile.walletAddress,
    zkLoginAddress: provider === 'google' || provider === 'apple' ? address : profile.zkLoginAddress,
  };
  saveProfile(next);
  return next;
}
