import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { getNextStoryLevel, isStoryLevelUnlocked, STORY_LEVELS } from '../../data/levels';
import {
  AuthProviderType,
  InventoryItem,
  PlayerProfile,
  PlayerSettings,
  PlayerStats,
  RunResult,
} from '../../types/game';

const STORAGE_KEY = 'lofi_quest_save_v1';
const GUEST_ID_KEY = 'lofi_quest_guest_id_v1';
const DEVICE_ID_KEY = 'lofi_quest_device_id_v1';
const RANDOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export const DEFAULT_SETTINGS: PlayerSettings = {
  soundEnabled: true,
  musicVolume: 0.65,
  sfxVolume: 0.75,
  reducedMotion: false,
  showTouchControls: 'auto',
};

export const DEFAULT_STATS: PlayerStats = {
  gamesPlayed: 0,
  wins: 0,
  losses: 0,
  bestScore: 0,
  totalCoinsEarned: 0,
  totalSuiShardsEarned: 0,
};

function generateRandomCode(length: number): string {
  const bytes = new Uint8Array(length);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  let out = '';
  for (let i = 0; i < length; i++) {
    out += RANDOM_ALPHABET[bytes[i] % RANDOM_ALPHABET.length];
  }
  return out;
}

export function generatePermanentPlayerId(): string {
  return `LQ-${generateRandomCode(8)}`;
}

export function isValidPlayerIdFormat(value: string | null | undefined): boolean {
  return typeof value === 'string' && /^LQ-[A-Z0-9]{8}$/.test(value);
}

export function sanitizePlayerUsername(raw: string | null | undefined, fallback = 'LofiExplorer'): string {
  const cleaned = String(raw || '')
    .replace(/[^a-zA-Z0-9 _-]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24);
  return cleaned.length >= 1 ? cleaned : fallback;
}

export function getOrCreateGuestId(): string {
  if (typeof window === 'undefined') return `GUEST-${generateRandomCode(8)}`;
  try {
    const existing = window.localStorage.getItem(GUEST_ID_KEY);
    if (existing && /^GUEST-[A-Z0-9]{8}$/.test(existing)) return existing;
    const created = `GUEST-${generateRandomCode(8)}`;
    window.localStorage.setItem(GUEST_ID_KEY, created);
    return created;
  } catch {
    return `GUEST-${generateRandomCode(8)}`;
  }
}

export function getOrCreateDeviceId(): string {
  if (typeof window === 'undefined') return 'server';
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{6,64}$/.test(existing)) return existing;
    const created = `dev_${generateRandomCode(12)}`;
    window.localStorage.setItem(DEVICE_ID_KEY, created);
    return created;
  } catch {
    return `dev_${generateRandomCode(12)}`;
  }
}

export function computeRunScore(result: RunResult): number {
  const winBonus = result.won ? 400 : 0;
  const objScore = Math.max(0, result.objectiveCount) * 80;
  const coinScore = Math.max(0, result.coinsEarned) * 2;
  const heartScore = Math.max(0, result.heartsRemaining) * 75;
  const timeBonus = result.won ? Math.max(0, 300 - Math.round(result.durationSec)) : 0;
  return Math.max(0, Math.min(10_000_000, winBonus + objScore + coinScore + heartScore + timeBonus));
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
    unlockedLevelIds: ['frostpeak-1', 'moonruins-1'],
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
    settings: { ...DEFAULT_SETTINGS },
    uid: null,
    playerId: null,
    guestId: getOrCreateGuestId(),
    email: null,
    photoUrl: null,
    accountStatus: 'active',
    totalPlaytimeSec: 0,
    achievements: [],
    stats: { ...DEFAULT_STATS },
    syncVersion: 0,
    lastSyncedAt: null,
  };
}

export function loadProfile(): PlayerProfile {
  if (typeof window === 'undefined') return createDefaultProfile();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const defaults = createDefaultProfile();
    const completedLevelIds = Array.isArray(parsed.completedLevelIds) ? parsed.completedLevelIds : [];
    const unlockedStoryIds = STORY_LEVELS
      .filter((lvl) => isStoryLevelUnlocked(lvl.id, completedLevelIds))
      .map((lvl) => lvl.id);
    return {
      ...defaults,
      ...parsed,
      settings: {
        ...DEFAULT_SETTINGS,
        ...(parsed.settings || {}),
      },
      stats: {
        ...DEFAULT_STATS,
        ...(parsed.stats || {}),
      },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements.map(String) : [],
      guestId:
        typeof parsed.guestId === 'string' && /^GUEST-[A-Z0-9]{8}$/.test(parsed.guestId)
          ? parsed.guestId
          : getOrCreateGuestId(),
      totalPlaytimeSec: Number.isFinite(Number(parsed.totalPlaytimeSec))
        ? Math.max(0, Math.round(Number(parsed.totalPlaytimeSec)))
        : 0,
      unlockedCosmeticIds:
        Array.isArray(parsed.unlockedCosmeticIds) && parsed.unlockedCosmeticIds.length > 0
          ? parsed.unlockedCosmeticIds
          : defaults.unlockedCosmeticIds,
      unlockedLevelIds: Array.from(new Set([...unlockedStoryIds, 'moonruins-1'])),
      completedLevelIds,
      inventory: Array.isArray(parsed.inventory) && parsed.inventory.length > 0 ? parsed.inventory : defaults.inventory,
    };
  } catch {
    return createDefaultProfile();
  }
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

export function getStoryRewardRelic(levelId: string): { id: string; name: string; description: string } | null {
  switch (levelId) {
    case 'frostpeak-3':
      return {
        id: 'yeti-journal-1',
        name: 'Yeti Settlement Journal',
        description: 'Warned that the Guardian has awakened.',
      };
    case 'frostpeak-4':
      return {
        id: 'heart-fragment-1',
        name: 'Heart of Winter Fragment I',
        description: 'First glowing crystal fragment recovered from Frostpeak Mountain Passage.',
      };
    case 'frostpeak-5':
      return {
        id: 'ancient-tundra-map',
        name: 'Ancient Sea Map',
        description: 'Shows the passage across the frozen sea towards Frozen Tundra.',
      };
    case 'tundra-2':
      return {
        id: 'expedition-nav-device',
        name: 'Navigation Device',
        description: 'Recovered from the lost expedition shipwreck.',
      };
    case 'tundra-3':
      return {
        id: 'heart-fragment-2',
        name: 'Heart of Winter Fragment II',
        description: 'Second fragment retrieved from the underground Ice Caverns.',
      };
    case 'frostfall-3':
      return {
        id: 'heart-fragment-3',
        name: 'Heart of Winter Fragment III',
        description: 'Final fragment discovered inside a giant purple crystal on Frostfall.',
      };
    case 'frostfall-5':
      return {
        id: 'restored-heart-of-winter',
        name: 'Restored Heart of Winter',
        description: 'Restored across the three islands after defeating the Guardian.',
      };
    default:
      return null;
  }
}

export function applyRunResult(profile: PlayerProfile, result: RunResult): PlayerProfile {
  let updated = addXpAndCoins(profile, result.xpEarned, result.coinsEarned);
  const runScore = computeRunScore(result);
  const prevStats = { ...DEFAULT_STATS, ...(updated.stats || {}) };
  const nextAchievements = new Set(updated.achievements || []);
  if (result.won && prevStats.wins === 0) nextAchievements.add('first_victory');
  if (result.won && result.mode === 'story' && result.levelId === 'frostpeak-5') {
    nextAchievements.add('frostpeak_cleared');
  }
  if (result.won && result.mode === 'story' && result.levelId === 'frostfall-5') {
    nextAchievements.add('guardian_defeated');
  }
  if (result.won && result.heartsRemaining >= 3) {
    nextAchievements.add('flawless_run');
  }

  updated = {
    ...updated,
    suiShardsCollected: updated.suiShardsCollected + Math.max(0, result.suiShardsEarned),
    totalPlaytimeSec: Math.max(0, (updated.totalPlaytimeSec || 0) + Math.max(0, Math.round(result.durationSec))),
    achievements: Array.from(nextAchievements),
    stats: {
      gamesPlayed: prevStats.gamesPlayed + 1,
      wins: prevStats.wins + (result.won ? 1 : 0),
      losses: prevStats.losses + (result.won ? 0 : 1),
      bestScore: Math.max(prevStats.bestScore, runScore),
      totalCoinsEarned: prevStats.totalCoinsEarned + Math.max(0, Math.round(result.coinsEarned)),
      totalSuiShardsEarned: prevStats.totalSuiShardsEarned + Math.max(0, Math.round(result.suiShardsEarned)),
    },
  };

  if (result.won) {
    const completedSet = new Set([...updated.completedLevelIds, result.levelId]);
    updated.completedLevelIds = Array.from(completedSet);

    if (result.mode === 'story') {
      const nextLvl = getNextStoryLevel(result.levelId);
      if (nextLvl) {
        updated.unlockedLevelIds = Array.from(new Set([...updated.unlockedLevelIds, nextLvl.id]));
      }
    }

    const storyRelic = result.mode === 'story' ? getStoryRewardRelic(result.levelId) : null;
    const rewardItemId =
      storyRelic?.id || (result.mode === 'story' ? 'frostpeak-trail-mark' : 'village-warden-seal');
    const rewardItemName =
      storyRelic?.name || (result.mode === 'story' ? 'Yeti Trail Crest' : 'Village Warden Seal');
    const rewardDesc =
      storyRelic?.description ||
      (result.mode === 'story'
        ? `Story milestone cleared: ${result.levelName}.`
        : 'Awarded by grateful villagers in Moonlit Ruins.');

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

export function unlockLocalCosmetic(
  profile: PlayerProfile,
  cosmeticId: string,
  catalog: typeof COSMETIC_CATALOG = COSMETIC_CATALOG
): {
  profile: PlayerProfile;
  success: boolean;
  message: string;
} {
  const skin = catalog.find((c) => c.id === cosmeticId);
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

export function claimDailyReward(
  profile: PlayerProfile,
  dailyRewards?: number[]
): {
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
  const schedule =
    Array.isArray(dailyRewards) && dailyRewards.length > 0
      ? dailyRewards
      : [75, 100, 125, 150, 175, 200, 225];
  const totalDays = schedule.length;
  const nextDay = (profile.claimedDailyDay % totalDays) + 1;
  const rewardCoins = Math.max(0, Math.round(schedule[nextDay - 1] ?? 50 + nextDay * 25));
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
 * Non-destructive merge when a Guest signs into Google or restores progress on a new device.
 * Never wipes local coins, XP, relics, unlocked skins, completed levels, or achievements.
 */
export function mergeGuestAndCloudProfile(
  local: PlayerProfile,
  cloud: Partial<PlayerProfile>
): PlayerProfile {
  const localLv = Math.max(1, local.level || 1);
  const cloudLv = Math.max(1, cloud.level || 1);
  const useCloudProgression =
    cloudLv > localLv || (cloudLv === localLv && (cloud.xp || 0) > (local.xp || 0));

  const inventoryMap = new Map<string, InventoryItem>();
  for (const item of [...(local.inventory || []), ...(cloud.inventory || [])]) {
    if (!item || !item.id) continue;
    const prev = inventoryMap.get(item.id);
    if (!prev) {
      inventoryMap.set(item.id, { ...item });
    } else {
      inventoryMap.set(item.id, {
        ...prev,
        quantity: Math.max(prev.quantity || 1, item.quantity || 1),
        objectId: prev.objectId || item.objectId,
      });
    }
  }

  const completedSet = new Set([
    ...(local.completedLevelIds || []),
    ...(cloud.completedLevelIds || []),
  ]);
  const completedLevelIds = Array.from(completedSet);
  const unlockedStoryIds = STORY_LEVELS.filter((lvl) =>
    isStoryLevelUnlocked(lvl.id, completedLevelIds)
  ).map((lvl) => lvl.id);
  const unlockedLevelIds = Array.from(
    new Set([
      ...(local.unlockedLevelIds || []),
      ...(cloud.unlockedLevelIds || []),
      ...unlockedStoryIds,
      'moonruins-1',
    ])
  );
  const unlockedCosmeticIds = Array.from(
    new Set([
      'classic-explorer',
      ...(local.unlockedCosmeticIds || []),
      ...(cloud.unlockedCosmeticIds || []),
    ])
  );
  const achievements = Array.from(
    new Set([...(local.achievements || []), ...(cloud.achievements || [])])
  );

  const localStats = { ...DEFAULT_STATS, ...(local.stats || {}) };
  const cloudStats = { ...DEFAULT_STATS, ...(cloud.stats || {}) };

  const localClaim = local.lastDailyClaimDate || '';
  const cloudClaim = cloud.lastDailyClaimDate || '';
  const lastDailyClaimDate =
    cloudClaim > localClaim ? cloudClaim : localClaim || null;

  const preferLocalName =
    local.name && local.name !== 'LofiExplorer' && !local.name.startsWith('Guest');
  const resolvedName = sanitizePlayerUsername(
    preferLocalName ? local.name : cloud.name || local.name,
    'LofiExplorer'
  );

  const equippedCosmeticId = unlockedCosmeticIds.includes(local.equippedCosmeticId)
    ? local.equippedCosmeticId
    : unlockedCosmeticIds.includes(cloud.equippedCosmeticId || '')
      ? (cloud.equippedCosmeticId as string)
      : 'classic-explorer';

  return {
    ...local,
    ...cloud,
    name: resolvedName,
    level: useCloudProgression ? cloudLv : localLv,
    xp: useCloudProgression ? Math.max(0, cloud.xp || 0) : Math.max(0, local.xp || 0),
    xpToNext: useCloudProgression
      ? Math.max(50, cloud.xpToNext || local.xpToNext || 100)
      : Math.max(50, local.xpToNext || 100),
    coins: Math.max(0, local.coins || 0, cloud.coins || 0),
    suiShardsCollected: Math.max(0, local.suiShardsCollected || 0, cloud.suiShardsCollected || 0),
    totalPlaytimeSec: Math.max(0, local.totalPlaytimeSec || 0, cloud.totalPlaytimeSec || 0),
    authProvider: cloud.uid ? 'google' : local.authProvider,
    walletAddress: local.walletAddress || cloud.walletAddress || null,
    zkLoginAddress: local.zkLoginAddress || cloud.zkLoginAddress || null,
    equippedCosmeticId,
    unlockedCosmeticIds,
    unlockedLevelIds,
    completedLevelIds,
    achievements,
    inventory: inventoryMap.size > 0 ? Array.from(inventoryMap.values()) : local.inventory,
    claimedDailyDay: Math.max(local.claimedDailyDay || 0, cloud.claimedDailyDay || 0),
    lastDailyClaimDate,
    settings: {
      ...DEFAULT_SETTINGS,
      ...(cloud.settings || {}),
      ...(local.settings || {}),
    },
    stats: {
      gamesPlayed: Math.max(localStats.gamesPlayed, cloudStats.gamesPlayed),
      wins: Math.max(localStats.wins, cloudStats.wins),
      losses: Math.max(localStats.losses, cloudStats.losses),
      bestScore: Math.max(localStats.bestScore, cloudStats.bestScore),
      totalCoinsEarned: Math.max(localStats.totalCoinsEarned, cloudStats.totalCoinsEarned),
      totalSuiShardsEarned: Math.max(localStats.totalSuiShardsEarned, cloudStats.totalSuiShardsEarned),
    },
    syncVersion: Math.max(local.syncVersion || 0, cloud.syncVersion || 0),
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

/**
 * Associates a Sui browser wallet or zkLogin address without overwriting an active
 * Google Firebase account identity or Player ID.
 */
export function bindWalletToProfile(
  profile: PlayerProfile,
  kind: 'wallet' | 'zklogin',
  address: string
): PlayerProfile {
  const next: PlayerProfile = {
    ...profile,
    authProvider: profile.uid ? 'google' : kind === 'wallet' ? 'wallet' : 'google',
    walletAddress: kind === 'wallet' ? address : profile.walletAddress,
    zkLoginAddress: kind === 'zklogin' ? address : profile.zkLoginAddress,
  };
  saveProfile(next);
  return next;
}
