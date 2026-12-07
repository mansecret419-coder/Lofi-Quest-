import React, { useCallback, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CheckCircle2,
  Compass,
  Hand,
  HelpCircle,
  MapPin,
  PackageSearch,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import {
  getRescueItemDef,
  INSPECTABLE_WORLD_OBJECTS,
  InspectableWorldObject,
} from '../../data/rescueItems';
import { FROSTPEAK_RESCUE_AREAS } from '../../data/rescueNpcRegistry';
import { RESCUE_OBSTACLES } from '../../data/rescueObstacles';
import {
  collectItemIntoBackpack,
  combineBackpackSlots,
  dropBackpackSlotAtLocation,
  findUnaccountedEssentialObjectIds,
  inspectWorldObjectInState,
  moveFieldKitPlayer,
  readFieldKitMeta,
  restoreMissingEssentialObjects,
  WorldPoint,
} from '../../services/rescue/rescueBackpackEngine';
import {
  commitObstacleCompletion,
  evaluateObstacleAttempt,
  getObstacleHintStatus,
  isItemCompatibleWithObstacle,
  isObstacleResolved,
  ObstacleInteractionMethod,
  requestNextObstacleHintTier,
} from '../../services/rescue/rescueObstacleEngine';
import { PlayerProfile } from '../../types/game';
import {
  RESCUE_ATTEMPTS_PER_ENTRY,
  RescueAreaId,
  RescueDroppedItem,
  RescueExpeditionState,
} from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { LofiCharacter } from '../common/LofiArtwork';
import { RescueItemArtwork } from '../common/RescueItemArtwork';
import { RescueObstacleArtwork } from '../common/RescueObstacleArtwork';
import { TopHudBar } from '../common/TopHudBar';
import { InspectModalTarget, InspectObjectModal } from '../modals/InspectObjectModal';
import { RescueHintModal } from '../modals/RescueHintModal';
import { RescueJournalModal } from '../modals/RescueJournalModal';
import {
  ActiveLofiAnimation,
  LofiActionAnimationOverlay,
} from '../rescue/LofiActionAnimationOverlay';
import { RescueBackpackBar } from '../rescue/RescueBackpackBar';

const RESCUE_NIGHT_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';
const FIELD_KIT_AREAS: RescueAreaId[] = [
  'blocked_mountain_pass',
  'first_discovery',
  'echoing_caves',
];

interface FrostpeakFieldKitScreenProps {
  profile: PlayerProfile;
  liveSuiBalance: string | null;
  rescueState: RescueExpeditionState;
  onRename: (name: string) => void;
  onSaveRescuePatch: (
    patch: Partial<RescueExpeditionState>
  ) => Promise<{ ok: boolean; error?: string }>;
  onOpenSettings: () => void;
  onOpenMarketplace: () => void;
  onOpenRewards: () => void;
  onOpenAccountUpgrade: () => void;
  onBackToEntry: () => void;
}

export function FrostpeakFieldKitScreen({
  profile,
  liveSuiBalance,
  rescueState,
  onRename,
  onSaveRescuePatch,
  onOpenSettings,
  onOpenMarketplace,
  onOpenRewards,
  onOpenAccountUpgrade,
  onBackToEntry,
}: FrostpeakFieldKitScreenProps) {
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const meta = useMemo(() => readFieldKitMeta(rescueState), [rescueState]);
  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const [focusedObstacleId, setFocusedObstacleId] = useState<string | null>(null);
  const [sideTab, setSideTab] = useState<'obstacles' | 'drops'>('obstacles');
  const [inspectTarget, setInspectTarget] = useState<InspectModalTarget | null>(null);
  const [journalOpen, setJournalOpen] = useState(false);
  const [hintObstacleId, setHintObstacleId] = useState<string | null>(null);
  const [activeAnimation, setActiveAnimation] = useState<ActiveLofiAnimation | null>(null);
  const [syncing, setSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [combineFeedback, setCombineFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const controlsLocked = syncing || Boolean(activeAnimation);
  const activeArea = meta.playerPos.area;

  const collectedSet = useMemo(
    () => new Set(meta.collectedWorldObjectIds),
    [meta.collectedWorldObjectIds]
  );

  const areaObjects = useMemo(
    () =>
      INSPECTABLE_WORLD_OBJECTS.filter(
        (obj) => obj.area === activeArea && (!obj.collectible || !collectedSet.has(obj.objectId))
      ),
    [activeArea, collectedSet]
  );

  const areaObstacles = useMemo(
    () => RESCUE_OBSTACLES.filter((obs) => obs.area === activeArea),
    [activeArea]
  );

  const areaDrops = useMemo(
    () => rescueState.droppedItems.filter((drop) => drop.area === activeArea),
    [rescueState.droppedItems, activeArea]
  );

  const missingEssentialCount = useMemo(
    () => findUnaccountedEssentialObjectIds(rescueState).length,
    [rescueState]
  );

  const highlightSlotIndex = draggedSlotIndex ?? selectedSlotIndex;
  const highlightItemId =
    highlightSlotIndex !== null && highlightSlotIndex < rescueState.backpack.length
      ? rescueState.backpack[highlightSlotIndex].itemId
      : null;

  const activeHintStatus = useMemo(
    () => (hintObstacleId ? getObstacleHintStatus(rescueState, hintObstacleId) : null),
    [rescueState, hintObstacleId]
  );

  const persistState = useCallback(
    async (nextState: RescueExpeditionState, successText?: string) => {
      setSyncing(true);
      try {
        const res = await onSaveRescuePatch({
          currentArea: nextState.currentArea,
          backpack: nextState.backpack,
          droppedItems: nextState.droppedItems,
          journal: nextState.journal,
          hintUnlockCount: nextState.hintUnlockCount,
          puzzleStates: nextState.puzzleStates,
        });
        if (!res.ok) {
          setStatusNotice({
            ok: false,
            text: res.error || 'Server save interrupted — your items and progress were NOT lost.',
          });
          return false;
        }
        if (successText) {
          setStatusNotice({ ok: true, text: successText });
        }
        return true;
      } finally {
        setSyncing(false);
      }
    },
    [onSaveRescuePatch]
  );

  const handleSelectArea = async (area: RescueAreaId) => {
    if (controlsLocked || area === activeArea) return;
    soundFx.click();
    setFocusedObstacleId(null);
    const nextState = moveFieldKitPlayer(rescueState, {
      area,
      x: meta.playerPos.x,
      y: meta.playerPos.y,
    });
    await persistState(
      nextState,
      `Moved to ${FROSTPEAK_RESCUE_AREAS.find((a) => a.id === area)?.title || area}.`
    );
  };

  const handleMapTap = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (controlsLocked) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const relX = Math.max(0.06, Math.min(0.94, (e.clientX - rect.left) / rect.width));
    const relY = Math.max(0.24, Math.min(0.88, (e.clientY - rect.top) / rect.height));
    const nextPoint: WorldPoint = {
      area: activeArea,
      x: Math.round(relX * 900),
      y: Math.round(relY * 380),
    };
    const nextState = moveFieldKitPlayer(rescueState, nextPoint);
    await persistState(nextState, `Lofi position updated to (${nextPoint.x}, ${nextPoint.y}).`);
  };

  const handleInspectWorldObject = async (obj: InspectableWorldObject) => {
    if (controlsLocked) return;
    soundFx.click();
    const { nextState, clueRecorded } = inspectWorldObjectInState(rescueState, obj);
    setInspectTarget({ kind: 'world', object: obj, clueRecorded });
    if (clueRecorded || !meta.inspectedObjectIds.includes(obj.objectId)) {
      await persistState(
        nextState,
        clueRecorded && obj.clueEntry
          ? `Recorded clue "${obj.clueEntry.title}" in Journal.`
          : undefined
      );
    }
  };

  const handleInspectDroppedItem = (drop: RescueDroppedItem) => {
    if (controlsLocked) return;
    soundFx.click();
    setInspectTarget({ kind: 'drop', drop });
  };

  const handleCollectFromModal = async (replaceSlotIndex?: number) => {
    if (!inspectTarget || controlsLocked) return;
    const itemId =
      inspectTarget.kind === 'world' ? inspectTarget.object.itemId : inspectTarget.drop.itemId;
    if (!itemId) return;

    const outcome = collectItemIntoBackpack({
      state: rescueState,
      itemId,
      quantity: inspectTarget.kind === 'drop' ? inspectTarget.drop.quantity : 1,
      dropLocation: meta.playerPos,
      sourceWorldObjectId:
        inspectTarget.kind === 'world' ? inspectTarget.object.objectId : undefined,
      sourceDropId: inspectTarget.kind === 'drop' ? inspectTarget.drop.dropId : undefined,
      replaceSlotIndex,
    });

    if (outcome.status === 'added' || outcome.status === 'replaced') {
      const saved = await persistState(outcome.nextState, outcome.message);
      if (saved) {
        setInspectTarget(null);
      }
    } else {
      setStatusNotice({ ok: false, text: outcome.message });
    }
  };

  const handleDropSlot = async (slotIndex: number) => {
    if (controlsLocked) return;
    const dropped = dropBackpackSlotAtLocation(rescueState, slotIndex, meta.playerPos);
    if (!dropped.ok) {
      setStatusNotice({ ok: false, text: dropped.message });
      return;
    }
    setSelectedSlotIndex(null);
    await persistState(dropped.nextState, dropped.message);
  };

  const handleCombineSlots = async (slotA: number, slotB: number) => {
    if (controlsLocked) return;
    const outcome = combineBackpackSlots(rescueState, slotA, slotB, activeArea);
    setCombineFeedback({ ok: outcome.ok, text: outcome.message });
    if (outcome.ok) {
      soundFx.coin();
      setSelectedSlotIndex(null);
      await persistState(outcome.nextState, outcome.message);
    } else {
      soundFx.hurt();
    }
  };

  /**
   * Unified obstacle handler called identically by BOTH:
   * - Method A (Select & Interact)
   * - Method B (Drag & Drop)
   */
  const triggerObstacleAttempt = useCallback(
    async (
      obstacleId: string,
      slotIdx: number | null,
      method: ObstacleInteractionMethod
    ) => {
      if (controlsLocked) return;
      setFocusedObstacleId(obstacleId);

      const evaluation = evaluateObstacleAttempt({
        state: rescueState,
        obstacleId,
        slotIndex: slotIdx,
        method,
      });

      if (evaluation.kind === 'invalid_target' || evaluation.kind === 'no_item_selected') {
        soundFx.click();
        setStatusNotice({ ok: false, text: evaluation.message });
        return;
      }

      if (evaluation.kind === 'already_resolved') {
        soundFx.click();
        setStatusNotice({ ok: true, text: evaluation.message });
        return;
      }

      if (evaluation.kind === 'wrong_item') {
        soundFx.hurt();
        setStatusNotice({ ok: false, text: evaluation.message });
        if (evaluation.newAttemptRecorded) {
          await persistState(evaluation.nextState);
        }
        return;
      }

      // Valid item match: move Lofi toward obstacle, lock controls, focus camera, and play Lofi action animation.
      // Item consumption is deferred cleanly until animation finishes & server persistence confirms!
      soundFx.interact();
      setActiveAnimation({
        obstacle: evaluation.obstacle,
        slotIndex: evaluation.slotIndex,
        itemId: evaluation.item.itemId,
        itemName: evaluation.item.name,
        animationType: evaluation.animationType,
        durationMs: evaluation.animationDurationMs,
        label: evaluation.animationLabel,
      });
    },
    [controlsLocked, rescueState, persistState]
  );

  const handleAnimationComplete = useCallback(
    async (completed: ActiveLofiAnimation) => {
      setActiveAnimation(null);

      const completion = commitObstacleCompletion({
        state: rescueState,
        obstacleId: completed.obstacle.id,
        slotIndex: completed.slotIndex,
        expectedItemId: completed.itemId,
      });

      if (!completion.ok) {
        setStatusNotice({ ok: false, text: completion.message });
        return;
      }

      const positioned = moveFieldKitPlayer(completion.nextState, {
        area: completed.obstacle.area,
        x: Math.max(48, Math.min(860, completed.obstacle.x - 42)),
        y: completed.obstacle.y + 34,
      });

      const saved = await persistState(positioned, completion.message);
      if (saved) {
        soundFx.rescue();
        setSelectedSlotIndex(null);
      }
    },
    [rescueState, persistState]
  );

  const handleAnimationCancel = useCallback(() => {
    setActiveAnimation(null);
    setStatusNotice({
      ok: false,
      text: 'Interaction interrupted before completion — your Backpack item was NOT consumed.',
    });
  }, []);

  const handleOpenHelpModal = useCallback(
    (explicitObstacleId?: string) => {
      if (controlsLocked) return;
      soundFx.click();
      const targetId =
        explicitObstacleId ||
        (focusedObstacleId && areaObstacles.some((o) => o.id === focusedObstacleId)
          ? focusedObstacleId
          : null) ||
        areaObstacles.find((o) => !isObstacleResolved(rescueState, o.id))?.id ||
        areaObstacles[0]?.id ||
        null;

      if (!targetId) {
        setStatusNotice({
          ok: false,
          text: 'No obstacle puzzles exist in this area.',
        });
        return;
      }
      setFocusedObstacleId(targetId);
      setHintObstacleId(targetId);
    },
    [controlsLocked, focusedObstacleId, areaObstacles, rescueState]
  );

  const handleRequestNextHint = useCallback(
    async (obstacleId: string) => {
      if (controlsLocked) return;
      const res = requestNextObstacleHintTier(rescueState, obstacleId);
      if (!res.ok) {
        setStatusNotice({ ok: false, text: res.message });
        return;
      }
      soundFx.coin();
      await persistState(res.nextState, res.message);
    },
    [controlsLocked, rescueState, persistState]
  );

  const handleRestoreEssentials = async () => {
    if (controlsLocked) return;
    const recovered = restoreMissingEssentialObjects(rescueState);
    if (recovered.restoredCount > 0) {
      soundFx.coin();
      await persistState(
        recovered.nextState,
        `Recovered ${recovered.restoredCount} essential supply item(s) to their Frostpeak locations.`
      );
    }
  };

  // Subtle camera focus transform centering toward the active obstacle during interaction animation
  const cameraTransformStyle = useMemo(() => {
    if (!activeAnimation) return undefined;
    const tx = Math.max(-14, Math.min(14, (0.5 - activeAnimation.obstacle.x / 900) * 28));
    const ty = Math.max(-10, Math.min(10, (0.5 - activeAnimation.obstacle.y / 380) * 20));
    return {
      transform: `scale(1.12) translate(${tx}%, ${ty}%)`,
    };
  }, [activeAnimation]);

  const resolvedAreaCount = areaObstacles.filter((o) => isObstacleResolved(rescueState, o.id)).length;

  return (
    <div className="relative w-full h-full overflow-hidden flex flex-col justify-between">
      <img
        src={RESCUE_NIGHT_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-[#07152b]/80 via-[#07152b]/70 to-[#061124]/95" />

      <TopHudBar
        profile={profile}
        liveSuiBalance={liveSuiBalance}
        onRename={onRename}
        onOpenSettings={onOpenSettings}
        onOpenMarketplace={onOpenMarketplace}
        onOpenRewards={onOpenRewards}
        onOpenAccountUpgrade={onOpenAccountUpgrade}
      />

      <main className="relative z-10 flex-1 min-h-0 overflow-y-auto px-3 sm:px-5 py-2 flex flex-col gap-2.5 max-w-6xl w-full mx-auto">
        {/* Top Area Selector + Sync Strip */}
        <div className="navy-panel rounded-2xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-extrabold text-cyan-200 flex items-center gap-1 mr-1">
              <Compass className="w-4 h-4" />
              <span>Area:</span>
            </span>
            {FIELD_KIT_AREAS.map((areaId) => {
              const cfg = FROSTPEAK_RESCUE_AREAS.find((a) => a.id === areaId);
              const selected = activeArea === areaId;
              return (
                <button
                  key={areaId}
                  type="button"
                  disabled={controlsLocked}
                  onClick={() => void handleSelectArea(areaId)}
                  className={`min-h-[38px] px-3 py-1 rounded-xl text-xs font-extrabold border whitespace-nowrap disabled:opacity-60 ${
                    selected
                      ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                      : 'bg-[#071326] text-sky-200 border-sky-400/35'
                  }`}
                >
                  {cfg?.title || areaId}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs font-mono-num text-sky-200/85">
            <span>
              Obstacles {resolvedAreaCount}/{areaObstacles.length}
            </span>
            <span>&middot;</span>
            <span>
              {rescueState.rescueAttempts}/{RESCUE_ATTEMPTS_PER_ENTRY} Attempts
            </span>
            <span>&middot;</span>
            <span className="inline-flex items-center gap-1 text-emerald-300 font-bold">
              {syncing ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Synced
                </>
              )}
            </span>
          </div>
        </div>

        {/* Anti-Softlock Recovery Notice if needed */}
        {missingEssentialCount > 0 && (
          <div className="rounded-xl bg-amber-500/20 border border-amber-300/60 px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-100">
            <span className="flex items-center gap-1.5 font-bold">
              <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0" />
              {missingEssentialCount} essential Frostpeak item(s) not present in Backpack or ground drops.
            </span>
            <button
              type="button"
              disabled={controlsLocked}
              onClick={() => void handleRestoreEssentials()}
              className="min-h-[36px] px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-xs"
            >
              Restore Essential Supply
            </button>
          </div>
        )}

        {/* Interactive Snowfield Map + Obstacles / Ground Drops Drawer */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 flex-1 min-h-[220px]">
          {/* Interactive Coordinate Field */}
          <section className="lg:col-span-8 navy-panel rounded-2xl p-3 flex flex-col gap-2 relative overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs sm:text-sm font-extrabold text-white flex items-center gap-1.5">
                <PackageSearch className="w-4 h-4 text-cyan-300 shrink-0" />
                <span>
                  {highlightItemId
                    ? `Target Highlight Active (${getRescueItemDef(highlightItemId)?.shortLabel || 'Item'}) — Tap or Drop on glowing obstacle`
                    : 'Tap objects to inspect, select or drag Backpack items onto obstacles, or tap HELP for hints'}
                </span>
              </div>
            </div>

            <div
              onClick={(e) => void handleMapTap(e)}
              className="relative flex-1 min-h-[205px] rounded-xl bg-gradient-to-b from-[#0b1f3f] via-[#102c57] to-[#0a1a33] border border-sky-400/35 overflow-hidden cursor-crosshair"
            >
              <div
                style={cameraTransformStyle}
                className="relative w-full h-full min-h-[205px] transition-transform duration-300 ease-out"
              >
                {/* Subtle snowridge horizon */}
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-sky-200/10 to-transparent pointer-events-none" />

                {/* Lofi Position Marker */}
                <div
                  style={{
                    left: `${(meta.playerPos.x / 900) * 100}%`,
                    top: `${(meta.playerPos.y / 380) * 100}%`,
                  }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 z-10 pointer-events-none flex flex-col items-center"
                >
                  <div className="px-1.5 py-0.5 rounded bg-amber-400 text-slate-950 text-[9px] font-black mb-0.5 shadow">
                    Lofi ({meta.playerPos.x},{meta.playerPos.y})
                  </div>
                  <LofiCharacter
                    pose="front"
                    scarfColor={skin.scarfColor}
                    className="w-10 h-12 drop-shadow-lg"
                  />
                </div>

                {/* Area Obstacles (Valid targets highlight on BOTH Select & Drag) */}
                {areaObstacles.map((obs) => {
                  const resolved = isObstacleResolved(rescueState, obs.id);
                  const compatible = isItemCompatibleWithObstacle(
                    rescueState,
                    obs.id,
                    highlightItemId
                  );
                  const focused = focusedObstacleId === obs.id;

                  return (
                    <button
                      key={obs.id}
                      type="button"
                      data-obstacle-id={obs.id}
                      disabled={controlsLocked}
                      onClick={(e) => {
                        e.stopPropagation();
                        void triggerObstacleAttempt(obs.id, selectedSlotIndex, 'select_interact');
                      }}
                      style={{
                        left: `${(obs.x / 900) * 100}%`,
                        top: `${(obs.y / 380) * 100}%`,
                      }}
                      className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[52px] min-h-[52px] px-2 py-1 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-lg transition-all z-15 ${
                        resolved
                          ? 'bg-emerald-950/90 border-emerald-400/75 text-emerald-100'
                          : compatible
                          ? 'bg-[#0b354f] border-cyan-300 ring-2 ring-amber-300/85 scale-105 text-white'
                          : focused
                          ? 'bg-[#2a1736]/95 border-amber-300 text-amber-100'
                          : 'bg-[#22122b]/95 border-rose-400/70 text-rose-100'
                      }`}
                    >
                      <RescueObstacleArtwork
                        artworkKey={obs.artworkKey}
                        resolved={resolved}
                        className="w-7 h-7"
                      />
                      <span className="text-[9px] font-black whitespace-nowrap max-w-[92px] truncate">
                        {obs.title}
                      </span>
                      {compatible && !resolved && (
                        <span className="px-1 rounded bg-amber-400 text-slate-950 text-[8px] font-black leading-tight">
                          Use Here
                        </span>
                      )}
                      {resolved && (
                        <span className="px-1 rounded bg-emerald-400 text-slate-950 text-[8px] font-black leading-tight">
                          Cleared
                        </span>
                      )}
                    </button>
                  );
                })}

                {/* World Inspectable Objects */}
                {areaObjects.map((obj) => (
                  <button
                    key={obj.objectId}
                    type="button"
                    disabled={controlsLocked}
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleInspectWorldObject(obj);
                    }}
                    style={{
                      left: `${(obj.x / 900) * 100}%`,
                      top: `${(obj.y / 380) * 100}%`,
                    }}
                    className={`absolute -translate-x-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] px-2 py-1 rounded-xl border-2 flex flex-col items-center justify-center gap-0.5 shadow-lg ${
                      obj.collectible
                        ? 'bg-[#081b38]/95 border-cyan-300/75 text-white'
                        : 'bg-[#171c3a]/95 border-amber-300/75 text-amber-100'
                    }`}
                  >
                    <RescueItemArtwork artworkKey={obj.artworkKey} className="w-6 h-6" />
                    <span className="text-[9px] font-extrabold whitespace-nowrap max-w-[82px] truncate">
                      {obj.title}
                    </span>
                  </button>
                ))}

                {/* Dropped Items Saved at Exact World Locations */}
                {areaDrops.map((drop) => {
                  const def = getRescueItemDef(drop.itemId);
                  return (
                    <button
                      key={drop.dropId}
                      type="button"
                      disabled={controlsLocked}
                      onClick={(e) => {
                        e.stopPropagation();
                        handleInspectDroppedItem(drop);
                      }}
                      style={{
                        left: `${(drop.x / 900) * 100}%`,
                        top: `${(drop.y / 380) * 100}%`,
                      }}
                      className="absolute -translate-x-1/2 -translate-y-1/2 min-w-[44px] min-h-[44px] px-2 py-1 rounded-xl bg-emerald-950/95 border-2 border-emerald-300 text-emerald-100 flex flex-col items-center justify-center gap-0.5 shadow-lg z-20"
                    >
                      <RescueItemArtwork
                        artworkKey={def?.artworkKey || 'pickaxe'}
                        className="w-6 h-6"
                      />
                      <span className="text-[9px] font-black whitespace-nowrap">
                        Dropped ({drop.x},{drop.y})
                      </span>
                    </button>
                  );
                })}
              </div>

              {/* Expressive Lofi Action Animation Overlay */}
              <LofiActionAnimationOverlay
                action={activeAnimation}
                scarfColor={skin.scarfColor}
                onComplete={handleAnimationComplete}
                onCancel={handleAnimationCancel}
              />
            </div>
          </section>

          {/* Right Side Drawer: Area Obstacles + Hint Status OR Saved Ground Drops */}
          <aside className="lg:col-span-4 navy-panel rounded-2xl p-3 flex flex-col gap-2 max-h-[260px] lg:max-h-none">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setSideTab('obstacles');
                }}
                className={`min-h-[36px] flex-1 px-2.5 py-1 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 ${
                  sideTab === 'obstacles'
                    ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                    : 'bg-[#071326] text-sky-200 border-sky-400/35'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Obstacles ({areaObstacles.length})</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setSideTab('drops');
                }}
                className={`min-h-[36px] flex-1 px-2.5 py-1 rounded-xl text-xs font-extrabold border flex items-center justify-center gap-1 ${
                  sideTab === 'drops'
                    ? 'bg-emerald-400 text-slate-950 border-emerald-200'
                    : 'bg-[#071326] text-sky-200 border-sky-400/35'
                }`}
              >
                <MapPin className="w-3.5 h-3.5" />
                <span>Drops ({rescueState.droppedItems.length})</span>
              </button>
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-2">
              {sideTab === 'obstacles' ? (
                areaObstacles.map((obs) => {
                  const resolved = isObstacleResolved(rescueState, obs.id);
                  const compatible = isItemCompatibleWithObstacle(
                    rescueState,
                    obs.id,
                    highlightItemId
                  );
                  const hintStat = getObstacleHintStatus(rescueState, obs.id);

                  return (
                    <div
                      key={obs.id}
                      data-obstacle-id={obs.id}
                      className={`rounded-xl p-2.5 border flex flex-col gap-2 ${
                        resolved
                          ? 'bg-emerald-950/35 border-emerald-400/45'
                          : compatible
                          ? 'bg-[#0c2d4a] border-cyan-300'
                          : 'bg-[#071326] border-sky-400/35'
                      }`}
                    >
                      <div className="flex items-start gap-2.5">
                        <RescueObstacleArtwork
                          artworkKey={obs.artworkKey}
                          resolved={resolved}
                          className="w-8 h-8 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-extrabold text-white truncate">
                            {obs.title}
                          </div>
                          <p className="text-[11px] text-sky-200/80 leading-snug mt-0.5">
                            {resolved ? obs.resolvedDescription : obs.blockedDescription}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <button
                          type="button"
                          disabled={controlsLocked}
                          onClick={() =>
                            void triggerObstacleAttempt(
                              obs.id,
                              selectedSlotIndex,
                              'select_interact'
                            )
                          }
                          className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-black ${
                            resolved
                              ? 'bg-emerald-500/20 text-emerald-200 border border-emerald-400/40'
                              : compatible
                              ? 'gold-cta text-slate-950'
                              : selectedSlotIndex !== null
                              ? 'bg-sky-500/25 text-white border border-sky-300/45'
                              : 'bg-slate-800 text-sky-200 border border-sky-400/30'
                          }`}
                        >
                          {resolved
                            ? 'Cleared'
                            : selectedSlotIndex !== null
                            ? 'Use Selected Item'
                            : 'Select Item First'}
                        </button>

                        {!resolved && hintStat && (
                          <button
                            type="button"
                            disabled={controlsLocked}
                            onClick={() => handleOpenHelpModal(obs.id)}
                            className={`min-h-[36px] px-2.5 py-1 rounded-lg text-[11px] font-black border flex items-center gap-1 ${
                              hintStat.unlocked
                                ? 'bg-amber-400 text-slate-950 border-amber-200'
                                : 'bg-[#0d2244] text-amber-200 border-amber-300/40'
                            }`}
                          >
                            <HelpCircle className="w-3.5 h-3.5" />
                            <span>
                              {hintStat.unlocked
                                ? `Hint (${hintStat.revealedTier}/3)`
                                : `Attempts ${hintStat.meaningfulAttempts}/2`}
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })
              ) : rescueState.droppedItems.length === 0 ? (
                <div className="rounded-xl bg-[#071326] border border-sky-400/25 p-3 text-xs text-sky-200/75 leading-relaxed">
                  No items dropped on the ground yet. Drop an item from your 5-slot Backpack or replace one when full—it stays saved at exact world coordinates across refreshes.
                </div>
              ) : (
                rescueState.droppedItems.map((drop) => {
                  const def = getRescueItemDef(drop.itemId);
                  return (
                    <button
                      key={drop.dropId}
                      type="button"
                      disabled={controlsLocked}
                      onClick={() => handleInspectDroppedItem(drop)}
                      className="min-h-[48px] rounded-xl bg-[#071326] hover:bg-[#0d2244] border border-emerald-400/40 px-3 py-2 flex items-center justify-between gap-2 text-left"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <RescueItemArtwork
                          artworkKey={def?.artworkKey || 'pickaxe'}
                          className="w-7 h-7 shrink-0"
                        />
                        <div className="min-w-0">
                          <div className="text-xs font-extrabold text-white truncate">
                            {drop.name}
                          </div>
                          <div className="text-[11px] text-emerald-200/80 truncate">
                            {drop.area.replace(/_/g, ' ')} · ({drop.x}, {drop.y})
                          </div>
                        </div>
                      </div>
                      <span className="px-2 py-1 rounded-lg bg-emerald-400 text-slate-950 text-[10px] font-black shrink-0">
                        Inspect
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        </div>

        {/* Status Toast */}
        {statusNotice && (
          <div
            className={`rounded-xl px-3.5 py-2 text-xs font-bold border ${
              statusNotice.ok
                ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-200'
                : 'bg-rose-500/15 border-rose-400/45 text-rose-200'
            }`}
          >
            {statusNotice.text}
          </div>
        )}

        {/* 5-Slot Rescue Backpack & Dual Drag/Select Bar */}
        <RescueBackpackBar
          backpack={rescueState.backpack}
          journalCount={rescueState.journal.length}
          selectedSlotIndex={selectedSlotIndex}
          busy={controlsLocked}
          combineFeedback={combineFeedback}
          onSelectSlot={setSelectedSlotIndex}
          onDropSlot={handleDropSlot}
          onCombineSlots={handleCombineSlots}
          onDropItemOnObstacle={(obstacleId, slotIdx) => {
            void triggerObstacleAttempt(obstacleId, slotIdx, 'drag_drop');
          }}
          onDragItemChange={setDraggedSlotIndex}
          onOpenJournal={() => {
            if (!controlsLocked) setJournalOpen(true);
          }}
          onClearFeedback={() => setCombineFeedback(null)}
        />
      </main>

      {/* Bottom Navigation & Preserved HELP Control */}
      <footer className="relative z-10 px-3 sm:px-5 pb-2.5 pt-1 flex items-center justify-between gap-3 shrink-0">
        <button
          type="button"
          disabled={controlsLocked}
          onClick={() => {
            soundFx.click();
            onBackToEntry();
          }}
          className="min-h-[40px] px-4 py-2 rounded-xl bg-[#0b1d3a]/90 border-2 border-sky-400/50 hover:border-cyan-300 text-white font-extrabold text-xs sm:text-sm flex items-center gap-1.5 whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Event Screen</span>
        </button>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-bold text-sky-200/75 hidden md:inline">
            Dual Controls: Select &amp; Tap OR Drag &amp; Drop · Free 3-Tier Hints
          </span>

          {/* Preserved HELP Control Label */}
          <button
            type="button"
            disabled={controlsLocked}
            aria-label="Help and Hints"
            onClick={() => handleOpenHelpModal()}
            className="min-h-[44px] px-4 py-2 rounded-xl border-2 border-[#0b1c36] bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs sm:text-sm flex items-center gap-1.5 shadow-lg whitespace-nowrap shrink-0"
          >
            <Hand className="w-4 h-4 stroke-[2.5]" />
            <span>HELP</span>
          </button>
        </div>
      </footer>

      <InspectObjectModal
        target={inspectTarget}
        backpack={rescueState.backpack}
        busy={controlsLocked}
        onCollect={handleCollectFromModal}
        onClose={() => setInspectTarget(null)}
      />

      <RescueJournalModal
        open={journalOpen}
        entries={rescueState.journal}
        onClose={() => setJournalOpen(false)}
      />

      <RescueHintModal
        open={Boolean(hintObstacleId)}
        hintStatus={activeHintStatus}
        busy={controlsLocked}
        onRequestNextHint={handleRequestNextHint}
        onClose={() => setHintObstacleId(null)}
      />
    </div>
  );
}
