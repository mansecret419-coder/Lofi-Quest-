import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, BOOTSTRAP_ADMIN_EMAIL, db } from '../firebase/config';
import { handleFirestoreError, OperationType } from '../firebase/errors';
import {
  AdminLeaderboardRecord,
  AdminUserRecord,
  CommunityLinkRecord,
  GameEventRecord,
  HiddenScoreRecord,
  ISLAND_LABELS,
  ManagedCosmetic,
  ManagedKioskItem,
  ManagedLevelConfig,
  SAFE_EMAIL_REGEX,
  SAFE_HEX_REGEX,
  SAFE_ID_REGEX,
  SAFE_SCORE_ID_REGEX,
  SiteConfig,
} from './types';

function clampString(value: unknown, maxLen: number, fallback = ''): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLen);
}

function clampNumber(value: unknown, min: number, max: number, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function ensureSafeId(id: string, label: string): string {
  const clean = id
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
  if (!clean || !SAFE_ID_REGEX.test(clean)) {
    throw new Error(`Invalid ${label} ID. Use letters, numbers, hyphens, or underscores.`);
  }
  return clean;
}

function ensureHex(value: string, fallback: string): string {
  const clean = value.trim();
  return SAFE_HEX_REGEX.test(clean) ? clean : fallback;
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('You must be signed in as an admin to save changes.');
  return uid;
}

function timestampToIso(value: unknown): string {
  if (value instanceof Timestamp) return value.toDate().toISOString();
  if (typeof value === 'string') return value;
  return new Date().toISOString();
}

export async function checkIsAdminEmail(email: string | null | undefined, emailVerified: boolean): Promise<boolean> {
  if (!email || !emailVerified) return false;
  const lower = email.trim().toLowerCase();
  if (lower === BOOTSTRAP_ADMIN_EMAIL) return true;
  if (!SAFE_EMAIL_REGEX.test(lower)) return false;
  try {
    const snap = await getDoc(doc(db, 'admins', lower));
    return snap.exists();
  } catch {
    return false;
  }
}

export interface RemoteGameSnapshot {
  site: Partial<SiteConfig> | null;
  cosmetics: ManagedCosmetic[];
  kioskItems: ManagedKioskItem[];
  levels: ManagedLevelConfig[];
  events: GameEventRecord[];
  communityLinks: CommunityLinkRecord[];
  officialLeaderboard: AdminLeaderboardRecord[];
  hiddenScores: HiddenScoreRecord[];
}

export async function fetchPublicGameSnapshot(includeDisabled = false): Promise<RemoteGameSnapshot> {
  const [siteRes, cosRes, kioskRes, lvlRes, evtRes, linkRes, lbRes, hiddenRes] =
    await Promise.allSettled([
      getDoc(doc(db, 'gameConfig', 'site')),
      getDocs(
        includeDisabled
          ? query(collection(db, 'cosmetics'), limit(100))
          : query(collection(db, 'cosmetics'), where('enabled', '==', true), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'kioskItems'), limit(100))
          : query(collection(db, 'kioskItems'), where('enabled', '==', true), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'levels'), limit(100))
          : query(collection(db, 'levels'), where('enabled', '==', true), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'events'), limit(100))
          : query(collection(db, 'events'), where('active', '==', true), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'communityLinks'), limit(100))
          : query(collection(db, 'communityLinks'), where('enabled', '==', true), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'leaderboard'), limit(100))
          : query(collection(db, 'leaderboard'), where('mode', 'in', ['story', 'rescue']), limit(100))
      ),
      getDocs(
        includeDisabled
          ? query(collection(db, 'hiddenScores'), limit(200))
          : query(collection(db, 'hiddenScores'), where('active', '==', true), limit(200))
      ),
    ]);

  const site =
    siteRes.status === 'fulfilled' && siteRes.value.exists()
      ? (siteRes.value.data() as Partial<SiteConfig>)
      : null;

  const cosmetics: ManagedCosmetic[] =
    cosRes.status === 'fulfilled'
      ? cosRes.value.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            name: String(data.name || ''),
            description: String(data.description || ''),
            scarfColor: String(data.scarfColor || '#1b64b8'),
            scarfAccent: String(data.scarfAccent || '#38bdf8'),
            backpackColor: String(data.backpackColor || '#8d5630'),
            unlocked: Number(data.priceCoins ?? 0) === 0 && data.source === 'local',
            source: data.source === 'onchain' ? 'onchain' : 'local',
            priceCoins: Number(data.priceCoins ?? 0),
            priceSui: String(data.priceSui || ''),
            enabled: Boolean(data.enabled),
            sortOrder: Number(data.sortOrder ?? 100),
            isOverride: true,
          };
        })
      : [];

  const kioskItems: ManagedKioskItem[] =
    kioskRes.status === 'fulfilled'
      ? kioskRes.value.docs.map((d) => {
          const data = d.data();
          return {
            itemId: String(data.itemId || d.id),
            name: String(data.name || ''),
            description: String(data.description || ''),
            priceMist: String(data.priceMist || '0'),
            priceSuiDisplay: String(data.priceSuiDisplay || '0 SUI'),
            cosmeticId: data.cosmeticId ? String(data.cosmeticId) : undefined,
            sellerAddress: String(data.sellerAddress || '0x0000...kiosk_preview'),
            source: 'catalog_preview',
            enabled: Boolean(data.enabled),
            sortOrder: Number(data.sortOrder ?? 100),
            isOverride: true,
          };
        })
      : [];

  const levels: ManagedLevelConfig[] =
    lvlRes.status === 'fulfilled'
      ? lvlRes.value.docs.map((d) => {
          const data = d.data();
          const islandId: 'frostpeak' | 'tundra' | 'frostfall' | 'moonruins' =
            data.islandId === 'tundra' ||
            data.islandId === 'frostfall' ||
            data.islandId === 'moonruins'
              ? data.islandId
              : 'frostpeak';
          return {
            id: String(data.id || d.id),
            code: String(data.code || '1-1'),
            islandId,
            islandName: String(data.islandName || ISLAND_LABELS[islandId]),
            orderInIsland: Number(data.orderInIsland ?? 1),
            mode: data.mode === 'rescue' ? 'rescue' : 'story',
            title: String(data.title || ''),
            subtitle: String(data.subtitle || ''),
            storyIntro: String(data.storyIntro || ''),
            objectivesList: Array.isArray(data.objectivesList)
              ? data.objectivesList.map((s) => String(s))
              : [],
            objectiveTitle: String(data.objectiveTitle || ''),
            objectiveTotal: Number(data.objectiveTotal ?? 3),
            endingText: String(data.endingText || ''),
            endingQuote: data.endingQuote ? String(data.endingQuote) : undefined,
            closingLine: data.closingLine ? String(data.closingLine) : undefined,
            isBoss: Boolean(data.isBoss),
            bossName: data.bossName ? String(data.bossName) : undefined,
            playableInVerticalSlice: true,
            recommendedPower: Number(data.recommendedPower ?? 1),
            rewardCoins: Number(data.rewardCoins ?? 100),
            rewardXp: Number(data.rewardXp ?? 50),
            enabled: Boolean(data.enabled),
            isCustom: Boolean(data.isCustom),
            templateLevelId: String(data.templateLevelId || d.id),
            isOverride: true,
          };
        })
      : [];

  const events: GameEventRecord[] =
    evtRes.status === 'fulfilled'
      ? evtRes.value.docs.map((d) => {
          const data = d.data();
          const accent =
            data.accentColor === 'violet' ||
            data.accentColor === 'amber' ||
            data.accentColor === 'emerald' ||
            data.accentColor === 'rose'
              ? data.accentColor
              : 'cyan';
          return {
            id: String(data.id || d.id),
            title: String(data.title || ''),
            description: String(data.description || ''),
            badgeText: String(data.badgeText || 'ACTIVE'),
            accentColor: accent,
            active: Boolean(data.active),
            sortOrder: Number(data.sortOrder ?? 100),
            isOverride: true,
          };
        })
      : [];

  const communityLinks: CommunityLinkRecord[] =
    linkRes.status === 'fulfilled'
      ? linkRes.value.docs.map((d) => {
          const data = d.data();
          return {
            id: String(data.id || d.id),
            label: String(data.label || ''),
            handle: String(data.handle || ''),
            sortOrder: Number(data.sortOrder ?? 100),
            enabled: Boolean(data.enabled),
            isOverride: true,
          };
        })
      : [];

  const officialLeaderboard: AdminLeaderboardRecord[] =
    lbRes.status === 'fulfilled'
      ? lbRes.value.docs
          .map((d) => {
            const data = d.data();
            const authType =
              data.authType === 'google' ||
              data.authType === 'apple' ||
              data.authType === 'wallet'
                ? data.authType
                : 'guest';
            return {
              id: String(data.id || d.id),
              playerName: String(data.playerName || 'Explorer'),
              mode: data.mode === 'rescue' ? ('rescue' as const) : ('story' as const),
              levelId: String(data.levelId || 'frostpeak-1'),
              score: Number(data.score ?? 0),
              durationSec: Number(data.durationSec ?? 60),
              coins: Number(data.coins ?? 0),
              authType,
              verification:
                data.verification === 'Offchain Verified'
                  ? ('Offchain Verified' as const)
                  : ('Offchain Submitted' as const),
              createdAtIso: timestampToIso(data.createdAt),
            };
          })
          .sort((a, b) => b.score - a.score || a.durationSec - b.durationSec)
      : [];

  const hiddenScores: HiddenScoreRecord[] =
    hiddenRes.status === 'fulfilled'
      ? hiddenRes.value.docs.map((d) => {
          const data = d.data();
          return {
            scoreId: String(data.scoreId || d.id),
            reason: String(data.reason || ''),
            active: Boolean(data.active),
          };
        })
      : [];

  return {
    site,
    cosmetics,
    kioskItems,
    levels,
    events,
    communityLinks,
    officialLeaderboard,
    hiddenScores,
  };
}

export async function saveSiteConfig(input: SiteConfig): Promise<void> {
  const uid = requireUid();
  const path = 'gameConfig/site';
  const safeRewards = (input.dailyRewards || [])
    .slice(0, 14)
    .map((v) => Math.round(clampNumber(v, 0, 100000, 50)));
  if (safeRewards.length === 0) safeRewards.push(75);
  const safeTips = (input.loadingTips || [])
    .map((t) => clampString(t, 200))
    .filter(Boolean)
    .slice(0, 20);
  const safeIdList = (arr: string[] | undefined) =>
    Array.from(new Set((arr || []).map((id) => clampString(id, 64)).filter(Boolean))).slice(0, 50);

  const payload = {
    tagline: clampString(input.tagline, 120),
    loginWelcomeTitle: clampString(input.loginWelcomeTitle, 80),
    loginSubtitle: clampString(input.loginSubtitle, 180),
    lobbyPlayHint: clampString(input.lobbyPlayHint, 100),
    modeSelectSubtitle: clampString(input.modeSelectSubtitle, 120),
    storyCardBadge: clampString(input.storyCardBadge, 60),
    storyCardDescription: clampString(input.storyCardDescription, 240),
    rescueCardBadge: clampString(input.rescueCardBadge, 60),
    rescueCardDescription: clampString(input.rescueCardDescription, 240),
    announcementBanner: clampString(input.announcementBanner, 240),
    announcementEnabled: Boolean(input.announcementEnabled),
    maintenanceNotice: clampString(input.maintenanceNotice, 240),
    maintenanceEnabled: Boolean(input.maintenanceEnabled),
    campaignTitle: clampString(input.campaignTitle, 100),
    campaignSubtitle: clampString(input.campaignSubtitle, 160),
    campaignRule: clampString(input.campaignRule, 300),
    campaignClosingLine: clampString(input.campaignClosingLine, 160),
    dailyRewards: safeRewards,
    loadingTips: safeTips,
    hiddenCosmeticIds: safeIdList(input.hiddenCosmeticIds),
    hiddenKioskIds: safeIdList(input.hiddenKioskIds),
    hiddenLevelIds: safeIdList(input.hiddenLevelIds),
    hiddenEventIds: safeIdList(input.hiddenEventIds),
    hiddenLinkIds: safeIdList(input.hiddenLinkIds),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };

  try {
    const ref = doc(db, 'gameConfig', 'site');
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, payload);
    } else {
      await setDoc(ref, payload);
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function upsertCosmetic(input: {
  id: string;
  name: string;
  description: string;
  scarfColor: string;
  scarfAccent: string;
  backpackColor: string;
  source: 'local' | 'onchain';
  priceCoins: number;
  priceSui: string;
  enabled: boolean;
  sortOrder: number;
}): Promise<void> {
  const uid = requireUid();
  const id = ensureSafeId(input.id, 'cosmetic');
  const path = `cosmetics/${id}`;
  const base = {
    name: clampString(input.name, 60, 'New Outfit') || 'New Outfit',
    description: clampString(input.description, 200),
    scarfColor: ensureHex(input.scarfColor, '#1b64b8'),
    scarfAccent: ensureHex(input.scarfAccent, '#38bdf8'),
    backpackColor: ensureHex(input.backpackColor, '#8d5630'),
    source: input.source === 'onchain' ? 'onchain' : 'local',
    priceCoins: Math.round(clampNumber(input.priceCoins, 0, 1000000, 0)),
    priceSui: clampString(input.priceSui, 32),
    enabled: Boolean(input.enabled),
    sortOrder: Math.round(clampNumber(input.sortOrder, 0, 10000, 100)),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'cosmetics', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { id, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCosmetic(id: string): Promise<void> {
  const safeId = ensureSafeId(id, 'cosmetic');
  try {
    await deleteDoc(doc(db, 'cosmetics', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `cosmetics/${safeId}`);
  }
}

export async function upsertKioskItem(input: {
  itemId: string;
  name: string;
  description: string;
  priceMist: string;
  priceSuiDisplay: string;
  cosmeticId?: string;
  sellerAddress: string;
  enabled: boolean;
  sortOrder: number;
}): Promise<void> {
  const uid = requireUid();
  const itemId = ensureSafeId(input.itemId, 'kiosk item');
  const path = `kioskItems/${itemId}`;
  const base = {
    name: clampString(input.name, 80, 'Kiosk Item') || 'Kiosk Item',
    description: clampString(input.description, 240),
    priceMist: clampString(input.priceMist, 32, '0'),
    priceSuiDisplay: clampString(input.priceSuiDisplay, 32, '0 SUI'),
    cosmeticId: clampString(input.cosmeticId || '', 64),
    sellerAddress: clampString(input.sellerAddress, 80, '0x0000...kiosk_preview'),
    enabled: Boolean(input.enabled),
    sortOrder: Math.round(clampNumber(input.sortOrder, 0, 10000, 100)),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'kioskItems', itemId);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { itemId, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteKioskItem(itemId: string): Promise<void> {
  const safeId = ensureSafeId(itemId, 'kiosk item');
  try {
    await deleteDoc(doc(db, 'kioskItems', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `kioskItems/${safeId}`);
  }
}

export async function upsertLevelOverride(input: {
  id: string;
  code: string;
  islandId: 'frostpeak' | 'tundra' | 'frostfall' | 'moonruins';
  islandName: string;
  orderInIsland: number;
  mode: 'story' | 'rescue';
  title: string;
  subtitle: string;
  storyIntro: string;
  objectivesList: string[];
  objectiveTitle: string;
  objectiveTotal: number;
  endingText: string;
  endingQuote?: string;
  closingLine?: string;
  isBoss?: boolean;
  bossName?: string;
  recommendedPower: number;
  rewardCoins: number;
  rewardXp: number;
  enabled: boolean;
  isCustom: boolean;
  templateLevelId: string;
}): Promise<void> {
  const uid = requireUid();
  const id = ensureSafeId(input.id, 'level');
  const path = `levels/${id}`;
  const safeObjectives = (input.objectivesList || [])
    .map((o) => clampString(o, 160))
    .filter(Boolean)
    .slice(0, 10);
  const base = {
    code: clampString(input.code, 16, '1-1') || '1-1',
    islandId: input.islandId,
    islandName: clampString(input.islandName, 60, ISLAND_LABELS[input.islandId]),
    orderInIsland: Math.round(clampNumber(input.orderInIsland, 1, 100, 1)),
    mode: input.mode === 'rescue' ? 'rescue' : 'story',
    title: clampString(input.title, 80, 'Untitled Level') || 'Untitled Level',
    subtitle: clampString(input.subtitle, 200),
    storyIntro: clampString(input.storyIntro, 600),
    objectivesList: safeObjectives,
    objectiveTitle: clampString(input.objectiveTitle, 160),
    objectiveTotal: Math.round(clampNumber(input.objectiveTotal, 1, 20, 3)),
    endingText: clampString(input.endingText, 600),
    endingQuote: clampString(input.endingQuote || '', 240),
    closingLine: clampString(input.closingLine || '', 180),
    isBoss: Boolean(input.isBoss),
    bossName: clampString(input.bossName || '', 80),
    recommendedPower: Math.round(clampNumber(input.recommendedPower, 1, 100, 1)),
    rewardCoins: Math.round(clampNumber(input.rewardCoins, 0, 100000, 100)),
    rewardXp: Math.round(clampNumber(input.rewardXp, 0, 100000, 50)),
    enabled: Boolean(input.enabled),
    isCustom: Boolean(input.isCustom),
    templateLevelId: clampString(input.templateLevelId, 64, 'frostpeak-1'),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'levels', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { id, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteLevelOverride(id: string): Promise<void> {
  const safeId = ensureSafeId(id, 'level');
  try {
    await deleteDoc(doc(db, 'levels', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `levels/${safeId}`);
  }
}

export async function upsertGameEvent(input: {
  id: string;
  title: string;
  description: string;
  badgeText: string;
  accentColor: 'cyan' | 'violet' | 'amber' | 'emerald' | 'rose';
  active: boolean;
  sortOrder: number;
}): Promise<void> {
  const uid = requireUid();
  const id = ensureSafeId(input.id, 'event');
  const path = `events/${id}`;
  const base = {
    title: clampString(input.title, 80, 'New Event') || 'New Event',
    description: clampString(input.description, 300),
    badgeText: clampString(input.badgeText, 24, 'ACTIVE'),
    accentColor: input.accentColor,
    active: Boolean(input.active),
    sortOrder: Math.round(clampNumber(input.sortOrder, 0, 10000, 100)),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'events', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { id, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteGameEvent(id: string): Promise<void> {
  const safeId = ensureSafeId(id, 'event');
  try {
    await deleteDoc(doc(db, 'events', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `events/${safeId}`);
  }
}

export async function upsertCommunityLink(input: {
  id: string;
  label: string;
  handle: string;
  sortOrder: number;
  enabled: boolean;
}): Promise<void> {
  const uid = requireUid();
  const id = ensureSafeId(input.id, 'community link');
  const path = `communityLinks/${id}`;
  const base = {
    label: clampString(input.label, 48, 'Channel') || 'Channel',
    handle: clampString(input.handle, 120, 'link') || 'link',
    sortOrder: Math.round(clampNumber(input.sortOrder, 0, 10000, 100)),
    enabled: Boolean(input.enabled),
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'communityLinks', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { id, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteCommunityLink(id: string): Promise<void> {
  const safeId = ensureSafeId(id, 'community link');
  try {
    await deleteDoc(doc(db, 'communityLinks', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `communityLinks/${safeId}`);
  }
}

export async function upsertLeaderboardRecord(input: {
  id: string;
  playerName: string;
  mode: 'story' | 'rescue';
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: 'guest' | 'google' | 'apple' | 'wallet';
  verification: 'Offchain Submitted' | 'Offchain Verified';
}): Promise<void> {
  const uid = requireUid();
  const id = ensureSafeId(input.id, 'leaderboard entry');
  const levelId = ensureSafeId(input.levelId, 'level');
  const path = `leaderboard/${id}`;
  const base = {
    playerName: clampString(input.playerName, 24, 'Explorer') || 'Explorer',
    mode: input.mode === 'rescue' ? 'rescue' : 'story',
    levelId,
    score: Math.round(clampNumber(input.score, 0, 10000000, 0)),
    durationSec: Math.round(clampNumber(input.durationSec, 1, 86400, 60)),
    coins: Math.round(clampNumber(input.coins, 0, 1000000, 0)),
    authType: input.authType,
    verification: input.verification,
    updatedAt: serverTimestamp(),
    updatedBy: uid,
  };
  try {
    const ref = doc(db, 'leaderboard', id);
    const snap = await getDoc(ref);
    if (snap.exists()) {
      await updateDoc(ref, base);
    } else {
      await setDoc(ref, { id, ...base, createdAt: serverTimestamp() });
    }
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, path);
  }
}

export async function deleteLeaderboardRecord(id: string): Promise<void> {
  const safeId = ensureSafeId(id, 'leaderboard entry');
  try {
    await deleteDoc(doc(db, 'leaderboard', safeId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `leaderboard/${safeId}`);
  }
}

export async function hideSubmittedScore(scoreId: string, reason = 'Removed by admin'): Promise<void> {
  const uid = requireUid();
  const cleanId = scoreId.trim().slice(0, 80);
  if (!SAFE_SCORE_ID_REGEX.test(cleanId)) {
    throw new Error('Invalid submitted score ID.');
  }
  const path = `hiddenScores/${cleanId}`;
  try {
    await setDoc(doc(db, 'hiddenScores', cleanId), {
      scoreId: cleanId,
      reason: clampString(reason, 160, 'Removed by admin'),
      active: true,
      createdAt: serverTimestamp(),
      updatedBy: uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, path);
  }
}

export async function restoreSubmittedScore(scoreId: string): Promise<void> {
  const cleanId = scoreId.trim().slice(0, 80);
  if (!SAFE_SCORE_ID_REGEX.test(cleanId)) {
    throw new Error('Invalid submitted score ID.');
  }
  try {
    await deleteDoc(doc(db, 'hiddenScores', cleanId));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `hiddenScores/${cleanId}`);
  }
}

export async function fetchAdminsList(): Promise<AdminUserRecord[]> {
  try {
    const snap = await getDocs(query(collection(db, 'admins'), limit(50)));
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        email: String(data.email || d.id),
        note: String(data.note || ''),
      };
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admins');
  }
}

export async function addAdminUser(email: string, note: string): Promise<void> {
  const uid = requireUid();
  const lower = email.trim().toLowerCase();
  if (!SAFE_EMAIL_REGEX.test(lower) || lower.length > 128) {
    throw new Error('Please enter a valid email address.');
  }
  try {
    await setDoc(doc(db, 'admins', lower), {
      email: lower,
      note: clampString(note, 120),
      addedAt: serverTimestamp(),
      addedBy: uid,
    });
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `admins/${lower}`);
  }
}

export async function removeAdminUser(email: string): Promise<void> {
  const lower = email.trim().toLowerCase();
  if (lower === BOOTSTRAP_ADMIN_EMAIL) {
    throw new Error('The primary owner admin account cannot be removed.');
  }
  if (!SAFE_EMAIL_REGEX.test(lower)) {
    throw new Error('Invalid admin email.');
  }
  try {
    await deleteDoc(doc(db, 'admins', lower));
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `admins/${lower}`);
  }
}
