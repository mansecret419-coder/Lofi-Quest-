import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import { RESCUE_ISLANDS, STORY_ISLANDS } from '../../data/levels';
import { IslandConfig } from '../../types/levels';
import { auth, googleProvider, testConnection } from '../firebase/config';
import { checkIsAdminEmail, fetchPublicGameSnapshot, RemoteGameSnapshot } from './adminApi';
import {
  DEFAULT_COMMUNITY_LINKS,
  DEFAULT_COSMETICS,
  DEFAULT_EVENTS,
  DEFAULT_KIOSK_ITEMS,
  DEFAULT_LEVELS,
  DEFAULT_SITE_CONFIG,
} from './defaults';
import {
  AdminLeaderboardRecord,
  CommunityLinkRecord,
  GameEventRecord,
  HiddenScoreRecord,
  ManagedCosmetic,
  ManagedKioskItem,
  ManagedLevelConfig,
  SiteConfig,
} from './types';

interface GameConfigContextValue {
  loaded: boolean;
  authReady: boolean;
  firebaseUser: User | null;
  isAdmin: boolean;
  adminChecking: boolean;
  site: SiteConfig;
  cosmetics: ManagedCosmetic[];
  activeCosmetics: ManagedCosmetic[];
  kioskItems: ManagedKioskItem[];
  activeKioskItems: ManagedKioskItem[];
  levels: ManagedLevelConfig[];
  storyIslands: IslandConfig[];
  rescueIslands: IslandConfig[];
  events: GameEventRecord[];
  activeEvents: GameEventRecord[];
  communityLinks: CommunityLinkRecord[];
  activeCommunityLinks: CommunityLinkRecord[];
  officialLeaderboard: AdminLeaderboardRecord[];
  hiddenScores: HiddenScoreRecord[];
  hiddenScoreIdSet: Set<string>;
  signInAdmin: () => Promise<{ ok: boolean; error?: string }>;
  signOutAdmin: () => Promise<void>;
  refreshConfig: (forceIncludeDisabled?: boolean) => Promise<void>;
  getLevelByIdLive: (id: string) => ManagedLevelConfig;
}

const EMPTY_REMOTE: RemoteGameSnapshot = {
  site: null,
  cosmetics: [],
  kioskItems: [],
  levels: [],
  events: [],
  communityLinks: [],
  officialLeaderboard: [],
  hiddenScores: [],
};

const GameConfigContext = createContext<GameConfigContextValue | null>(null);

export function GameConfigProvider({ children }: { children: React.ReactNode }) {
  const [remote, setRemote] = useState<RemoteGameSnapshot>(EMPTY_REMOTE);
  const [loaded, setLoaded] = useState(false);
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [adminChecking, setAdminChecking] = useState(false);

  const refreshConfig = useCallback(
    async (forceIncludeDisabled?: boolean) => {
      const includeDisabled = forceIncludeDisabled ?? isAdmin;
      const snap = await fetchPublicGameSnapshot(includeDisabled);
      setRemote(snap);
      setLoaded(true);
    },
    [isAdmin]
  );

  // Startup connection validation & initial public config load
  useEffect(() => {
    void testConnection();
    fetchPublicGameSnapshot(false)
      .then((snap) => {
        setRemote(snap);
      })
      .finally(() => {
        setLoaded(true);
      });
  }, []);

  // Auth readiness gate
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (!user) {
        setIsAdmin(false);
        setAuthReady(true);
        return;
      }
      setAdminChecking(true);
      try {
        const ok = await checkIsAdminEmail(user.email, Boolean(user.emailVerified));
        setIsAdmin(ok);
        if (ok) {
          const fullSnap = await fetchPublicGameSnapshot(true);
          setRemote(fullSnap);
        }
      } finally {
        setAdminChecking(false);
        setAuthReady(true);
      }
    });
    return unsub;
  }, []);

  const signInAdmin = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const res = await signInWithPopup(auth, googleProvider);
      const user = res.user;
      const ok = await checkIsAdminEmail(user.email, Boolean(user.emailVerified));
      setIsAdmin(ok);
      if (!ok) {
        return {
          ok: false,
          error: `Signed in as ${user.email || 'unknown'}, which is not an authorized admin account.`,
        };
      }
      const fullSnap = await fetchPublicGameSnapshot(true);
      setRemote(fullSnap);
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Google sign-in failed.';
      return { ok: false, error: msg };
    }
  }, []);

  const signOutAdmin = useCallback(async () => {
    await signOut(auth);
    setIsAdmin(false);
    const publicSnap = await fetchPublicGameSnapshot(false);
    setRemote(publicSnap);
  }, []);

  const site = useMemo<SiteConfig>(() => {
    if (!remote.site) return DEFAULT_SITE_CONFIG;
    const r = remote.site;
    return {
      ...DEFAULT_SITE_CONFIG,
      ...r,
      dailyRewards:
        Array.isArray(r.dailyRewards) && r.dailyRewards.length > 0
          ? r.dailyRewards.map((n) => Number(n) || 0)
          : DEFAULT_SITE_CONFIG.dailyRewards,
      loadingTips:
        Array.isArray(r.loadingTips) && r.loadingTips.length > 0
          ? r.loadingTips.map((t) => String(t))
          : DEFAULT_SITE_CONFIG.loadingTips,
      hiddenCosmeticIds: Array.isArray(r.hiddenCosmeticIds) ? r.hiddenCosmeticIds.map(String) : [],
      hiddenKioskIds: Array.isArray(r.hiddenKioskIds) ? r.hiddenKioskIds.map(String) : [],
      hiddenLevelIds: Array.isArray(r.hiddenLevelIds) ? r.hiddenLevelIds.map(String) : [],
      hiddenEventIds: Array.isArray(r.hiddenEventIds) ? r.hiddenEventIds.map(String) : [],
      hiddenLinkIds: Array.isArray(r.hiddenLinkIds) ? r.hiddenLinkIds.map(String) : [],
    };
  }, [remote.site]);

  const cosmetics = useMemo<ManagedCosmetic[]>(() => {
    const hidden = new Set(site.hiddenCosmeticIds);
    const map = new Map<string, ManagedCosmetic>();
    for (const def of DEFAULT_COSMETICS) {
      map.set(def.id, { ...def, enabled: !hidden.has(def.id) });
    }
    for (const ov of remote.cosmetics) {
      const existed = map.has(ov.id);
      map.set(ov.id, { ...ov, isOverride: existed, isCustom: !existed });
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [remote.cosmetics, site.hiddenCosmeticIds]);

  const activeCosmetics = useMemo(() => cosmetics.filter((c) => c.enabled), [cosmetics]);

  const kioskItems = useMemo<ManagedKioskItem[]>(() => {
    const hidden = new Set(site.hiddenKioskIds);
    const map = new Map<string, ManagedKioskItem>();
    for (const def of DEFAULT_KIOSK_ITEMS) {
      map.set(def.itemId, { ...def, enabled: !hidden.has(def.itemId) });
    }
    for (const ov of remote.kioskItems) {
      const existed = map.has(ov.itemId);
      map.set(ov.itemId, { ...ov, isOverride: existed, isCustom: !existed });
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [remote.kioskItems, site.hiddenKioskIds]);

  const activeKioskItems = useMemo(() => kioskItems.filter((i) => i.enabled), [kioskItems]);

  const levels = useMemo<ManagedLevelConfig[]>(() => {
    const hidden = new Set(site.hiddenLevelIds);
    const map = new Map<string, ManagedLevelConfig>();
    for (const def of DEFAULT_LEVELS) {
      map.set(def.id, { ...def, enabled: !hidden.has(def.id) });
    }
    for (const ov of remote.levels) {
      const existing = map.get(ov.id);
      if (existing) {
        map.set(ov.id, {
          ...existing,
          ...ov,
          bossPhases: existing.bossPhases,
          isOverride: true,
          isCustom: false,
        });
      } else {
        map.set(ov.id, { ...ov, isCustom: true, isOverride: false });
      }
    }
    return Array.from(map.values());
  }, [remote.levels, site.hiddenLevelIds]);

  const storyIslands = useMemo<IslandConfig[]>(() => {
    return STORY_ISLANDS.map((island) => ({
      ...island,
      levels: levels
        .filter((lvl) => lvl.mode === 'story' && lvl.islandId === island.id && lvl.enabled)
        .sort((a, b) => a.orderInIsland - b.orderInIsland),
    }));
  }, [levels]);

  const rescueIslands = useMemo<IslandConfig[]>(() => {
    return RESCUE_ISLANDS.map((island) => ({
      ...island,
      levels: levels
        .filter((lvl) => lvl.mode === 'rescue' && lvl.islandId === island.id && lvl.enabled)
        .sort((a, b) => a.orderInIsland - b.orderInIsland),
    }));
  }, [levels]);

  const events = useMemo<GameEventRecord[]>(() => {
    const hidden = new Set(site.hiddenEventIds);
    const map = new Map<string, GameEventRecord>();
    for (const def of DEFAULT_EVENTS) {
      map.set(def.id, { ...def, active: !hidden.has(def.id) });
    }
    for (const ov of remote.events) {
      const existed = map.has(ov.id);
      map.set(ov.id, { ...ov, isOverride: existed, isCustom: !existed });
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [remote.events, site.hiddenEventIds]);

  const activeEvents = useMemo(() => events.filter((e) => e.active), [events]);

  const communityLinks = useMemo<CommunityLinkRecord[]>(() => {
    const hidden = new Set(site.hiddenLinkIds);
    const map = new Map<string, CommunityLinkRecord>();
    for (const def of DEFAULT_COMMUNITY_LINKS) {
      map.set(def.id, { ...def, enabled: !hidden.has(def.id) });
    }
    for (const ov of remote.communityLinks) {
      const existed = map.has(ov.id);
      map.set(ov.id, { ...ov, isOverride: existed, isCustom: !existed });
    }
    return Array.from(map.values()).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [remote.communityLinks, site.hiddenLinkIds]);

  const activeCommunityLinks = useMemo(
    () => communityLinks.filter((l) => l.enabled),
    [communityLinks]
  );

  const hiddenScoreIdSet = useMemo(() => {
    const s = new Set<string>();
    for (const h of remote.hiddenScores) {
      if (h.active) s.add(h.scoreId);
    }
    return s;
  }, [remote.hiddenScores]);

  const getLevelByIdLive = useCallback(
    (id: string): ManagedLevelConfig => {
      return levels.find((l) => l.id === id) || levels[0] || DEFAULT_LEVELS[0];
    },
    [levels]
  );

  const value = useMemo<GameConfigContextValue>(
    () => ({
      loaded,
      authReady,
      firebaseUser,
      isAdmin,
      adminChecking,
      site,
      cosmetics,
      activeCosmetics,
      kioskItems,
      activeKioskItems,
      levels,
      storyIslands,
      rescueIslands,
      events,
      activeEvents,
      communityLinks,
      activeCommunityLinks,
      officialLeaderboard: remote.officialLeaderboard,
      hiddenScores: remote.hiddenScores,
      hiddenScoreIdSet,
      signInAdmin,
      signOutAdmin,
      refreshConfig,
      getLevelByIdLive,
    }),
    [
      loaded,
      authReady,
      firebaseUser,
      isAdmin,
      adminChecking,
      site,
      cosmetics,
      activeCosmetics,
      kioskItems,
      activeKioskItems,
      levels,
      storyIslands,
      rescueIslands,
      events,
      activeEvents,
      communityLinks,
      activeCommunityLinks,
      remote.officialLeaderboard,
      remote.hiddenScores,
      hiddenScoreIdSet,
      signInAdmin,
      signOutAdmin,
      refreshConfig,
      getLevelByIdLive,
    ]
  );

  return <GameConfigContext.Provider value={value}>{children}</GameConfigContext.Provider>;
}

export function useGameConfig(): GameConfigContextValue {
  const ctx = useContext(GameConfigContext);
  if (!ctx) {
    throw new Error('useGameConfig must be used within GameConfigProvider');
  }
  return ctx;
}
