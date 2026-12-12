import React, { useState } from 'react';
import {
  Backpack,
  CalendarDays,
  ChevronRight,
  Gift,
  Home,
  Map,
  Palette,
  Play,
  Settings,
  ShoppingBag,
  Trophy,
  Users,
  X,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { PlayerProfile } from '../../types/game';
import { LofiCharacter } from '../common/LofiArtwork';
import { TopHudBar } from '../common/TopHudBar';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';

interface LobbyScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  pendingStoryRewardsCount?: number;
  pendingCoins?: number;
  pendingXp?: number;
  claimingPending?: boolean;
  claimRetryNeeded?: boolean;
  onClaimPendingRewards?: () => void;
  onRename: (name: string) => void;
  onStartAdventure: () => void;
  onOpenWorldMap: () => void;
  onOpenMarketplace: () => void;
  onOpenInventory: () => void;
  onOpenLeaderboard: () => void;
  onOpenSettings: () => void;
  onOpenRewards: (initialTab?: 'daily' | 'events') => void;
  onOpenCustomize: () => void;
  onOpenAccountUpgrade: () => void;
}

export function LobbyScreen({
  profile,
  liveSuiBalance,
  pendingStoryRewardsCount = 0,
  pendingCoins = 0,
  pendingXp = 0,
  claimingPending = false,
  claimRetryNeeded = false,
  onClaimPendingRewards,
  onRename,
  onStartAdventure,
  onOpenWorldMap,
  onOpenMarketplace,
  onOpenInventory,
  onOpenLeaderboard,
  onOpenSettings,
  onOpenRewards,
  onOpenCustomize,
  onOpenAccountUpgrade,
}: LobbyScreenProps) {
  const [communityOpen, setCommunityOpen] = useState(false);

  const equippedSkin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];
  const today = new Date().toISOString().slice(0, 10);
  const dailyAvailable = profile.lastDailyClaimDate !== today;

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={STORY_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/35 via-transparent to-[#07152b]/85" />

      {/* Top HUD */}
      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={() => onOpenRewards('daily')}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      {/* Middle Stage: Left Nav + Center Hero Lofi & PLAY CTA + Right Event Tiles */}
      <div className="relative z-10 flex-1 min-h-0 flex flex-col sm:flex-row items-center justify-evenly sm:justify-between gap-2 sm:gap-3 px-3 sm:px-4 md:px-6 py-1">
        {/* Left Navigation Stack (Desktop & Landscape Side Column) */}
        <nav
          aria-label="Lobby navigation"
          className="hidden sm:flex flex-col gap-1 md:gap-2 w-32 md:w-44 shrink-0"
        >
          <button
            type="button"
            onClick={() => soundFx.click()}
            className="flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-gradient-to-r from-cyan-400 to-sky-400 text-slate-950 font-black text-[11px] md:text-sm border-2 border-[#0b1c36] shadow-md"
          >
            <Home className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[2.5] shrink-0" />
            HOME
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenWorldMap();
            }}
            className="flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-[#0b1d3a]/90 hover:bg-[#132c54] text-white font-extrabold text-[11px] md:text-sm border-2 border-sky-400/50 shadow-md transition-colors"
          >
            <Map className="w-3.5 h-3.5 md:w-4 md:h-4 text-cyan-300 shrink-0" />
            WORLD MAP
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenMarketplace();
            }}
            className="relative flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-[#0b1d3a]/90 hover:bg-[#132c54] text-white font-extrabold text-[11px] md:text-sm border-2 border-sky-400/50 shadow-md transition-colors"
          >
            <ShoppingBag className="w-3.5 h-3.5 md:w-4 md:h-4 text-sky-300 shrink-0" />
            <span className="truncate">MARKETPLACE</span>
            <span className="ml-auto w-4 h-4 md:w-5 md:h-5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] md:text-[11px] flex items-center justify-center border border-[#0b1c36] shrink-0">
              !
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenInventory();
            }}
            className="flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-[#0b1d3a]/90 hover:bg-[#132c54] text-white font-extrabold text-[11px] md:text-sm border-2 border-sky-400/50 shadow-md transition-colors"
          >
            <Backpack className="w-3.5 h-3.5 md:w-4 md:h-4 text-amber-300 shrink-0" />
            INVENTORY
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenLeaderboard();
            }}
            className="flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-[#0b1d3a]/90 hover:bg-[#132c54] text-white font-extrabold text-[11px] md:text-sm border-2 border-sky-400/50 shadow-md transition-colors"
          >
            <Trophy className="w-3.5 h-3.5 md:w-4 md:h-4 text-yellow-300 shrink-0" />
            LEADERBOARD
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenSettings();
            }}
            className="flex items-center gap-2 md:gap-2.5 px-2.5 md:px-3.5 py-1.5 md:py-2.5 rounded-xl bg-[#0b1d3a]/90 hover:bg-[#132c54] text-white font-extrabold text-[11px] md:text-sm border-2 border-sky-400/50 shadow-md transition-colors"
          >
            <Settings className="w-3.5 h-3.5 md:w-4 md:h-4 text-sky-200 shrink-0" />
            SETTINGS
          </button>
        </nav>

        {/* Center Hero Character + High-Visibility PLAY CTA */}
        <div className="flex flex-col items-center justify-center relative shrink-0">
          <div className="mb-0.5 md:mb-1 px-2.5 py-0.5 rounded-full bg-[#0b1d3a]/85 border border-sky-300/40 text-[10px] md:text-[11px] font-extrabold text-cyan-200 tracking-wide">
            {equippedSkin.name}
          </div>

          <LofiCharacter
            pose="hero"
            showBackpack={true}
            scarfColor={equippedSkin.scarfColor}
            scarfAccent={equippedSkin.scarfAccent}
            backpackColor={equippedSkin.backpackColor}
            className="w-36 h-44 sm:w-28 sm:h-36 md:w-48 md:h-60 drop-shadow-[0_18px_28px_rgba(4,12,26,0.65)]"
          />

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onStartAdventure();
            }}
            aria-label="Play — Choose Game Mode"
            className="gold-cta -mt-2 sm:-mt-2 md:-mt-3 px-10 sm:px-9 md:px-14 py-3 sm:py-2.5 md:py-3.5 rounded-2xl font-display font-bold text-2xl sm:text-xl md:text-3xl text-[#131d33] tracking-wider flex items-center justify-center gap-2.5 hover:brightness-105 hover:scale-[1.03] transition-all cursor-pointer"
          >
            <Play className="w-6 h-6 sm:w-5 sm:h-5 md:w-7 md:h-7 fill-[#131d33] stroke-[#131d33]" />
            <span>PLAY</span>
          </button>
          <span className="mt-1 text-[10px] md:text-xs font-extrabold text-amber-200 text-stroke-dark tracking-wide">
            Choose Story or Rescue Mode
          </span>

          {pendingStoryRewardsCount > 0 && onClaimPendingRewards && (
            <button
              type="button"
              disabled={claimingPending}
              onClick={() => {
                soundFx.click();
                onClaimPendingRewards();
              }}
              className={`mt-1.5 px-3 py-1.5 rounded-xl border-2 border-[#0b1c36] text-[11px] md:text-xs font-black text-slate-950 shadow-lg flex items-center gap-1.5 disabled:opacity-70 ${
                claimRetryNeeded
                  ? 'bg-amber-300 hover:bg-amber-200'
                  : 'bg-amber-400/95 hover:bg-amber-300'
              }`}
            >
              <Gift className="w-3.5 h-3.5 shrink-0" />
              <span>
                {claimingPending
                  ? `Claiming ${pendingStoryRewardsCount} Pending Quest${pendingStoryRewardsCount === 1 ? '' : 's'}...`
                  : claimRetryNeeded
                  ? `Retry Claim +${pendingCoins} Coins • +${pendingXp} XP (${pendingStoryRewardsCount} Pending)`
                  : `Claim +${pendingCoins} Coins • +${pendingXp} XP (${pendingStoryRewardsCount} Pending)`}
              </span>
            </button>
          )}
        </div>

        {/* Mobile Portrait Compact Quick-Nav + Rewards Grid (< sm) */}
        <div className="grid grid-cols-2 gap-2 w-full max-w-sm sm:hidden">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenWorldMap();
            }}
            className="col-span-2 flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-gradient-to-r from-sky-500/30 to-cyan-500/25 text-white font-extrabold text-xs border-2 border-cyan-300/70"
          >
            <Map className="w-4 h-4 text-cyan-300 shrink-0" />
            <span>WORLD MAP (3 ISLANDS)</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards('daily');
            }}
            className="relative navy-panel rounded-xl p-2 flex items-center gap-2 hover:border-cyan-300"
          >
            {dailyAvailable && (
              <span className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] flex items-center justify-center border border-[#0b1c36]">
                !
              </span>
            )}
            <Gift className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="text-left min-w-0">
              <div className="font-display font-bold text-xs text-white truncate">Daily Rewards</div>
              <div className="text-[10px] font-bold text-sky-200/80 truncate">
                {dailyAvailable ? 'Ready' : `Day ${profile.claimedDailyDay}`}
              </div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards('events');
            }}
            className="navy-panel rounded-xl p-2 flex items-center gap-2 hover:border-cyan-300"
          >
            <CalendarDays className="w-5 h-5 text-cyan-300 shrink-0" />
            <div className="text-left min-w-0">
              <div className="font-display font-bold text-xs text-white truncate">Events</div>
              <div className="text-[10px] font-bold text-cyan-200/80 truncate">2 Active Trials</div>
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenMarketplace();
            }}
            className="relative flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#0b1d3a]/90 text-white font-extrabold text-xs border-2 border-sky-400/50"
          >
            <ShoppingBag className="w-4 h-4 text-sky-300 shrink-0" />
            <span className="truncate">MARKETPLACE</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenInventory();
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#0b1d3a]/90 text-white font-extrabold text-xs border-2 border-sky-400/50"
          >
            <Backpack className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="truncate">INVENTORY</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenLeaderboard();
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#0b1d3a]/90 text-white font-extrabold text-xs border-2 border-sky-400/50"
          >
            <Trophy className="w-4 h-4 text-yellow-300 shrink-0" />
            <span className="truncate">LEADERBOARD</span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenSettings();
            }}
            className="flex items-center gap-2 px-2.5 py-2 rounded-xl bg-[#0b1d3a]/90 text-white font-extrabold text-xs border-2 border-sky-400/50"
          >
            <Settings className="w-4 h-4 text-sky-200 shrink-0" />
            <span className="truncate">SETTINGS</span>
          </button>
        </div>

        {/* Right Side Action Tiles: Daily Rewards + Events (Desktop & Landscape) */}
        <div className="hidden sm:flex flex-col gap-2 md:gap-3 w-32 md:w-44 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards('daily');
            }}
            className="relative navy-panel rounded-2xl p-2 md:p-3 flex flex-col items-center gap-1 md:gap-1.5 hover:border-cyan-300 transition-colors"
          >
            {dailyAvailable && (
              <span className="absolute -top-2 -right-2 w-5 h-5 md:w-6 md:h-6 rounded-full bg-amber-400 text-slate-950 font-black text-[10px] md:text-xs flex items-center justify-center border-2 border-[#0b1c36] shadow">
                !
              </span>
            )}
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-amber-400/20 border border-amber-300/50 flex items-center justify-center">
              <Gift className="w-4 h-4 md:w-5 md:h-5 text-amber-300" />
            </div>
            <span className="font-display font-bold text-xs md:text-sm text-white">
              Daily Rewards
            </span>
            <span className="text-[9px] md:text-[10px] font-bold text-sky-200/80">
              {dailyAvailable ? 'Ready to Claim' : `Day ${profile.claimedDailyDay} Claimed`}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards('events');
            }}
            className="navy-panel rounded-2xl p-2 md:p-3 flex flex-col items-center gap-1 md:gap-1.5 hover:border-cyan-300 transition-colors"
          >
            <div className="w-8 h-8 md:w-10 md:h-10 rounded-xl bg-cyan-400/20 border border-cyan-300/50 flex items-center justify-center">
              <CalendarDays className="w-4 h-4 md:w-5 md:h-5 text-cyan-300" />
            </div>
            <span className="font-display font-bold text-xs md:text-sm text-white">Events</span>
            <span className="text-[9px] md:text-[10px] font-bold text-cyan-200/80">2 Active Trials</span>
          </button>
        </div>
      </div>

      {/* Bottom Dock: Character Selector + Community Link */}
      <div className="relative z-10 flex items-end justify-between gap-3 px-3 sm:px-4 md:px-6 pb-2.5 md:pb-3.5 shrink-0">
        {/* Bottom-Left Character Selector Bar */}
        <div className="navy-panel rounded-2xl px-2.5 md:px-3.5 py-1.5 md:py-2.5 flex items-center gap-2 md:gap-3 w-full sm:w-auto justify-between sm:justify-start">
          <div className="flex flex-col w-full sm:w-auto">
            <span className="hidden md:block text-[10px] font-black tracking-wider text-sky-300 uppercase">
              YOUR CHARACTER
            </span>
            <div className="flex items-center justify-between sm:justify-start gap-1.5 md:gap-2 md:mt-1">
              <div className="flex items-center gap-1.5 md:gap-2">
                {COSMETIC_CATALOG.slice(0, 3).map((skin) => {
                  const unlocked = profile.unlockedCosmeticIds.includes(skin.id);
                  const equipped = profile.equippedCosmeticId === skin.id;
                  return (
                    <button
                      key={skin.id}
                      type="button"
                      onClick={() => {
                        soundFx.click();
                        onOpenCustomize();
                      }}
                      title={skin.name}
                      className={`w-8 h-8 md:w-10 md:h-10 rounded-xl border-2 flex items-center justify-center transition-transform hover:scale-105 ${
                        equipped
                          ? 'border-amber-300 bg-sky-500/30'
                          : unlocked
                          ? 'border-sky-400/50 bg-slate-900/80'
                          : 'border-slate-600 bg-slate-900/70 opacity-70'
                      }`}
                    >
                      <LofiCharacter
                        pose="avatar"
                        scarfColor={skin.scarfColor}
                        scarfAccent={skin.scarfAccent}
                        className="w-6 h-6 md:w-8 md:h-8"
                      />
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onOpenCustomize();
                }}
                className="px-2.5 md:px-3 py-1.5 md:py-2 rounded-xl bg-sky-500/25 hover:bg-sky-500/40 border border-sky-300/60 text-[11px] md:text-xs font-extrabold text-white flex items-center gap-1.5"
              >
                <Palette className="w-3.5 h-3.5 text-cyan-300" />
                CUSTOMIZE
              </button>
            </div>
          </div>
        </div>

        {/* Bottom-Right Community Pill */}
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            setCommunityOpen(true);
          }}
          className="hidden sm:flex items-center gap-2 px-3 md:px-4 py-2 rounded-xl bg-[#0b1d3a]/88 border border-sky-400/45 hover:border-cyan-300 text-xs font-extrabold text-sky-100 shadow-md"
        >
          <Users className="w-4 h-4 text-cyan-300" />
          <span>Join the Lofi Community!</span>
          <ChevronRight className="w-4 h-4 text-sky-300" />
        </button>
      </div>

      {/* Community Hub Dialog (in-app, never window.open) */}
      {communityOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="font-display text-xl font-bold text-white">Lofi Community Hub</h2>
              <button
                type="button"
                onClick={() => setCommunityOpen(false)}
                aria-label="Close community modal"
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs text-sky-100/80 mb-4 leading-relaxed">
              Connect with fellow Yeti Explorers across Frostpeak Valley &amp; Moonlit Ruins, track seasonal challenges, and check upcoming Sui Kiosk drops.
            </p>
            <div className="grid grid-cols-2 gap-2.5 text-xs font-bold">
              {[
                { label: 'Discord Guild', handle: 'discord.gg/lofiquest' },
                { label: 'X / Updates', handle: '@LofiQuestGame' },
                { label: 'YouTube Guides', handle: 'youtube.com/@LofiQuest' },
                { label: 'Sui Ecosystem Portal', handle: 'sui.io/ecosystem' },
              ].map((channel) => (
                <div
                  key={channel.label}
                  className="rounded-xl bg-[#071326] border border-sky-400/35 p-3"
                >
                  <div className="text-cyan-300 font-extrabold">{channel.label}</div>
                  <div className="text-sky-100/80 font-mono-num mt-1 select-all">{channel.handle}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
