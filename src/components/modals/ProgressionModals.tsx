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
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { ISLANDS } from '../../data/levels';
import { submitLeaderboardScore } from '../../services/rescue/rescueApi';
import { getNextLevelAfter, isLevelUnlocked } from '../../services/storage/gameSave';
import { PlayerProfile, RunResult, RunSyncStatus } from '../../types/game';
import { LevelConfig } from '../../types/levels';
import { RescueEventStatus, RescueExpeditionState } from '../../types/rescue';
import { GoldCoinIcon, HeartIcon, LofiCharacter } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';
import { LofiPoseKey } from '../../utils/lofiSprites';

/* ------------------------------------------------------------------ */
/* 1. RESULTS MODAL (Level Complete & Game Over)                      */
/* ------------------------------------------------------------------ */
interface ResultsModalProps {
  result: RunResult;
  profile: PlayerProfile;
  runSyncStatus?: RunSyncStatus;
  onClaimRewards?: () => void;
  onContinueAsGuest?: () => void;
  onRetrySync?: () => void;
  onRetry: () => void;
  onNextLevel?: (level: LevelConfig) => void;
  onSwitchMode: () => void;
  onOpenWorldMap?: () => void;
  onReturnLobby: () => void;
}

export function ResultsModal({
  result,
  profile,
  runSyncStatus,
  onClaimRewards,
  onContinueAsGuest,
  onRetrySync,
  onRetry,
  onNextLevel,
  onSwitchMode,
  onOpenWorldMap,
  onReturnLobby,
}: ResultsModalProps) {
  const [submitting, setSubmitting] = useState(false);
  const [submittedMsg, setSubmittedMsg] = useState<string | null>(null);

  const canPostLeaderboard =
    result.won &&
    (runSyncStatus?.state === 'synced' ||
      runSyncStatus?.state === 'pending_claim' ||
      runSyncStatus?.state === 'claim_retry');

  const handleSubmitLeaderboard = async () => {
    if (!canPostLeaderboard) return;
    soundFx.click();
    setSubmitting(true);
    try {
      const json = await submitLeaderboardScore({
        levelId: result.levelId,
        mode: result.mode,
        runId: runSyncStatus?.storyRunId,
      });
      setSubmittedMsg(`Submitted! Offchain Verified Score: ${json.entry.score}`);
    } catch (err) {
      setSubmittedMsg(err instanceof Error ? err.message : 'Could not submit score.');
    } finally {
      setSubmitting(false);
    }
  };

  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const isPendingClaim = runSyncStatus?.state === 'pending_claim';
  const isClaimRetry = runSyncStatus?.state === 'claim_retry';
  const displayedCoins =
    runSyncStatus?.state === 'error'
      ? '+0 Saved'
      : runSyncStatus?.state === 'syncing'
      ? '...'
      : isPendingClaim || isClaimRetry
      ? `+${runSyncStatus?.coinsPending ?? result.coinsEarned}`
      : `+${runSyncStatus?.coinsGranted ?? result.coinsEarned}`;
  const displayedXp =
    runSyncStatus?.state === 'error'
      ? '+0 Saved'
      : runSyncStatus?.state === 'syncing'
      ? '...'
      : isPendingClaim || isClaimRetry
      ? `+${runSyncStatus?.xpPending ?? result.xpEarned} XP`
      : `+${runSyncStatus?.xpGranted ?? result.xpEarned} XP`;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 text-center flex flex-col gap-3.5">
        <div>
          <span
            className={`inline-block px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
              result.won
                ? 'bg-emerald-400/20 border-emerald-300 text-emerald-200'
                : 'bg-rose-500/20 border-rose-300 text-rose-200'
            }`}
          >
            {result.mode === 'story' ? 'Story Mode' : 'Rescue Mode'} &bull;{' '}
            {result.won ? 'Victory' : 'Defeated'}
          </span>
          <div className="flex justify-center mt-2">
            <LofiCharacter
              pose={result.won ? 'celebrate' : 'hurt'}
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-28 h-28 drop-shadow-[0_10px_20px_rgba(4,12,26,0.75)]"
            />
          </div>
          <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark mt-1">
            {result.won ? 'QUEST COMPLETE!' : 'TRY AGAIN, EXPLORER!'}
          </h2>
          <p className="text-xs text-sky-200/85 font-semibold mt-1">
            {result.won
              ? `Cleared ${result.levelName} cleanly!`
              : result.reason || 'Lofi ran out of hearts in the frozen ruins.'}
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-left">
          <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3">
            <div className="text-[10px] font-bold text-sky-300 uppercase">Objective</div>
            <div className="font-mono-num font-black text-lg text-white">
              {result.objectiveCount} / {result.objectiveTotal}
            </div>
          </div>
          <div className="rounded-xl bg-[#071326] border border-amber-400/40 p-3">
            <div className="text-[10px] font-bold text-amber-300 uppercase">
              {runSyncStatus?.state === 'error'
                ? 'Coins (Not Saved)'
                : runSyncStatus?.state === 'syncing'
                ? 'Coins (Saving...)'
                : isPendingClaim || isClaimRetry
                ? 'Coins Earned (Pending)'
                : 'Coins Credited'}
            </div>
            <div className="font-mono-num font-black text-lg text-amber-300 flex items-center gap-1.5">
              <GoldCoinIcon className="w-4 h-4" />
              {displayedCoins}
            </div>
          </div>
          <div className="rounded-xl bg-[#071326] border border-cyan-400/35 p-3">
            <div className="text-[10px] font-bold text-cyan-300 uppercase">
              {runSyncStatus?.state === 'error'
                ? 'XP (Not Saved)'
                : runSyncStatus?.state === 'syncing'
                ? 'XP (Saving...)'
                : isPendingClaim || isClaimRetry
                ? 'XP Earned (Pending)'
                : 'XP Credited'}
            </div>
            <div className="font-mono-num font-black text-lg text-cyan-200">{displayedXp}</div>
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

        {runSyncStatus?.state === 'syncing' && (
          <div className="rounded-xl bg-sky-500/15 border border-cyan-300/40 px-3 py-2 text-xs font-bold text-cyan-100">
            Saving quest progress to the server...
          </div>
        )}

        {isPendingClaim && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-300/60 px-3.5 py-3 text-left flex flex-col gap-2">
            <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
              <span>Sign in to permanently save and credit your earned rewards!</span>
            </div>
            {(runSyncStatus.pendingCount ?? 0) > 1 && (
              <div className="text-[11px] font-bold text-amber-100/90">
                Accumulated Pending ({runSyncStatus.pendingCount} Quests): +
                {runSyncStatus.totalPendingCoins ?? 0} Coins &bull; +{runSyncStatus.totalPendingXp ?? 0} XP
              </div>
            )}
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {onClaimRewards && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onClaimRewards();
                  }}
                  className="gold-cta flex-1 min-w-[140px] py-2 px-3 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center justify-center gap-1.5"
                >
                  <Gift className="w-4 h-4" />
                  <span>Claim Rewards</span>
                </button>
              )}
              {onContinueAsGuest && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onContinueAsGuest();
                  }}
                  className="py-2 px-3 rounded-xl bg-slate-800/90 hover:bg-slate-700 border border-sky-400/40 text-xs font-extrabold text-sky-100"
                >
                  Continue as Guest
                </button>
              )}
            </div>
          </div>
        )}

        {isClaimRetry && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-400/50 px-3 py-2.5 text-left flex flex-col gap-2">
            <div className="text-xs font-extrabold text-amber-200">
              Pending Rewards Ready — Safe Claim Retry
            </div>
            <div className="text-[11px] text-amber-100/85">
              {runSyncStatus.message ||
                'Your account is signed in. Retry claiming your pending rewards safely.'}
            </div>
            {onClaimRewards && (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onClaimRewards();
                }}
                className="self-start px-3 py-1.5 rounded-lg bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs"
              >
                Retry Claim Rewards
              </button>
            )}
          </div>
        )}

        {runSyncStatus?.state === 'synced' && (runSyncStatus.claimedCount ?? 0) > 0 && (
          <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/50 px-3 py-2 text-xs font-extrabold text-emerald-200 flex items-center justify-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Claimed +{runSyncStatus.coinsGranted ?? 0} Coins &amp; +{runSyncStatus.xpGranted ?? 0} XP across{' '}
              {runSyncStatus.claimedCount} quest{runSyncStatus.claimedCount === 1 ? '' : 's'}!
            </span>
          </div>
        )}

        {runSyncStatus?.state === 'error' && (
          <div className="rounded-xl bg-rose-500/15 border border-rose-400/50 px-3 py-2.5 text-left flex flex-col gap-2">
            <div className="text-xs font-extrabold text-rose-200">
              Could not reach server to record quest rewards.
            </div>
            <div className="text-[11px] text-rose-100/85">
              {runSyncStatus.message || 'Unable to reach server economy endpoint.'}
            </div>
            {onRetrySync && (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onRetrySync();
                }}
                className="self-start px-3 py-1 rounded-lg bg-rose-400 hover:bg-rose-300 text-slate-950 font-black text-[11px]"
              >
                Retry Server Sync
              </button>
            )}
          </div>
        )}

        {result.won && (
          <div className="flex flex-col gap-1.5">
            <button
              type="button"
              disabled={!canPostLeaderboard || submitting || Boolean(submittedMsg)}
              onClick={handleSubmitLeaderboard}
              className="w-full py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 disabled:opacity-60 border border-cyan-300/60 text-xs font-extrabold text-cyan-200 flex items-center justify-center gap-1.5"
            >
              <Trophy className="w-3.5 h-3.5 text-amber-300" />
              {submittedMsg ||
                (submitting
                  ? 'Submitting Score...'
                  : !canPostLeaderboard
                  ? 'Verifying Run Before Leaderboard Post...'
                  : 'Post Score to Offchain Leaderboard')}
            </button>
          </div>
        )}

        <div className="flex flex-col gap-2">
          {result.won && (() => {
            const nextLvl = getNextLevelAfter(result.levelId);
            if (!nextLvl || !onNextLevel) return null;
            return (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onNextLevel(nextLvl);
                }}
                className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                Next Stage ({nextLvl.code}: {nextLvl.title})
              </button>
            );
          })()}

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onRetry();
            }}
            className={`${
              result.won && getNextLevelAfter(result.levelId)
                ? 'py-2 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-300/50 text-xs font-extrabold text-white'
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
                if (onOpenWorldMap) {
                  onOpenWorldMap();
                } else {
                  onSwitchMode();
                }
              }}
              className="py-2 rounded-xl bg-sky-600/35 hover:bg-sky-600/50 border border-sky-300/50 text-xs font-extrabold text-white"
            >
              {onOpenWorldMap
                ? 'World Map'
                : result.mode === 'story'
                ? 'Try Rescue Mode'
                : 'Try Story Mode'}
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
/* 2. ISLAND SELECT MODAL (3 Islands x 5 Levels Roadmap)              */
/* ------------------------------------------------------------------ */
interface IslandSelectModalProps {
  profile: PlayerProfile;
  onPlayLevel: (level: LevelConfig) => void;
  onClose: () => void;
}

export function IslandSelectModal({ profile, onPlayLevel, onClose }: IslandSelectModalProps) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-4xl w-full max-h-[90vh] flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-sky-400/30">
          <div>
            <h2 className="font-display font-bold text-2xl text-white">ISLAND ROADMAP</h2>
            <p className="text-xs text-sky-200/80 font-semibold">
              3 Islands &times; 5 Levels &mdash; Complete all 5 stages on an island to unlock the next island
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close island map"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-200"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto grid grid-cols-1 md:grid-cols-3 gap-4">
          {ISLANDS.map((island) => (
            <div
              key={island.id}
              className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 flex flex-col gap-2.5"
            >
              <div>
                <h3 className="font-display font-bold text-lg text-cyan-200">{island.name}</h3>
                <p className="text-[11px] text-sky-200/70">{island.subtitle}</p>
              </div>

              <div className="flex flex-col gap-2">
                {island.levels.map((lvl) => {
                  const completed = profile.completedLevelIds.includes(lvl.id);
                  const unlocked = isLevelUnlocked(profile, lvl.id);
                  return (
                    <div
                      key={lvl.id}
                      className={`rounded-xl p-2.5 border flex items-center justify-between gap-2 ${
                        unlocked
                          ? 'bg-[#0e264a] border-cyan-400/60'
                          : 'bg-slate-900/70 border-slate-700/80 opacity-75'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] font-black px-1.5 py-0.5 rounded bg-sky-500/25 text-sky-200 font-mono-num">
                            {lvl.code}
                          </span>
                          <span className="text-xs font-extrabold text-white truncate">
                            {lvl.title}
                          </span>
                        </div>
                        <div className="text-[10px] text-sky-200/70 mt-0.5 truncate">
                          {unlocked ? lvl.objectiveTitle : 'Complete previous stage to unlock'}
                        </div>
                      </div>

                      {unlocked ? (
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
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* 3. INVENTORY MODAL                                                 */
/* ------------------------------------------------------------------ */
export function InventoryModal({ profile, onClose }: { profile: PlayerProfile; onClose: () => void }) {
  const [viewPose, setViewPose] = useState<LofiPoseKey>('front');
  const equippedSkin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-4">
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
  rescueEvent,
  rescueState,
  onOpenFrostpeakRescue,
  onClaimDaily,
  onClose,
}: {
  profile: PlayerProfile;
  initialTab?: 'daily' | 'events';
  rescueEvent?: RescueEventStatus | null;
  rescueState?: RescueExpeditionState | null;
  onOpenFrostpeakRescue?: () => void;
  onClaimDaily: () => Promise<{ claimed: boolean; message: string }> | { claimed: boolean; message: string };
  onClose: () => void;
}) {
  const [tab, setTab] = useState<'daily' | 'events'>(initialTab);
  const [notice, setNotice] = useState<string | null>(null);
  const [claiming, setClaiming] = useState(false);
  const today = new Date().toISOString().slice(0, 10);
  const alreadyClaimed = profile.lastDailyClaimDate === today;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-4">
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
              {[1, 2, 3, 4, 5, 6, 7].map((day) => {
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
                      +{50 + day * 25}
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
              disabled={alreadyClaimed || claiming}
              onClick={async () => {
                soundFx.coin();
                setClaiming(true);
                try {
                  const res = await onClaimDaily();
                  setNotice(res.message);
                } finally {
                  setClaiming(false);
                }
              }}
              className="gold-cta disabled:opacity-55 py-2.5 rounded-xl font-display font-bold text-base text-slate-950"
            >
              {alreadyClaimed
                ? 'Already Claimed Today'
                : claiming
                ? 'Claiming...'
                : 'Claim Daily Explorer Cache'}
            </button>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            <div className="rounded-xl bg-[#091c38] border border-cyan-300/60 p-3.5 flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-display font-bold text-base text-white">
                  Frostpeak Blizzard Rescue (5-Day Event)
                </span>
                <span
                  className={`text-[10px] font-black px-2 py-0.5 rounded ${
                    rescueEvent?.active
                      ? 'bg-emerald-400/20 text-emerald-200'
                      : 'bg-rose-400/20 text-rose-200'
                  }`}
                >
                  {rescueEvent ? (rescueEvent.active ? 'OPEN' : 'CLOSED') : 'SYNCING'}
                </span>
              </div>
              <p className="text-xs text-sky-200/85">
                Spend 200 Gameplay Coins for 3 Rescue Attempts across 5 connected Frostpeak zones and meet The Village Elder.
                {rescueState ? ` Remaining Attempts: ${rescueState.rescueAttempts}/3.` : ''}
              </p>
              {onOpenFrostpeakRescue && (
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onClose();
                    onOpenFrostpeakRescue();
                  }}
                  className="gold-cta self-start px-3.5 py-1.5 rounded-lg font-display font-bold text-xs text-slate-950"
                >
                  Open Frostpeak Rescue
                </button>
              )}
            </div>

            <div className="rounded-xl bg-[#071326] border border-cyan-400/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-base text-white">
                  Frostpeak Crystal Hunt
                </span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-cyan-400/20 text-cyan-200">
                  ACTIVE
                </span>
              </div>
              <p className="text-xs text-sky-200/80 mt-1">
                Complete Story Mode Stage 1 to earn the Ancient Frost Crystal relic &amp; +150 bonus Coins.
              </p>
            </div>

            <div className="rounded-xl bg-[#071326] border border-violet-400/40 p-3.5">
              <div className="flex items-center justify-between">
                <span className="font-display font-bold text-base text-white">
                  Moonlit Guard Rescue
                </span>
                <span className="text-[10px] font-black px-2 py-0.5 rounded bg-violet-400/20 text-violet-200">
                  ACTIVE
                </span>
              </div>
              <p className="text-xs text-sky-200/80 mt-1">
                Free all 3 stranded villagers in Moonlit Ruins without losing all 3 hearts to earn the Village Warden Seal.
              </p>
            </div>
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
  onSelectOrUnlockSkin: (
    skinId: string
  ) => Promise<{ success: boolean; message: string }> | { success: boolean; message: string };
  onClose: () => void;
}) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busySkinId, setBusySkinId] = useState<string | null>(null);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="navy-panel rounded-2xl max-w-xl w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-4">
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
          {COSMETIC_CATALOG.map((skin) => {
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
                    disabled={busySkinId !== null}
                    onClick={async () => {
                      soundFx.click();
                      setBusySkinId(skin.id);
                      try {
                        const res = await onSelectOrUnlockSkin(skin.id);
                        setFeedback(res.message);
                      } finally {
                        setBusySkinId(null);
                      }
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
