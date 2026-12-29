import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  ChevronsRight,
  Coins,
  Gem,
  Gift,
  Lock,
  MountainSnow,
  Pencil,
  Play,
  Plus,
  Settings,
  ShoppingCart,
  Snowflake,
  Trophy,
  X,
} from 'lucide-react';
import {
  getNextUncompletedStoryLevel,
  getPreviousStoryLevel,
  isStoryLevelUnlocked,
  STORY_ISLANDS,
} from '../../data/levels';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { ManagedLevelConfig } from '../../services/config/types';
import { formatShortAddress } from '../../services/sui/dappKit';
import { PlayerProfile } from '../../types/game';
import { IslandConfig, IslandId, LevelConfig } from '../../types/levels';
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
  onOpenLeaderboard: () => void;
  onOpenRewards: () => void;
  onOpenMarketplace: () => void;
  onOpenSettings: () => void;
  onOpenAccountUpgrade: () => void;
}

interface NodeCoord {
  x: number;
  y: number;
}

const ISLAND_NODE_COORDS: Record<IslandId, NodeCoord[]> = {
  frostpeak: [
    { x: 24, y: 72 }, // 1-1
    { x: 40, y: 61 }, // 1-2
    { x: 52, y: 47 }, // 1-3
    { x: 71, y: 37 }, // 1-4
    { x: 61, y: 22 }, // 1-5
  ],
  tundra: [
    { x: 24, y: 73 }, // 2-1
    { x: 44, y: 61 }, // 2-2
    { x: 60, y: 47 }, // 2-3
    { x: 78, y: 37 }, // 2-4
    { x: 67, y: 22 }, // 2-5
  ],
  frostfall: [
    { x: 22, y: 73 }, // 3-1
    { x: 41, y: 61 }, // 3-2
    { x: 56, y: 47 }, // 3-3
    { x: 75, y: 37 }, // 3-4
    { x: 63, y: 22 }, // 3-5
  ],
  moonruins: [
    { x: 50, y: 50 },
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

function checkLevelUnlocked(lvl: LevelConfig, completedLevelIds: string[]): boolean {
  const managed = lvl as ManagedLevelConfig;
  if (managed.isCustom) return true;
  return isStoryLevelUnlocked(lvl.id, completedLevelIds);
}

export function WorldMapScreen({
  profile,
  liveSuiBalance,
  onRename,
  onPlayLevel,
  onBack,
  onOpenLeaderboard,
  onOpenRewards,
  onOpenMarketplace,
  onOpenSettings,
  onOpenAccountUpgrade,
}: WorldMapScreenProps) {
  const { activeCosmetics, storyIslands } = useGameConfig();
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState(profile.name);
  const [hoveredLevel, setHoveredLevel] = useState<LevelConfig | null>(null);
  const [selectedIslandId, setSelectedIslandId] = useState<IslandId | null>(null);
  const [dialogueNotice, setDialogueNotice] = useState<string | null>(null);
  const [tipIndex, setTipIndex] = useState(0);

  const islands: IslandConfig[] =
    storyIslands.length > 0 ? storyIslands : STORY_ISLANDS;
  const selectedIsland = useMemo(
    () => islands.find((isl) => isl.id === selectedIslandId) || null,
    [islands, selectedIslandId],
  );

  const skin =
    activeCosmetics.find((c) => c.id === profile.equippedCosmeticId) || activeCosmetics[0];
  const activeLevel = useMemo(() => {
    const liveLevels = islands.flatMap((isl) => isl.levels);
    return (
      liveLevels.find(
        (l) => !profile.completedLevelIds.includes(l.id) && checkLevelUnlocked(l, profile.completedLevelIds),
      ) ||
      liveLevels.find((l) => checkLevelUnlocked(l, profile.completedLevelIds)) ||
      getNextUncompletedStoryLevel(profile.completedLevelIds)
    );
  }, [islands, profile.completedLevelIds]);

  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const activeAddress = profile.walletAddress || profile.zkLoginAddress;

  const tips = [
    'Explore the islands, complete missions!',
    `Next Stop: ${activeLevel.code} — ${activeLevel.title}`,
    'Click any island plaque to browse all 5 of its levels.',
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
    if (!unlocked || !lvl.playableInVerticalSlice) {
      soundFx.click();
      const prev = getPreviousStoryLevel(lvl.id);
      setDialogueNotice(
        prev
          ? `Stage ${lvl.code} is locked — clear ${prev.code} first!`
          : `Stage ${lvl.code} is locked — clear earlier stages first!`,
      );
      window.setTimeout(() => {
        setDialogueNotice((current) => (current?.includes(lvl.code) ? null : current));
      }, 2800);
      return;
    }
    soundFx.click();
    setSelectedIslandId(null);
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
              className="w-10 h-10 sm:w-13 sm:h-13 md:w-15 md:h-15 border-[3px] border-[#6ee7ff] shadow-[0_4px_12px_rgba(4,16,38,0.6)] group-hover:scale-105 transition-transform"
            />
          </button>

          <div className="bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-xl px-2.5 md:px-3 py-1 md:py-1.5 shadow-[0_6px_16px_rgba(4,15,36,0.55)] min-w-[115px] sm:min-w-[160px] md:min-w-[185px]">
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
                  <span className="font-display font-bold text-white text-xs sm:text-sm md:text-[15px] tracking-wide truncate max-w-[82px] sm:max-w-[130px]">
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
        <div className="hidden sm:flex flex-col items-center text-center shrink-0 mx-1">
          <div className="relative px-5 md:px-10 py-1 sm:py-1.5 rounded-xl bg-gradient-to-b from-[#0f346e] via-[#0a234f] to-[#061533] border-[2.5px] border-[#66d9ff] shadow-[0_6px_18px_rgba(6,24,58,0.6),inset_0_1px_0_rgba(255,255,255,0.35)] flex items-center gap-2 sm:gap-3">
            <SuiDropletIcon className="w-5 h-6 md:w-7 md:h-8 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] shrink-0" />
            <h1 className="font-display font-bold text-xl md:text-[32px] leading-none text-white tracking-wider text-stroke-heavy">
              WORLD MAP
            </h1>
          </div>
          <div className="mt-1 flex items-center gap-2">
            <span className="hidden md:block w-12 h-[2px] bg-white/80 rounded-full shadow" />
            <p className="text-[11px] md:text-sm font-extrabold text-white drop-shadow-[0_2px_3px_rgba(6,22,52,0.95)] tracking-wide">
              Choose an island to explore its 5 levels!
            </p>
            <span className="hidden md:block w-12 h-[2px] bg-white/80 rounded-full shadow" />
          </div>
        </div>

        {/* Top-Right Water/SUI Currency + Coin Currency + Settings */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <div
            className="flex items-center gap-1 sm:gap-1.5 bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-full pl-1.5 pr-1 py-0.5 md:py-1 shadow-lg"
            title="Onchain SUI Wallet Balance"
          >
            <SuiDropletIcon className="w-4 h-5 md:w-5 md:h-6 shrink-0" />
            <span className="font-mono-num font-extrabold text-xs md:text-sm text-white min-w-[14px] text-center">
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

          <div
            className="flex items-center gap-1 sm:gap-1.5 bg-gradient-to-b from-[#0b234d]/95 to-[#06142e]/95 border-2 border-[#4ea8f5] rounded-full pl-1.5 pr-1 py-0.5 md:py-1 shadow-lg"
            title="Gameplay Coins"
          >
            <GoldCoinIcon className="w-4 h-4 md:w-5 md:h-5 shrink-0" />
            <span className="font-mono-num font-extrabold text-xs md:text-sm text-white min-w-[16px] text-center">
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

      {/* Compact mobile heading */}
      <div className="sm:hidden relative z-10 text-center px-3 pt-1 shrink-0">
        <h1 className="font-display font-bold text-xl text-white text-stroke-heavy leading-tight">
          WORLD MAP
        </h1>
        <p className="text-[11px] font-extrabold text-white drop-shadow">
          Choose an island to explore its 5 levels!
        </p>
      </div>

      {/* THREE-ISLAND HORIZONTAL MAP STAGE (stacks cleanly on narrow mobile) */}
      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto md:overflow-hidden px-3 sm:px-4 md:px-7 py-1 flex items-start md:items-center justify-center">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 md:gap-4 lg:gap-5 w-full md:h-full max-w-[1360px] items-center my-auto">
          {islands.map((island) => {
            const coords = ISLAND_NODE_COORDS[island.id] || ISLAND_NODE_COORDS.frostpeak;
            const pathD = buildDottedPathD(coords);
            const isFrostfall = island.id === 'frostfall';
            const isTundra = island.id === 'tundra';
            const unlockedCount = island.levels.filter((lvl) =>
              checkLevelUnlocked(lvl, profile.completedLevelIds),
            ).length;
            const completedCount = island.levels.filter((lvl) =>
              profile.completedLevelIds.includes(lvl.id),
            ).length;
            const islandUnlocked = unlockedCount > 0;

            return (
              <section
                key={island.id}
                aria-label={island.name}
                className="relative md:h-full flex flex-col items-center justify-center pt-1 pb-2"
              >
                {/* Floating Interactive Island Title Plaque (opens 5-level view) */}
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setSelectedIslandId(island.id);
                  }}
                  aria-label={`View all ${island.levels.length} levels on ${island.name}`}
                  className={`relative z-20 flex items-center gap-2 px-3 sm:px-3.5 py-1.5 rounded-xl border-2 shadow-[0_6px_14px_rgba(4,16,40,0.6)] shrink-0 cursor-pointer transition-transform hover:scale-105 ${
                    isFrostfall
                      ? 'bg-gradient-to-b from-[#231954] via-[#131842] to-[#0a102e] border-[#a78bfa]'
                      : 'bg-gradient-to-b from-[#0f346e] via-[#09234e] to-[#061533] border-[#67d5ff]'
                  } ${isTundra ? 'md:mt-5' : 'md:mt-1'}`}
                >
                  <div
                    className={`w-7 h-7 sm:w-8 sm:h-8 rounded-lg rotate-45 flex items-center justify-center border-2 shrink-0 shadow-inner ${
                      isFrostfall
                        ? 'bg-gradient-to-br from-[#8b5cf6] to-[#3b82f6] border-[#ddd6fe]'
                        : 'bg-gradient-to-br from-[#38bdf8] to-[#1d4ed8] border-[#bae6fd]'
                    }`}
                  >
                    <div className="-rotate-45 text-white">
                      {island.id === 'frostpeak' ? (
                        <Snowflake className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      ) : isTundra ? (
                        <MountainSnow className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      ) : (
                        <Gem className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col leading-none text-center pr-0.5 sm:pr-1">
                    {island.id === 'frostpeak' ? (
                      <>
                        <span className="font-display font-bold text-xs sm:text-sm md:text-base text-white tracking-wider text-stroke-dark">
                          FROSTPEAK
                        </span>
                        <span className="font-display font-bold text-[10px] sm:text-xs text-sky-100 tracking-widest text-stroke-dark">
                          ISLAND · {completedCount}/{island.levels.length}
                        </span>
                      </>
                    ) : isTundra ? (
                      <>
                        <span className="font-display font-bold text-xs sm:text-sm md:text-base text-white tracking-wider text-stroke-dark">
                          FROZEN
                        </span>
                        <span className="font-display font-bold text-[10px] sm:text-xs text-sky-100 tracking-widest text-stroke-dark">
                          TUNDRA · {completedCount}/{island.levels.length}
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="font-display font-bold text-xs sm:text-base text-white tracking-wider text-stroke-dark">
                          FROSTFALL
                        </span>
                        <span className="text-[9px] font-black text-violet-200 tracking-wider uppercase mt-0.5">
                          {completedCount}/{island.levels.length} Cleared
                        </span>
                      </>
                    )}
                  </div>

                  {!islandUnlocked && (
                    <Lock className="w-3.5 h-3.5 text-sky-300/80 shrink-0" />
                  )}
                </button>

                {/* Illustrated Floating Island Canvas + Interactive Path & 5 Level Markers */}
                <div className="relative w-full max-w-[360px] md:max-w-[390px] aspect-[460/370] -mt-2 sm:-mt-3">
                  {island.id === 'frostpeak' && <FrostpeakIslandSvg />}
                  {isTundra && <FrozenTundraSvg />}
                  {isFrostfall && <FrostfallIslandSvg />}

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
                    const unlocked = checkLevelUnlocked(lvl, profile.completedLevelIds);
                    const completed = profile.completedLevelIds.includes(lvl.id);
                    const isActive = activeLevel.id === lvl.id && unlocked;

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
                            ? `${completed ? 'Replay' : 'Play'} stage ${lvl.code}: ${lvl.title}`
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
                            <LofiCharacter
                              pose="front"
                              scarfColor={skin.scarfColor}
                              scarfAccent={skin.scarfAccent}
                              className="w-9 h-11 sm:w-11 sm:h-14 md:w-13 md:h-16 -mb-2.5 sm:-mb-3 drop-shadow-[0_6px_10px_rgba(4,16,38,0.85)] relative z-10"
                            />
                            <div className="w-10 h-4 sm:w-12 sm:h-5 md:w-14 md:h-5 rounded-full bg-gradient-to-b from-[#8ef5ff] via-[#22c8ff] to-[#0a6bc2] border-2 border-[#082452] shadow-[0_0_16px_rgba(56,227,255,0.95),0_4px_0_#071b3f]" />
                          </div>
                        ) : (
                          <div
                            className={`w-7 h-7 sm:w-8 sm:h-8 md:w-9 md:h-9 rounded-full border-2 flex items-center justify-center shadow-[0_4px_10px_rgba(5,16,38,0.75)] transition-colors ${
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
        {hoveredLevel && !selectedIsland && (
          <div className="pointer-events-none hidden md:flex absolute top-2 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-xl bg-[#071938]/95 border-2 border-cyan-300/80 shadow-xl items-center gap-3 text-xs">
            <span className="font-mono-num font-black text-amber-300">{hoveredLevel.code}</span>
            <span className="font-display font-bold text-white">{hoveredLevel.title}</span>
            <span className="px-1.5 py-0.5 rounded bg-sky-500/25 text-cyan-200 text-[10px] font-black uppercase">
              {hoveredLevel.isBoss ? 'BOSS' : 'STORY'}
            </span>
            <span className="flex items-center gap-1 font-mono-num font-bold text-amber-300">
              <Coins className="w-3.5 h-3.5" />+{hoveredLevel.rewardCoins}
            </span>
            {!checkLevelUnlocked(hoveredLevel, profile.completedLevelIds) && (
              <span className="text-[10px] font-bold text-rose-300 flex items-center gap-1">
                <Lock className="w-3 h-3" /> Locked
              </span>
            )}
          </div>
        )}
      </main>

      {/* ISLAND 5-LEVEL DRAWER / MODAL */}
      {selectedIsland && (
        <div
          className="fixed inset-0 z-50 bg-[#040d21]/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedIslandId(null)}
        >
          <div
            className="navy-panel rounded-2xl max-w-lg w-full max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-sky-400/35">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  {selectedIsland.worldLabel}
                </div>
                <h2 className="font-display font-bold text-xl sm:text-2xl text-white mt-0.5">
                  {selectedIsland.name}
                </h2>
                <p className="text-xs text-sky-200/80 mt-1 leading-snug">
                  {selectedIsland.description}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setSelectedIslandId(null);
                }}
                aria-label="Close island levels"
                className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200 shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-2.5">
              {selectedIsland.levels.map((lvl) => {
                const completed = profile.completedLevelIds.includes(lvl.id);
                const unlocked = checkLevelUnlocked(lvl, profile.completedLevelIds);
                const prev = getPreviousStoryLevel(lvl.id);
                const playable = unlocked && lvl.playableInVerticalSlice;

                return (
                  <div
                    key={lvl.id}
                    className={`rounded-xl p-3 border flex items-center justify-between gap-3 ${
                      !playable
                        ? 'bg-[#091224] border-slate-700/80 opacity-75'
                        : lvl.isBoss
                        ? 'bg-[#1a1840] border-rose-400/60'
                        : 'bg-[#0d254a] border-cyan-400/55'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase font-mono-num ${
                            !playable
                              ? 'bg-slate-800 text-slate-400'
                              : lvl.isBoss
                              ? 'bg-rose-500/30 text-rose-200'
                              : 'bg-sky-500/25 text-cyan-200'
                          }`}
                        >
                          {lvl.code}
                        </span>
                        <span className="text-sm font-extrabold text-white truncate">
                          {lvl.title}
                        </span>
                        {lvl.isBoss && (
                          <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded bg-rose-500/25 text-rose-200 border border-rose-400/40">
                            Boss
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] text-sky-200/80 mt-0.5 leading-snug">
                        {!unlocked && prev
                          ? `Clear ${prev.code} first to unlock`
                          : lvl.objectiveTitle}
                      </p>
                      <div className="mt-1 flex items-center gap-2 text-[10px] font-bold text-amber-300 font-mono-num">
                        <span>+{lvl.rewardCoins} Coins</span>
                        <span className="text-cyan-300">+{lvl.rewardXp} XP</span>
                      </div>
                    </div>

                    {playable ? (
                      <button
                        type="button"
                        onClick={() => handleMarkerClick(lvl, true)}
                        className="shrink-0 px-3 py-2 rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs flex items-center gap-1.5 cursor-pointer"
                      >
                        {completed ? (
                          <Check className="w-3.5 h-3.5 text-emerald-800 stroke-[3]" />
                        ) : (
                          <Play className="w-3.5 h-3.5 fill-current" />
                        )}
                        {completed ? 'REPLAY' : 'PLAY'}
                      </button>
                    ) : (
                      <span className="shrink-0 px-2.5 py-1.5 rounded-xl bg-slate-800 text-slate-400 text-[11px] font-bold flex items-center gap-1">
                        <Lock className="w-3.5 h-3.5" />
                        LOCKED
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM DOCK: Lofi + Dialogue + BACK (Left) | START ADVENTURE + 3 Nav Buttons (Right) */}
      <footer className="relative z-20 px-2.5 sm:px-4 md:px-6 pb-2 md:pb-3.5 pt-1 flex items-end justify-between gap-2 shrink-0">
        {/* Bottom-Left: Lofi + Dialogue + BACK */}
        <div className="relative flex items-end gap-2">
          <div className="hidden sm:block relative shrink-0 w-24 h-28 md:w-36 md:h-40 -mb-2 md:-mb-3.5 z-20 pointer-events-none">
            <div
              className="hidden md:block absolute left-2 bottom-9 w-8 h-12 rounded-xl bg-gradient-to-b from-[#9c5a2d] to-[#693718] border-2 border-[#2a1508] -rotate-6 shadow-md"
              aria-hidden="true"
            />
            <LofiCharacter
              pose="front"
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="relative w-full h-full -scale-x-100 drop-shadow-[0_10px_18px_rgba(4,12,28,0.75)]"
            />
          </div>

          <div className="flex flex-col items-start gap-1.5 sm:gap-2 sm:-ml-5 z-10">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setDialogueNotice(null);
                setTipIndex((i) => (i + 1) % tips.length);
              }}
              className="hidden sm:flex text-left pl-7 pr-4 py-2 rounded-xl bg-gradient-to-r from-[#061838]/95 via-[#092350]/95 to-[#0d2d64]/92 border-2 border-[#47a7f5] shadow-[0_8px_20px_rgba(4,14,34,0.7)] items-center gap-3 hover:border-cyan-300 transition-colors cursor-pointer max-w-[280px] md:max-w-[340px]"
            >
              <div className="min-w-0">
                <div className="font-display font-bold text-xs md:text-base text-[#fde047] leading-tight">
                  Lofi&apos;s Journey Continues...
                </div>
                <div className="text-[11px] md:text-xs font-bold text-white/95 truncate mt-0.5">
                  {dialogueNotice || tips[tipIndex]}
                </div>
              </div>
              <span
                className="w-0 h-0 border-y-[6px] border-y-transparent border-l-[9px] border-l-[#facc15] shrink-0"
                aria-hidden="true"
              />
            </button>

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onBack();
              }}
              className="sm:ml-4 px-3.5 sm:px-4 py-1.5 rounded-full bg-gradient-to-b from-[#ffffff] to-[#cbd5e1] hover:brightness-105 border-2 border-[#0b1c36] shadow-[0_4px_0_#0a1a36,0_8px_14px_rgba(4,12,28,0.5)] flex items-center gap-1.5 sm:gap-2 cursor-pointer active:translate-y-0.5 transition-all"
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

        {/* Bottom-Right: START ADVENTURE >> CTA + 3 Nav Tiles */}
        <div className="flex flex-col items-end gap-1.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onPlayLevel(activeLevel);
            }}
            className="group relative px-4 sm:px-7 md:px-9 py-1.5 sm:py-2.5 rounded-xl bg-gradient-to-b from-[#ffeb5e] via-[#fbbf24] to-[#f59e0b] hover:brightness-105 border-[3px] border-[#1f1606] shadow-[inset_0_2px_0_rgba(255,255,255,0.75),0_5px_0_#13223e,0_10px_22px_rgba(4,12,28,0.6)] flex items-center gap-1.5 sm:gap-2.5 -skew-x-6 cursor-pointer active:translate-y-0.5 transition-all"
          >
            <div className="skew-x-6 flex items-center gap-1.5 sm:gap-2">
              <span className="font-display font-bold text-xs sm:text-lg md:text-2xl text-[#131d33] tracking-wide whitespace-nowrap">
                START ADVENTURE
              </span>
              <ChevronsRight className="w-4 h-4 sm:w-6 sm:h-6 md:w-7 md:h-7 text-[#131d33] stroke-[3] group-hover:translate-x-0.5 transition-transform" />
            </div>
          </button>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenLeaderboard();
              }}
              className="px-2 sm:px-3.5 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#123975] to-[#081b3d] hover:from-[#184894] hover:to-[#0c2552] border-2 border-[#59b6ff] text-white flex flex-col items-center justify-center gap-0.5 min-w-[66px] sm:min-w-[88px] md:min-w-[100px] shadow-lg cursor-pointer transition-all hover:-translate-y-0.5"
            >
              <Trophy className="w-4 h-4 sm:w-5 sm:h-5 text-white" />
              <span className="text-[8px] sm:text-[10px] font-black tracking-wide uppercase">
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
              <span className="text-[8px] sm:text-[10px] font-black tracking-wide uppercase">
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
              <span className="text-[8px] sm:text-[10px] font-black tracking-wide uppercase">
                MARKETPLACE
              </span>
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
