import React from 'react';
import { ArrowLeft, Settings } from 'lucide-react';
import { PlayerProfile, PlayerSettings } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { TopHudBar } from '../common/TopHudBar';
import { AudioSettingsPanel } from '../settings/AudioSettingsPanel';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';

interface SettingsScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onUpdateSettings: (next: PlayerSettings) => void;
  onOpenAccountLink: () => void;
  onOpenSetupDiagnostics: () => void;
  onDisconnectAccount: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onBack: () => void;
}

export function SettingsScreen({
  profile,
  liveSuiBalance,
  onRename,
  onUpdateSettings,
  onOpenAccountLink,
  onOpenSetupDiagnostics,
  onDisconnectAccount,
  onOpenMarketplace,
  onOpenRewards,
  onBack,
}: SettingsScreenProps) {
  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={STORY_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/75 via-[#07152b]/78 to-[#061124]/95" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={() => soundFx.click()}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenRewards}
        onOpenAccountUpgrade={onOpenAccountLink}
      />

      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 pb-4">
        <div className="max-w-5xl mx-auto flex flex-col gap-3.5">
          {/* Header Row */}
          <div className="flex items-center justify-between gap-3 flex-wrap">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onBack();
                }}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-[#0b1d3a]/95 border-2 border-sky-400/55 hover:border-cyan-300 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 shadow"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Back</span>
              </button>
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark flex items-center gap-2">
                  <Settings className="w-6 h-6 text-cyan-300 shrink-0" />
                  <span>AUDIO &amp; GAME SETTINGS</span>
                </h1>
                <p className="text-xs text-sky-200/80 font-semibold">
                  Customize background music, individual sound effect channels, and explorer controls.
                </p>
              </div>
            </div>
          </div>

          <div className="navy-panel rounded-2xl p-4 sm:p-5">
            <AudioSettingsPanel
              profile={profile}
              onUpdateSettings={onUpdateSettings}
              onOpenAccountLink={onOpenAccountLink}
              onOpenSetupDiagnostics={onOpenSetupDiagnostics}
              onDisconnectAccount={onDisconnectAccount}
            />
          </div>
        </div>
      </main>
    </div>
  );
}
