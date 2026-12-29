import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { getNextStoryLevel, isStoryLevelUnlocked, STORY_LEVELS } from '../../data/levels';
import { AuthProviderType, InventoryItem, PlayerProfile, PlayerSettings, RunResult } from '../../types/game';

const STORAGE_KEY = 'lofi_quest_save_v1';

export const DEFAULT_SETTINGS: PlayerSettings = {
  soundEnabled: true,
  musicVolume: 0.65,
  sfxVolume: 0.75,
  reducedMotion: false,
  showTouchControls: 'auto',
};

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
      unlockedCosmeticIds:
        Array.isArray(parsed.unlockedCosmeticIds) && parsed.unlockedCosmeticIds.length > 0
          ? parsed.unlockedCosmeticIds
          : defaults.unlockedCosmeticIds,
      unlockedLevelIds: [...unlockedStoryIds, 'moonruins-1'],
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
  updated = {
    ...updated,
    suiShardsCollected: updated.suiShardsCollected + Math.max(0, result.suiShardsEarned),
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
