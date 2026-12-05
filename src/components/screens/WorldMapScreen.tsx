import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronsRight,
  Coins,
  Gem,
  Gift,
  Lock,
  MapPin,
  MountainSnow,
  Pencil,
  Play,
  Plus,
  Settings,
  ShoppingCart,
  Snowflake,
  Trophy,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { ISLANDS } from '../../data/levels';
import {
  getNextPlayableLevel,
  isLevelUnlocked,
} from '../../services/storage/gameSave';
import { formatShortAddress } from '../../services/sui/dappKit';
import { PlayerProfile } from '../../types/game';
import { IslandId, LevelConfig } from '../../types/levels';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon, LofiCharacter, SuiDropletIcon } from '../common/LofiArtwork';
import {
  FrostfallIslandSvg,
  FrostpeakIslandSvg,
  FrozenTundraSvg,
  WorldMapBackdropSvg,
} from './WorldMapIslands';

interface WorldMapScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  onRename: (name: string) => void;
  onPlayLevel: (level: LevelConfig) => void;
  onBack: () => void;
  onOpenIslandSelect: () => void;
  onOpenLeaderboard: () => void;
  onOpenRewards: () => void;
  onOpenMarketplace: () => void;
  onOpenSettings: () => void;
  onOpenAccountUpgrade: () => void;
}

interface NodeCoord {
  x: number; // percentage 0..100 inside island frame
  y: number; // percentage 0..100 inside island frame
}

const ISLAND_NODE_COORDS: Record<IslandId, NodeCoord[]> = {
  frostpeak: [
    { x: 24, y: 72 }, // 1-1
    { x: 40, y: 61 }, // 1-2
    { x: 52, y: 47 }, // 1-3
    { x: 71, y: 37 }, // 1-4
    { x: 61, y: 22 }, // 1-5
  ],
  moonruins: [
    { x: 24, y: 73 }, // 2-1
    { x: 44, y: 61 }, // 2-2
    { x: 60, y: 47 }, // 2-3
    { x: 78, y: 37 }, // 2-4
    { x: 67, y: 22 }, // 2-5
  ],
  glaciercitadel: [
    { x: 22, y: 73 }, // 3-1
    { x: 41, y: 61 }, // 3-2
    { x: 56, y: 47 }, // 3-3
    { x: 75, y: 37 }, // 3-4
    { x: 63, y: 22 }, // 3-5
  ],
};

function buildDottedPathD(coords: NodeCoord[]): string {
  if (coords.length < 2) return '';
  const parts: string[] = [`M ${coords[0].x} ${coords[0].y}`];
  for (let i = 1; i < coords.length; i++) {
    const prev = coords[i - 1];
    const curr = coords[i];
    const midX = (prev.x + curr.x) / 2;
    const midY = (prev.y + curr.y) / 2 - 2.5;
    parts.push(`Q ${midX} ${midY} ${curr.x} ${curr.y}`);
  }
  return parts.join(' ');
}

export function WorldMapScreen({
  profile,
  liveSuiBalance,
  onRename,
  onPlayLevel,
  onBack,
  onOpenIslandSelect,
  onOpenLeaderboard,
  onOpenRewards,
  onOpenMarketplace,
  onOpenSettings,
  onOpenAccountUpgrade,
}: WorldMapScreenProps) {
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [hoveredLevel, setHoveredLevel] = useState<LevelConfig | null>(null);
  const [dialogueNotice, setDialogueNotice] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];
  const activeLevel = useMemo(() => getNextPlayableLevel(profile), [profile]);
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const activeAddress = profile.walletAddress || profile.zkLoginAddress;

  const tips = [
    'Explore the islands, complete missions!',
    `Next Stop: ${activeLevel.code} — ${activeLevel.title}`,
    'Complete all 5 stages on an island to unlock the next!',
  ];

  const commitName = () => {
    const cleaned = draftName.replace(/[^a-zA-Z0-9 _-]/g, '').trim().slice(0, 18);
    if (cleaned) {
      onRename(cleaned);
    } else {
      setDraftName(profile.name);
    }
    setEditingName(false);
  };

  const handleMarkerClick = (lvl: LevelConfig, unlocked: boolean) => {
    if (!unlocked) {
      soundFx.click();
      setDialogueNotice(`Stage ${lvl.code} is locked — clear earlier stages first!`);
      window.setTimeout(() => {
        setDialogueNotice((prev) =>
          prev?.includes(lvl.code) ? null : prev
        );
      }, 2600);
      return;
    }
    soundFx.click();
    onPlayLevel(lvl);
  };

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between select-none">
      {/* Sky, Mountains, Sea & Clouds Backdrop */}
      <WorldMapBackdropSvg />

      {/* TOP SECTION: Profile Left | WORLD MAP Center | Currencies + Settings Right */}
      <header className="relative z-20 flex items-start justify-between gap-2 px-2.5 sm:px-4 md:px-6 pt-2 md:pt-3 shrink-0">
        {/* Top-Left Player Profile + Avatar + XP Bar */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onOpenAccountUpgrade();
            }}
            title={activeAddress ? `Connected: ${activeAddress}` : 'Click to link Sui Wallet or zkLogin'}
            className="relative shrink-0 group cursor-pointer focus-visible:outline-2 focus-visible:outline-cyan-300 rounded-full"
          >
            <LofiCharacter
              pose="avatar"
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-11 h-11 sm:w-13 sm:h-13 md:w-15 md:h-15 border-[3px] border-[#6ee7ff] shadow-[0_4px_12px_rgba(4,16,38,0.6)] group-hover:scale-105 transition-transform"
            />
          </button>

          <div className="bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-xl px-2.5 md:px-3 py-1 md:py-1.5 shadow-[0_6px_16px_rgba(4,15,36,0.55)] min-w-[125px] sm:min-w-[160px] md:min-w-[185px]">
            <div className="flex items-center justify-between gap-1.5">
              {editingName ? (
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
                    className="w-24 bg-slate-900 text-white text-xs font-bold px-1.5 py-0.5 rounded border border-cyan-400 focus:outline-none"
                  />
                  <button
                    type="submit"
                    aria-label="Save name"
                    className="p-0.5 rounded bg-emerald-400 text-slate-950"
                  >
                    <Check className="w-3 h-3" />
                  </button>
                </form>
              ) : (
                <div className="flex items-center gap-1 min-w-0">
                  <span className="font-display font-bold text-white text-xs sm:text-sm md:text-[15px] tracking-wide truncate max-w-[92px] sm:max-w-[130px]">
                    {profile.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      setDraftName(profile.name);
                      setEditingName(true);
                    }}
                    aria-label="Edit player name"
                    className="text-sky-300/80 hover:text-white p-0.5 shrink-0"
                  >
                    <Pencil className="w-2.5 h-2.5 md:w-3 md:h-3" />
                  </button>
                </div>
              )}

              {activeAddress && (
                <span className="hidden lg:inline text-[9px] font-mono-num text-emerald-300 font-bold">
                  {formatShortAddress(activeAddress)}
                </span>
              )}
            </div>

            <div className="mt-0.5 flex items-center gap-1.5">
              <span className="text-[10px] md:text-xs font-black text-white font-mono-num shrink-0">
                Lv. {profile.level}
              </span>
              <div className="flex-1 h-2 md:h-2.5 rounded-full bg-[#061124] border border-sky-400/50 overflow-hidden p-[1px]">
                <div
                  className="h-full rounded-full bg-gradient-to-r from-[#22e6ff] via-[#38bdf8] to-[#7dd3fc] transition-all duration-300"
                  style={{ width: `${Math.max(8, xpPct)}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        {/* Top-Center WORLD MAP Title Banner & Subtitle */}
        <div className="flex flex-col items-center text-center shrink-0 mx-1">
          <div className="relative px-4 sm:px-7 md:px-10 py-1 sm:py-1.5 rounded-xl bg-gradient-to-b from-[#0f346e] via-[#0a234f] to-[#061533] border-[2.5px] border-[#66d9ff] shadow-[0_6px_18px_rgba(6,24,58,0.6),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center gap-2 sm:gap-3">
            <SuiDropletIcon className="w-5 h-6 sm:w-6 sm:h-7 md:w-7 md:h-8 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] shrink-0" />
            <h1 className="font-display font-bold text-lg sm:text-2xl md:text-[32px] leading-none text-white tracking-wider text-stroke-heavy">
              WORLD MAP
            </h1>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="hidden sm:block w-8 md:w-12 h-[2px] bg-white/80 rounded-full shadow" />
            <p className="text-[10px] sm:text-xs md:text-sm font-extrabold text-white drop-shadow-[0_2px_3px_rgba(6,22,52,0.95)] tracking-wide">
              Choose your island to begin the adventure!
            </p>
            <span className="hidden sm:block w-8 md:w-12 h-[2px] bg-white/80 rounded-full shadow" />
          </div>
        </div>

        {/* Top-Right Water/SUI Currency + Coin Currency + Settings */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Water / SUI Droplet Pill */}
          <div
            className="flex items-center gap-1.5 bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-full pl-1.5 pr-1 py-0.5 md:py-1 shadow-lg"
            title="Onchain SUI Wallet Balance"
          >
            <SuiDropletIcon className="w-4 h-5 md:w-5 md:h-6 shrink-0" />
            <span className="font-mono-num font-extrabold text-xs md:text-sm text-white min-w-[16px] text-center">
              {activeAddress ? (liveSuiBalance ?? '0') : '0'}
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenMarketplace();
              }}
              aria-label="Open Marketplace"
              className="w-5 h-5 md:w-6 md:h-6 rounded-full bg-gradient-to-b from-[#38bdf8] to-[#0284c7] hover:brightness-110 text-white flex items-center justify-center border border-[#93e6ff] shadow cursor-pointer"
            >
              <Plus className="w-3 h-3 md:w-3.5 md:h-3.5 stroke-[3]" />
            </button>
          </div>

          {/* Gold Coin Pill */}
          <div
            className="flex items-center gap-1.5 bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-full pl-1.5 pr-1 py-0.5 md:py-1 shadow-lg"
            title="Gameplay Coins"
          >
            <GoldCoinIcon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="font-mono-num font-extrabold text-xs md:text-sm text-white min-w-[18px] text-center">
              {profile.coins}
            </span>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenRewards();
              }}
              aria-label="Open Daily Rewards"
              className="w-5 h-5 md:w-6 md:h-6 rounded-full bg-gradient-to-b from-[#38bdf8] to-[#0284c7] hover:brightness-110 text-white flex items-center justify-center border border-[#93e6ff] shadow cursor-pointer"
            >
              <Plus className="w-3 h-3 md:w-3.5 md:h-3.5 stroke-[3]" />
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
            className="w-8 h-8 sm:w-9 sm:h-9 md:w-10 md:h-10 rounded-xl bg-gradient-to-b from-[#0f3066] to-[#071938] border-2 border-[#59b6ff] hover:border-cyan-200 text-white flex items-center justify-center shadow-lg cursor-pointer transition-transform hover:scale-105"
          >
            <Settings className="w-4 h-4 md:w-5 md:h-5" />
          </button>
        </div>
      </header>

      {/* THREE-ISLAND HORIZONTAL MAP STAGE */}
      <main className="relative z-10 flex-1 min-h-0 px-2 sm:px-4 md:px-7 flex items-center justify-center">
        <div className="grid grid-cols-3 gap-1 sm:gap-3 md:gap-5 w-full h-full max-w-[1360px] items-center">
          {ISLANDS.map((island) => {
            const coords = ISLAND_NODE_COORDS[island.id];
            const pathD = buildDottedPathD(coords);
            const isFrostfall = island.id === 'glaciercitadel';
            const isTundra = island.id === 'moonruins';

            return (
              <section
                key={island.id}
                aria-label={island.name}
                className="relative h-full flex flex-col items-center justify-center pt-1 pb-2"
              >
                {/* Floating Island Title Plaque */}
                <div
                  className={`relative z-20 flex items-center gap-1.5 sm:gap-2 px-2.5 sm:px-3.5 py-1 rounded-xl border-2 shadow-[0_6px_14px_rgba(4,16,40,0.6)] shrink-0 ${
                    isFrostfall
                      ? 'bg-gradient-to-b from-[#231954] via-[#131842] to-[#0a102e] border-[#a78bfa]'
                      : 'bg-gradient-to-b from-[#0f346e] via-[#09234e] to-[#061533] border-[#67d5ff]'
                  } ${isTundra ? 'mt-4 sm:mt-6' : 'mt-0 sm:mt-1'}`}
                >
                  {/* Diamond Island Emblem */}
                  <div
                    className={`w-6 h-6 sm:w-8 sm:h-8 rounded-lg rotate-45 flex items-center justify-center border-2 shrink-0 shadow-inner ${
                      isFrostfall
                        ? 'bg-gradient-to-br from-[#8b5cf6] to-[#3b82f6] border-[#ddd6fe]'
                        : 'bg-gradient-to-br from-[#38bdf8] to-[#1d4ed8] border-[#bae6fd]'
                    }`}
                  >
                    <div className="-rotate-45 text-white">
                      {island.id === 'frostpeak' ? (
                        <Snowflake className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      ) : island.id === 'moonruins' ? (
                        <MountainSnow className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      ) : (
                        <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col leading-none text-center pr-0.5 sm:pr-1">
                    {island.id === 'frostpeak' ? (
                      <>
                        <span className="font-display font-bold text-[11px] sm:text-sm md:text-base text-white tracking-wider text-stroke-dark">
                          FROSTPEAK
                        </span>
                        <span className="font-display font-bold text-[10px] sm:text-xs md:text-sm text-sky-100 tracking-widest text-stroke-dark">
                          ISLAND
                        </span>
                      </>
                    ) : island.id === 'moonruins' ? (
                      <>
                        <span className="font-display font-bold text-[11px] sm:text-sm md:text-base text-white tracking-wider text-stroke-dark">
                          FROZEN
                        </span>
                        <span className="font-display font-bold text-[10px] sm:text-xs md:text-sm text-sky-100 tracking-widest text-stroke-dark">
                          TUNDRA
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-display font-bold text-xs sm:text-base md:text-lg text-white tracking-wider text-stroke-dark">
                          FROSTFALL
                        </span>
                        <span className="text-[7px] sm:text-[8.5px] md:text-[9.5px] font-black text-violet-200 tracking-wider uppercase mt-0.5">
                          THE ISLAND THAT LOST ITS WINTER
                        </span>
                      </>
                    )}
                  </div>
                </div>

                {/* Illustrated Floating Island Canvas + Interactive Path & 5 Level Markers */}
                <div className="relative w-full max-w-[390px] aspect-[460/370] -mt-2 sm:-mt-3">
                  {island.id === 'frostpeak' && <FrostpeakIslandSvg />}
                  {island.id === 'moonruins' && <FrozenTundraSvg />}
                  {island.id === 'glaciercitadel' && <FrostfallIslandSvg />}

                  {/* Connected Dotted Progression Path SVG Overlay */}
                  <svg
                    viewBox="0 0 100 100"
                    preserveAspectRatio="none"
                    className="absolute inset-0 w-full h-full pointer-events-none z-10"
                    aria-hidden="true"
                  >
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#0a2756"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray="0.1 4.2"
                      opacity="0.7"
                    />
                    <path
                      d={pathD}
                      fill="none"
                      stroke="#ffffff"
                      strokeWidth="1.5"
                      strokeLinecap="round"
                      strokeDasharray="0.1 4.2"
                      opacity="0.95"
                    />
                  </svg>

                  {/* 5 Interactive Level Markers */}
                  {island.levels.map((lvl, idx) => {
                    const coord = coords[idx] || { x: 50, y: 50 };
                    const unlocked = isLevelUnlocked(profile, lvl.id);
                    const completed = profile.completedLevelIds.includes(lvl.id);
                    const isActive = activeLevel.id === lvl.id;

                    return (
                      <button
                        key={lvl.id}
                        type="button"
                        onClick={() => handleMarkerClick(lvl, unlocked)}
                        onMouseEnter={() => setHoveredLevel(lvl)}
                        onMouseLeave={() =>
                          setHoveredLevel((prev) => (prev?.id === lvl.id ? null : prev))
                        }
                        onFocus={() => setHoveredLevel(lvl)}
                        onBlur={() =>
                          setHoveredLevel((prev) => (prev?.id === lvl.id ? null : prev))
                        }
                        aria-label={
                          unlocked
                            ? `Play stage ${lvl.code}: ${lvl.title}`
                            : `Locked stage ${lvl.code}: ${lvl.title}`
                        }
                        style={{
                          left: `${coord.x}%`,
                          top: `${coord.y}%`,
                        }}
                        className={`absolute -translate-x-1/2 -translate-y-1/2 z-20 flex flex-col items-center group cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-300 ${
                          unlocked ? 'hover:scale-110 transition-transform' : 'opacity-95'
                        }`}
                      >
                        {isActive ? (
                          <div className="relative flex flex-col items-center">
                            {/* Official Lofi Character Standing on Active Level Pedestal */}
                            <LofiCharacter
                              pose="front"
                              scarfColor={skin.scarfColor}
                              scarfAccent={skin.scarfAccent}
                              className="w-9 h-11 sm:w-11 sm:h-14 md:w-13 md:h-16 -mb-2.5 sm:-mb-3 drop-shadow-[0_6px_10px_rgba(4,16,38,0.85)] relative z-10"
                            />
                            {/* Glowing Cyan Stone Pedestal */}
                            <div className="w-10 h-4 sm:w-12 sm:h-5 md:w-14 md:h-5 rounded-full bg-gradient-to-b from-[#8ef5ff] via-[#22c8ff] to-[#0a6bc2] border-2 border-[#082452] shadow-[0_0_16px_rgba(56,227,255,0.95),0_4px_0_#071b3f]" />
                          </div>
                        ) : (
                          <div
                            className={`w-6 h-6 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full border-2 flex items-center justify-center shadow-[0_4px_10px_rgba(5,16,38,0.75)] transition-colors ${
                              completed
                                ? 'bg-gradient-to-b from-[#34d399] to-[#059669] border-[#ecfdf5] text-white'
                                : unlocked
                                ? 'bg-gradient-to-b from-[#fde047] to-[#f59e0b] border-[#fffbeb] text-slate-950 animate-pulse'
                                : 'bg-gradient-to-b from-[#173669] to-[#0b1c3d] border-[#60a5fa]/75 text-white'
                            }`}
                          >
                            {completed ? (
                              <Check className="w-3.5 h-3.5 sm:w-4 sm:h-4 stroke-[3]" />
                            ) : unlocked ? (
                              <Play className="w-3 h-3 sm:w-3.5 sm:h-3.5 fill-current ml-0.5" />
                            ) : (
                              <Lock className="w-3 h-3 sm:w-4 sm:h-4 stroke-[2.5]" />
                            )}
                          </div>
                        )}

                        {/* Level Code Pill (e.g. 1-1 .. 3-5) */}
                        <span
                          className={`mt-0.5 px-1.5 sm:px-2 py-[1px] rounded-full text-[9px] sm:text-[10px] md:text-[11px] font-black font-mono-num leading-tight border shadow ${
                            isActive
                              ? 'bg-[#09214a] border-[#67e8f9] text-[#fef08a]'
                              : unlocked
                              ? 'bg-[#0b2552] border-[#38bdf8] text-white'
                              : 'bg-[#091836]/95 border-[#3b5d8f] text-sky-100'
                          }`}
                        >
                          {lvl.code}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>
            );
          })}
        </div>

        {/* Floating Stage Preview Chip when hovering/focusing a node */}
        {hoveredLevel && (
          <div className="pointer-events-none absolute top-2 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-xl bg-[#071938]/95 border-2 border-cyan-300/80 shadow-xl flex items-center gap-3 text-xs">
            <span className="font-mono-num font-black text-amber-300">{hoveredLevel.code}</span>
            <span className="font-display font-bold text-white">{hoveredLevel.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/25 text-cyan-200 text-[10px] font-black uppercase">
              {hoveredLevel.mode}
            </span>
            <span className="flex items-center gap-1 font-mono-num font-bold text-amber-300">
              <Coins className="w-3.5 h-3.5" />+{hoveredLevel.rewardCoins}
            </span>
            {!isLevelUnlocked(profile, hoveredLevel.id) && (
              <span className="text-[10px] font-bold text-rose-300 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Locked
              </span>
            )}
          </div>
        )}
      </main>

      {/* BOTTOM DOCK: Lofi + Dialogue + BACK (Left) | START ADVENTURE + 4 Nav Buttons (Right) */}
      <footer className="relative z-20 px-2.5 sm:px-4 md:px-6 pb-2 md:pb-3.5 pt-1 flex items-end justify-between gap-2 shrink-0">
        {/* Bottom-Left: Official Lofi Character + Dialogue Panel + BACK Button */}
        <div className="relative flex items-end gap-2">
          {/* Official Lofi Character Asset (with backpack silhouette tucked behind back shoulder) */}
          <div className="relative shrink-0 w-24 h-28 sm:w-28 sm:h-32 md:w-36 md:h-40 -mb-2 md:-mb-3.5 z-20 pointer-events-none">
            <div
              className="hidden sm:block absolute left-2 bottom-9 w-8 h-12 rounded-xl bg-gradient-to-b from-[#9c5a2d] to-[#693718] border-2 border-[#2a1508] -rotate-6 shadow-md"
              aria-hidden="true"
            />
            <LofiCharacter
              pose="front"
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="relative w-full h-full -scale-x-100 drop-shadow-[0_10px_18px_rgba(4,12,28,0.75)]"
            />
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:gap-2 -ml-4 sm:-ml-5 z-10">
            {/* Dialogue Panel */}
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setDialogueNotice(null);
                setTipIndex((i) => (i + 1) % tips.length);
              }}
              className="text-left pl-6 sm:pl-8 pr-3.5 sm:pr-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-r from-[#061838]/95 via-[#092350]/95 to-[#0d2d64]/92 border-2 border-[#47a7f5] shadow-[0_8px_20px_rgba(4,14,34,0.7)] flex items-center gap-3 hover:border-cyan-300 transition-colors cursor-pointer max-w-[260px] sm:max-w-[340px]"
            >
              <div className="min-w-0">
                <div className="font-display font-bold text-xs sm:text-sm md:text-base text-[#fde047] leading-tight">
                  Lofi&apos;s Journey Continues...
                </div>
                <div className="text-[10px] sm:text-xs font-bold text-white/95 truncate mt-0.5">
                  {dialogueNotice || tips[tipIndex]}
                </div>
              </div>
              <span
                className="w-0 h-0 border-y-[6px] border-y-transparent border-l-[9px] border-l-[#facc15] shrink-0"
                aria-hidden="true"
              />
            </button>

            {/* BACK Button */}
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onBack();
              }}
              className="ml-3 sm:ml-4 px-3 sm:px-4 py-1 sm:py-1.5 rounded-full bg-gradient-to-b from-[#ffffff] to-[#cbd5e1] hover:brightness-105 border-2 border-[#0b1c36] shadow-[0_4px_0_#0a1a36,0_8px_14px_rgba(4,12,28,0.5)] flex items-center gap-1.5 sm:gap-2 cursor-pointer active:translate-y-0.5 transition-all"
            >
              <span className="w-5 h-5 sm:w-6 sm:h-6 rounded-full bg-[#133264] text-white flex items-center justify-center">
                <ArrowLeft className="w-3.5 h-3.5 stroke-[3]" />
              </span>
              <span className="font-display font-bold text-xs sm:text-sm md:text-base text-[#0b1f42] tracking-wide pr-1">
                BACK
              </span>
            </button>
          </div>
        </div>

        {/* Bottom-Right: START ADVENTURE >> CTA + 4 Navigation Tiles */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0">
          {/* Prominent Golden START ADVENTURE >> CTA */}
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onPlayLevel(activeLevel);
            }}
            className="group relative px-4 sm:px-7 md:px-9 py-1.5 sm:py-2.5 rounded-xl bg-gradient-to-b from-[#ffeb5e] via-[#fbbf24] to-[#f59e0b] hover:brightness-105 border-[3px] border-[#1f1606] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_5px_0_#13223e,0_10px_22px_rgba(4,12,28,0.6)] flex items-center gap-1.5 sm:gap-2.5 -skew-x-6 cursor-pointer active:translate-y-0.5 transition-all"
          >
            <div className="skew-x-6 flex items-center gap-1.5 sm:gap-2">
              <span className="font-display font-bold text-sm sm:text-xl md:text-2xl text-[#131d33] tracking-wide drop-shadow-[0_1px_0_rgba(255,255,255,0.7)]">
                START ADVENTURE
              </span>
              <ChevronsRight className="w-5 h-5 sm:w-6 sm:h-6 md:w-7 md:h-7 text-[#131d33] stroke-[3] group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          {/* 4 Bottom Nav Tiles: ISLAND SELECT | LEADERBOARD | REWARDS | MARKETPLACE */}
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenIslandSelect();
              }}
              className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#123975] to-[#081b3d] hover:from-[#184894] hover:to-[#0c2552] border-2 border-[#59b6ff] text-white flex flex-col items-center justify-center gap-0.5 min-w-[66px] sm:min-w-[88px] md:min-w-[100px] shadow-lg cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <MapPin className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span className="text-[8.5px] sm:text-[10px] font-black tracking-wide uppercase">
                ISLAND SELECT
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenLeaderboard();
              }}
              className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#123975] to-[#081b3d] hover:from-[#184894] hover:to-[#0c2552] border-2 border-[#59b6ff] text-white flex flex-col items-center justify-center gap-0.5 min-w-[66px] sm:min-w-[88px] md:min-w-[100px] shadow-lg cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span className="text-[8.5px] sm:text-[10px] font-black tracking-wide uppercase">
                LEADERBOARD
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenRewards();
              }}
              className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#123975] to-[#081b3d] hover:from-[#184894] hover:to-[#0c2552] border-2 border-[#59b6ff] text-white flex flex-col items-center justify-center gap-0.5 min-w-[66px] sm:min-w-[88px] md:min-w-[100px] shadow-lg cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <Gift className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span className="text-[8.5px] sm:text-[10px] font-black tracking-wide uppercase">
                REWARDS
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenMarketplace();
              }}
              className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#123975] to-[#081b3d] hover:from-[#184894] hover:to-[#0c2552] border-2 border-[#59b6ff] text-white flex flex-col items-center justify-center gap-0.5 min-w-[66px] sm:min-w-[88px] md:min-w-[100px] shadow-lg cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <ShoppingCart className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span className="text-[8.5px] sm:text-[10px] font-black tracking-wide uppercase">
                MARKETPLACE
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
