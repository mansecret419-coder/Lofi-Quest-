import React, { useState } from 'react';
import {
  Backpack,
  CalendarDays,
  CheckCircle2,
  Clock,
  Gift,
  Lock,
  Palette,
  Play,
  RotateCcw,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react';
import {
  CAMPAIGN_OVERVIEW,
  getNextStoryLevel,
  getPreviousStoryLevel,
  isStoryLevelUnlocked,
} from '../../data/levels';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { PlayerProfile, RunResult } from '../../types/game';
import { LevelConfig } from '../../types/levels';
import { GoldCoinIcon, HeartIcon, LofiCharacter } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';
import { LofiPoseKey } from '../../utils/lofiSprites';

/* ------------------------------------------------------------------ */
/* 1. RESULTS MODAL (Level Complete & Game Over)                      */
/* ------------------------------------------------------------------ */
interface ResultsModalProps {
  result: RunResult;
  profile: PlayerProfile;
  onRetry: () => void;
  onNextLevel?: (nextLevel: LevelConfig) => void;
  onSwitchMode: () => void;
  onReturnLobby: () => void;
}

export function ResultsModal({
  result,
  profile,
  onRetry,
  onNextLevel,
  onSwitchMode,
  onReturnLobby,
}: ResultsModalProps) {
  const { activeCosmetics, getLevelByIdLive } = useGameConfig();
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);
  const level = getLevelByIdLive(result.levelId);
  const nextStoryLevel = result.mode === 'story' ? getNextStoryLevel(result.levelId) : null;

  const handleSubmitLeaderboard = async () => {
    soundFx.click();
    setSubmitting(true);
    try {
      const res = await fetch('/api/leaderboard', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playerName: profile.name,
          mode: result.mode,
          levelId: result.levelId,
          coins: result.coinsEarned,
          durationSec: result.durationSec,
          objectiveCount: result.objectiveCount,
          authType: profile.authProvider,
        }),
      });
      const json = (await res.json()) as { entry?: { score: number }; error?: string };
      if (res.ok && json.entry) {
        setSubmittedMsg(`Submitted! Offchain Score: ${json.entry.score}`);
      } else {
        setSubmittedMsg(json.error || 'Could not submit score.');
      }
    } catch {
      setSubmittedMsg('Leaderboard server unreachable.');
    } finally {
      setSubmitting(false);
    }
  };

  const skin =
    activeCosmetics.find((c) => c.id === profile.equippedCosmeticId) || activeCosmetics[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 text-center flex flex-col gap-3.5">
        <div>
          <span
            className={`inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
              result.won
                ? 'bg-emerald-400/20 border-emerald-300 text-emerald-200'
                : 'bg-rose-500/20 border-rose-300 text-rose-200'
            }`}
          >
            {result.mode === 'story'
              ? `${level.islandName} • ${level.code}`
              : 'Rescue Mode'}{' '}
            &bull; {result.won ? 'Victory' : 'Defeated'}
          </span>
          <div className="flex justify-center mt-2">
            <LofiCharacter
              pose={result.won ? 'celebrate' : 'hurt'}
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-24 h-24 drop-shadow-[0_10px_20px_rgba(4,12,26,0.75)]"
            />
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark mt-1">
            {result.won
              ? result.levelId === 'frostfall-5'
                ? 'HEART OF WINTER RESTORED!'
                : 'QUEST COMPLETE!'
              : 'TRY AGAIN, EXPLORER!'}
          </h2>
          <p className="text-xs text-sky-200/85 font-semibold mt-1">
            {result.won
              ? `Cleared ${level.mode === 'story' ? `${level.code} — ${level.title}` : result.levelName}`
              : result.reason || 'Lofi ran out of hearts in the frozen ruins.'}
          </p>
        </div>

        {/* Story Mode Ending / Closing Cinematic */}
        {result.won && result.mode === 'story' && (
          <div className="rounded-xl bg-[#071326] border border-cyan-400/45 p-3.5 text-left flex flex-col gap-1.5">
            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
              {level.id === 'frostfall-5' ? 'Closing Cinematic' : 'Story Ending'}
            </div>
            <p className="text-xs text-sky-100 leading-relaxed font-semibold">
              {level.endingText}
              {level.endingQuote && (
                <span className="block mt-1 italic text-amber-200">
                  &ldquo;{level.endingQuote}&rdquo;
                </span>
              )}
            </p>
            {level.closingLine && (
              <div className="mt-1 pt-2 border-t border-cyan-400/25 font-display font-bold text-sm text-amber-300">
                &ldquo;{level.closingLine}&rdquo;
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-2.5 text-left">
          <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3">
            <div className="text-[10px] font-bold text-sky-300 uppercase">Objective</div>
            <div className="font-mono-num font-black text-lg text-white">
              {result.objectiveCount} / {result.objectiveTotal}
            </div>
          </div>
          <div className="rounded-xl bg-[#071326] border border-amber-400/40 p-3">
            <div className="text-[10px] font-bold text-amber-300 uppercase">Coins Earned</div>
            <div className="font-mono-num font-black text-lg text-amber-300 flex items-center gap-1.5">
              <GoldCoinIcon className="w-4 h-4" />+{result.coinsEarned}
            </div>
          </div>
          <div className="rounded-xl bg-[#071326] border border-cyan-400/35 p-3">
            <div className="text-[10px] font-bold text-cyan-300 uppercase">XP Gained</div>
            <div className="font-mono-num font-black text-lg text-cyan-200">+{result.xpEarned} XP</div>
          </div>
          <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3">
            <div className="text-[10px] font-bold text-sky-300 uppercase flex items-center gap-1">
              <Clock className="w-3 h-3" /> Clear Time
            </div>
            <div className="font-mono-num font-black text-lg text-white flex items-center justify-between">
              <span>{result.durationSec}s</span>
              <span className="flex items-center gap-0.5">
                {Array.from({ length: 3 }).map((_, i) => (
                  <HeartIcon key={i} filled={i < result.heartsRemaining} className="w-3.5 h-3.5" />
                ))}
              </span>
            </div>
          </div>
        </div>

        {result.won && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={submitting || Boolean(submittedMsg)}
              onClick={handleSubmitLeaderboard}
              className="w-full py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-60 border border-cyan-300/60 text-xs font-extrabold text-cyan-200 flex items-center justify-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              {submittedMsg || (submitting ? 'Submitting Score...' : 'Post Score to Offchain Leaderboard')}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {result.won && nextStoryLevel && onNextLevel && (
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onNextLevel(nextStoryLevel);
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Next Level: {nextStoryLevel.code} &mdash; {nextStoryLevel.title}
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onRetry();
            }}
            className={`${
              result.won && nextStoryLevel && onNextLevel
                ? 'py-2 rounded-xl bg-sky-600/35 hover:bg-sky-600/50 border border-sky-300/50 text-xs font-extrabold text-white'
                : 'gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950'
            } flex items-center justify-center gap-2`}
          >
            <RotateCcw className="w-4 h-4" />
            {result.won ? 'Play Again' : 'Retry Level'}
          </button>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onSwitchMode();
              }}
              className="py-2 rounded-xl bg-sky-600/35 hover:bg-sky-600/50 border border-sky-300/50 text-xs font-extrabold text-white"
            >
              {result.mode === 'story' ? 'Try Rescue Mode' : 'Try Story Mode'}
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onReturnLobby();
              }}
              className="py-2 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/35 text-xs font-extrabold text-sky-100"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 2. ISLAND SELECT MODAL (3 Story Islands x 5 Levels + Rescue Mode)  */
/* ------------------------------------------------------------------ */
interface IslandSelectModalProps {
  profile: PlayerProfile;
  onPlayLevel: (level: LevelConfig) => void;
  onClose: () => void;
}

export function IslandSelectModal({ profile, onPlayLevel, onClose }: IslandSelectModalProps) {
  const { site, storyIslands, rescueIslands } = useGameConfig();
  const [viewMode, setViewMode] = useState<'story' | 'rescue'>('story');
  const [showOverview, setShowOverview] = useState(false);
  const totalStoryLevels = storyIslands.reduce((acc, isl) => acc + isl.levels.length, 0);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-5xl w-full max-h-[92vh] flex flex-col overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 px-5 py-4 border-b border-sky-400/30">
          <div>
            <h2 className="font-display font-bold text-xl sm:text-2xl text-white">
              {site.campaignTitle}
            </h2>
            <p className="text-[11px] sm:text-xs text-sky-200/80 font-semibold">
              {site.campaignSubtitle}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setViewMode('story');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black ${
                viewMode === 'story'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[#071326] text-sky-200 border border-sky-400/35'
              }`}
            >
              Story Campaign ({totalStoryLevels} Levels)
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setViewMode('rescue');
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-black ${
                viewMode === 'rescue'
                  ? 'bg-violet-400 text-slate-950'
                  : 'bg-[#071326] text-sky-200 border border-sky-400/35'
              }`}
            >
              Rescue Mode
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close island map"
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {viewMode === 'story' ? (
          <div className="p-4 sm:p-5 overflow-y-auto flex flex-col gap-4">
            {/* Campaign Overview Toggle & Single-Player Rule */}
            <div className="rounded-2xl bg-[#071326] border border-cyan-400/35 p-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs font-extrabold text-cyan-200">
                  Campaign Overview &bull; Strictly Single-Player Story Mode
                </div>
                <button
                  type="button"
                  onClick={() => setShowOverview((prev) => !prev)}
                  className="text-[11px] font-black text-amber-300 hover:text-amber-200 underline"
                >
                  {showOverview ? 'Hide Story' : 'Read Campaign Story'}
                </button>
              </div>
              {showOverview && (
                <div className="mt-2.5 space-y-2 text-xs text-sky-100/85 leading-relaxed">
                  {CAMPAIGN_OVERVIEW.paragraphs.map((p, idx) => (
                    <p key={idx}>{p}</p>
                  ))}
                  <p className="text-amber-200 font-bold">{site.campaignRule}</p>
                </div>
              )}
            </div>

            {/* 3 Maps x Levels Grid */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
              {storyIslands.map((island) => (
                <div
                  key={island.id}
                  className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 flex flex-col gap-3"
                >
                  <div>
                    <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                      {island.worldLabel}
                    </div>
                    <h3 className="font-display font-bold text-lg text-cyan-200 mt-0.5">
                      MAP {island.worldNumber} &mdash; {island.name}
                    </h3>
                    <p className="text-[11px] text-sky-200/75 leading-snug mt-1">
                      {island.description}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2">
                    {island.levels.map((lvl) => {
                      const isCustomLevel = Boolean((lvl as { isCustom?: boolean }).isCustom);
                      const completed = profile.completedLevelIds.includes(lvl.id);
                      const unlocked =
                        isCustomLevel || isStoryLevelUnlocked(lvl.id, profile.completedLevelIds);
                      const prevLevel = isCustomLevel ? null : getPreviousStoryLevel(lvl.id);
                      const playable = lvl.playableInVerticalSlice && unlocked;
                      return (
                        <div
                          key={lvl.id}
                          className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 ${
                            !playable
                              ? 'bg-slate-900/75 border-slate-700/80 opacity-70'
                              : lvl.isBoss
                              ? 'bg-[#1a1a3d] border-rose-400/55'
                              : 'bg-[#0e264a] border-cyan-400/55'
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span
                                className={`text-[10px] font-black px-1.5 py-0.5 rounded uppercase ${
                                  !playable
                                    ? 'bg-slate-800 text-slate-400'
                                    : lvl.isBoss
                                    ? 'bg-rose-500/30 text-rose-200'
                                    : 'bg-sky-500/25 text-sky-200'
                                }`}
                              >
                                {lvl.code}
                              </span>
                              <span
                                className={`text-xs font-extrabold truncate ${
                                  playable ? 'text-white' : 'text-slate-300'
                                }`}
                              >
                                {lvl.title}
                              </span>
                            </div>
                            <div className="text-[10px] text-sky-200/75 mt-0.5 line-clamp-1">
                              {!unlocked && prevLevel
                                ? `Clear ${prevLevel.code} first to unlock`
                                : lvl.objectiveTitle}
                            </div>
                          </div>

                          {playable ? (
                            <button
                              type="button"
                              onClick={() => {
                                soundFx.click();
                                onPlayLevel(lvl);
                              }}
                              className="shrink-0 px-2.5 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex items-center gap-1"
                            >
                              {completed ? (
                                <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                              ) : (
                                <Play className="w-3 h-3 fill-current" />
                              )}
                              {completed ? 'REPLAY' : 'PLAY'}
                            </button>
                          ) : (
                            <span className="shrink-0 px-2 py-1 rounded-lg bg-slate-800 text-slate-400 text-[10px] font-bold flex items-center gap-1">
                              <Lock className="w-3 h-3" />
                              LOCKED
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="p-5 overflow-y-auto flex flex-col gap-4">
            <div className="rounded-xl bg-[#071326] border border-violet-400/35 p-3 text-xs text-violet-100/85">
              Rescue Mode is kept separate from the single-player Story Campaign.
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {rescueIslands.map((island) => (
                <div
                  key={island.id}
                  className="rounded-2xl bg-[#071326] border border-violet-400/40 p-4 flex flex-col gap-3"
                >
                  <div>
                    <h3 className="font-display font-bold text-lg text-violet-200">{island.name}</h3>
                    <p className="text-[11px] text-sky-200/70">{island.subtitle}</p>
                  </div>
                  {island.levels.map((lvl) => {
                    const completed = profile.completedLevelIds.includes(lvl.id);
                    return (
                      <div
                        key={lvl.id}
                        className="rounded-xl p-3 border bg-[#19153c] border-violet-400/55 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white">{lvl.title}</div>
                          <div className="text-[10px] text-violet-200/80 mt-0.5">
                            {lvl.objectiveTitle}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            soundFx.click();
                            onPlayLevel(lvl);
                          }}
                          className="shrink-0 px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-[11px] flex items-center gap-1"
                        >
                          {completed ? (
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-700" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                          {completed ? 'REPLAY' : 'PLAY'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. INVENTORY MODAL                                                 */
/* ------------------------------------------------------------------ */
export function InventoryModal({ profile, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const { activeCosmetics } = useGameConfig();
  const [viewPose, setViewPose] = useState<LofiPoseKey>('front');
  const equippedSkin =
    activeCosmetics.find((c) => c.id === profile.equippedCosmeticId) || activeCosmetics[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Backpack className="w-5 h-5 text-amber-300" />
            <h2 className="font-display font-bold text-2xl text-white">INVENTORY &amp; RELICS</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close inventory"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="rounded-xl bg-[#071326] border border-sky-400/40 p-3 flex items-center gap-4">
          <div className="w-20 h-24 rounded-xl bg-[#0d274d] border border-sky-400/35 flex items-center justify-center shrink-0 p-1">
            <LofiCharacter
              pose={viewPose}
              scarfColor={equippedSkin.scarfColor}
              scarfAccent={equippedSkin.scarfAccent}
              className="w-full h-full"
            />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[10px] font-black uppercase tracking-wider text-cyan-300">
              Active Adventurer Gear
            </div>
            <div className="font-display font-bold text-base text-white truncate">
              {equippedSkin.name}
            </div>
            <p className="text-[11px] text-sky-200/75 mt-0.5 line-clamp-1">
              {equippedSkin.description}
            </p>
            <div className="flex items-center gap-1.5 mt-2">
              {(
                [
                  { id: 'front', label: 'Front' },
                  { id: 'side', label: 'Side' },
                  { id: 'back', label: 'Back' },
                ] as const
              ).map((angle) => (
                <button
                  key={angle.id}
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    setViewPose(angle.id);
                  }}
                  className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold border transition-colors ${
                    viewPose === angle.id
                      ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                      : 'bg-slate-800/90 text-sky-200 border-sky-400/30 hover:border-cyan-300'
                  }`}
                >
                  {angle.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 max-h-[42vh] overflow-y-auto">
          {profile.inventory.map((item) => (
            <div
              key={item.id}
              className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-extrabold text-sm text-white">{item.name}</span>
                  <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded bg-sky-500/20 text-cyan-200">
                    {item.source === 'onchain' ? 'Onchain Object' : 'Local Progress'}
                  </span>
                </div>
                <p className="text-xs text-sky-200/75 mt-0.5">{item.description}</p>
              </div>
              <span className="font-mono-num font-black text-base text-amber-300 shrink-0">
                x{item.quantity}
              </span>
            </div>
          ))}
        </div>

        <div className="text-[11px] text-sky-200/75 bg-sky-500/10 border border-sky-400/25 rounded-xl p-2.5">
          Local relics and supplies persist automatically in your browser save. Onchain Sui objects appear here once Move contracts and a wallet are linked.
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 4. DAILY REWARDS & EVENTS MODAL                                    */
/* ------------------------------------------------------------------ */
export function RewardsEventsModal({
  profile,
  initialTab = 'daily',
  onClaimDaily,
  onClose,
}: {
  profile: PlayerProfile;
  initialTab?: 'daily' | 'events';
  onClaimDaily: () => { claimed: boolean; message: string };
  onClose: () => void;
}) {
  const { site, activeEvents } = useGameConfig();
  const [tab, setTab] = useState<'daily' | 'events'>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const today = new Date().toISOString().slice(0, 10);
  const alreadyClaimed = profile.lastDailyClaimDate === today;
  const dailySchedule = site.dailyRewards.length > 0 ? site.dailyRewards : [75, 100, 125, 150, 175, 200, 225];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab('daily')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                tab === 'daily'
                  ? 'bg-amber-400 text-slate-950'
                  : 'bg-[#071326] text-sky-200 border border-sky-400/35'
              }`}
            >
              <Gift className="w-3.5 h-3.5" />
              Daily Rewards
            </button>
            <button
              type="button"
              onClick={() => setTab('events')}
              className={`px-3 py-1.5 rounded-xl text-xs font-black flex items-center gap-1.5 ${
                tab === 'events'
                  ? 'bg-cyan-400 text-slate-950'
                  : 'bg-[#071326] text-sky-200 border border-sky-400/35'
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Island Events
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close rewards modal"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'daily' ? (
          <div className="flex flex-col gap-3">
            <div className="grid grid-cols-7 gap-1.5">
              {dailySchedule.map((coins, idx) => {
                const day = idx + 1;
                const claimed = day <= profile.claimedDailyDay;
                return (
                  <div
                    key={day}
                    className={`rounded-xl p-2 text-center border ${
                      claimed
                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                        : 'bg-[#071326] border-sky-400/35 text-sky-100'
                    }`}
                  >
                    <div className="text-[10px] font-black">D{day}</div>
                    <div className="text-[11px] font-mono-num font-bold text-amber-300 mt-1">
                      +{coins}
                    </div>
                  </div>
                );
              })}
            </div>

            {notice && (
              <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 px-3 py-2 text-xs font-bold text-emerald-200">
                {notice}
              </div>
            )}

            <button
              type="button"
              disabled={alreadyClaimed}
              onClick={() => {
                soundFx.coin();
                const res = onClaimDaily();
                setNotice(res.message);
              }}
              className="gold-cta disabled:opacity-55 py-2.5 rounded-xl font-display font-bold text-base text-slate-950"
            >
              {alreadyClaimed ? 'Already Claimed Today' : 'Claim Daily Explorer Cache'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {activeEvents.length === 0 ? (
              <div className="rounded-xl bg-[#071326] border border-sky-400/30 p-4 text-center text-xs text-sky-200/75">
                No active events right now. Check back soon!
              </div>
            ) : (
              activeEvents.map((evt) => {
                const borderClass =
                  evt.accentColor === 'violet'
                    ? 'border-violet-400/40'
                    : evt.accentColor === 'amber'
                    ? 'border-amber-400/40'
                    : evt.accentColor === 'emerald'
                    ? 'border-emerald-400/40'
                    : evt.accentColor === 'rose'
                    ? 'border-rose-400/40'
                    : 'border-cyan-400/40';
                const badgeClass =
                  evt.accentColor === 'violet'
                    ? 'bg-violet-400/20 text-violet-200'
                    : evt.accentColor === 'amber'
                    ? 'bg-amber-400/20 text-amber-200'
                    : evt.accentColor === 'emerald'
                    ? 'bg-emerald-400/20 text-emerald-200'
                    : evt.accentColor === 'rose'
                    ? 'bg-rose-400/20 text-rose-200'
                    : 'bg-cyan-400/20 text-cyan-200';
                return (
                  <div
                    key={evt.id}
                    className={`rounded-xl bg-[#071326] border ${borderClass} p-3.5`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display font-bold text-base text-white">
                        {evt.title}
                      </span>
                      <span className={`text-[10px] font-black px-2 py-0.5 rounded shrink-0 ${badgeClass}`}>
                        {evt.badgeText}
                      </span>
                    </div>
                    <p className="text-xs text-sky-200/80 mt-1">{evt.description}</p>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 5. CHARACTER CUSTOMIZE MODAL                                       */
/* ------------------------------------------------------------------ */
export function CustomizeModal({
  profile,
  onSelectOrUnlockSkin,
  onClose,
}: {
  profile: PlayerProfile;
  onSelectOrUnlockSkin: (skinId: string) => { success: boolean; message: string };
  onClose: () => void;
}) {
  const { activeCosmetics } = useGameConfig();
  const [feedback, setFeedback] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Palette className="w-5 h-5 text-cyan-300" />
            <h2 className="font-display font-bold text-2xl text-white">LOFI CUSTOMIZATION</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close customize modal"
            className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {activeCosmetics.map((skin) => {
            const unlocked = profile.unlockedCosmeticIds.includes(skin.id);
            const equipped = profile.equippedCosmeticId === skin.id;

            return (
              <div
                key={skin.id}
                className={`rounded-2xl p-3 border flex items-center gap-3 ${
                  equipped
                    ? 'bg-sky-500/20 border-amber-300'
                    : 'bg-[#071326] border-sky-400/35'
                }`}
              >
                <LofiCharacter
                  pose="front"
                  scarfColor={skin.scarfColor}
                  scarfAccent={skin.scarfAccent}
                  className="w-14 h-[72px] shrink-0 drop-shadow-[0_4px_10px_rgba(4,12,26,0.65)]"
                />
                <div className="flex-1 min-w-0">
                  <div className="font-display font-bold text-sm text-white truncate">
                    {skin.name}
                  </div>
                  <p className="text-[11px] text-sky-200/75 line-clamp-2 mt-0.5">
                    {skin.description}
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.click();
                      const res = onSelectOrUnlockSkin(skin.id);
                      setFeedback(res.message);
                    }}
                    className={`mt-2 px-3 py-1 rounded-lg text-[11px] font-black flex items-center gap-1 ${
                      equipped
                        ? 'bg-emerald-400 text-slate-950'
                        : unlocked
                        ? 'bg-cyan-400 text-slate-950'
                        : skin.source === 'onchain'
                        ? 'bg-slate-800 text-sky-200 border border-sky-400/40'
                        : 'bg-amber-400 text-slate-950'
                    }`}
                  >
                    {skin.source === 'onchain' && !unlocked ? (
                      <>
                        <Sparkles className="w-3 h-3" /> Kiosk ({skin.priceSui})
                      </>
                    ) : equipped ? (
                      'EQUIPPED'
                    ) : unlocked ? (
                      'EQUIP'
                    ) : (
                      `UNLOCK (${skin.priceCoins} COINS)`
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {feedback && (
          <div className="rounded-xl bg-sky-500/15 border border-cyan-300/45 px-3 py-2 text-xs font-bold text-cyan-100">
            {feedback}
          </div>
        )}
      </div>
    </div>
  );
}
