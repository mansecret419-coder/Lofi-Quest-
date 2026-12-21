import React, { useCallback, useEffect, useRef, useState } from 'react';
import { DAppKitProvider, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
import { LandscapeViewport } from './components/common/LandscapeViewport';
import { ElderBriefingModal } from './components/modals/ElderBriefingModal';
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
import { CommunityHubScreen } from './components/screens/CommunityHubScreen';
import { CtTranslatorScreen } from './components/screens/CtTranslatorScreen';
import { FrostpeakFieldKitScreen } from './components/screens/FrostpeakFieldKitScreen';
import { FrostpeakRescueEntryScreen } from './components/screens/FrostpeakRescueEntryScreen';
import { FrostpeakRescueExpeditionScreen } from './components/screens/FrostpeakRescueExpeditionScreen';
import { GameScreen } from './components/screens/GameScreen';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { MemeStudioScreen } from './components/screens/MemeStudioScreen';
import { ModeSelectScreen } from './components/screens/ModeSelectScreen';
import { SurvivalGameScreen, SurvivalSyncState } from './components/screens/SurvivalGameScreen';
import { SurvivalSelectScreen } from './components/screens/SurvivalSelectScreen';
import { WorldMapScreen } from './components/screens/WorldMapScreen';
import { getLevelById, RESCUE_PRIMARY_LEVEL, STORY_PRIMARY_LEVEL } from './data/levels';
import {
  ApiHttpError,
  claimServerDailyReward,
  claimServerPendingRewards,
  completeSurvivalRun,
  confirmWalletSwitch,
  createIdempotencyKey,
  disconnectToFreshGuestSession,
  ensureGuestSession,
  enterRescueEvent,
  fetchRescueNpcAssets,
  fetchRescueStatus,
  fetchSessionMe,
  requestWalletChallenge,
  saveRescueExpeditionPatch,
  startStoryRun,
  startSurvivalRun,
  syncStoryComplete,
  unlockServerCosmetic,
  updateServerProfileName,
  verifyWalletChallenge,
} from './services/rescue/rescueApi';
import {
  loadProfile,
  mergeServerSnapshotIntoProfile,
  saveProfile,
  upgradeGuestAccount,
} from './services/storage/gameSave';
import { dAppKit, fetchLiveSuiBalance } from './services/sui/dappKit';
import { completeZkLoginFromUrlHash } from './services/sui/zklogin';
import { GameMode, PlayerProfile, PlayerSettings, RunResult, RunSyncStatus, ScreenId } from './types/game';
import { LevelConfig } from './types/levels';
import {
  PlayerServerSnapshot,
  RescueEventStatus,
  RescueExpeditionState,
  RescueNpcAssetMap,
  RescueRewardConfig,
  WalletAccountSummary,
} from './types/rescue';
import { ConfigStatusResponse } from './types/sui';
import type { SurvivalBattlegroundId, SurvivalRunResult } from './types/survival';
import { soundFx } from './utils/audio';

export interface WalletSwitchPrompt {
  switchToken: string;
  walletAddress: string;
  guestSummary: WalletAccountSummary;
  existingWalletSummary: WalletAccountSummary;
  message: string;
}

export interface WalletBindOutcome {
  ok: boolean;
  requiresConfirmation?: boolean;
  switchPrompt?: WalletSwitchPrompt;
  message?: string;
}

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

  const [screen, setScreen] = useState<ScreenId>('loading');
  const [previousScreen, setPreviousScreen] = useState<'lobby' | 'modeSelect'>('modeSelect');
  const [launchOrigin, setLaunchOrigin] = useState<'modeSelect' | 'worldMap'>('worldMap');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [activeLevel, setActiveLevel] = useState<LevelConfig>(STORY_PRIMARY_LEVEL);
  const [runAttemptKey, setRunAttemptKey] = useState(1);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatusResponse | null>(null);
  const [liveSuiBalance, setLiveSuiBalance] = useState<string | null>(null);
  const [rescueEvent, setRescueEvent] = useState<RescueEventStatus | null>(null);
  const [rescueState, setRescueState] = useState<RescueExpeditionState | null>(null);
  const [rewardConfig, setRewardConfig] = useState<RescueRewardConfig | null>(null);
  const [npcAssets, setNpcAssets] = useState<Partial<RescueNpcAssetMap>>({});
  const [elderBriefingOpen, setElderBriefingOpen] = useState(false);
  const entryPurchaseInFlightRef = useRef<string | null>(null);
  const [activeRunIdempotencyKey, setActiveRunIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey('run')
  );
  const [runSyncStatus, setRunSyncStatus] = useState<RunSyncStatus>({ state: 'idle' });
  const [survivalArenaId, setSurvivalArenaId] = useState<SurvivalBattlegroundId>('frostpeak_island');
  const [survivalAttemptKey, setSurvivalAttemptKey] = useState(1);
  const [survivalResult, setSurvivalResult] = useState<SurvivalRunResult | null>(null);
  const [survivalSyncState, setSurvivalSyncState] = useState<SurvivalSyncState>({ state: 'idle' });
  const [survivalIdempotencyKey, setSurvivalIdempotencyKey] = useState<string>(() =>
    createIdempotencyKey('srv')
  );
  const [zkLoginClientOnlyNotice, setZkLoginClientOnlyNotice] = useState<string | null>(null);
  const [pendingClaimContext, setPendingClaimContext] = useState<{
    returnScreen: ScreenId;
    keepResultsModal: boolean;
  } | null>(null);
  const [claimFeedbackNotice, setClaimFeedbackNotice] = useState<string | null>(null);
  const [claimingPendingRewards, setClaimingPendingRewards] = useState(false);
  const [claimRetryNeeded, setClaimRetryNeeded] = useState(false);

  const claimIdempotencyKeyRef = useRef<string | null>(null);
  const claimInFlightRef = useRef<Promise<{
    ok: boolean;
    authRequired?: boolean;
    message?: string;
  }> | null>(null);
  const sessionInitPromiseRef = useRef<Promise<boolean> | null>(null);
  const hadAuthenticatedSessionRef = useRef(false);
  const activeStoryRunRef = useRef<{
    runId: string;
    levelId: string;
    mode: 'story' | 'rescue';
    attemptKey: number;
  } | null>(null);
  const storyRunStartPromiseRef = useRef<Promise<string | null> | null>(null);
  const activeStoryRunErrorRef = useRef<string | null>(null);
  const activeSurvivalRunRef = useRef<{
    runId: string;
    battlegroundId: SurvivalBattlegroundId;
    attemptKey: number;
  } | null>(null);
  const survivalRunStartPromiseRef = useRef<Promise<string | null> | null>(null);
  const survivalRunStartErrorRef = useRef<string | null>(null);

  const initializeGuestSession = useCallback((): Promise<boolean> => {
    if (sessionInitPromiseRef.current) {
      return sessionInitPromiseRef.current;
    }
    const promise = ensureGuestSession()
      .then((session) => {
        setRescueEvent(session.event);
        setRewardConfig(session.rewardConfig);
        if (session.player) {
          hadAuthenticatedSessionRef.current = true;
          setRescueState(session.player.rescue);
          setProfile((prev) => mergeServerSnapshotIntoProfile(prev, session.player!));
          return true;
        }
        return false;
      })
      .catch(() => false)
      .finally(() => {
        if (sessionInitPromiseRef.current === promise) {
          sessionInitPromiseRef.current = null;
        }
      });

    sessionInitPromiseRef.current = promise;
    return promise;
  }, []);

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(profile.settings.soundEnabled, profile.settings.sfxVolume);
  }, [profile.settings.soundEnabled, profile.settings.sfxVolume]);

  // Bootstrap server session (authoritative Coin ledger initialized at 0), fetch config status & check zkLogin redirect hash
  useEffect(() => {
    let active = true;
    void initializeGuestSession();

    fetchRescueNpcAssets()
      .then((res) => {
        if (active && res?.assets) {
          setNpcAssets(res.assets);
        }
      })
      .catch(() => {});

    fetch('/api/config-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigStatusResponse | null) => {
        if (active && data) setConfigStatus(data);
      })
      .catch(() => {});

    completeZkLoginFromUrlHash().then((zkResult) => {
      if (active && zkResult) {
        setProfile((prev) => upgradeGuestAccount(prev, zkResult.provider, zkResult.address));
        setZkLoginClientOnlyNotice(
          'zkLogin preview derived a local address only — server-side zkLogin JWT verification is incomplete. Your server Coins & Rescue Mode record remain tied to your Guest or signed Sui Wallet session.'
        );
        setScreen('lobby');
      }
    });

    return () => {
      active = false;
    };
  }, []);

  // Issue a server-tracked stage run whenever Story/Rescue gameplay starts or restarts
  useEffect(() => {
    if (screen !== 'gameplay') {
      activeStoryRunRef.current = null;
      activeStoryRunErrorRef.current = null;
      storyRunStartPromiseRef.current = null;
      return;
    }

    let cancelled = false;
    activeStoryRunRef.current = null;
    activeStoryRunErrorRef.current = null;

    let promise: Promise<string | null> | null = null;
    promise = (async (): Promise<string | null> => {
      try {
        if (sessionInitPromiseRef.current) {
          await sessionInitPromiseRef.current;
        } else if (!hadAuthenticatedSessionRef.current) {
          await initializeGuestSession();
        }

        let started: Awaited<ReturnType<typeof startStoryRun>>;
        try {
          started = await startStoryRun({
            levelId: activeLevel.id,
            mode: activeLevel.mode,
          });
        } catch (err) {
          if (err instanceof ApiHttpError && err.status === 401) {
            const ok = await initializeGuestSession();
            if (!ok) throw err;
            started = await startStoryRun({
              levelId: activeLevel.id,
              mode: activeLevel.mode,
            });
          } else {
            throw err;
          }
        }

        if (!cancelled) {
          activeStoryRunRef.current = {
            runId: started.runId,
            levelId: started.levelId,
            mode: started.mode,
            attemptKey: runAttemptKey,
          };
          activeStoryRunErrorRef.current = null;
        }
        return started.runId;
      } catch (err) {
        if (!cancelled) {
          activeStoryRunRef.current = null;
          activeStoryRunErrorRef.current =
            err instanceof Error
              ? err.message
              : 'Server run tracking failed to initialize when starting this stage.';
        }
        return null;
      } finally {
        if (storyRunStartPromiseRef.current === promise) {
          storyRunStartPromiseRef.current = null;
        }
      }
    })();

    storyRunStartPromiseRef.current = promise;
    return () => {
      cancelled = true;
    };
  }, [screen, activeLevel.id, activeLevel.mode, runAttemptKey, initializeGuestSession]);

  // Issue a server-tracked Survival run whenever entering or restarting an arena
  useEffect(() => {
    if (screen !== 'survivalGameplay') {
      activeSurvivalRunRef.current = null;
      survivalRunStartErrorRef.current = null;
      survivalRunStartPromiseRef.current = null;
      return;
    }

    let cancelled = false;
    activeSurvivalRunRef.current = null;
    survivalRunStartErrorRef.current = null;

    let promise: Promise<string | null> | null = null;
    promise = (async (): Promise<string | null> => {
      try {
        if (sessionInitPromiseRef.current) {
          await sessionInitPromiseRef.current;
        } else if (!hadAuthenticatedSessionRef.current) {
          await initializeGuestSession();
        }

        let started: Awaited<ReturnType<typeof startSurvivalRun>>;
        try {
          started = await startSurvivalRun(survivalArenaId);
        } catch (err) {
          if (err instanceof ApiHttpError && err.status === 401) {
            const ok = await initializeGuestSession();
            if (!ok) throw err;
            started = await startSurvivalRun(survivalArenaId);
          } else {
            throw err;
          }
        }

        if (!cancelled) {
          activeSurvivalRunRef.current = {
            runId: started.runId,
            battlegroundId: started.battlegroundId,
            attemptKey: survivalAttemptKey,
          };
          survivalRunStartErrorRef.current = null;
        }
        return started.runId;
      } catch (err) {
        if (!cancelled) {
          activeSurvivalRunRef.current = null;
          survivalRunStartErrorRef.current =
            err instanceof Error
              ? err.message
              : 'Survival server tracking failed to start for this run.';
        }
        return null;
      } finally {
        if (survivalRunStartPromiseRef.current === promise) {
          survivalRunStartPromiseRef.current = null;
        }
      }
    })();

    survivalRunStartPromiseRef.current = promise;
    return () => {
      cancelled = true;
    };
  }, [screen, survivalArenaId, survivalAttemptKey, initializeGuestSession]);

  // Keep local UI display aware if dApp Kit already holds a verified wallet session address;
  // never auto-bind an unverified address to a different server record without personal message signature.
  useEffect(() => {
    if (walletConn.isConnected && walletConn.account?.address) {
      const addr = walletConn.account.address.toLowerCase();
      if (profile.walletAddress && profile.walletAddress.toLowerCase() === addr && profile.authProvider === 'wallet') {
        return;
      }
    }
  }, [walletConn.isConnected, walletConn.account?.address, profile.walletAddress, profile.authProvider]);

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

  const handleRename = (name: string) => {
    setProfile((prev) => {
      const next = { ...prev, name };
      saveProfile(next);
      return next;
    });
    updateServerProfileName(name)
      .then((res) => {
        setRescueEvent(res.event);
        setRescueState(res.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
      })
      .catch(() => {});
  };

  const handleOpenWorldMap = (from: 'lobby' | 'modeSelect') => {
    setPreviousScreen(from);
    setScreen('worldMap');
  };

  const handleStartMode = (mode: GameMode) => {
    const target = mode === 'story' ? STORY_PRIMARY_LEVEL : RESCUE_PRIMARY_LEVEL;
    setLaunchOrigin('modeSelect');
    setActiveLevel(target);
    setLastResult(null);
    setRunSyncStatus({ state: 'idle' });
    setActiveRunIdempotencyKey(createIdempotencyKey('run'));
    setRunAttemptKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handlePlayLevel = (level: LevelConfig, origin: 'modeSelect' | 'worldMap' = 'worldMap') => {
    setActiveModal(null);
    setLaunchOrigin(origin);
    setActiveLevel(level);
    setLastResult(null);
    setRunSyncStatus({ state: 'idle' });
    setActiveRunIdempotencyKey(createIdempotencyKey('run'));
    setRunAttemptKey((k) => k + 1);
    setScreen('gameplay');
  };

  const claimPendingRewardsFlow = useCallback(async (fromResultsModal = false) => {
    if (claimInFlightRef.current) {
      return claimInFlightRef.current;
    }

    if (!claimIdempotencyKeyRef.current) {
      claimIdempotencyKeyRef.current = createIdempotencyKey('claim');
    }
    const claimKey = claimIdempotencyKeyRef.current;

    setClaimingPendingRewards(true);
    if (fromResultsModal) {
      setRunSyncStatus((prev) => ({
        ...prev,
        state: 'syncing',
      }));
    }

    let promise: Promise<{
      ok: boolean;
      authRequired?: boolean;
      message?: string;
    }> | null = null;
    promise = (async () => {
      try {
        const res = await claimServerPendingRewards(claimKey);
        claimIdempotencyKeyRef.current = null;
        setClaimRetryNeeded(false);
        setRescueState(res.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));

        if (res.claimedCount > 0 || res.coinsGranted > 0 || res.xpGranted > 0) {
          setClaimFeedbackNotice(
            `Claimed +${res.coinsGranted} Coins & +${res.xpGranted} XP from ${res.claimedCount} completed quest${
              res.claimedCount === 1 ? '' : 's'
            }!`
          );
        } else {
          setClaimFeedbackNotice(null);
        }

        if (fromResultsModal) {
          setRunSyncStatus((prev) => ({
            ...prev,
            state: 'synced',
            coinsGranted: res.coinsGranted,
            xpGranted: res.xpGranted,
            claimedCount: res.claimedCount,
          }));
        }
        return { ok: true as const, res };
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : 'Network error while claiming pending rewards.';
        if (err instanceof ApiHttpError && err.status === 401) {
          return { ok: false as const, authRequired: true, message: msg };
        }
        setClaimRetryNeeded(true);
        if (fromResultsModal) {
          setRunSyncStatus((prev) => ({
            ...prev,
            state: 'claim_retry',
            message:
              'Your account is signed in, but claiming pending rewards hit a network issue. Retry safely below — rewards will never duplicate.',
          }));
        } else {
          setClaimFeedbackNotice(
            'Your account is signed in, but claiming pending rewards failed due to a network error. Please retry cleanly — rewards are preserved.'
          );
        }
        return { ok: false as const, authRequired: false, message: msg };
      } finally {
        setClaimingPendingRewards(false);
        if (claimInFlightRef.current === promise) {
          claimInFlightRef.current = null;
        }
      }
    })();

    claimInFlightRef.current = promise;
    return promise;
  }, []);

  const performStorySync = useCallback(
    async (result: RunResult, idempotencyKey: string) => {
      setRunSyncStatus({ state: 'syncing' });
      try {
        if (sessionInitPromiseRef.current) {
          await sessionInitPromiseRef.current;
        }
        if (storyRunStartPromiseRef.current) {
          await storyRunStartPromiseRef.current;
        }

        const trackedRun = activeStoryRunRef.current;
        if (
          !trackedRun ||
          trackedRun.levelId !== result.levelId ||
          trackedRun.mode !== result.mode
        ) {
          throw new Error(
            activeStoryRunErrorRef.current ||
              'Server run tracking was unavailable when this stage launched. Restart the level to record rewards.'
          );
        }

        const levelCfg = getLevelById(result.levelId);
        const bonusCoins = result.won ? levelCfg.rewardCoins : 0;
        const stageCoins = Math.max(0, result.coinsEarned - bonusCoins);
        const payload = {
          idempotencyKey,
          storyRunId: trackedRun.runId,
          levelId: result.levelId,
          mode: result.mode,
          won: result.won,
          stageCoins,
          suiShardsEarned: result.suiShardsEarned,
          durationSec: result.durationSec,
        };

        let res: Awaited<ReturnType<typeof syncStoryComplete>>;
        try {
          res = await syncStoryComplete(payload);
        } catch (firstErr) {
          if (firstErr instanceof ApiHttpError && firstErr.status === 401) {
            const restored = await fetchSessionMe();
            if (restored.authenticated && restored.player) {
              hadAuthenticatedSessionRef.current = true;
              setRescueEvent(restored.event);
              setRewardConfig(restored.rewardConfig);
              setRescueState(restored.player.rescue);
              setProfile((prev) => mergeServerSnapshotIntoProfile(prev, restored.player!));
              res = await syncStoryComplete(payload);
            } else {
              throw new Error(
                'Your active server session expired or could not be restored. Reload or reconnect your account without overwriting progress, then try again.'
              );
            }
          } else {
            throw firstErr;
          }
        }

        hadAuthenticatedSessionRef.current = true;
        setRescueState(res.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));

        const resolvedRunId = res.storyRunId ?? trackedRun.runId;
        if (res.status === 'pending_auth') {
          const pendingList = res.pendingRewards || res.player.pendingStoryRewards || [];
          const totalPendingCoins =
            res.totalPendingCoins ?? pendingList.reduce((sum, item) => sum + item.coinsPending, 0);
          const totalPendingXp =
            res.totalPendingXp ?? pendingList.reduce((sum, item) => sum + item.xpPending, 0);
          setRunSyncStatus({
            state: 'pending_claim',
            storyRunId: resolvedRunId,
            coinsPending: res.pendingReward?.coinsPending ?? 0,
            xpPending: res.pendingReward?.xpPending ?? 0,
            totalPendingCoins,
            totalPendingXp,
            pendingCount: pendingList.length,
          });
        } else {
          setRunSyncStatus({
            state: 'synced',
            storyRunId: resolvedRunId,
            coinsGranted: res.coinsGranted,
            xpGranted: res.xpGranted,
          });
        }
      } catch (err) {
        setRunSyncStatus({
          state: 'error',
          message:
            err instanceof Error
              ? err.message
              : 'Server could not verify or save your run rewards.',
        });
      }
    },
    []
  );

  const handleRunComplete = useCallback(
    (result: RunResult) => {
      setLastResult(result);
      void performStorySync(result, activeRunIdempotencyKey);
    },
    [activeRunIdempotencyKey, performStorySync]
  );

  const handleRetryRunSync = useCallback(() => {
    if (!lastResult) return;
    void performStorySync(lastResult, activeRunIdempotencyKey);
  }, [lastResult, activeRunIdempotencyKey, performStorySync]);

  const performSurvivalSync = useCallback(
    async (res: SurvivalRunResult, idemKey: string) => {
      setSurvivalSyncState({ state: 'syncing' });
      try {
        if (sessionInitPromiseRef.current) {
          await sessionInitPromiseRef.current;
        }
        if (survivalRunStartPromiseRef.current) {
          await survivalRunStartPromiseRef.current;
        }

        const tracked = activeSurvivalRunRef.current;
        if (!tracked || tracked.battlegroundId !== res.battlegroundId) {
          throw new Error(
            survivalRunStartErrorRef.current ||
              'Survival server run was unavailable when the arena launched. Restart to record rewards.'
          );
        }

        const completed = await completeSurvivalRun({
          idempotencyKey: idemKey,
          runId: tracked.runId,
          battlegroundId: res.battlegroundId,
          won: res.won,
          wavesCleared: res.wavesCleared,
          totalCalmed: res.totalCalmed,
          beastsCalmed: res.beastsCalmed,
          heartsRemaining: res.heartsRemaining,
          durationSec: res.durationSec,
        });

        hadAuthenticatedSessionRef.current = true;
        setRescueState(completed.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, completed.player));

        if (completed.status === 'pending_auth') {
          setSurvivalSyncState({
            state: 'pending_claim',
            runId: completed.runId,
            coinsPending: completed.coinsPending ?? 0,
            xpPending: completed.xpPending ?? 0,
          });
        } else {
          setSurvivalSyncState({
            state: 'synced',
            runId: completed.runId,
            coinsGranted: completed.coinsGranted,
            xpGranted: completed.xpGranted,
          });
        }
      } catch (err) {
        setSurvivalSyncState({
          state: 'error',
          message:
            err instanceof Error ? err.message : 'Unable to save Survival run rewards.',
        });
      }
    },
    []
  );

  const handleSurvivalRunComplete = useCallback(
    (res: SurvivalRunResult) => {
      setSurvivalResult(res);
      void performSurvivalSync(res, survivalIdempotencyKey);
    },
    [performSurvivalSync, survivalIdempotencyKey]
  );

  const handleRetrySurvivalSync = useCallback(() => {
    if (!survivalResult) return;
    void performSurvivalSync(survivalResult, survivalIdempotencyKey);
  }, [performSurvivalSync, survivalIdempotencyKey, survivalResult]);

  const handleStartSurvivalArena = useCallback((arenaId: SurvivalBattlegroundId) => {
    setSurvivalArenaId(arenaId);
    setSurvivalResult(null);
    setSurvivalSyncState({ state: 'idle' });
    setSurvivalIdempotencyKey(createIdempotencyKey('srv'));
    setSurvivalAttemptKey((k) => k + 1);
    setScreen('survivalGameplay');
  }, []);

  const handleStartClaimRewards = useCallback(
    (fromResultsModal = false) => {
      if (profile.authProvider !== 'guest') {
        void claimPendingRewardsFlow(fromResultsModal).then((outcome) => {
          if (!outcome.ok && outcome.authRequired) {
            setPendingClaimContext({
              returnScreen: screen,
              keepResultsModal: fromResultsModal,
            });
            setScreen('login');
          }
        });
        return;
      }
      setPendingClaimContext({
        returnScreen: screen,
        keepResultsModal: fromResultsModal,
      });
      setScreen('login');
    },
    [claimPendingRewardsFlow, profile.authProvider, screen]
  );

  const handleOpenRescueSignIn = useCallback(() => {
    setPendingClaimContext({
      returnScreen: screen,
      keepResultsModal: false,
    });
    setScreen('login');
  }, [screen]);

  const handleUpdateSettings = (nextSettings: PlayerSettings) => {
    setProfile((prev) => {
      const next = { ...prev, settings: nextSettings };
      saveProfile(next);
      return next;
    });
  };

  const handleVerifyAndBindWallet = async (
    addr: string,
    goToLobby = false
  ): Promise<WalletBindOutcome> => {
    try {
      if (sessionInitPromiseRef.current) {
        await sessionInitPromiseRef.current;
      } else if (!hadAuthenticatedSessionRef.current) {
        const ready = await initializeGuestSession();
        if (!ready) {
          return {
            ok: false,
            message: 'Unable to initialize an active server session before wallet verification.',
          };
        }
      }

      let challenge: Awaited<ReturnType<typeof requestWalletChallenge>>;
      try {
        challenge = await requestWalletChallenge(addr);
      } catch (err) {
        if (err instanceof ApiHttpError && err.status === 401) {
          const ready = await initializeGuestSession();
          if (!ready) throw err;
          challenge = await requestWalletChallenge(addr);
        } else {
          throw err;
        }
      }

      const signed = await kit.signPersonalMessage({
        message: new TextEncoder().encode(challenge.message),
      });
      const verified = await verifyWalletChallenge({
        challengeId: challenge.challengeId,
        address: addr,
        signature: signed.signature,
      });
      setRescueEvent(verified.event);
      setRewardConfig(verified.rewardConfig);

      if (
        verified.requiresSwitchConfirmation &&
        verified.switchToken &&
        verified.walletAddress &&
        verified.guestSummary &&
        verified.existingWalletSummary
      ) {
        return {
          ok: false,
          requiresConfirmation: true,
          switchPrompt: {
            switchToken: verified.switchToken,
            walletAddress: verified.walletAddress,
            guestSummary: verified.guestSummary,
            existingWalletSummary: verified.existingWalletSummary,
            message:
              verified.message ||
              'This wallet already has a saved explorer account. Confirm to switch without merging Guest progress.',
          },
        };
      }

      if (verified.player) {
        hadAuthenticatedSessionRef.current = true;
        setRescueState(verified.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, verified.player!));
        if ((verified.player.pendingStoryRewards?.length ?? 0) > 0) {
          await claimPendingRewardsFlow(Boolean(pendingClaimContext?.keepResultsModal));
        }
      }
      if (pendingClaimContext) {
        const returnTarget = pendingClaimContext.returnScreen;
        setPendingClaimContext(null);
        setScreen(returnTarget);
      } else if (goToLobby) {
        setScreen('lobby');
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Wallet signature verification failed.',
      };
    }
  };

  const handleConfirmWalletSwitch = async (
    switchToken: string,
    goToLobby = false
  ): Promise<WalletBindOutcome> => {
    try {
      const switched = await confirmWalletSwitch(switchToken);
      setRescueEvent(switched.event);
      setRewardConfig(switched.rewardConfig);
      if (switched.player) {
        hadAuthenticatedSessionRef.current = true;
        setRescueState(switched.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, switched.player!));
        if ((switched.player.pendingStoryRewards?.length ?? 0) > 0) {
          await claimPendingRewardsFlow(Boolean(pendingClaimContext?.keepResultsModal));
        }
      }
      if (pendingClaimContext) {
        const returnTarget = pendingClaimContext.returnScreen;
        const hadModal = pendingClaimContext.keepResultsModal;
        setPendingClaimContext(null);
        if (hadModal) {
          setLastResult(null);
          setRunSyncStatus({ state: 'idle' });
        }
        setClaimFeedbackNotice(
          'Switched to your existing Sui Wallet account. Unmerged Guest pending rewards stay separate.'
        );
        setScreen(hadModal ? 'lobby' : returnTarget);
      } else if (goToLobby) {
        setScreen('lobby');
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Failed to switch to existing wallet account.',
      };
    }
  };

  const handleDisconnectToGuest = async () => {
    try {
      await kit.disconnectWallet();
    } catch {
      // Ignore if no standard wallet active
    }
    try {
      const session = await disconnectToFreshGuestSession();
      setRescueEvent(session.event);
      setRewardConfig(session.rewardConfig);
      if (session.player) {
        hadAuthenticatedSessionRef.current = true;
        setRescueState(session.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, session.player!));
      }
    } catch {
      setProfile((prev) => {
        const next: PlayerProfile = {
          ...prev,
          authProvider: 'guest',
          walletAddress: null,
          zkLoginAddress: null,
        };
        saveProfile(next);
        return next;
      });
    }
  };

  const handleUnlockCosmetic = async (skinId: string) => {
    try {
      const res = await unlockServerCosmetic(skinId);
      setRescueState(res.player.rescue);
      setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
      return { success: res.success, message: res.message };
    } catch (err) {
      return {
        success: false,
        message: err instanceof Error ? err.message : 'Unable to unlock cosmetic right now.',
      };
    }
  };

  const handleClaimDaily = async () => {
    try {
      const res = await claimServerDailyReward();
      setRescueState(res.player.rescue);
      setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
      return { claimed: res.claimed, message: res.message };
    } catch (err) {
      return {
        claimed: false,
        message: err instanceof Error ? err.message : 'Unable to reach daily reward server.',
      };
    }
  };

  const handleRefreshRescueStatus = useCallback(async () => {
    try {
      const [status, assetsRes] = await Promise.all([
        fetchRescueStatus(),
        fetchRescueNpcAssets().catch(() => null),
      ]);
      setRescueEvent(status.event);
      setRewardConfig(status.rewardConfig);
      if (status.rescue) {
        setRescueState(status.rescue);
      }
      if (typeof status.coins === 'number') {
        setProfile((prev) => {
          if (prev.coins === status.coins) return prev;
          const next = { ...prev, coins: status.coins! };
          saveProfile(next);
          return next;
        });
      }
      if (assetsRes?.assets) {
        setNpcAssets(assetsRes.assets);
      }
    } catch {
      // Preserve last fetched rescue snapshot when status refresh fails transiently
    }
  }, []);

  const handleSaveRescuePatch = useCallback(
    async (patch: Partial<RescueExpeditionState>) => {
      try {
        const res = await saveRescueExpeditionPatch(patch);
        setRescueEvent(res.event);
        setRescueState(res.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
        return { ok: true };
      } catch (err) {
        return {
          ok: false,
          error: err instanceof Error ? err.message : 'Unable to save Rescue progress to server.',
        };
      }
    },
    []
  );

  const handleOpenFrostpeakRescue = useCallback(() => {
    setActiveModal(null);
    setScreen('frostpeakRescueEntry');
    void handleRefreshRescueStatus();
  }, [handleRefreshRescueStatus]);

  const handleSyncServerPlayer = useCallback(
    (player: PlayerServerSnapshot, ev?: RescueEventStatus) => {
      if (ev) setRescueEvent(ev);
      setRescueState(player.rescue);
      setProfile((prev) => mergeServerSnapshotIntoProfile(prev, player));
    },
    []
  );

  const handleOpenSettingsModal = useCallback(() => {
    setActiveModal('settings');
  }, []);

  const handleBackToFrostpeakEntry = useCallback(() => {
    void handleRefreshRescueStatus();
    setScreen('frostpeakRescueEntry');
  }, [handleRefreshRescueStatus]);

  const handleEnterRescueEvent = useCallback(async () => {
    if (!entryPurchaseInFlightRef.current) {
      entryPurchaseInFlightRef.current = createIdempotencyKey('enter');
    }
    const idempotencyKey = entryPurchaseInFlightRef.current;
    try {
      const res = await enterRescueEvent(idempotencyKey);
      setRescueEvent(res.event);
      setRescueState(res.player.rescue);
      setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
      return { ok: res.ok, message: res.message };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Unable to enter Frostpeak Rescue Mode.',
      };
    } finally {
      entryPurchaseInFlightRef.current = null;
    }
  }, []);

  return (
    <LandscapeViewport>
      {screen === 'loading' && <LoadingScreen onComplete={handleLoadingComplete} />}

      {screen === 'login' && (() => {
        const pendingList = profile.pendingStoryRewards || [];
        const pendingSummary =
          pendingList.length > 0
            ? {
                questCount: pendingList.length,
                totalCoins: pendingList.reduce((sum, item) => sum + item.coinsPending, 0),
                totalXp: pendingList.reduce((sum, item) => sum + item.xpPending, 0),
              }
            : null;
        const cancelToOrigin = () => {
          if (pendingClaimContext) {
            const target = pendingClaimContext.returnScreen;
            setPendingClaimContext(null);
            setScreen(target);
          } else {
            setScreen('lobby');
          }
        };
        return (
          <LoginScreen
            configStatus={configStatus}
            pendingClaimSummary={pendingSummary}
            onCancelClaimLogin={pendingClaimContext ? cancelToOrigin : undefined}
            onPlayAsGuest={() => {
              if (!hadAuthenticatedSessionRef.current) {
                void initializeGuestSession();
              }
              cancelToOrigin();
            }}
            onWalletConnected={(addr) => handleVerifyAndBindWallet(addr, true)}
            onConfirmWalletSwitch={(token) => handleConfirmWalletSwitch(token, true)}
            onBackToLoading={() => {
              if (pendingClaimContext) {
                cancelToOrigin();
              } else {
                setScreen('loading');
              }
            }}
            onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          />
        );
      })()}

      {screen === 'lobby' && (() => {
        const pendingList = profile.pendingStoryRewards || [];
        const pendingCoins = pendingList.reduce((sum, item) => sum + item.coinsPending, 0);
        const pendingXp = pendingList.reduce((sum, item) => sum + item.xpPending, 0);
        return (
          <LobbyScreen
            profile={profile}
            liveSuiBalance={liveSuiBalance}
            pendingStoryRewardsCount={pendingList.length}
            pendingCoins={pendingCoins}
            pendingXp={pendingXp}
            claimingPending={claimingPendingRewards}
            claimRetryNeeded={claimRetryNeeded}
            onClaimPendingRewards={() => handleStartClaimRewards(false)}
            onRename={handleRename}
            onStartAdventure={() => setScreen('modeSelect')}
            onOpenWorldMap={() => handleOpenWorldMap('lobby')}
            onOpenCommunityHub={() => setScreen('communityHub')}
            onOpenMarketplace={() => setActiveModal('marketplace')}
            onOpenInventory={() => setActiveModal('inventory')}
            onOpenLeaderboard={() => setActiveModal('leaderboard')}
            onOpenSettings={() => setActiveModal('settings')}
            onOpenRewards={(tab) => setActiveModal(tab === 'events' ? 'events' : 'rewards')}
            onOpenCustomize={() => setActiveModal('customize')}
            onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          />
        );
      })()}

      {screen === 'modeSelect' && (
        <ModeSelectScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          rescueEvent={rescueEvent}
          rescueState={rescueState}
          onRename={handleRename}
          onSelectMode={handleStartMode}
          onOpenFrostpeakRescue={handleOpenFrostpeakRescue}
          onOpenSurvivalMode={() => setScreen('survivalSelect')}
          onBackToLobby={() => setScreen('lobby')}
          onOpenIslandSelect={() => handleOpenWorldMap('modeSelect')}
          onOpenCommunityHub={() => setScreen('communityHub')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
        />
      )}

      {screen === 'survivalSelect' && (
        <SurvivalSelectScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onStartBattleground={handleStartSurvivalArena}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBack={() => setScreen('modeSelect')}
        />
      )}

      {screen === 'survivalGameplay' && (
        <SurvivalGameScreen
          profile={profile}
          battlegroundId={survivalArenaId}
          runAttemptKey={survivalAttemptKey}
          syncState={survivalSyncState}
          result={survivalResult}
          onRunComplete={handleSurvivalRunComplete}
          onClaimRewards={() => handleStartClaimRewards(false)}
          onRetrySync={handleRetrySurvivalSync}
          onRestart={() => handleStartSurvivalArena(survivalArenaId)}
          onChangeArena={() => {
            setSurvivalResult(null);
            setSurvivalSyncState({ state: 'idle' });
            setScreen('survivalSelect');
          }}
          onReturnLobby={() => {
            setSurvivalResult(null);
            setSurvivalSyncState({ state: 'idle' });
            setScreen('lobby');
          }}
          onOpenSettings={() => setActiveModal('settings')}
        />
      )}

      {screen === 'communityHub' && (
        <CommunityHubScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onOpenMemeStudio={() => setScreen('memeStudio')}
          onOpenCtTranslator={() => setScreen('ctTranslator')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBack={() => setScreen('lobby')}
        />
      )}

      {screen === 'memeStudio' && (
        <MemeStudioScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBackToHub={() => setScreen('communityHub')}
        />
      )}

      {screen === 'ctTranslator' && (
        <CtTranslatorScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBackToHub={() => setScreen('communityHub')}
        />
      )}

      {screen === 'frostpeakRescueEntry' && (
        <FrostpeakRescueEntryScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          event={rescueEvent}
          rescueState={rescueState}
          rewardConfig={rewardConfig}
          npcAssets={npcAssets}
          onRename={handleRename}
          onRefreshStatus={handleRefreshRescueStatus}
          onPurchaseEntry={handleEnterRescueEvent}
          onRequireAuthForRescue={handleOpenRescueSignIn}
          onOpenBriefing={() => setElderBriefingOpen(true)}
          onStartExpedition={() => setScreen('frostpeakExpedition')}
          onOpenFieldKit={() => setScreen('frostpeakFieldKit')}
          onPlayStoryMode={() => handleStartMode('story')}
          onOpenDailyRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBack={() => setScreen('modeSelect')}
        />
      )}

      {screen === 'frostpeakExpedition' && rescueState && (
        <FrostpeakRescueExpeditionScreen
          profile={profile}
          rescueEvent={rescueEvent}
          rescueState={rescueState}
          rewardConfig={rewardConfig}
          npcAssets={npcAssets}
          onSaveRescuePatch={handleSaveRescuePatch}
          onSyncServerPlayer={handleSyncServerPlayer}
          onPurchaseEntry={handleEnterRescueEvent}
          onOpenSettings={handleOpenSettingsModal}
          onBackToEntry={handleBackToFrostpeakEntry}
        />
      )}

      {screen === 'frostpeakFieldKit' && rescueState && (
        <FrostpeakFieldKitScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          rescueState={rescueState}
          onRename={handleRename}
          onSaveRescuePatch={handleSaveRescuePatch}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
          onBackToEntry={() => setScreen('frostpeakRescueEntry')}
        />
      )}

      {screen === 'worldMap' && (
        <WorldMapScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onPlayLevel={(lvl) => handlePlayLevel(lvl, 'worldMap')}
          onBack={() => setScreen(previousScreen)}
          onOpenIslandSelect={() => setActiveModal('islandSelect')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
        />
      )}

      {screen === 'gameplay' && (
        <GameScreen
          profile={profile}
          level={activeLevel}
          liveSuiBalance={liveSuiBalance}
          runAttemptKey={runAttemptKey}
          onRunComplete={handleRunComplete}
          onRestart={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setActiveRunIdempotencyKey(createIdempotencyKey('run'));
            setRunAttemptKey((k) => k + 1);
          }}
          onExitToModes={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setScreen(launchOrigin);
          }}
          onOpenSettings={() => setActiveModal('settings')}
        />
      )}

      {/* Post-Run Results Overlay */}
      {screen === 'gameplay' && lastResult && (
        <ResultsModal
          result={lastResult}
          profile={profile}
          runSyncStatus={runSyncStatus}
          onClaimRewards={() => handleStartClaimRewards(true)}
          onContinueAsGuest={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setScreen('lobby');
          }}
          onRetrySync={handleRetryRunSync}
          onRetry={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setActiveRunIdempotencyKey(createIdempotencyKey('run'));
            setRunAttemptKey((k) => k + 1);
          }}
          onNextLevel={(nextLvl) => handlePlayLevel(nextLvl, launchOrigin)}
          onSwitchMode={() => {
            const nextLevel =
              lastResult.mode === 'story' ? RESCUE_PRIMARY_LEVEL : getLevelById('frostpeak-1');
            handlePlayLevel(nextLevel, launchOrigin);
          }}
          onOpenWorldMap={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setScreen('worldMap');
          }}
          onReturnLobby={() => {
            setLastResult(null);
            setRunSyncStatus({ state: 'idle' });
            setScreen('lobby');
          }}
        />
      )}

      {/* System & Progression Modals */}
      {activeModal === 'islandSelect' && (
        <IslandSelectModal
          profile={profile}
          onPlayLevel={(lvl) => handlePlayLevel(lvl, screen === 'worldMap' ? 'worldMap' : 'modeSelect')}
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
          rescueEvent={rescueEvent}
          rescueState={rescueState}
          onOpenFrostpeakRescue={handleOpenFrostpeakRescue}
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
          onUpdateSettings={handleUpdateSettings}
          onOpenAccountLink={() => setActiveModal('accountLink')}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          onDisconnectAccount={handleDisconnectToGuest}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'accountLink' && (
        <AccountLinkModal
          profile={profile}
          onUpgradeToWallet={(addr) => handleVerifyAndBindWallet(addr, false)}
          onConfirmWalletSwitch={(token) => handleConfirmWalletSwitch(token, false)}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'diagnostics' && (
        <SuiDiagnosticsModal
          configStatus={configStatus}
          onClose={() => setActiveModal(null)}
        />
      )}

      <ElderBriefingModal
        open={elderBriefingOpen}
        rescueAttempts={rescueState?.rescueAttempts ?? 0}
        npcAssets={npcAssets}
        onStartExpedition={
          (rescueState?.rescueAttempts ?? 0) > 0
            ? () => setScreen('frostpeakExpedition')
            : undefined
        }
        onOpenFieldKit={
          (rescueState?.rescueAttempts ?? 0) > 0
            ? () => setScreen('frostpeakFieldKit')
            : undefined
        }
        onClose={() => setElderBriefingOpen(false)}
      />

      {claimFeedbackNotice && (
        <div
          className={`fixed bottom-3 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[92%] rounded-xl px-3.5 py-2.5 text-xs shadow-xl flex items-center justify-between gap-3 border ${
            claimRetryNeeded
              ? 'bg-amber-950/95 border-amber-300/60 text-amber-100'
              : 'bg-emerald-950/95 border-emerald-300/60 text-emerald-100'
          }`}
        >
          <span>{claimFeedbackNotice}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            {claimRetryNeeded && (profile.pendingStoryRewards?.length ?? 0) > 0 && (
              <button
                type="button"
                disabled={claimingPendingRewards}
                onClick={() => handleStartClaimRewards(false)}
                className="px-2.5 py-1 rounded bg-amber-400 text-slate-950 font-black text-[11px] disabled:opacity-60"
              >
                {claimingPendingRewards ? 'Retrying...' : 'Retry Claim'}
              </button>
            )}
            <button
              type="button"
              onClick={() => setClaimFeedbackNotice(null)}
              className={`px-2 py-1 rounded font-black text-[11px] ${
                claimRetryNeeded ? 'bg-slate-800 text-amber-100' : 'bg-emerald-400 text-slate-950'
              }`}
            >
              OK
            </button>
          </div>
        </div>
      )}

      {zkLoginClientOnlyNotice && (
        <div className="fixed bottom-3 left-1/2 -translate-x-1/2 z-50 max-w-lg w-[92%] rounded-xl bg-amber-950/95 border border-amber-300/60 px-3.5 py-2.5 text-xs text-amber-100 shadow-xl flex items-start justify-between gap-3">
          <span>{zkLoginClientOnlyNotice}</span>
          <button
            type="button"
            onClick={() => setZkLoginClientOnlyNotice(null)}
            className="shrink-0 px-2 py-0.5 rounded bg-amber-400 text-slate-950 font-black text-[11px]"
          >
            Dismiss
          </button>
        </div>
      )}
    </LandscapeViewport>
  );
}

export default function App() {
  return (
    <DAppKitProvider dAppKit={dAppKit}>
      <LofiQuestShell />
    </DAppKitProvider>
  );
}
