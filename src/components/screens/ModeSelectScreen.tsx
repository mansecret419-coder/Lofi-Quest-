import React from 'react';
import { ArrowLeft, Gift, Map, ShoppingBag, Trophy, Users } from 'lucide-react';
import { GameMode, PlayerProfile } from '../../types/game';
import { RescueEventStatus, RescueExpeditionState } from '../../types/rescue';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { LofiCharacter } from '../common/LofiArtwork';
import { TopHudBar } from '../common/TopHudBar';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const STORY_CARD_ART = '/src/assets/images/story_card_art_1796431188940.jpg';
const RESCUE_CARD_ART = '/src/assets/images/rescue_card_art_1796431188508.jpg';

interface ModeSelectScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  rescueEvent?: RescueEventStatus | null;
  rescueState?: RescueExpeditionState | null;
  onRename: (name: string) => void;
  onSelectMode: (mode: GameMode) => void;
  onOpenFrostpeakRescue: () => void;
  onOpenSurvivalMode: () => void;
  onBackToLobby: () => void;
  onOpenIslandSelect: () => void;
  onOpenCommunityHub?: () => void;
  onOpenLeaderboard: () => void;
  onOpenRewards: () => void;
  onOpenMarketplace: () => void;
  onOpenSettings: () => void;
  onOpenAccountUpgrade: () => void;
}

export function ModeSelectScreen({
  profile,
  liveSuiBalance,
  rescueEvent,
  rescueState,
  onRename,
  onSelectMode,
  onOpenFrostpeakRescue,
  onOpenSurvivalMode,
  onBackToLobby,
  onOpenIslandSelect,
  onOpenCommunityHub,
  onOpenLeaderboard,
  onOpenRewards,
  onOpenMarketplace,
  onOpenSettings,
  onOpenAccountUpgrade,
}: ModeSelectScreenProps) {
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];
  const attempts = rescueState?.rescueAttempts ?? 0;
  const eventOpen = Boolean(rescueEvent?.active);

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={STORY_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/45 via-[#07152b]/25 to-[#07152b]/85" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenRewards}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      {/* Mode Selection Stage */}
      <div className="relative z-10 flex-1 min-h-0 overflow-y-auto flex items-center justify-center px-3 sm:px-4 md:px-8 py-2 gap-6">
        {/* Left Lofi + Wooden LOFI QUEST Sign */}
        <div className="hidden lg:flex flex-col items-center justify-end self-end mb-2 shrink-0">
          <div className="wood-sign px-4 py-1.5 rounded-xl -rotate-2 mb-1">
            <span className="font-display font-bold text-sm text-amber-100 text-stroke-dark">
              LOFI QUEST
            </span>
          </div>
          <LofiCharacter
            pose="armsFolded"
            showBackpack={true}
            scarfColor={skin.scarfColor}
            scarfAccent={skin.scarfAccent}
            backpackColor={skin.backpackColor}
            className="w-48 h-60 drop-shadow-[0_14px_24px_rgba(4,12,26,0.65)]"
          />
        </div>

        {/* Center Header + Three Mode Cards */}
        <div className="flex flex-col items-center w-full max-w-5xl my-auto">
          <div className="text-center mb-2 md:mb-3">
            <h1 className="font-display font-bold text-2xl sm:text-3xl md:text-4xl text-white text-stroke-heavy tracking-wide">
              GAME MODES
            </h1>
            <p className="text-xs md:text-sm font-extrabold text-amber-200 text-stroke-dark">
              Choose your journey, Explorer!
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3 md:gap-4 w-full">
            {/* STORY MODE CARD */}
            <div className="relative rounded-2xl border-[3px] border-amber-300 bg-gradient-to-b from-[#133568] to-[#0a1d3d] shadow-[0_16px_34px_rgba(3,10,24,0.75)] overflow-hidden flex flex-col">
              <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-lg bg-amber-400 border-2 border-[#0b1c36] text-[10px] font-black tracking-wider text-[#0b1c36] shadow">
                RECOMMENDED
              </div>

              <div className="h-24 sm:h-28 md:h-40 overflow-hidden relative">
                <img
                  src={STORY_CARD_ART}
                  alt="Frostpeak Valley Castle Portal"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#0f2952] via-transparent to-transparent" />
              </div>

              <div className="p-3 md:p-4 flex flex-col flex-1 justify-between text-center">
                <div>
                  <h2 className="font-display font-bold text-xl md:text-2xl text-white text-stroke-dark">
                    STORY MODE
                  </h2>
                  <p className="text-[11px] md:text-xs text-sky-100/85 font-semibold mt-1">
                    Embark on an epic journey across the islands &amp; unlock the Ancient Crystal.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onSelectMode('story');
                  }}
                  className="gold-cta mt-3 md:mt-4 w-full py-2 md:py-2.5 rounded-xl font-display font-bold text-sm md:text-base text-[#131d33] tracking-wide"
                >
                  PLAY NOW
                </button>
              </div>
            </div>

            {/* FROSTPEAK RESCUE MODE CARD */}
            <div className="relative rounded-2xl border-[3px] border-cyan-300/80 bg-gradient-to-b from-[#162752] to-[#0b1630] shadow-[0_16px_34px_rgba(3,10,24,0.75)] overflow-hidden flex flex-col">
              <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-lg bg-cyan-400 border border-[#0b1c36] text-[10px] font-black tracking-wider text-[#0b1c36] shadow">
                {eventOpen
                  ? attempts > 0
                    ? `5-DAY EVENT · ${attempts}/3 ATTEMPTS`
                    : '5-DAY EVENT · OPEN'
                  : '5-DAY EVENT · CLOSED'}
              </div>

              <div className="h-24 sm:h-28 md:h-40 overflow-hidden relative">
                <img
                  src={RESCUE_CARD_ART}
                  alt="Frostpeak Rescue Island event"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#132247] via-transparent to-transparent" />
              </div>

              <div className="p-3 md:p-4 flex flex-col flex-1 justify-between text-center gap-2">
                <div>
                  <h2 className="font-display font-bold text-xl md:text-2xl text-white text-stroke-dark">
                    FROSTPEAK RESCUE
                  </h2>
                  <p className="text-[11px] md:text-xs text-sky-100/85 font-semibold mt-1">
                    Save stranded Frostpeak villagers across 5 connected areas. 200 Coins unlocks 3 Rescue Attempts.
                  </p>
                </div>

                <div className="flex flex-col gap-1.5 mt-1">
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      onOpenFrostpeakRescue();
                    }}
                    className="w-full py-2 md:py-2.5 rounded-xl bg-gradient-to-r from-[#0ea5e9] to-[#2563eb] hover:from-[#38bdf8] hover:to-[#3b82f6] border-2 border-[#0b1c36] font-display font-bold text-sm md:text-base text-white tracking-wide shadow-[0_4px_0_#091429]"
                  >
                    {attempts > 0 ? 'OPEN RESCUE BRIEFING' : 'ENTER EVENT'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      onSelectMode('rescue');
                    }}
                    className="w-full py-1.5 rounded-lg bg-[#0b1d3a]/85 hover:bg-[#132d57] border border-violet-300/40 text-[11px] font-extrabold text-violet-200 tracking-wide"
                  >
                    Play Moonlit Ruins (Stage 2-1)
                  </button>
                </div>
              </div>
            </div>

            {/* SURVIVAL MODE CARD */}
            <div className="relative rounded-2xl border-[3px] border-emerald-300/85 bg-gradient-to-b from-[#0d354c] to-[#081b2f] shadow-[0_16px_34px_rgba(3,10,24,0.75)] overflow-hidden flex flex-col">
              <div className="absolute top-2.5 left-2.5 z-10 px-2.5 py-0.5 rounded-lg bg-emerald-400 border border-[#0b1c36] text-[10px] font-black tracking-wider text-[#0b1c36] shadow">
                NEW &bull; 100 WAVES
              </div>

              <div className="h-24 sm:h-28 md:h-40 overflow-hidden relative">
                <img
                  src={STORY_BG}
                  alt="Survival Mode Frostpeak Battleground"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#08253a] via-cyan-950/25 to-indigo-950/40" />
              </div>

              <div className="p-3 md:p-4 flex flex-col flex-1 justify-between text-center">
                <div>
                  <h2 className="font-display font-bold text-xl md:text-2xl text-white text-stroke-dark">
                    SURVIVAL MODE
                  </h2>
                  <p className="text-[11px] md:text-xs text-sky-100/85 font-semibold mt-1">
                    Endure 100 waves across 3 frozen battlegrounds using Freeze, Snow Ball &amp; Wind Blast.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onOpenSurvivalMode();
                  }}
                  className="mt-3 md:mt-4 w-full py-2 md:py-2.5 rounded-xl bg-gradient-to-r from-[#10b981] to-[#06b6d4] hover:from-[#34d399] hover:to-[#22d3ee] border-2 border-[#0b1c36] font-display font-bold text-sm md:text-base text-[#06202c] tracking-wide shadow-[0_4px_0_#091429]"
                >
                  ENTER SURVIVAL
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Navigation Bar */}
      <footer className="relative z-10 px-3 sm:px-4 md:px-6 pb-2.5 md:pb-3.5 pt-1 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            onBackToLobby();
          }}
          className="px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs md:text-sm flex items-center gap-1.5 shadow"
        >
          <ArrowLeft className="w-4 h-4" />
          BACK
        </button>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenIslandSelect();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs flex items-center gap-1.5"
          >
            <Map className="w-4 h-4 text-cyan-300" />
            ISLAND SELECT
          </button>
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
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs flex items-center gap-1.5"
          >
            <Gift className="w-4 h-4 text-emerald-300" />
            REWARDS
          </button>
          {onOpenCommunityHub && (
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenCommunityHub();
              }}
              className="px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-amber-300/60 hover:border-cyan-300 text-white font-extrabold text-xs flex items-center gap-1.5 whitespace-nowrap"
            >
              <Users className="w-4 h-4 text-amber-300" />
              <span>COMMUNITY HUB</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenMarketplace();
            }}
            className="px-3.5 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs flex items-center gap-1.5"
          >
            <ShoppingBag className="w-4 h-4 text-sky-300" />
            MARKETPLACE
          </button>
        </div>
      </footer>
    </div>
  );
}
