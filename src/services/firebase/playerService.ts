import { User } from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  AccountStatus,
  InventoryItem,
  PlayerProfile,
  PlayerSettings,
  PlayerStats,
  RunResult,
} from '../../types/game';
import {
  computeRunScore,
  DEFAULT_SETTINGS,
  DEFAULT_STATS,
  generatePermanentPlayerId,
  getOrCreateDeviceId,
  mergeGuestAndCloudProfile,
  sanitizePlayerUsername,
} from '../storage/gameSave';
import { isValidSuiAddress } from '../sui/dappKit';
import { db } from './config';
import { handleFirestoreError, OperationType } from './errors';

export type PlayerActivityEventType =
  | 'login'
  | 'logout'
  | 'guest_upgrade'
  | 'game_started'
  | 'game_completed'
  | 'game_failed'
  | 'achievement_unlocked'
  | 'item_unlocked'
  | 'reward_claimed'
  | 'progression_updated'
  | 'wallet_connected'
  | 'wallet_disconnected'
  | 'transaction_recorded'
  | 'settings_updated'
  | 'admin_status_change';

export type PlayerActivityMode = 'story' | 'rescue' | 'survival' | 'system';

export interface PlayerAccountRecord {
  uid: string;
  playerId: string;
  email: string;
  displayName: string;
  username: string;
  photoUrl: string;
  authProvider: 'google';
  status: AccountStatus;
  role: 'player';
  suiWalletAddress: string;
  zkLoginAddress: string;
  createdAt?: unknown;
  lastLoginAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerProgressRecord {
  uid: string;
  playerId: string;
  level: number;
  xp: number;
  xpToNext: number;
  coins: number;
  suiShardsCollected: number;
  totalPlaytimeSec: number;
  equippedCosmeticId: string;
  unlockedCosmeticIds: string[];
  unlockedLevelIds: string[];
  completedLevelIds: string[];
  achievements: string[];
  inventory: InventoryItem[];
  claimedDailyDay: number;
  lastDailyClaimDate: string;
  settings: PlayerSettings;
  stats: PlayerStats;
  syncVersion: number;
  lastDeviceId: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerActivityRecord {
  id: string;
  uid: string;
  playerId: string;
  eventType: PlayerActivityEventType;
  summary: string;
  mode: PlayerActivityMode;
  levelId: string;
  score: number;
  coinsDelta: number;
  txDigest: string;
  createdAt?: unknown;
}

export interface MatchHistoryRecord {
  id: string;
  uid: string;
  playerId: string;
  playerName: string;
  mode: 'story' | 'rescue' | 'survival';
  levelId: string;
  won: boolean;
  score: number;
  durationSec: number;
  coinsEarned: number;
  xpEarned: number;
  heartsRemaining: number;
  verification: 'Offchain Submitted' | 'Offchain Verified';
  createdAt?: unknown;
}

export interface PlayerTransactionRecord {
  id: string;
  uid: string;
  playerId: string;
  txType: 'cosmetic_unlock' | 'kiosk_purchase' | 'daily_reward' | 'wallet_link' | 'zklogin_verify';
  amount: number;
  currency: 'COINS' | 'SUI' | 'XP';
  txDigest: string;
  itemId: string;
  status: 'recorded' | 'verified' | 'pending';
  createdAt?: unknown;
}

export interface AdminPlayerDetail {
  account: PlayerAccountRecord;
  progress: PlayerProgressRecord | null;
  activity: PlayerActivityRecord[];
  matches: MatchHistoryRecord[];
  transactions: PlayerTransactionRecord[];
}

const OFFLINE_QUEUE_KEY = 'lofi_quest_cloud_sync_pending_v1';

function makeDocId(prefix: string): string {
  const ts = Date.now().toString(36);
  const randBytes = new Uint8Array(6);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(randBytes);
  } else {
    for (let i = 0; i < randBytes.length; i++) {
      randBytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const rand = Array.from(randBytes)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  return `${prefix}_${ts}_${rand}`.slice(0, 80);
}

function clampStr(value: string | null | undefined, maxLen: number): string {
  return String(value || '').trim().slice(0, maxLen);
}

function clampNum(value: number | null | undefined, min: number, max: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function clampUnitFloat(value: number | null | undefined, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.min(1, Number(n.toFixed(2))));
}

function sanitizeSafeId(value: string | null | undefined, fallback: string): string {
  const cleaned = String(value || '')
    .replace(/[^a-zA-Z0-9_-]/g, '')
    .slice(0, 64);
  return cleaned.length >= 1 ? cleaned : fallback;
}

function sanitizeHttpsUrl(url: string | null | undefined): string {
  const s = clampStr(url, 500);
  return s.startsWith('https://') ? s : '';
}

function sanitizeSuiAddr(addr: string | null | undefined): string {
  const s = String(addr || '').trim();
  return isValidSuiAddress(s) ? s : '';
}

function normalizeSettings(s?: Partial<PlayerSettings>): PlayerSettings {
  const touch =
    s?.showTouchControls === 'always' || s?.showTouchControls === 'keyboard_only'
      ? s.showTouchControls
      : 'auto';
  return {
    soundEnabled: typeof s?.soundEnabled === 'boolean' ? s.soundEnabled : DEFAULT_SETTINGS.soundEnabled,
    musicVolume: clampUnitFloat(s?.musicVolume, DEFAULT_SETTINGS.musicVolume),
    sfxVolume: clampUnitFloat(s?.sfxVolume, DEFAULT_SETTINGS.sfxVolume),
    reducedMotion: typeof s?.reducedMotion === 'boolean' ? s.reducedMotion : DEFAULT_SETTINGS.reducedMotion,
    showTouchControls: touch,
  };
}

function normalizeStats(st?: Partial<PlayerStats>): PlayerStats {
  return {
    gamesPlayed: clampNum(st?.gamesPlayed, 0, 1_000_000),
    wins: clampNum(st?.wins, 0, 1_000_000),
    losses: clampNum(st?.losses, 0, 1_000_000),
    bestScore: clampNum(st?.bestScore, 0, 10_000_000),
    totalCoinsEarned: clampNum(st?.totalCoinsEarned, 0, 100_000_000),
    totalSuiShardsEarned: clampNum(st?.totalSuiShardsEarned, 0, 10_000_000),
  };
}

function normalizeInventory(items?: InventoryItem[]): InventoryItem[] {
  if (!Array.isArray(items)) return [];
  return items
    .filter((i) => i && typeof i.id === 'string' && i.id.trim().length > 0)
    .slice(0, 100)
    .map((i) => ({
      id: sanitizeSafeId(i.id, 'item'),
      name: clampStr(i.name, 60) || 'Item',
      category:
        i.category === 'relic' ||
        i.category === 'cosmetic' ||
        i.category === 'badge'
          ? i.category
          : 'supply',
      quantity: clampNum(i.quantity, 1, 99999),
      description: clampStr(i.description, 200),
      source: i.source === 'server' || i.source === 'onchain' ? i.source : 'local',
      ...(i.objectId ? { objectId: clampStr(i.objectId, 80) } : {}),
    }));
}

function buildProgressPayload(
  uid: string,
  playerId: string,
  profile: PlayerProfile,
  syncVersion: number,
  deviceId: string
) {
  const unlockedCosmetics = Array.from(
    new Set(['classic-explorer', ...(profile.unlockedCosmeticIds || []).map((c) => sanitizeSafeId(c, 'classic-explorer'))])
  ).slice(0, 100);
  const unlockedLevels = Array.from(
    new Set(['frostpeak-1', 'moonruins-1', ...(profile.unlockedLevelIds || []).map((l) => sanitizeSafeId(l, 'frostpeak-1'))])
  ).slice(0, 100);
  const completedLevels = Array.from(
    new Set((profile.completedLevelIds || []).map((l) => sanitizeSafeId(l, 'frostpeak-1')))
  ).slice(0, 100);
  const achievements = Array.from(
    new Set((profile.achievements || []).map((a) => sanitizeSafeId(a, 'badge')))
  ).slice(0, 100);

  return {
    uid,
    playerId,
    level: clampNum(profile.level, 1, 500),
    xp: clampNum(profile.xp, 0, 10_000_000),
    xpToNext: clampNum(profile.xpToNext, 50, 10_000_000),
    coins: clampNum(profile.coins, 0, 10_000_000),
    suiShardsCollected: clampNum(profile.suiShardsCollected, 0, 10_000_000),
    totalPlaytimeSec: clampNum(profile.totalPlaytimeSec, 0, 100_000_000),
    equippedCosmeticId: sanitizeSafeId(profile.equippedCosmeticId, 'classic-explorer'),
    unlockedCosmeticIds: unlockedCosmetics,
    unlockedLevelIds: unlockedLevels,
    completedLevelIds: completedLevels,
    achievements,
    inventory: normalizeInventory(profile.inventory),
    claimedDailyDay: clampNum(profile.claimedDailyDay, 0, 365),
    lastDailyClaimDate: clampStr(profile.lastDailyClaimDate, 16),
    settings: normalizeSettings(profile.settings),
    stats: normalizeStats(profile.stats),
    syncVersion: clampNum(syncVersion, 1, 100_000_000),
    lastDeviceId: sanitizeSafeId(deviceId, 'web'),
  };
}

function progressRecordToPartialProfile(progress: PlayerProgressRecord): Partial<PlayerProfile> {
  return {
    level: progress.level,
    xp: progress.xp,
    xpToNext: progress.xpToNext,
    coins: progress.coins,
    suiShardsCollected: progress.suiShardsCollected,
    totalPlaytimeSec: progress.totalPlaytimeSec,
    equippedCosmeticId: progress.equippedCosmeticId,
    unlockedCosmeticIds: progress.unlockedCosmeticIds,
    unlockedLevelIds: progress.unlockedLevelIds,
    completedLevelIds: progress.completedLevelIds,
    achievements: progress.achievements,
    inventory: progress.inventory,
    claimedDailyDay: progress.claimedDailyDay,
    lastDailyClaimDate: progress.lastDailyClaimDate || null,
    settings: { ...DEFAULT_SETTINGS, ...(progress.settings || {}) },
    stats: { ...DEFAULT_STATS, ...(progress.stats || {}) },
    syncVersion: progress.syncVersion,
  };
}

export function formatFirestoreTimestamp(value: unknown): string {
  if (!value) return '—';
  try {
    if (value instanceof Timestamp) {
      return value.toDate().toLocaleString();
    }
    if (typeof value === 'object' && value !== null && 'seconds' in value) {
      const secs = Number((value as { seconds: unknown }).seconds);
      if (Number.isFinite(secs)) return new Date(secs * 1000).toLocaleString();
    }
    if (typeof value === 'string') return new Date(value).toLocaleString();
  } catch {
    // Fallback below
  }
  return '—';
}

export function hasPendingOfflineSync(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return Boolean(window.localStorage.getItem(OFFLINE_QUEUE_KEY));
  } catch {
    return false;
  }
}

export function markPendingOfflineSync(uid: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(OFFLINE_QUEUE_KEY, JSON.stringify({ uid, at: Date.now() }));
  } catch {
    // Non-fatal
  }
}

export function clearPendingOfflineSync(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem(OFFLINE_QUEUE_KEY);
  } catch {
    // Non-fatal
  }
}

/**
 * Ensures a signed-in Google Firebase user has a permanent, unique Player ID (`LQ-XXXXXXXX`),
 * private account record (`/players/{uid}`), public card (`/playerPublic/{uid}`),
 * and cloud save (`/playerProgress/{uid}`).
 *
 * Uses an atomic writeBatch on first sign-in so Firestore `existsAfter()`/`getAfter()`
 * rules guarantee strict 1:1 UID <-> Player ID uniqueness with zero duplicate accounts.
 * On returning logins, merges any offline/guest progress non-destructively.
 */
export async function ensurePlayerAccount(
  user: User,
  localProfile: PlayerProfile,
  opts?: { isExplicitGuestUpgrade?: boolean }
): Promise<{
  account: PlayerAccountRecord;
  mergedProfile: PlayerProfile;
  isNewAccount: boolean;
}> {
  if (!user.emailVerified || !user.email) {
    throw new Error('Your Google account email must be verified before creating a player profile.');
  }

  const uid = user.uid;
  const deviceId = getOrCreateDeviceId();
  const playerRef = doc(db, 'players', uid);
  const progressRef = doc(db, 'playerProgress', uid);
  const publicRef = doc(db, 'playerPublic', uid);

  let existingAccountSnap;
  try {
    existingAccountSnap = await getDoc(playerRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `players/${uid}`);
  }

  // Case A: Returning player — preserve permanent Player ID & merge local progress safely
  if (existingAccountSnap.exists()) {
    const account = existingAccountSnap.data() as PlayerAccountRecord;
    let cloudProgress: PlayerProgressRecord | null = null;
    try {
      const progSnap = await getDoc(progressRef);
      if (progSnap.exists()) {
        cloudProgress = progSnap.data() as PlayerProgressRecord;
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.GET, `playerProgress/${uid}`);
    }

    const baseMerged = cloudProgress
      ? mergeGuestAndCloudProfile(localProfile, {
          ...progressRecordToPartialProfile(cloudProgress),
          uid,
          playerId: account.playerId,
          email: account.email,
          photoUrl: account.photoUrl || user.photoURL || null,
          accountStatus: account.status,
          walletAddress: localProfile.walletAddress || account.suiWalletAddress || null,
          zkLoginAddress: localProfile.zkLoginAddress || account.zkLoginAddress || null,
          name: account.username || localProfile.name,
        })
      : {
          ...localProfile,
          uid,
          playerId: account.playerId,
          email: account.email,
          photoUrl: account.photoUrl || user.photoURL || null,
          accountStatus: account.status,
          authProvider: 'google' as const,
          walletAddress: localProfile.walletAddress || account.suiWalletAddress || null,
          zkLoginAddress: localProfile.zkLoginAddress || account.zkLoginAddress || null,
        };

    // Update lastLoginAt (and safe display fields if changed) without touching status/role/playerId
    try {
      const nextWallet = sanitizeSuiAddr(baseMerged.walletAddress);
      const nextZk = sanitizeSuiAddr(baseMerged.zkLoginAddress);
      await updateDoc(playerRef, {
        displayName: clampStr(user.displayName || account.displayName, 60),
        photoUrl: sanitizeHttpsUrl(user.photoURL || account.photoUrl),
        suiWalletAddress: nextWallet,
        zkLoginAddress: nextZk,
        lastLoginAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Non-fatal if profile metadata refresh fails transiently
    }

    const mergedProfile: PlayerProfile = {
      ...baseMerged,
      authProvider: 'google',
      uid,
      playerId: account.playerId,
      email: account.email,
      accountStatus: account.status,
      syncVersion: cloudProgress?.syncVersion ?? 1,
      lastSyncedAt: new Date().toISOString(),
    };

    void logPlayerActivity({
      uid,
      playerId: account.playerId,
      eventType: opts?.isExplicitGuestUpgrade ? 'guest_upgrade' : 'login',
      summary: opts?.isExplicitGuestUpgrade
        ? `Upgraded guest session (${localProfile.guestId || 'local'}) to Google account.`
        : 'Signed in with Google.',
      mode: 'system',
    });

    return { account, mergedProfile, isNewAccount: false };
  }

  // Case B: Brand-new player — reserve a globally unique Player ID atomically
  const hadGuestProgress =
    localProfile.coins > 0 ||
    localProfile.xp > 0 ||
    localProfile.level > 1 ||
    localProfile.completedLevelIds.length > 0;

  const initialUsername = sanitizePlayerUsername(
    localProfile.name !== 'LofiExplorer' && !localProfile.name.startsWith('Guest')
      ? localProfile.name
      : user.displayName || user.email.split('@')[0] || 'LofiExplorer',
    'LofiExplorer'
  );

  for (let attempt = 0; attempt < 3; attempt++) {
    const playerId = generatePermanentPlayerId();
    const idRef = doc(db, 'playerIds', playerId);

    const newAccountPayload: PlayerAccountRecord = {
      uid,
      playerId,
      email: user.email,
      displayName: clampStr(user.displayName || initialUsername, 60),
      username: initialUsername,
      photoUrl: sanitizeHttpsUrl(user.photoURL),
      authProvider: 'google',
      status: 'active',
      role: 'player',
      suiWalletAddress: sanitizeSuiAddr(localProfile.walletAddress),
      zkLoginAddress: sanitizeSuiAddr(localProfile.zkLoginAddress),
    };

    const progressPayload = buildProgressPayload(uid, playerId, localProfile, 1, deviceId);
    const stats = normalizeStats(localProfile.stats);
    const publicPayload = {
      uid,
      playerId,
      username: initialUsername,
      level: progressPayload.level,
      equippedCosmeticId: progressPayload.equippedCosmeticId,
      bestScore: stats.bestScore,
      wins: stats.wins,
      updatedAt: serverTimestamp(),
    };

    const batch = writeBatch(db);
    batch.set(idRef, {
      playerId,
      uid,
      username: initialUsername,
      createdAt: serverTimestamp(),
    });
    batch.set(playerRef, {
      ...newAccountPayload,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(publicRef, publicPayload);
    batch.set(progressRef, {
      ...progressPayload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    try {
      await batch.commit();
      clearPendingOfflineSync();

      const mergedProfile: PlayerProfile = {
        ...localProfile,
        name: initialUsername,
        authProvider: 'google',
        uid,
        playerId,
        email: user.email,
        photoUrl: newAccountPayload.photoUrl || null,
        accountStatus: 'active',
        syncVersion: 1,
        lastSyncedAt: new Date().toISOString(),
      };

      void logPlayerActivity({
        uid,
        playerId,
        eventType: hadGuestProgress || opts?.isExplicitGuestUpgrade ? 'guest_upgrade' : 'login',
        summary: hadGuestProgress
          ? `Created Player ID ${playerId} and migrated local guest progress (${localProfile.coins} coins, Lv.${localProfile.level}).`
          : `Created Player ID ${playerId} via Google Sign-In.`,
        mode: 'system',
      });

      return { account: newAccountPayload, mergedProfile, isNewAccount: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      // Retry only on rare random Player ID collision
      if (attempt < 2 && msg.toLowerCase().includes('already exists')) {
        continue;
      }
      handleFirestoreError(err, OperationType.WRITE, `players/${uid}`);
    }
  }

  throw new Error('Could not allocate a unique Player ID. Please try again.');
}

/**
 * Syncs local gameplay progression to Firestore using optimistic `syncVersion` locking
 * so two devices can never silently overwrite newer progress.
 */
export async function syncProgressToCloud(
  uid: string,
  playerId: string,
  profile: PlayerProfile
): Promise<{
  ok: boolean;
  syncVersion?: number;
  mergedProfile?: PlayerProfile;
  offline?: boolean;
  suspended?: boolean;
  error?: string;
}> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    markPendingOfflineSync(uid);
    return { ok: false, offline: true, error: 'Offline — queued for cloud sync.' };
  }

  const deviceId = getOrCreateDeviceId();
  const progressRef = doc(db, 'playerProgress', uid);
  const publicRef = doc(db, 'playerPublic', uid);

  try {
    const snap = await getDoc(progressRef);
    const localVer = profile.syncVersion || 0;

    if (!snap.exists()) {
      const payload = buildProgressPayload(uid, playerId, profile, 1, deviceId);
      await setDoc(progressRef, {
        ...payload,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      clearPendingOfflineSync();
      return { ok: true, syncVersion: 1 };
    }

    const remote = snap.data() as PlayerProgressRecord;
    const remoteVer = remote.syncVersion || 1;
    let effectiveProfile = profile;

    // If another device saved a newer version since our last sync, merge non-destructively first
    if (remoteVer > localVer) {
      effectiveProfile = mergeGuestAndCloudProfile(
        profile,
        progressRecordToPartialProfile(remote)
      );
    }

    const nextVer = remoteVer + 1;
    const payload = buildProgressPayload(uid, playerId, effectiveProfile, nextVer, deviceId);
    // Monotonic safety guard matching firestore.rules `totalPlaytimeSec >= existing().totalPlaytimeSec`
    payload.totalPlaytimeSec = Math.max(payload.totalPlaytimeSec, remote.totalPlaytimeSec || 0);

    await updateDoc(progressRef, {
      level: payload.level,
      xp: payload.xp,
      xpToNext: payload.xpToNext,
      coins: payload.coins,
      suiShardsCollected: payload.suiShardsCollected,
      totalPlaytimeSec: payload.totalPlaytimeSec,
      equippedCosmeticId: payload.equippedCosmeticId,
      unlockedCosmeticIds: payload.unlockedCosmeticIds,
      unlockedLevelIds: payload.unlockedLevelIds,
      completedLevelIds: payload.completedLevelIds,
      achievements: payload.achievements,
      inventory: payload.inventory,
      claimedDailyDay: payload.claimedDailyDay,
      lastDailyClaimDate: payload.lastDailyClaimDate,
      settings: payload.settings,
      stats: payload.stats,
      syncVersion: nextVer,
      lastDeviceId: payload.lastDeviceId,
      updatedAt: serverTimestamp(),
    });

    // Keep public non-PII explorer card updated in best-effort mode
    const stats = normalizeStats(effectiveProfile.stats);
    const publicUsername = sanitizePlayerUsername(effectiveProfile.name, 'LofiExplorer');
    void updateDoc(publicRef, {
      username: publicUsername,
      level: payload.level,
      equippedCosmeticId: payload.equippedCosmeticId,
      bestScore: stats.bestScore,
      wins: stats.wins,
      updatedAt: serverTimestamp(),
    }).catch(() => {});

    clearPendingOfflineSync();
    return {
      ok: true,
      syncVersion: nextVer,
      mergedProfile: {
        ...effectiveProfile,
        syncVersion: nextVer,
        lastSyncedAt: new Date().toISOString(),
      },
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.toLowerCase().includes('offline') || msg.toLowerCase().includes('network')) {
      markPendingOfflineSync(uid);
      return { ok: false, offline: true, error: 'Network unavailable — saved locally.' };
    }
    if (msg.toLowerCase().includes('permission')) {
      // Check whether the account was suspended by an admin
      try {
        const accSnap = await getDoc(doc(db, 'players', uid));
        if (accSnap.exists() && (accSnap.data() as PlayerAccountRecord).status === 'suspended') {
          return { ok: false, suspended: true, error: 'Account is suspended. Cloud writes are paused.' };
        }
      } catch {
        // Ignore follow-up read error
      }
    }
    markPendingOfflineSync(uid);
    return { ok: false, error: msg };
  }
}

export async function updatePlayerAccountUsername(
  uid: string,
  playerId: string,
  rawUsername: string
): Promise<void> {
  const username = sanitizePlayerUsername(rawUsername, 'LofiExplorer');
  try {
    await updateDoc(doc(db, 'players', uid), {
      username,
      updatedAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'playerPublic', uid), {
      username,
      updatedAt: serverTimestamp(),
    });
    void logPlayerActivity({
      uid,
      playerId,
      eventType: 'settings_updated',
      summary: `Updated username to ${username}.`,
      mode: 'system',
    });
  } catch {
    // Non-fatal: local rename still applies
  }
}

export async function bindSuiWalletToPlayerAccount(
  uid: string,
  playerId: string,
  kind: 'wallet' | 'zklogin',
  address: string
): Promise<{ ok: boolean; error?: string }> {
  const cleanAddr = sanitizeSuiAddr(address);
  if (!cleanAddr) {
    return { ok: false, error: 'Invalid Sui address format.' };
  }

  try {
    const field = kind === 'wallet' ? 'suiWalletAddress' : 'zkLoginAddress';
    await updateDoc(doc(db, 'players', uid), {
      [field]: cleanAddr,
      updatedAt: serverTimestamp(),
    });

    const label = kind === 'zklogin' ? 'Sui zkLogin wallet' : 'Sui browser wallet';
    void logPlayerActivity({
      uid,
      playerId,
      eventType: 'wallet_connected',
      summary: `Linked ${label} (${cleanAddr.slice(0, 6)}...${cleanAddr.slice(-4)}).`,
      mode: 'system',
    });
    void recordPlayerTransaction({
      uid,
      playerId,
      txType: kind === 'zklogin' ? 'zklogin_verify' : 'wallet_link',
      amount: 0,
      currency: 'SUI',
      txDigest: '',
      itemId: kind === 'zklogin' ? 'zklogin-wallet' : 'browser-wallet',
      status: 'recorded',
    });
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : 'Failed to bind Sui wallet.' };
  }
}

export async function unbindSuiWalletsFromPlayerAccount(
  uid: string,
  playerId: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'players', uid), {
      suiWalletAddress: '',
      zkLoginAddress: '',
      updatedAt: serverTimestamp(),
    });
    void logPlayerActivity({
      uid,
      playerId,
      eventType: 'wallet_disconnected',
      summary: 'Unlinked Sui wallet / zkLogin address from account.',
      mode: 'system',
    });
  } catch {
    // Non-fatal
  }
}

export async function logPlayerActivity(input: {
  uid: string;
  playerId: string;
  eventType: PlayerActivityEventType;
  summary: string;
  mode?: PlayerActivityMode;
  levelId?: string;
  score?: number;
  coinsDelta?: number;
  txDigest?: string;
}): Promise<void> {
  try {
    const id = makeDocId('act');
    await setDoc(doc(db, 'playerActivity', id), {
      id,
      uid: input.uid,
      playerId: input.playerId,
      eventType: input.eventType,
      summary: clampStr(input.summary, 200),
      mode: input.mode || 'system',
      levelId: clampStr(input.levelId, 64),
      score: clampNum(input.score, 0, 10_000_000),
      coinsDelta: clampNum(input.coinsDelta, -1_000_000, 1_000_000),
      txDigest: clampStr(input.txDigest, 80),
      createdAt: serverTimestamp(),
    });
  } catch {
    // Activity logs are best-effort so they never block gameplay
  }
}

export async function recordMatchHistory(input: {
  uid: string;
  playerId: string;
  playerName: string;
  result: RunResult;
}): Promise<void> {
  try {
    const id = makeDocId('mat');
    const score = computeRunScore(input.result);
    await setDoc(doc(db, 'matchHistory', id), {
      id,
      uid: input.uid,
      playerId: input.playerId,
      playerName: sanitizePlayerUsername(input.playerName, 'LofiExplorer'),
      mode: input.result.mode,
      levelId: clampStr(input.result.levelId, 64),
      won: Boolean(input.result.won),
      score,
      durationSec: Math.max(1, clampNum(input.result.durationSec, 1, 86_400)),
      coinsEarned: clampNum(input.result.coinsEarned, 0, 100_000),
      xpEarned: clampNum(input.result.xpEarned, 0, 100_000),
      heartsRemaining: clampNum(input.result.heartsRemaining, 0, 10),
      verification: 'Offchain Submitted',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

export async function recordPlayerTransaction(input: {
  uid: string;
  playerId: string;
  txType: PlayerTransactionRecord['txType'];
  amount: number;
  currency: PlayerTransactionRecord['currency'];
  txDigest?: string;
  itemId?: string;
  status?: 'recorded' | 'pending';
}): Promise<void> {
  try {
    const id = makeDocId('tx');
    await setDoc(doc(db, 'playerTransactions', id), {
      id,
      uid: input.uid,
      playerId: input.playerId,
      txType: input.txType,
      amount: clampNum(input.amount, 0, 100_000_000),
      currency: input.currency,
      txDigest: clampStr(input.txDigest, 80),
      itemId: clampStr(input.itemId, 64),
      status: input.status === 'pending' ? 'pending' : 'recorded',
      createdAt: serverTimestamp(),
    });
  } catch {
    // Non-fatal
  }
}

/* ------------------------------------------------------------------ */
/* Admin-Only Player Management Queries (Enforced by firestore.rules) */
/* ------------------------------------------------------------------ */

export async function fetchAdminPlayers(maxRows = 50): Promise<PlayerAccountRecord[]> {
  try {
    const q = query(
      collection(db, 'players'),
      orderBy('lastLoginAt', 'desc'),
      limit(Math.max(1, Math.min(100, maxRows)))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => d.data() as PlayerAccountRecord);
  } catch (err) {
    // Fallback if an index or missing lastLoginAt blocks orderBy
    try {
      const snap = await getDocs(query(collection(db, 'players'), limit(Math.max(1, Math.min(100, maxRows)))));
      return snap.docs.map((d) => d.data() as PlayerAccountRecord);
    } catch {
      handleFirestoreError(err, OperationType.LIST, 'players');
    }
  }
}

export async function searchAdminPlayers(rawQuery: string): Promise<PlayerAccountRecord[]> {
  const qStr = rawQuery.trim();
  if (!qStr) return fetchAdminPlayers(50);

  // Fast exact lookup by permanent Player ID (LQ-XXXXXXXX)
  const upper = qStr.toUpperCase();
  if (/^LQ-[A-Z0-9]{8}$/.test(upper)) {
    const idSnap = await getDoc(doc(db, 'playerIds', upper));
    if (!idSnap.exists()) return [];
    const uid = String(idSnap.data().uid || '');
    if (!uid) return [];
    const accSnap = await getDoc(doc(db, 'players', uid));
    return accSnap.exists() ? [accSnap.data() as PlayerAccountRecord] : [];
  }

  // Otherwise load a bounded recent batch and match username/email/playerId/wallet client-side
  const all = await fetchAdminPlayers(100);
  const needle = qStr.toLowerCase();
  return all.filter(
    (p) =>
      p.playerId.toLowerCase().includes(needle) ||
      p.username.toLowerCase().includes(needle) ||
      p.displayName.toLowerCase().includes(needle) ||
      p.email.toLowerCase().includes(needle) ||
      p.suiWalletAddress.toLowerCase().includes(needle) ||
      p.zkLoginAddress.toLowerCase().includes(needle)
  );
}

export async function fetchAdminPlayerDetail(uid: string): Promise<AdminPlayerDetail | null> {
  const accSnap = await getDoc(doc(db, 'players', uid));
  if (!accSnap.exists()) return null;
  const account = accSnap.data() as PlayerAccountRecord;

  const [progSnap, actSnap, matSnap, txSnap] = await Promise.all([
    getDoc(doc(db, 'playerProgress', uid)).catch(() => null),
    getDocs(
      query(collection(db, 'playerActivity'), where('uid', '==', uid), limit(40))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'matchHistory'), where('uid', '==', uid), limit(30))
    ).catch(() => null),
    getDocs(
      query(collection(db, 'playerTransactions'), where('uid', '==', uid), limit(30))
    ).catch(() => null),
  ]);

  const sortByCreatedDesc = <T extends { createdAt?: unknown }>(rows: T[]): T[] => {
    const toMs = (v: unknown): number => {
      if (v instanceof Timestamp) return v.toMillis();
      if (typeof v === 'object' && v !== null && 'seconds' in v) {
        return Number((v as { seconds: unknown }).seconds) * 1000;
      }
      return 0;
    };
    return [...rows].sort((a, b) => toMs(b.createdAt) - toMs(a.createdAt));
  };

  return {
    account,
    progress: progSnap && progSnap.exists() ? (progSnap.data() as PlayerProgressRecord) : null,
    activity: sortByCreatedDesc(
      actSnap ? actSnap.docs.map((d) => d.data() as PlayerActivityRecord) : []
    ),
    matches: sortByCreatedDesc(
      matSnap ? matSnap.docs.map((d) => d.data() as MatchHistoryRecord) : []
    ),
    transactions: sortByCreatedDesc(
      txSnap ? txSnap.docs.map((d) => d.data() as PlayerTransactionRecord) : []
    ),
  };
}

export async function setPlayerAccountStatus(
  uid: string,
  playerId: string,
  status: AccountStatus,
  reason: string
): Promise<void> {
  try {
    await updateDoc(doc(db, 'players', uid), {
      status,
      updatedAt: serverTimestamp(),
    });
    await logPlayerActivity({
      uid,
      playerId,
      eventType: 'admin_status_change',
      summary: `Admin set status to ${status}${reason.trim() ? `: ${clampStr(reason, 120)}` : '.'}`,
      mode: 'system',
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `players/${uid}`);
  }
}
