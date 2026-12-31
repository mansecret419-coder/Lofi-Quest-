import React, { useState } from 'react';
import { Check, Pencil, Plus, Settings, ShieldCheck, Wallet } from 'lucide-react';
import { PlayerProfile } from '../../types/game';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { formatShortAddress } from '../../services/sui/dappKit';
import { GoldCoinIcon, LofiCharacter, SuiDropletIcon } from './LofiArtwork';
import { soundFx } from '../../utils/audio';

interface TopHudBarProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
}

export function TopHudBar({
  profile,
  liveSuiBalance,
  onRename,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
}: TopHudBarProps) {
  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);

  const skin = COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const activeAddress = profile.walletAddress || profile.zkLoginAddress;

  const commitName = () => {
    const cleaned = draftName.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 18);
    if (cleaned) {
      onRename(cleaned);
    } else {
      setDraftName(profile.name);
    }
    setEditing(false);
  };

  return (
    <header className="relative z-20 flex flex-wrap items-center justify-between gap-2 px-2.5 sm:px-4 md:px-6 pt-2 md:pt-3 pb-1 md:pb-2 pointer-events-auto shrink-0">
      {/* Top-Left Player Identity + Level/XP */}
      <div className="flex items-center gap-2 md:gap-3 min-w-0">
        <div className="relative shrink-0">
          <LofiCharacter
            pose="avatar"
            scarfColor={skin.scarfColor}
            scarfAccent={skin.scarfAccent}
            className="w-10 h-10 sm:w-12 sm:h-12 md:w-16 md:h-16 drop-shadow-[0_4px_10px_rgba(0,0,0,0.45)]"
          />
          <span className="absolute -bottom-1 -right-1 px-1 py-0.5 rounded-md bg-amber-400 border-2 border-[#0b1c36] text-[9px] md:text-[10px] font-extrabold text-[#0b1c36] font-mono-num">
            Lv.{profile.level}
          </span>
        </div>

        <div className="bg-[#0b1d3a]/85 border-2 border-sky-400/50 rounded-xl px-2.5 md:px-3 py-1 md:py-1.5 shadow-lg backdrop-blur-sm min-w-0 sm:min-w-[170px] md:min-w-[215px]">
          <div className="flex items-center justify-between gap-1.5 md:gap-2">
            {editing ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitName();
                }}
                className="flex items-center gap-1"
              >
                <input
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  maxLength={18}
                  autoFocus
                  aria-label="Explorer name"
                  className="w-24 sm:w-28 bg-slate-900/90 text-white text-xs sm:text-sm font-bold px-2 py-0.5 rounded border border-sky-400 focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Save name"
                  className="p-1 rounded bg-emerald-500 text-slate-950 hover:bg-emerald-400"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1 min-w-0">
                <span className="font-display font-bold text-white text-xs sm:text-sm md:text-base tracking-wide drop-shadow truncate max-w-[96px] sm:max-w-none">
                  {profile.name}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setDraftName(profile.name);
                    setEditing(true);
                  }}
                  aria-label="Edit player name"
                  className="text-sky-300 hover:text-white transition-colors p-0.5 rounded focus-visible:outline-2 focus-visible:outline-cyan-300 shrink-0"
                >
                  <Pencil className="w-3 h-3 md:w-3.5 md:h-3.5" />
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenAccountUpgrade();
              }}
              className="flex items-center gap-1 text-[10px] md:text-[11px] font-bold px-1.5 md:px-2 py-0.5 rounded-md bg-sky-500/20 border border-sky-400/40 text-sky-200 hover:bg-sky-500/35 transition-colors shrink-0"
              title={
                activeAddress
                  ? `Connected Wallet: ${activeAddress}${profile.playerId ? ` • ID: ${profile.playerId}` : ''}`
                  : profile.playerId
                    ? `Player ID: ${profile.playerId} (Cloud Saved) — Click to link a Sui wallet`
                    : 'Guest Session (Local Save) — Click to sign in with Google or link a Sui wallet'
              }
            >
              {activeAddress ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-emerald-300" />
                  <span className="font-mono-num">{formatShortAddress(activeAddress)}</span>
                </>
              ) : profile.playerId ? (
                <>
                  <ShieldCheck className="w-3 h-3 text-cyan-300" />
                  <span className="font-mono-num">{profile.playerId}</span>
                </>
              ) : (
                <>
                  <Wallet className="w-3 h-3 text-amber-300" />
                  <span>Guest</span>
                </>
              )}
            </button>
          </div>

          <div className="mt-0.5 md:mt-1 flex items-center gap-1.5 md:gap-2">
            <span className="text-[10px] md:text-[11px] font-extrabold text-amber-300 font-mono-num">
              Lv. {profile.level}
            </span>
            <div className="flex-1 min-w-[44px] h-2 md:h-2.5 rounded-full bg-slate-900/90 border border-sky-300/40 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-cyan-400 to-sky-300 transition-all duration-300"
                style={{ width: `${xpPct}%` }}
              />
            </div>
            <span className="hidden sm:inline text-[10px] font-bold text-sky-200/80 font-mono-num">
              {profile.xp}/{profile.xpToNext}
            </span>
          </div>
        </div>
      </div>

      {/* Top-Right Currencies + Settings */}
      <div className="flex items-center gap-1.5 sm:gap-2.5 md:gap-3 ml-auto">
        {/* Onchain SUI Pill */}
        <div
          className="flex items-center gap-1.5 md:gap-2 bg-[#0b1d3a]/88 border-2 border-sky-400/55 rounded-xl pl-1.5 md:pl-2 pr-1 md:pr-1.5 py-0.5 md:py-1 shadow-lg"
          title="Onchain SUI Wallet Balance (live RPC when linked; never simulated)"
        >
          <SuiDropletIcon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
          <div className="flex flex-col leading-none">
            <span className="text-[8px] md:text-[9px] uppercase tracking-wider text-sky-300 font-bold">SUI</span>
            <span className="font-mono-num font-bold text-xs md:text-sm text-white">
              {activeAddress ? (liveSuiBalance ?? '0') : '0'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenMarketplace();
            }}
            aria-label="Open Sui Kiosk Marketplace"
            className="w-5 h-5 md:w-6 md:h-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center border border-[#0b1c36] transition-colors"
          >
            <Plus className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[3]" />
          </button>
        </div>

        {/* Offchain Gameplay Coins Pill */}
        <div
          className="flex items-center gap-1.5 md:gap-2 bg-[#0b1d3a]/88 border-2 border-amber-400/60 rounded-xl pl-1.5 md:pl-2 pr-1 md:pr-1.5 py-0.5 md:py-1 shadow-lg"
          title="Gameplay Coins earned in Story & Rescue runs"
        >
          <GoldCoinIcon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
          <div className="flex flex-col leading-none">
            <span className="text-[8px] md:text-[9px] uppercase tracking-wider text-amber-300 font-bold">COINS</span>
            <span className="font-mono-num font-bold text-xs md:text-sm text-white">{profile.coins}</span>
          </div>
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenRewards();
            }}
            aria-label="Open Daily Rewards"
            className="w-5 h-5 md:w-6 md:h-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-slate-950 flex items-center justify-center border border-[#0b1c36] transition-colors"
          >
            <Plus className="w-3.5 h-3.5 md:w-4 md:h-4 stroke-[3]" />
          </button>
        </div>

        {/* Settings Gear */}
        <button
          type="button"
          onClick={() => {
            soundFx.click();
            onOpenSettings();
          }}
          aria-label="Open Settings"
          className="w-9 h-9 md:w-11 md:h-11 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/55 hover:border-cyan-300 text-sky-100 hover:text-white flex items-center justify-center shadow-lg transition-colors focus-visible:outline-2 focus-visible:outline-cyan-300"
        >
          <Settings className="w-4 h-4 md:w-5 md:h-5" />
        </button>
      </div>
    </header>
  );
}
