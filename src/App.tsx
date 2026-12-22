import React, { useCallback, useEffect, useState } from 'react';
import { DAppKitProvider, useDAppKit, useWalletConnection } from '@mysten/dapp-kit-react';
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
import { GameScreen } from './components/screens/GameScreen';
import { LoadingScreen } from './components/screens/LoadingScreen';
import { LobbyScreen } from './components/screens/LobbyScreen';
import { LoginScreen } from './components/screens/LoginScreen';
import { ModeSelectScreen } from './components/screens/ModeSelectScreen';
import {
  getLevelById,
  getNextUncompletedStoryLevel,
  isStoryLevelUnlocked,
  RESCUE_PRIMARY_LEVEL,
  STORY_PRIMARY_LEVEL,
} from './data/levels';
import {
  applyRunResult,
  claimDailyReward,
  loadProfile,
  saveProfile,
  unlockLocalCosmetic,
  upgradeGuestAccount,
} from './services/storage/gameSave';
import { dAppKit, fetchLiveSuiBalance } from './services/sui/dappKit';
import { completeZkLoginFromUrlHash } from './services/sui/zklogin';
import { GameMode, PlayerProfile, PlayerSettings, RunResult, ScreenId } from './types/game';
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

  const [screen, setScreen] = useState<ScreenId>('loading');
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [activeLevel, setActiveLevel] = useState<LevelConfig>(STORY_PRIMARY_LEVEL);
  const [runAttemptKey, setRunAttemptKey] = useState(1);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatusResponse | null>(null);
  const [liveSuiBalance, setLiveSuiBalance] = useState<string | null>(null);

  // Sync audio preferences
  useEffect(() => {
    soundFx.configure(profile.settings.soundEnabled, profile.settings.sfxVolume);
  }, [profile.settings.soundEnabled, profile.settings.sfxVolume]);

  // Fetch server config status & check zkLogin OAuth redirect hash
  useEffect(() => {
    fetch('/api/config-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigStatusResponse | null) => {
        if (data) setConfigStatus(data);
      })
      .catch(() => {});

    completeZkLoginFromUrlHash().then((zkResult) => {
      if (zkResult) {
        setProfile((prev) => upgradeGuestAccount(prev, zkResult.provider, zkResult.address));
        setScreen('lobby');
      }
    });
  }, []);

  // Sync wallet connection from dApp Kit if active
  useEffect(() => {
    if (walletConn.isConnected && walletConn.account?.address) {
      const addr = walletConn.account.address;
      setProfile((prev) => {
        if (prev.walletAddress === addr && prev.authProvider === 'wallet') return prev;
        return upgradeGuestAccount(prev, 'wallet', addr);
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

  const handleRename = (name: string) => {
    setProfile((prev) => {
      const next = { ...prev, name };
      saveProfile(next);
      return next;
    });
  };

  const handleStartMode = (mode: GameMode) => {
    const target =
      mode === 'story'
        ? getNextUncompletedStoryLevel(profile.completedLevelIds)
        : RESCUE_PRIMARY_LEVEL;
    setActiveLevel(target);
    setLastResult(null);
    setRunAttemptKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handlePlayLevel = (level: LevelConfig) => {
    if (level.mode === 'story' && !isStoryLevelUnlocked(level.id, profile.completedLevelIds)) {
      return;
    }
    setActiveModal(null);
    setActiveLevel(level);
    setLastResult(null);
    setRunAttemptKey((k) => k + 1);
    setScreen('gameplay');
  };

  const handleRunComplete = useCallback((result: RunResult) => {
    setLastResult(result);
    setProfile((prev) => applyRunResult(prev, result));
  }, []);

  const handleUpdateSettings = (nextSettings: PlayerSettings) => {
    setProfile((prev) => {
      const next = { ...prev, settings: nextSettings };
      saveProfile(next);
      return next;
    });
  };

  const handleDisconnectToGuest = async () => {
    try {
      await kit.disconnectWallet();
    } catch {
      // Ignore if no standard wallet active
    }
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
  };

  const handleUnlockCosmetic = (skinId: string) => {
    let outcome = { success: false, message: '' };
    setProfile((prev) => {
      const res = unlockLocalCosmetic(prev, skinId);
      outcome = { success: res.success, message: res.message };
      return res.profile;
    });
    return outcome;
  };

  const handleClaimDaily = () => {
    let outcome = { claimed: false, message: '' };
    setProfile((prev) => {
      const res = claimDailyReward(prev);
      outcome = { claimed: res.claimed, message: res.message };
      return res.profile;
    });
    return outcome;
  };

  return (
    <LandscapeViewport>
      {screen === 'loading' && <LoadingScreen onComplete={handleLoadingComplete} />}

      {screen === 'login' && (
        <LoginScreen
          configStatus={configStatus}
          onPlayAsGuest={() => setScreen('lobby')}
          onWalletConnected={(addr) => {
            setProfile((prev) => upgradeGuestAccount(prev, 'wallet', addr));
            setScreen('lobby');
          }}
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
            const nextLevel =
              lastResult.mode === 'story' ? RESCUE_PRIMARY_LEVEL : getLevelById('frostpeak-1');
            handlePlayLevel(nextLevel);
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
          onUpgradeToWallet={(addr) => {
            setProfile((prev) => upgradeGuestAccount(prev, 'wallet', addr));
          }}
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
      <LofiQuestShell />
    </DAppKitProvider>
  );
}
