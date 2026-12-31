import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DAppKitProvider, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { AlertTriangle } from 'lucide-react';
import { LandscapeViewport } from './components/common/LandscapeViewport';
import {
  CustomizeModal,
  InventoryModal,
  IslandSelectModal,
  ResultsModal,
  RewardsEventsModal,
} from './components/modals/ProgressionModals';
import {
  AccountLinkModal,
  LeaderboardModal,
  MarketplaceModal,
  SettingsModal,
  SuiDiagnosticsModal,
} from './components/modals/SuiAndSystemModals';
import { AdminScreen } from './components/screens/AdminScreen';
import { ChristmasEventScreen } from './components/screens/ChristmasEventScreen';
import { GameScreen } from './components/screens/GameScreen';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { ModeSelectScreen } from './components/screens/ModeSelectScreen';
import { WorldMapScreen } from './components/screens/WorldMapScreen';
import {
  getLevelById,
  getNextUncompletedStoryLevel,
  isStoryLevelUnlocked,
  STORY_PRIMARY_LEVEL,
} from './data/levels';
import { GameConfigProvider, useGameConfig } from './services/config/GameConfigContext';
import { ManagedLevelConfig } from './services/config/types';
import {
  bindSuiWalletToPlayerAccount,
  ensurePlayerAccount,
  hasPendingOfflineSync,
  logPlayerActivity,
  recordMatchHistory,
  recordPlayerTransaction,
  syncProgressToCloud,
  unbindSuiWalletsFromPlayerAccount,
  updatePlayerAccountUsername,
} from './services/firebase/playerService';
import {
  applyRunResult,
  bindWalletToProfile,
  claimDailyReward,
  computeRunScore,
  loadProfile,
  saveProfile,
  unlockLocalCosmetic,
} from './services/storage/gameSave';
import { dAppKit, fetchLiveSuiBalance, isValidSuiAddress } from './services/sui/dappKit';
import { clearZkLoginSession, completeZkLoginFromUrlHash } from './services/sui/zklogin';
import {
  CloudSyncStatus,
  GameMode,
  PlayerProfile,
  PlayerSettings,
  RunResult,
  ScreenId,
} from './types/game';
import { LevelConfig } from './types/levels';
import { ConfigStatusResponse } from './types/sui';
import { soundFx } from './utils/audio';

type ActiveModal =
  | null
  | 'islandSelect'
  | 'marketplace'
  | 'inventory'
  | 'leaderboard'
  | 'settings'
  | 'rewards'
  | 'events'
  | 'customize'
  | 'accountLink'
  | 'diagnostics';

function LofiQuestShell() {
  const walletConn = useWalletConnection();
  const kit = useDAppKit();
  const {
    site,
    activeCosmetics,
    authReady,
    firebaseUser,
    isAdmin,
    signInGooglePopup,
    signInGoogleRedirect,
    redirectAuthUser,
    redirectAuthError,
    clearRedirectAuthState,
    signOutUser,
  } = useGameConfig();

  const [screen, setScreen] = useState<ScreenId>(() => {
    if (typeof window === 'undefined') return 'loading';
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      return 'admin';
    }
    return 'loading';
  });
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [syncStatus, setSyncStatus] = useState<CloudSyncStatus>('local');
  const [activeLevel, setActiveLevel] = useState<LevelConfig>(STORY_PRIMARY_LEVEL);
  const [runAttemptKey, setRunAttemptKey] = useState(1);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatusResponse | null>(null);
  const [liveSuiBalance, setLiveSuiBalance] = useState<string | null>(null);
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;
  const syncTimerRef = useRef<number | null>(null);
  const sessionHydratedUidRef = useRef<string | null>(null);

  const runCloudSyncNow = useCallback(async (targetProfile?: PlayerProfile) => {
    const snap = targetProfile || profileRef.current;
    if (!snap.uid || !snap.playerId) {
      setSyncStatus('local');
      return;
    }
    if (snap.accountStatus === 'suspended') {
      setSyncStatus('suspended');
      return;
    }
    setSyncStatus('syncing');
    const res = await syncProgressToCloud(snap.uid, snap.playerId, snap);
    if (res.ok) {
      if (res.mergedProfile) {
        profileRef.current = res.mergedProfile;
        saveProfile(res.mergedProfile);
        setProfile(res.mergedProfile);
      } else if (res.syncVersion) {
        setProfile((prev) => {
          const next = {
            ...prev,
            syncVersion: res.syncVersion,
            lastSyncedAt: new Date().toISOString(),
          };
          saveProfile(next);
          return next;
        });
      }
      setSyncStatus('synced');
      return;
    }
    if (res.suspended) {
      setProfile((prev) => {
        const next: PlayerProfile = { ...prev, accountStatus: 'suspended' };
        saveProfile(next);
        return next;
      });
      setSyncStatus('suspended');
      return;
    }
    setSyncStatus(res.offline ? 'offline' : 'error');
  }, []);

  const scheduleCloudSync = useCallback(
    (nextProfile: PlayerProfile) => {
      if (!nextProfile.uid || !nextProfile.playerId) {
        setSyncStatus('local');
        return;
      }
      if (nextProfile.accountStatus === 'suspended') {
        setSyncStatus('suspended');
        return;
      }
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
      setSyncStatus('syncing');
      syncTimerRef.current = window.setTimeout(() => {
        syncTimerRef.current = null;
        void runCloudSyncNow(profileRef.current);
      }, 1600);
    },
    [runCloudSyncNow]
  );

  // Sync audio preferences (SFX + ambient music)
  useEffect(() => {
    soundFx.configure(
      profile.settings.soundEnabled,
      profile.settings.sfxVolume,
      profile.settings.musicVolume
    );
  }, [profile.settings.soundEnabled, profile.settings.sfxVolume, profile.settings.musicVolume]);

  // Unlock Web Audio & start gentle ambient lo-fi loop on first user gesture
  useEffect(() => {
    const onFirstGesture = () => {
      soundFx.unlock();
      soundFx.setMusicActive(true);
    };
    window.addEventListener('pointerdown', onFirstGesture, { once: true });
    window.addEventListener('keydown', onFirstGesture, { once: true });
    return () => {
      window.removeEventListener('pointerdown', onFirstGesture);
      window.removeEventListener('keydown', onFirstGesture);
      soundFx.setMusicActive(false);
    };
  }, []);

  // Retry queued offline cloud saves as soon as connectivity returns
  useEffect(() => {
    const onOnline = () => {
      const p = profileRef.current;
      if (p.uid && p.playerId && hasPendingOfflineSync()) {
        void runCloudSyncNow(p);
      }
    };
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('online', onOnline);
      if (syncTimerRef.current) window.clearTimeout(syncTimerRef.current);
    };
  }, [runCloudSyncNow]);

  // Hydrate player cloud account when an existing Firebase Google session is restored on reload
  useEffect(() => {
    if (!authReady) return;
    if (!firebaseUser) {
      sessionHydratedUidRef.current = null;
      if (profileRef.current.uid) {
        setSyncStatus('local');
      }
      return;
    }
    if (sessionHydratedUidRef.current === firebaseUser.uid) return;
    sessionHydratedUidRef.current = firebaseUser.uid;

    void ensurePlayerAccount(firebaseUser, profileRef.current)
      .then(({ account, mergedProfile }) => {
        profileRef.current = mergedProfile;
        saveProfile(mergedProfile);
        setProfile(mergedProfile);
        setSyncStatus(account.status === 'suspended' ? 'suspended' : 'synced');
      })
      .catch(() => {
        setSyncStatus('error');
      });
  }, [authReady, firebaseUser]);

  // Close active modal with Escape
  useEffect(() => {
    if (!activeModal) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setActiveModal(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal]);

  // Fetch server config status & strip any stale OAuth hash fragment
  useEffect(() => {
    fetch('/api/config-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigStatusResponse | null) => {
        if (data) setConfigStatus(data);
      })
      .catch(() => {});

    void completeZkLoginFromUrlHash();
  }, []);

  // Sync wallet connection from dApp Kit if active without clobbering Google auth
  useEffect(() => {
    if (walletConn.isConnected && walletConn.account?.address) {
      const addr = walletConn.account.address;
      if (!isValidSuiAddress(addr)) return;
      setProfile((prev) => {
        if (prev.walletAddress === addr) return prev;
        const next = bindWalletToProfile(prev, 'wallet', addr);
        if (next.uid && next.playerId) {
          void bindSuiWalletToPlayerAccount(next.uid, next.playerId, 'wallet', addr);
        }
        return next;
      });
    }
  }, [walletConn.isConnected, walletConn.account?.address]);

  // Fetch live onchain SUI balance whenever an active Sui/zkLogin address exists
  useEffect(() => {
    const addr = profile.walletAddress || profile.zkLoginAddress;
    if (!addr) {
      setLiveSuiBalance(null);
      return;
    }
    let cancelled = false;
    fetchLiveSuiBalance(addr).then((res) => {
      if (!cancelled) {
        setLiveSuiBalance(res.ok ? res.suiFormatted : 'RPC Err');
      }
    });
    return () => {
      cancelled = true;
    };
  }, [profile.walletAddress, profile.zkLoginAddress]);

  const handleLoadingComplete = useCallback(() => {
    setScreen((prev) => (prev === 'loading' ? 'login' : prev));
  }, []);

  // Complete Google redirect sign-in (iPhone Safari standalone / redirect fallback)
  useEffect(() => {
    if (!redirectAuthUser) return;
    const isGuestUpgrade = !profileRef.current.uid;
    sessionHydratedUidRef.current = redirectAuthUser.uid;
    void ensurePlayerAccount(redirectAuthUser, profileRef.current, {
      isExplicitGuestUpgrade: isGuestUpgrade,
    })
      .then(({ account, mergedProfile }) => {
        profileRef.current = mergedProfile;
        saveProfile(mergedProfile);
        setProfile(mergedProfile);
        setSyncStatus(account.status === 'suspended' ? 'suspended' : 'synced');
        if (isGuestUpgrade && mergedProfile.uid && mergedProfile.playerId) {
          void runCloudSyncNow(mergedProfile);
        }
        setScreen((prev) => (prev === 'loading' || prev === 'login' ? 'lobby' : prev));
      })
      .catch(() => {
        setSyncStatus('error');
      })
      .finally(() => {
        clearRedirectAuthState();
      });
  }, [clearRedirectAuthState, redirectAuthUser, runCloudSyncNow]);

  const handleGoogleSignIn = useCallback(async (): Promise<{
    ok: boolean;
    canRetryRedirect?: boolean;
    error?: string;
  }> => {
    const authRes = await signInGooglePopup();
    if (authRes.redirected) {
      return { ok: true };
    }
    if (!authRes.ok || !authRes.user) {
      return { ok: false, canRetryRedirect: authRes.canRetryRedirect, error: authRes.error };
    }
    try {
      const isGuestUpgrade = !profileRef.current.uid;
      sessionHydratedUidRef.current = authRes.user.uid;
      const { account, mergedProfile } = await ensurePlayerAccount(
        authRes.user,
        profileRef.current,
        { isExplicitGuestUpgrade: isGuestUpgrade }
      );
      profileRef.current = mergedProfile;
      saveProfile(mergedProfile);
      setProfile(mergedProfile);
      setSyncStatus(account.status === 'suspended' ? 'suspended' : 'synced');
      if (isGuestUpgrade && mergedProfile.uid && mergedProfile.playerId) {
        // Persist merged guest progress straight away
        void runCloudSyncNow(mergedProfile);
      }
      setScreen('lobby');
      return { ok: true };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not load your player profile.';
      return { ok: false, error: msg };
    }
  }, [runCloudSyncNow, signInGooglePopup]);

  const handleRename = (name: string) => {
    setProfile((prev) => {
      const next = { ...prev, name };
      profileRef.current = next;
      saveProfile(next);
      if (next.uid && next.playerId) {
        void updatePlayerAccountUsername(next.uid, next.playerId, name);
        scheduleCloudSync(next);
      }
      return next;
    });
  };

  const resolvePlayableLevel = (level: LevelConfig): LevelConfig => {
    const managed = level as ManagedLevelConfig;
    if (managed.isCustom && managed.templateLevelId) {
      const tpl = getLevelById(managed.templateLevelId);
      return {
        ...tpl,
        code: level.code,
        title: level.title,
        subtitle: level.subtitle,
        storyIntro: level.storyIntro,
        objectiveTitle: level.objectiveTitle,
        endingText: level.endingText,
        rewardCoins: level.rewardCoins,
        rewardXp: level.rewardXp,
      };
    }
    return level;
  };

  const handleStartMode = (mode: GameMode) => {
    if (mode === 'rescue') {
      setLastResult(null);
      setScreen('christmasEvent');
      const p = profileRef.current;
      if (p.uid && p.playerId) {
        void logPlayerActivity({
          uid: p.uid,
          playerId: p.playerId,
          eventType: 'game_started',
          summary: 'Entered Rescue Mode: The Last Christmas Gift.',
          mode: 'rescue',
          levelId: 'christmas-event',
        });
      }
      return;
    }
    setLastResult(null);
    setScreen('worldMap');
  };

  const handlePlayLevel = (level: LevelConfig) => {
    const managed = level as ManagedLevelConfig;
    if (
      !managed.isCustom &&
      level.mode === 'story' &&
      !isStoryLevelUnlocked(level.id, profile.completedLevelIds)
    ) {
      return;
    }
    setActiveModal(null);
    const resolved = resolvePlayableLevel(level);
    setActiveLevel(resolved);
    setLastResult(null);
    setRunAttemptKey((k) => k + 1);
    setScreen('gameplay');
    const p = profileRef.current;
    if (p.uid && p.playerId) {
      void logPlayerActivity({
        uid: p.uid,
        playerId: p.playerId,
        eventType: 'game_started',
        summary: `Started ${resolved.code}: ${resolved.title}.`,
        mode: resolved.mode,
        levelId: resolved.id,
      });
    }
  };

  const handleRunComplete = useCallback(
    (result: RunResult) => {
      setLastResult(result);
      const next = applyRunResult(profileRef.current, result);
      profileRef.current = next;
      setProfile(next);

      if (next.uid && next.playerId) {
        const score = computeRunScore(result);
        void recordMatchHistory({
          uid: next.uid,
          playerId: next.playerId,
          playerName: next.name,
          result,
        });
        void logPlayerActivity({
          uid: next.uid,
          playerId: next.playerId,
          eventType: result.won ? 'game_completed' : 'game_failed',
          summary: `${result.won ? 'Cleared' : 'Failed'} ${result.levelName} (+${result.coinsEarned} coins, +${result.xpEarned} XP).`,
          mode: result.mode,
          levelId: result.levelId,
          score,
          coinsDelta: result.coinsEarned,
        });
        scheduleCloudSync(next);
      }
    },
    [scheduleCloudSync]
  );

  const handleUpdateSettings = (nextSettings: PlayerSettings) => {
    setProfile((prev) => {
      const next = { ...prev, settings: nextSettings };
      profileRef.current = next;
      saveProfile(next);
      scheduleCloudSync(next);
      return next;
    });
  };

  const handleDisconnectAccount = async () => {
    const prev = profileRef.current;
    if (prev.uid && prev.playerId) {
      void logPlayerActivity({
        uid: prev.uid,
        playerId: prev.playerId,
        eventType: 'logout',
        summary: 'Signed out of Google account.',
        mode: 'system',
      });
    }
    clearZkLoginSession();
    try {
      await kit.disconnectWallet();
    } catch {
      // Ignore if no standard wallet active
    }
    if (prev.uid) {
      try {
        await signOutUser();
      } catch {
        // Ignore sign-out errors
      }
    } else if (prev.uid && prev.playerId) {
      void unbindSuiWalletsFromPlayerAccount(prev.uid, prev.playerId);
    }

    sessionHydratedUidRef.current = null;
    setSyncStatus('local');
    setProfile((curr) => {
      const next: PlayerProfile = {
        ...curr,
        authProvider: 'guest',
        walletAddress: null,
        zkLoginAddress: null,
        uid: null,
        playerId: null,
        email: null,
        photoUrl: null,
        accountStatus: 'active',
        syncVersion: 0,
        lastSyncedAt: null,
      };
      profileRef.current = next;
      saveProfile(next);
      return next;
    });
  };

  const handleZkLoginSuccess = (address: string, displayName?: string) => {
    if (!isValidSuiAddress(address)) return;
    setProfile((prev) => {
      let next = bindWalletToProfile(prev, 'zklogin', address);
      if (displayName && (prev.name === 'LofiExplorer' || prev.name.startsWith('Guest'))) {
        const cleanName = displayName.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20);
        if (cleanName) {
          next = { ...next, name: cleanName };
          saveProfile(next);
        }
      }
      profileRef.current = next;
      if (next.uid && next.playerId) {
        void bindSuiWalletToPlayerAccount(next.uid, next.playerId, 'zklogin', address);
      }
      return next;
    });
    setScreen('lobby');
  };

  const handleUnlockCosmetic = (skinId: string) => {
    const prevCoins = profileRef.current.coins;
    const res = unlockLocalCosmetic(profileRef.current, skinId, activeCosmetics);
    profileRef.current = res.profile;
    setProfile(res.profile);
    if (res.success && res.profile.uid && res.profile.playerId) {
      const spent = Math.max(0, prevCoins - res.profile.coins);
      if (spent > 0) {
        void logPlayerActivity({
          uid: res.profile.uid,
          playerId: res.profile.playerId,
          eventType: 'item_unlocked',
          summary: res.message,
          mode: 'system',
          coinsDelta: -spent,
        });
        void recordPlayerTransaction({
          uid: res.profile.uid,
          playerId: res.profile.playerId,
          txType: 'cosmetic_unlock',
          amount: spent,
          currency: 'COINS',
          itemId: skinId,
          status: 'recorded',
        });
      }
      scheduleCloudSync(res.profile);
    }
    return { success: res.success, message: res.message };
  };

  const handleClaimDaily = () => {
    const res = claimDailyReward(profileRef.current, site.dailyRewards);
    profileRef.current = res.profile;
    setProfile(res.profile);
    if (res.claimed && res.profile.uid && res.profile.playerId) {
      void logPlayerActivity({
        uid: res.profile.uid,
        playerId: res.profile.playerId,
        eventType: 'reward_claimed',
        summary: res.message,
        mode: 'system',
        coinsDelta: res.rewardCoins,
      });
      void recordPlayerTransaction({
        uid: res.profile.uid,
        playerId: res.profile.playerId,
        txType: 'daily_reward',
        amount: res.rewardCoins,
        currency: 'COINS',
        itemId: `daily-day-${res.profile.claimedDailyDay}`,
        status: 'recorded',
      });
      scheduleCloudSync(res.profile);
    }
    return { claimed: res.claimed, message: res.message };
  };

  if (screen === 'admin') {
    return (
      <div className="w-screen h-screen overflow-hidden">
        <AdminScreen onBack={() => setScreen('lobby')} />
      </div>
    );
  }

  return (
    <LandscapeViewport>
      {profile.accountStatus === 'suspended' && screen !== 'loading' && (
        <div className="absolute top-2 left-1/2 -translate-x-1/2 z-[60] max-w-md w-[92%] rounded-xl bg-rose-700/95 border-2 border-rose-200 px-3 py-2 text-xs font-bold text-white shadow-xl flex items-center gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 text-amber-200" />
          <span>
            Account {profile.playerId || ''} is currently suspended. Cloud progress saving is paused.
          </span>
        </div>
      )}

      {screen === 'loading' && <LoadingScreen onComplete={handleLoadingComplete} />}

      {screen === 'login' && (
        <LoginScreen
          onGoogleSignIn={handleGoogleSignIn}
          onGoogleRedirectSignIn={signInGoogleRedirect}
          redirectAuthError={redirectAuthError}
          onPlayAsGuest={() => setScreen('lobby')}
          onBackToLoading={() => setScreen('loading')}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onStartAdventure={() => setScreen('modeSelect')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenInventory={() => setActiveModal('inventory')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenRewards={(tab) => setActiveModal(tab === 'events' ? 'events' : 'rewards')}
          onOpenCustomize={() => setActiveModal('customize')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
        />
      )}

      {screen === 'modeSelect' && (
        <ModeSelectScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onSelectMode={handleStartMode}
          onBackToLobby={() => setScreen('lobby')}
          onOpenIslandSelect={() => setScreen('worldMap')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
        />
      )}

      {screen === 'worldMap' && (
        <WorldMapScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onPlayLevel={handlePlayLevel}
          onBack={() => setScreen('modeSelect')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
        />
      )}

      {screen === 'christmasEvent' && (
        <ChristmasEventScreen
          profile={profile}
          onExit={() => setScreen('modeSelect')}
        />
      )}

      {screen === 'gameplay' && (
        <GameScreen
          profile={profile}
          level={activeLevel}
          liveSuiBalance={liveSuiBalance}
          runAttemptKey={runAttemptKey}
          hasResult={Boolean(lastResult)}
          settingsOpen={activeModal === 'settings'}
          onRunComplete={handleRunComplete}
          onRestart={() => {
            setLastResult(null);
            setRunAttemptKey((k) => k + 1);
          }}
          onExitToModes={() => {
            setLastResult(null);
            setScreen('modeSelect');
          }}
          onOpenSettings={() => setActiveModal('settings')}
        />
      )}

      {/* Post-Run Results Overlay */}
      {screen === 'gameplay' && lastResult && (
        <ResultsModal
          result={lastResult}
          profile={profile}
          onRetry={() => {
            setLastResult(null);
            setRunAttemptKey((k) => k + 1);
          }}
          onNextLevel={(nextLevel) => handlePlayLevel(nextLevel)}
          onSwitchMode={() => {
            if (lastResult.mode === 'story') {
              setLastResult(null);
              setScreen('christmasEvent');
              return;
            }
            handlePlayLevel(getNextUncompletedStoryLevel(profile.completedLevelIds));
          }}
          onReturnToModes={() => {
            setLastResult(null);
            setScreen('modeSelect');
          }}
          onReturnLobby={() => {
            setLastResult(null);
            setScreen('lobby');
          }}
        />
      )}

      {/* System & Progression Modals */}
      {activeModal === 'islandSelect' && (
        <IslandSelectModal
          profile={profile}
          onPlayLevel={handlePlayLevel}
          onOpenRescueEvent={() => {
            setActiveModal(null);
            setScreen('christmasEvent');
          }}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'inventory' && (
        <InventoryModal profile={profile} onClose={() => setActiveModal(null)} />
      )}

      {(activeModal === 'rewards' || activeModal === 'events') && (
        <RewardsEventsModal
          profile={profile}
          initialTab={activeModal === 'events' ? 'events' : 'daily'}
          onClaimDaily={handleClaimDaily}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'customize' && (
        <CustomizeModal
          profile={profile}
          onSelectOrUnlockSkin={handleUnlockCosmetic}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'marketplace' && (
        <MarketplaceModal
          profile={profile}
          onUnlockLocalCosmetic={handleUnlockCosmetic}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'leaderboard' && (
        <LeaderboardModal onClose={() => setActiveModal(null)} />
      )}

      {activeModal === 'settings' && (
        <SettingsModal
          profile={profile}
          syncStatus={syncStatus}
          isAdmin={isAdmin}
          onUpdateSettings={handleUpdateSettings}
          onOpenAccountLink={() => setActiveModal('accountLink')}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          onOpenAdmin={() => {
            setActiveModal(null);
            setScreen('admin');
          }}
          onForceCloudSync={() => void runCloudSyncNow()}
          onDisconnectAccount={() => void handleDisconnectAccount()}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'accountLink' && (
        <AccountLinkModal
          profile={profile}
          configStatus={configStatus}
          onSignInGoogle={handleGoogleSignIn}
          onUpgradeToWallet={(addr) => {
            if (!isValidSuiAddress(addr)) return;
            setProfile((prev) => {
              const next = bindWalletToProfile(prev, 'wallet', addr);
              if (next.uid && next.playerId) {
                void bindSuiWalletToPlayerAccount(next.uid, next.playerId, 'wallet', addr);
              }
              return next;
            });
          }}
          onUpgradeToZkLogin={(addr, displayName) => {
            handleZkLoginSuccess(addr, displayName);
          }}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'diagnostics' && (
        <SuiDiagnosticsModal
          configStatus={configStatus}
          onClose={() => setActiveModal(null)}
        />
      )}
    </LandscapeViewport>
  );
}

export default function App() {
  return (
    <DAppKitProvider dAppKit={dAppKit}>
      <GameConfigProvider>
        <LofiQuestShell />
      </GameConfigProvider>
    </DAppKitProvider>
  );
}
