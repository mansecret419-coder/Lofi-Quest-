import React from 'react';
import { ArrowLeft, Snowflake, Sparkles, Wind, CircleDot, Shield, Trophy } from 'lucide-react';
import { SURVIVAL_BATTLEGROUNDS } from '../../data/survivalBattlegrounds';
import { SURVIVAL_ABILITIES, SURVIVAL_MAX_WAVES } from '../../data/survivalConfig';
import { getSurvivalEnemiesForBattleground } from '../../data/survivalEnemies';
import { PlayerProfile } from '../../types/game';
import { SurvivalBattlegroundId } from '../../types/survival';
import { soundFx } from '../../utils/audio';
import { TopHudBar } from '../common/TopHudBar';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const RESCUE_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';

interface SurvivalSelectScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onStartBattleground: (battlegroundId: SurvivalBattlegroundId) => void;
  onOpenLeaderboard: () => void;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
  onBack: () => void;
}

export function SurvivalSelectScreen({
  profile,
  liveSuiBalance,
  onRename,
  onStartBattleground,
  onOpenLeaderboard,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
  onBack,
}: SurvivalSelectScreenProps) {
  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between bg-[#07152b]">
      <img
        src={RESCUE_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none opacity-85"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/75 via-[#07152b]/50 to-[#07152b]/90" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenRewards}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-6 py-2 flex flex-col items-center justify-center gap-3">
        <div className="text-center">
          <h1 className="font-display font-bold text-2xl sm:text-3xl md:text-4xl text-white text-stroke-heavy tracking-wide">
            SURVIVAL MODE
          </h1>
          <p className="text-xs md:text-sm font-extrabold text-cyan-200 text-stroke-dark">
            Outlast up to {SURVIVAL_MAX_WAVES} waves using non-lethal frost control &bull; 3 Hearts &times; 100% Bar
          </p>
        </div>

        {/* 3 Battleground Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 w-full max-w-5xl">
          {SURVIVAL_BATTLEGROUNDS.map((bg) => {
            const rosterCount = getSurvivalEnemiesForBattleground(bg.id).length;
            const artSrc = bg.biome === 'alpine_day' ? STORY_BG : RESCUE_BG;
            const borderClass =
              bg.id === 'frostpeak_island'
                ? 'border-sky-300'
                : bg.id === 'frozen_tundra'
                ? 'border-violet-300'
                : 'border-cyan-300';
            const overlayClass =
              bg.id === 'frostpeak_island'
                ? 'from-sky-900/20 to-[#0a1d3d]'
                : bg.id === 'frozen_tundra'
                ? 'from-indigo-900/45 to-[#0d102c]'
                : 'from-cyan-900/45 to-[#072034]';

            return (
              <div
                key={bg.id}
                className={`relative rounded-2xl border-[3px] ${borderClass} bg-[#0a1d3d] shadow-[0_14px_30px_rgba(3,10,24,0.75)] overflow-hidden flex flex-col`}
              >
                <div className="h-24 sm:h-28 md:h-32 relative overflow-hidden">
                  <img src={artSrc} alt={bg.name} className="w-full h-full object-cover" />
                  <div className={`absolute inset-0 bg-gradient-to-b ${overlayClass}`} />
                  <div className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-[#081529]/85 border border-white/25 text-[10px] font-black uppercase tracking-wider text-cyan-200">
                    {bg.difficultyLabel} &bull; {rosterCount} Foes
                  </div>
                  {bg.specialGuardians && bg.specialGuardians.length > 0 && (
                    <div className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-fuchsia-950/90 border border-fuchsia-300/60 text-[10px] font-black uppercase tracking-wider text-fuchsia-200">
                      2 Guardians
                    </div>
                  )}
                </div>

                <div className="p-3 flex flex-col flex-1 justify-between gap-2 text-center">
                  <div>
                    <h2 className="font-display font-bold text-lg sm:text-xl text-white text-stroke-dark">
                      {bg.name}
                    </h2>
                    <p className="text-[11px] text-sky-100/85 font-semibold mt-0.5 leading-snug">
                      {bg.subtitle}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      onStartBattleground(bg.id);
                    }}
                    className="gold-cta mt-1 w-full py-2 rounded-xl font-display font-bold text-sm text-[#131d33] tracking-wide"
                  >
                    ENTER ARENA
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {/* Non-lethal Abilities Strip */}
        <div className="w-full max-w-5xl grid grid-cols-3 gap-2">
          {(['freeze', 'snow_ball', 'wind_blast'] as const).map((id) => {
            const ab = SURVIVAL_ABILITIES[id];
            const Icon = id === 'freeze' ? Snowflake : id === 'snow_ball' ? CircleDot : Wind;
            return (
              <div
                key={id}
                className="rounded-xl bg-[#0a1c38]/88 border border-sky-400/40 px-2.5 py-2 flex items-center gap-2 text-left"
              >
                <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-cyan-300/50 flex items-center justify-center shrink-0">
                  <Icon className="w-4 h-4 text-cyan-200" />
                </div>
                <div className="min-w-0">
                  <div className="text-[11px] font-black text-white flex items-center gap-1.5">
                    <span>{ab.label}</span>
                    <span className="text-[9px] px-1 rounded bg-slate-800 text-amber-200">{ab.keyHint}</span>
                  </div>
                  <div className="text-[10px] text-sky-200/80 truncate hidden sm:block">
                    {ab.description}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </main>

      <footer className="relative z-10 px-3 sm:px-6 pb-3 pt-1 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            onBack();
          }}
          className="px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs md:text-sm flex items-center gap-1.5 shadow"
        >
          <ArrowLeft className="w-4 h-4" />
          BACK
        </button>

        <div className="flex items-center gap-2">
          <div className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#0b1d3a]/85 border border-emerald-300/40 text-[11px] font-bold text-emerald-200">
            <Shield className="w-3.5 h-3.5" />
            Non-Lethal Calm System
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenLeaderboard();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs flex items-center gap-1.5"
          >
            <Trophy className="w-4 h-4 text-amber-300" />
            LEADERBOARD
          </button>
        </div>
      </footer>
    </div>
  );
}
