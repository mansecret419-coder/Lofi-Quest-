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
import { FrostpeakFieldKitScreen } from './components/screens/FrostpeakFieldKitScreen';
import { FrostpeakRescueEntryScreen } from './components/screens/FrostpeakRescueEntryScreen';
import { FrostpeakRescueExpeditionScreen } from './components/screens/FrostpeakRescueExpeditionScreen';
import { GameScreen } from './components/screens/GameScreen';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { ModeSelectScreen } from './components/screens/ModeSelectScreen';
import { WorldMapScreen } from './components/screens/WorldMapScreen';
import { getLevelById, RESCUE_PRIMARY_LEVEL, STORY_PRIMARY_LEVEL } from './data/levels';
import {
  claimServerDailyReward,
  confirmWalletSwitch,
  createIdempotencyKey,
  disconnectToFreshGuestSession,
  ensureGuestSession,
  enterRescueEvent,
  fetchRescueNpcAssets,
  fetchRescueStatus,
  requestWalletChallenge,
  saveRescueExpeditionPatch,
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
  RescueEventStatus,
  RescueExpeditionState,
  RescueNpcAssetMap,
  RescueRewardConfig,
  WalletAccountSummary,
} from './types/rescue';
import { ConfigStatusResponse } from './types/sui';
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
  const [zkLoginClientOnlyNotice, setZkLoginClientOnlyNotice] = useState<string | null>(null);

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(profile.settings.soundEnabled, profile.settings.sfxVolume);
  }, [profile.settings.soundEnabled, profile.settings.sfxVolume]);

  // Bootstrap server session (authoritative Coin ledger initialized at 0), fetch config status & check zkLogin redirect hash
  useEffect(() => {
    let active = true;
    ensureGuestSession()
      .then((session) => {
        if (!active) return;
        setRescueEvent(session.event);
        setRewardConfig(session.rewardConfig);
        if (session.player) {
          setRescueState(session.player.rescue);
          setProfile((prev) => mergeServerSnapshotIntoProfile(prev, session.player!));
        }
      })
      .catch(() => {});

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

  const performStorySync = useCallback(async (result: RunResult, idempotencyKey: string) => {
    const levelCfg = getLevelById(result.levelId);
    const bonusCoins = result.won ? levelCfg.rewardCoins : 0;
    const stageCoins = Math.max(0, result.coinsEarned - bonusCoins);
    setRunSyncStatus({ state: 'syncing' });
    try {
      const res = await syncStoryComplete({
        idempotencyKey,
        levelId: result.levelId,
        mode: result.mode,
        won: result.won,
        stageCoins,
        suiShardsEarned: result.suiShardsEarned,
        durationSec: result.durationSec,
      });
      setRescueState(res.player.rescue);
      setProfile((prev) => mergeServerSnapshotIntoProfile(prev, res.player));
      setRunSyncStatus({
        state: 'synced',
        coinsGranted: res.coinsGranted,
        xpGranted: res.xpGranted,
      });
    } catch (err) {
      setRunSyncStatus({
        state: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Server could not verify or save your run rewards.',
      });
    }
  }, []);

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
      const challenge = await requestWalletChallenge(addr);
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
        setRescueState(verified.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, verified.player!));
      }
      if (goToLobby) {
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
        setRescueState(switched.player.rescue);
        setProfile((prev) => mergeServerSnapshotIntoProfile(prev, switched.player!));
      }
      if (goToLobby) {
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

      {screen === 'login' && (
        <LoginScreen
          configStatus={configStatus}
          onPlayAsGuest={() => setScreen('lobby')}
          onWalletConnected={(addr) => handleVerifyAndBindWallet(addr, true)}
          onConfirmWalletSwitch={(token) => handleConfirmWalletSwitch(token, true)}
          onBackToLoading={() => setScreen('loading')}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
        />
      )}

      {screen === 'lobby' && (
        <LobbyScreen
          profile={profile}
          liveSuiBalance={liveSuiBalance}
          onRename={handleRename}
          onStartAdventure={() => setScreen('modeSelect')}
          onOpenWorldMap={() => handleOpenWorldMap('lobby')}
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
          rescueEvent={rescueEvent}
          rescueState={rescueState}
          onRename={handleRename}
          onSelectMode={handleStartMode}
          onOpenFrostpeakRescue={handleOpenFrostpeakRescue}
          onBackToLobby={() => setScreen('lobby')}
          onOpenIslandSelect={() => handleOpenWorldMap('modeSelect')}
          onOpenLeaderboard={() => setActiveModal('leaderboard')}
          onOpenRewards={() => setActiveModal('rewards')}
          onOpenMarketplace={() => setActiveModal('marketplace')}
          onOpenSettings={() => setActiveModal('settings')}
          onOpenAccountUpgrade={() => setActiveModal('accountLink')}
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
          onSyncServerPlayer={(player, ev) => {
            if (ev) setRescueEvent(ev);
            setRescueState(player.rescue);
            setProfile((prev) => mergeServerSnapshotIntoProfile(prev, player));
          }}
          onPurchaseEntry={handleEnterRescueEvent}
          onOpenSettings={() => setActiveModal('settings')}
          onBackToEntry={() => {
            void handleRefreshRescueStatus();
            setScreen('frostpeakRescueEntry');
          }}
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
