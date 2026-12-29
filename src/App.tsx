import React, { useCallback, useEffect, useRef, useState } from 'react';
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
  applyRunResult,
  claimDailyReward,
  loadProfile,
  saveProfile,
  unlockLocalCosmetic,
  upgradeGuestAccount,
} from './services/storage/gameSave';
import { dAppKit, fetchLiveSuiBalance } from './services/sui/dappKit';
import { clearZkLoginSession, completeZkLoginFromUrlHash } from './services/sui/zklogin';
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
  const { site, activeCosmetics, storyIslands } = useGameConfig();

  const [screen, setScreen] = useState<ScreenId>(() => {
    if (typeof window === 'undefined') return 'loading';
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1' || window.location.hash === '#admin') {
      return 'admin';
    }
    return 'loading';
  });
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [activeLevel, setActiveLevel] = useState<LevelConfig>(STORY_PRIMARY_LEVEL);
  const [runAttemptKey, setRunAttemptKey] = useState(1);
  const [lastResult, setLastResult] = useState<RunResult | null>(null);
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [configStatus, setConfigStatus] = useState<ConfigStatusResponse | null>(null);
  const [liveSuiBalance, setLiveSuiBalance] = useState<string | null>(null);
  const profileRef = useRef<PlayerProfile>(profile);
  profileRef.current = profile;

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

  // Fetch server config status & check zkLogin OAuth redirect hash
  useEffect(() => {
    fetch('/api/config-status')
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ConfigStatusResponse | null) => {
        if (data) setConfigStatus(data);
      })
      .catch(() => {});

    void completeZkLoginFromUrlHash();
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
    setActiveLevel(resolvePlayableLevel(level));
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
    clearZkLoginSession();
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

  const handleZkLoginSuccess = (
    provider: 'google' | 'apple',
    address: string,
    displayName?: string,
  ) => {
    setProfile((prev) => {
      const upgraded = upgradeGuestAccount(prev, provider, address);
      if (displayName && (prev.name === 'LofiExplorer' || prev.name.startsWith('Guest'))) {
        const cleanName = displayName.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20);
        if (cleanName) {
          const renamed = { ...upgraded, name: cleanName };
          saveProfile(renamed);
          return renamed;
        }
      }
      return upgraded;
    });
    setScreen('lobby');
  };

  const handleUnlockCosmetic = (skinId: string) => {
    const res = unlockLocalCosmetic(profileRef.current, skinId, activeCosmetics);
    profileRef.current = res.profile;
    setProfile(res.profile);
    return { success: res.success, message: res.message };
  };

  const handleClaimDaily = () => {
    const res = claimDailyReward(profileRef.current, site.dailyRewards);
    profileRef.current = res.profile;
    setProfile(res.profile);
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
      {screen === 'loading' && <LoadingScreen onComplete={handleLoadingComplete} />}

      {screen === 'login' && (
        <LoginScreen
          configStatus={configStatus}
          onPlayAsGuest={() => setScreen('lobby')}
          onWalletConnected={(addr) => {
            setProfile((prev) => upgradeGuestAccount(prev, 'wallet', addr));
            setScreen('lobby');
          }}
          onZkLoginSuccess={handleZkLoginSuccess}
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
          onUpdateSettings={handleUpdateSettings}
          onOpenAccountLink={() => setActiveModal('accountLink')}
          onOpenSetupDiagnostics={() => setActiveModal('diagnostics')}
          onOpenAdmin={() => {
            setActiveModal(null);
            setScreen('admin');
          }}
          onDisconnectAccount={handleDisconnectToGuest}
          onClose={() => setActiveModal(null)}
        />
      )}

      {activeModal === 'accountLink' && (
        <AccountLinkModal
          profile={profile}
          configStatus={configStatus}
          onUpgradeToWallet={(addr) => {
            setProfile((prev) => upgradeGuestAccount(prev, 'wallet', addr));
          }}
          onUpgradeToZkLogin={(provider, addr, displayName) => {
            setProfile((prev) => {
              const upgraded = upgradeGuestAccount(prev, provider, addr);
              if (displayName && (prev.name === 'LofiExplorer' || prev.name.startsWith('Guest'))) {
                const cleanName = displayName.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 20);
                if (cleanName) {
                  const renamed = { ...upgraded, name: cleanName };
                  saveProfile(renamed);
                  return renamed;
                }
              }
              return upgraded;
            });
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
