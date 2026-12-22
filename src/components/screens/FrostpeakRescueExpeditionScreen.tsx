import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  Compass,
  Hand,
  HelpCircle,
  Pause,
  Play,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { EXPEDITION_AREAS, REQUIRED_RESCUED_NPC_IDS } from '../../data/frostpeakExpedition';
import { getRescueItemDef } from '../../data/rescueItems';
import {
  FROSTPEAK_NPC_REGISTRY,
  getRescueNpcEntry,
} from '../../data/rescueNpcRegistry';
import { getRescueObstacleById } from '../../data/rescueObstacles';
import {
  FrostpeakRescueScene,
  FrostpeakSceneLaunchData,
} from '../../game/FrostpeakRescueScene';
import { TouchInputState } from '../../game/types';
import {
  areAreaObjectivesComplete,
  canFreeExpeditionNpc,
  completeFinalEscapeOperation,
  confirmVillagerShelterArrival,
  getNpcRescueStatus,
  getShelteredNpcsInGame,
  isSnareResolved,
  recordExpeditionPickup,
  resolveExpeditionSnare,
  startVillagerEvacuation,
  transitionExpeditionArea,
} from '../../services/rescue/frostpeakExpeditionEngine';
import {
  confirmRescueMissionFailure,
  createIdempotencyKey,
  reportRescueHeartLoss,
  startRescueMissionRun,
} from '../../services/rescue/rescueApi';
import {
  collectItemIntoBackpack,
  combineBackpackSlots,
  dropBackpackSlotAtLocation,
  findUnaccountedEssentialObjectIds,
  inspectWorldObjectInState,
  readFieldKitMeta,
  restoreMissingEssentialObjects,
} from '../../services/rescue/rescueBackpackEngine';
import {
  commitObstacleCompletion,
  evaluateObstacleAttempt,
  getObstacleHintStatus,
  isObstacleResolved,
  ObstacleInteractionMethod,
  requestNextObstacleHintTier,
} from '../../services/rescue/rescueObstacleEngine';
import { PlayerProfile } from '../../types/game';
import {
  PlayerServerSnapshot,
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RescueAreaId,
  RescueDroppedItem,
  RescueEventStatus,
  RescueExpeditionState,
  RescueNpcAssetMap,
  RescueNpcId,
  RescueRewardConfig,
} from '../../types/rescue';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon, HeartIcon, LofiCharacter } from '../common/LofiArtwork';
import { RescueNpcPortrait } from '../common/RescueNpcPortrait';
import { InspectModalTarget, InspectObjectModal } from '../modals/InspectObjectModal';
import { RescueHintModal } from '../modals/RescueHintModal';
import { RescueJournalModal } from '../modals/RescueJournalModal';
import {
  ActiveLofiAnimation,
  LofiActionAnimationOverlay,
} from '../rescue/LofiActionAnimationOverlay';
import { RescueBackpackBar } from '../rescue/RescueBackpackBar';

interface FrostpeakRescueExpeditionScreenProps {
  profile: PlayerProfile;
  rescueEvent: RescueEventStatus | null;
  rescueState: RescueExpeditionState;
  rewardConfig: RescueRewardConfig | null;
  npcAssets: Partial<RescueNpcAssetMap>;
  onSaveRescuePatch: (
    patch: Partial<RescueExpeditionState>
  ) => Promise<{ ok: boolean; error?: string }>;
  onSyncServerPlayer: (player: PlayerServerSnapshot, event?: RescueEventStatus) => void;
  onPurchaseEntry: () => Promise<{ ok: boolean; message: string }>;
  onOpenSettings: () => void;
  onBackToEntry: () => void;
}

const EMPTY_TOUCH: TouchInputState = {
  left: false,
  right: false,
  jump: false,
  interact: false,
};

export function FrostpeakRescueExpeditionScreen({
  profile,
  rescueEvent,
  rescueState,
  rewardConfig,
  npcAssets,
  onSaveRescuePatch,
  onSyncServerPlayer,
  onPurchaseEntry,
  onOpenSettings,
  onBackToEntry,
}: FrostpeakRescueExpeditionScreenProps) {
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<FrostpeakRescueScene | null>(null);
  const touchInputRef = useRef<TouchInputState>({ ...EMPTY_TOUCH });
  const rescueStateRef = useRef(rescueState);
  rescueStateRef.current = rescueState;

  const onSyncServerPlayerRef = useRef(onSyncServerPlayer);
  onSyncServerPlayerRef.current = onSyncServerPlayer;
  const runStartGuardRef = useRef<{
    completedKey: string | null;
    inFlightKey: string | null;
  }>({ completedKey: null, inFlightKey: null });

  const activeRunIdRef = useRef<string | null>(rescueState.activeRun?.runId ?? null);
  const failIdempotencyRef = useRef<string | null>(null);
  const skinRef = useRef(skin);
  skinRef.current = skin;
  const initialHeartsRef = useRef(rescueState.activeRun?.hearts ?? 3);
  const livePlayerPosRef = useRef<{ area: RescueAreaId; x: number; y: number }>({
    area: rescueState.currentArea,
    x: 160,
    y: 260,
  });

  const spawnSideRef = useRef<'left' | 'right'>('left');
  const gameRef = useRef<Phaser.Game | null>(null);
  const gameReadyRef = useRef(false);
  const [sceneBootKey, setSceneBootKey] = useState(1);
  const [runStartNonce, setRunStartNonce] = useState(0);
  const [runStartError, setRunStartError] = useState<string | null>(null);

  const [hudHearts, setHudHearts] = useState(rescueState.activeRun?.hearts ?? 3);
  const [nearbyPrompt, setNearbyPrompt] = useState<string | null>(null);
  const [hintBanner, setHintBanner] = useState<string | null>(null);
  const [pressedControls, setPressedControls] = useState<TouchInputState>({ ...EMPTY_TOUCH });

  const [selectedSlotIndex, setSelectedSlotIndex] = useState<number | null>(null);
  const [draggedSlotIndex, setDraggedSlotIndex] = useState<number | null>(null);
  const selectedSlotRef = useRef<number | null>(null);
  selectedSlotRef.current = selectedSlotIndex;

  const [inspectTarget, setInspectTarget] = useState<InspectModalTarget | null>(null);
  const [journalOpen, setJournalOpen] = useState(false);
  const [hintObstacleId, setHintObstacleId] = useState<string | null>(null);
  const [activeAnimation, setActiveAnimation] = useState<ActiveLofiAnimation | null>(null);
  const [paused, setPaused] = useState(false);
  const [shelterRosterOpen, setShelterRosterOpen] = useState(false);
  const [npcDialog, setNpcDialog] = useState<{
    npcId: RescueNpcId;
    text: string;
    canStartEvac: boolean;
  } | null>(null);
  const [failureModal, setFailureModal] = useState<{
    reason: string;
    remainingAttempts: number;
    restartsArea: RescueAreaId;
  } | null>(null);
  const [pendingFailureRetry, setPendingFailureRetry] = useState<{
    reason: string;
    error: string;
  } | null>(null);
  const [operationVictoryOpen, setOperationVictoryOpen] = useState(false);

  const [syncing, setSyncing] = useState(false);
  const [statusNotice, setStatusNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const [combineFeedback, setCombineFeedback] = useState<{ ok: boolean; text: string } | null>(
    null
  );

  const activeArea = rescueState.currentArea;
  const areaCfg = EXPEDITION_AREAS[activeArea];
  const meta = useMemo(() => readFieldKitMeta(rescueState), [rescueState]);
  const missingEssentialCount = useMemo(
    () => findUnaccountedEssentialObjectIds(rescueState).length,
    [rescueState]
  );
  const shelteredNpcs = useMemo(() => getShelteredNpcsInGame(rescueState), [rescueState]);

  const highlightSlotIndex = draggedSlotIndex ?? selectedSlotIndex;
  const highlightItemId =
    highlightSlotIndex !== null && highlightSlotIndex < rescueState.backpack.length
      ? rescueState.backpack[highlightSlotIndex].itemId
      : null;

  const anyModalLocked = Boolean(
    inspectTarget ||
      journalOpen ||
      hintObstacleId ||
      activeAnimation ||
      paused ||
      shelterRosterOpen ||
      npcDialog ||
      failureModal ||
      pendingFailureRetry ||
      operationVictoryOpen
  );

  const saveQueueRef = useRef<Promise<boolean>>(Promise.resolve(true));
  const activeAnimRef = useRef<ActiveLofiAnimation | null>(null);
  activeAnimRef.current = activeAnimation;
  const syncingRef = useRef(false);
  syncingRef.current = syncing;

  const releaseAllTouchControls = useCallback(() => {
    touchInputRef.current.left = false;
    touchInputRef.current.right = false;
    touchInputRef.current.jump = false;
    touchInputRef.current.interact = false;
    sceneRef.current?.setTouchInput('left', false);
    sceneRef.current?.setTouchInput('right', false);
    sceneRef.current?.setTouchInput('jump', false);
    sceneRef.current?.setTouchInput('interact', false);
    setPressedControls({ ...EMPTY_TOUCH });
  }, []);

  useEffect(() => {
    sceneRef.current?.setModalLocked(anyModalLocked);
    if (anyModalLocked) {
      releaseAllTouchControls();
    }
  }, [anyModalLocked, releaseAllTouchControls]);

  useEffect(() => {
    window.addEventListener('blur', releaseAllTouchControls);
    return () => window.removeEventListener('blur', releaseAllTouchControls);
  }, [releaseAllTouchControls]);

  useEffect(() => {
    sceneRef.current?.setHighlightedItemId(highlightItemId);
  }, [highlightItemId]);

  useEffect(() => {
    sceneRef.current?.syncWithRescueState(rescueState);
  }, [rescueState]);

  const hasAttempts = rescueState.rescueAttempts > 0;
  const isEventActive = Boolean(rescueEvent?.active);
  const hasBlockingFailure = Boolean(failureModal || pendingFailureRetry);
  const runLifecycleKey = `${activeArea}:${sceneBootKey}:${runStartNonce}`;

  // Start or resume authoritative server Rescue Run once per active area & run lifecycle
  useEffect(() => {
    if (!hasAttempts || !isEventActive || hasBlockingFailure) return;
    if (
      runStartGuardRef.current.completedKey === runLifecycleKey ||
      runStartGuardRef.current.inFlightKey === runLifecycleKey
    ) {
      return;
    }

    let cancelled = false;
    runStartGuardRef.current.inFlightKey = runLifecycleKey;
    setRunStartError(null);

    if (rescueStateRef.current.activeRun?.area !== activeArea) {
      activeRunIdRef.current = null;
    }

    startRescueMissionRun(activeArea)
      .then((res) => {
        if (cancelled) return;
        runStartGuardRef.current.inFlightKey = null;
        runStartGuardRef.current.completedKey = runLifecycleKey;
        activeRunIdRef.current = res.activeRun.runId;
        initialHeartsRef.current = res.activeRun.hearts;
        setHudHearts(res.activeRun.hearts);
        sceneRef.current?.syncHearts(res.activeRun.hearts);
        onSyncServerPlayerRef.current(res.player, res.event);
      })
      .catch((err) => {
        if (cancelled) return;
        if (runStartGuardRef.current.inFlightKey === runLifecycleKey) {
          runStartGuardRef.current.inFlightKey = null;
        }
        const message =
          err instanceof Error ? err.message : 'Unable to start server Rescue run.';
        setRunStartError(message);
        setStatusNotice({
          ok: false,
          text: message,
        });
      });

    return () => {
      cancelled = true;
      if (runStartGuardRef.current.inFlightKey === runLifecycleKey) {
        runStartGuardRef.current.inFlightKey = null;
      }
    };
  }, [activeArea, runLifecycleKey, hasAttempts, isEventActive, hasBlockingFailure]);

  const persistState = useCallback(
    (
      nextStateOrUpdater:
        | RescueExpeditionState
        | ((latest: RescueExpeditionState) => RescueExpeditionState),
      successText?: string
    ): Promise<boolean> => {
      const queued = saveQueueRef.current.then(async () => {
        const latest = rescueStateRef.current;
        const nextState =
          typeof nextStateOrUpdater === 'function'
            ? nextStateOrUpdater(latest)
            : nextStateOrUpdater;
        setSyncing(true);
        try {
          const res = await onSaveRescuePatch({
            currentArea: nextState.currentArea,
            unlockedAreas: nextState.unlockedAreas,
            completedAreas: nextState.completedAreas,
            backpack: nextState.backpack,
            droppedItems: nextState.droppedItems,
            journal: nextState.journal,
            awaitingShelterNpcIds: nextState.awaitingShelterNpcIds,
            shelterArrivedNpcIds: nextState.shelterArrivedNpcIds,
            hintUnlockCount: nextState.hintUnlockCount,
            puzzleStates: nextState.puzzleStates,
          });
          if (!res.ok) {
            setStatusNotice({
              ok: false,
              text: res.error || 'Server save interrupted — your progress was NOT discarded.',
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
      });
      saveQueueRef.current = queued.catch(() => false);
      return queued;
    },
    [onSaveRescuePatch]
  );

  // Unified obstacle attempt handler (Select & Interact + Drag & Drop)
  const triggerObstacleAttempt = useCallback(
    async (
      obstacleId: string,
      slotIdx: number | null,
      method: ObstacleInteractionMethod
    ) => {
      if (activeAnimRef.current || syncingRef.current) return;
      const current = rescueStateRef.current;
      const evaluation = evaluateObstacleAttempt({
        state: current,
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
    [persistState]
  );

  const handleAnimationComplete = useCallback(
    async (completed: ActiveLofiAnimation) => {
      setActiveAnimation(null);
      const saved = await persistState((latest) => {
        const outcome = commitObstacleCompletion({
          state: latest,
          obstacleId: completed.obstacle.id,
          slotIndex: completed.slotIndex,
          expectedItemId: completed.itemId,
        });
        if (!outcome.ok) {
          return latest;
        }
        let nextState = outcome.nextState;
        if (completed.obstacle.id === 'obs_discovery_climber_aid') {
          const evac = startVillagerEvacuation(nextState, 'first_discovery', 'the_family');
          if (evac.ok) nextState = evac.nextState;
        } else if (completed.obstacle.id === 'obs_caves_hoist_gate') {
          const evac = startVillagerEvacuation(nextState, 'echoing_caves', 'village_miner');
          if (evac.ok) nextState = evac.nextState;
        }
        return nextState;
      }, `${completed.obstacle.title} cleared!`);
      if (saved) {
        soundFx.combat();
        soundFx.rescue();
        setSelectedSlotIndex(null);
      }
    },
    [persistState]
  );

  const handleSnareAttempt = useCallback(
    async (snareId: string, explicitSlotIdx?: number | null) => {
      if (activeAnimRef.current || syncingRef.current) return;
      const current = rescueStateRef.current;
      const area = EXPEDITION_AREAS[current.currentArea];
      if (!area.snare || area.snare.snareId !== snareId) return;

      const chosenSlot = explicitSlotIdx !== undefined ? explicitSlotIdx : selectedSlotRef.current;
      const resolved = resolveExpeditionSnare({
        state: current,
        snare: area.snare,
        slotIndex: chosenSlot,
      });

      if (!resolved.ok) {
        soundFx.hurt();
        setStatusNotice({ ok: false, text: resolved.message });
        return;
      }

      let nextState = resolved.nextState;
      const evac = startVillagerEvacuation(nextState, area.id, area.snare.targetNpcId);
      let msg = resolved.message;
      if (evac.ok) {
        nextState = evac.nextState;
        msg = `${resolved.message} ${evac.message}`;
      }
      const saved = await persistState(nextState, msg);
      if (saved) {
        soundFx.combat();
        soundFx.rescue();
        setSelectedSlotIndex(null);
      }
    },
    [persistState]
  );

  const handleNpcInteract = useCallback((npcId: RescueNpcId) => {
    const current = rescueStateRef.current;
    const area = EXPEDITION_AREAS[current.currentArea];
    const npcCfg = area.npcs.find((n) => n.npcId === npcId);
    const entry = getRescueNpcEntry(npcId);
    const status = getNpcRescueStatus(current, npcId);
    const freeCheck = canFreeExpeditionNpc(current, current.currentArea, npcId);

    soundFx.click();
    if (!npcCfg) {
      setNpcDialog({
        npcId,
        text: `${entry.displayName} is safe inside ${entry.shelterLocation}.`,
        canStartEvac: false,
      });
      return;
    }

    if (status === 'sheltered') {
      setNpcDialog({ npcId, text: npcCfg.shelterLine, canStartEvac: false });
    } else if (status === 'awaiting_shelter') {
      setNpcDialog({ npcId, text: npcCfg.evacuatingLine, canStartEvac: false });
    } else {
      setNpcDialog({
        npcId,
        text: npcCfg.trappedPleas,
        canStartEvac: freeCheck.allowed && npcId !== 'village_elder',
      });
    }
  }, []);

  const handleNpcArrivedShelter = useCallback(
    async (npcId: RescueNpcId) => {
      const preCheck = confirmVillagerShelterArrival(rescueStateRef.current, npcId);
      if (!preCheck.ok || !preCheck.newlyConfirmed) return;

      const saved = await persistState((latest) => {
        const res = confirmVillagerShelterArrival(latest, npcId);
        return res.ok ? res.nextState : latest;
      }, preCheck.message);
      if (saved) {
        soundFx.rescue();
      }
    },
    [persistState]
  );

  const handleTransitionArea = useCallback(
    async (targetArea: RescueAreaId) => {
      const current = rescueStateRef.current;
      const currentIdx = ['blocked_mountain_pass', 'first_discovery', 'lost_villagers', 'echoing_caves', 'final_escape'].indexOf(current.currentArea);
      const targetIdx = ['blocked_mountain_pass', 'first_discovery', 'lost_villagers', 'echoing_caves', 'final_escape'].indexOf(targetArea);

      const res = transitionExpeditionArea(current, targetArea);
      if (!res.ok) {
        soundFx.hurt();
        setStatusNotice({ ok: false, text: res.message });
        return;
      }

      const prevSide = spawnSideRef.current;
      spawnSideRef.current = targetIdx < currentIdx ? 'right' : 'left';
      const saved = await persistState(res.nextState, res.message);
      if (saved) {
        soundFx.interact();
      } else {
        spawnSideRef.current = prevSide;
      }
    },
    [persistState]
  );

  const handlePickupCoinOrShard = useCallback(
    async (pickupId: string) => {
      await persistState((latest) => recordExpeditionPickup(latest, pickupId));
    },
    [persistState]
  );

  const handleFinalEscapeTrigger = useCallback(async () => {
    const current = rescueStateRef.current;
    const res = completeFinalEscapeOperation(current);
    if (!res.ok) {
      soundFx.hurt();
      setStatusNotice({ ok: false, text: res.message });
      return;
    }
    const saved = await persistState(res.nextState, res.message);
    if (saved) {
      soundFx.victory();
      setOperationVictoryOpen(true);
    }
  }, [persistState]);

  const handleHeartDamaged = useCallback(
    async (fromHearts: number, toHearts: number) => {
      setHudHearts(toHearts);
      const runId = activeRunIdRef.current;
      if (!runId) return;
      try {
        const res = await reportRescueHeartLoss({ runId, fromHearts, toHearts });
        onSyncServerPlayerRef.current(res.player);
      } catch {
        // Server fail endpoint includes atomic 2->1->0 recovery if a heart report drops transiently
      }
    },
    []
  );

  const handleAllHeartsLost = useCallback(
    async (reason: string) => {
      setHudHearts(0);
      const runId = activeRunIdRef.current;
      if (!runId) {
        setFailureModal({
          reason,
          remainingAttempts: rescueStateRef.current.rescueAttempts,
          restartsArea: rescueStateRef.current.currentArea,
        });
        return;
      }

      if (!failIdempotencyRef.current) {
        failIdempotencyRef.current = createIdempotencyKey('fail');
      }
      try {
        const res = await confirmRescueMissionFailure({
          runId,
          idempotencyKey: failIdempotencyRef.current,
        });
        activeRunIdRef.current = null;
        failIdempotencyRef.current = null;
        setPendingFailureRetry(null);
        onSyncServerPlayerRef.current(res.player, res.event);
        setFailureModal({
          reason,
          remainingAttempts: res.remainingAttempts,
          restartsArea: res.restartsArea,
        });
      } catch (err) {
        const errText =
          err instanceof Error
            ? err.message
            : 'Could not confirm mission failure with server yet. Retry to continue.';
        setPendingFailureRetry({ reason, error: errText });
        setStatusNotice({
          ok: false,
          text: errText,
        });
      }
    },
    []
  );

  const callbacksRef = useRef({
    triggerObstacleAttempt,
    handleSnareAttempt,
    handleNpcInteract,
    handleNpcArrivedShelter,
    handleTransitionArea,
    handleFinalEscapeTrigger,
    handleHeartDamaged,
    handleAllHeartsLost,
    handlePickupCoinOrShard,
    persistState,
  });
  callbacksRef.current = {
    triggerObstacleAttempt,
    handleSnareAttempt,
    handleNpcInteract,
    handleNpcArrivedShelter,
    handleTransitionArea,
    handleFinalEscapeTrigger,
    handleHeartDamaged,
    handleAllHeartsLost,
    handlePickupCoinOrShard,
    persistState,
  };

  // Mount a single persistent Phaser.Game while the player has active rescue attempts
  useEffect(() => {
    const container = hostRef.current;
    if (!container || !hasAttempts) return;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: 1280,
      height: 720,
      backgroundColor: EXPEDITION_AREAS[rescueStateRef.current.currentArea].skyTopColor,
      audio: { noAudio: true },
      scale: {
        mode: Phaser.Scale.FIT,
        autoCenter: Phaser.Scale.CENTER_BOTH,
      },
      physics: {
        default: 'arcade',
        arcade: {
          gravity: { x: 0, y: 1150 },
          debug: false,
        },
      },
      scene: [],
    });

    gameRef.current = game;
    gameReadyRef.current = Boolean(game.scene?.isBooted);
    if (!gameReadyRef.current) {
      game.events.once(Phaser.Core.Events.READY, () => {
        gameReadyRef.current = true;
      });
    }

    return () => {
      sceneRef.current = null;
      gameReadyRef.current = false;
      gameRef.current = null;
      game.destroy(true);
    };
  }, [hasAttempts]);

  // Start or restart FrostpeakRescueScene inside the persistent Phaser.Game on area, retry, or skin change
  useEffect(() => {
    const game = gameRef.current;
    if (!game || !hasAttempts) return;

    let cancelled = false;
    const launchData: FrostpeakSceneLaunchData = {
      levelId: `frostpeak-${activeArea}`,
      levelName: EXPEDITION_AREAS[activeArea].title,
      mode: 'rescue',
      cosmetic: skinRef.current,
      touchInput: touchInputRef.current,
      areaId: activeArea,
      spawnSide: spawnSideRef.current,
      initialHearts: initialHeartsRef.current,
      rescueState: rescueStateRef.current,
      highlightedItemId: null,
      callbacks: {
        onHudUpdate: () => {},
        onRunComplete: () => {},
        onTogglePauseRequest: () => {
          if (!cancelled) setPaused((p) => !p);
        },
      },
      expeditionCallbacks: {
        onAreaHudUpdate: (info) => {
          if (cancelled) return;
          livePlayerPosRef.current = info.playerPos;
          setHudHearts(info.hearts);
          setHintBanner(info.hintText);
          setNearbyPrompt(info.nearbyPrompt);
        },
        onHeartDamaged: (from, to) => {
          void callbacksRef.current.handleHeartDamaged(from, to);
        },
        onAllHeartsLost: (reason) => {
          void callbacksRef.current.handleAllHeartsLost(reason);
        },
        onInspectWorldObject: (obj) => {
          soundFx.click();
          const cur = rescueStateRef.current;
          const { nextState, clueRecorded } = inspectWorldObjectInState(cur, obj);
          setInspectTarget({ kind: 'world', object: obj, clueRecorded });
          if (clueRecorded) {
            void callbacksRef.current.persistState(
              nextState,
              obj.clueEntry ? `Recorded "${obj.clueEntry.title}" in Journal.` : undefined
            );
          }
        },
        onInspectDroppedItem: (drop) => {
          soundFx.click();
          setInspectTarget({ kind: 'drop', drop });
        },
        onObstacleAttempt: (obsId, method) => {
          void callbacksRef.current.triggerObstacleAttempt(obsId, selectedSlotRef.current, method);
        },
        onSnareAttempt: (snareId) => {
          void callbacksRef.current.handleSnareAttempt(snareId);
        },
        onNpcInteract: (npcId) => {
          callbacksRef.current.handleNpcInteract(npcId);
        },
        onNpcArrivedShelter: (npcId) => {
          void callbacksRef.current.handleNpcArrivedShelter(npcId);
        },
        onTransitionArea: (target) => {
          void callbacksRef.current.handleTransitionArea(target);
        },
        onFinalEscapeTrigger: () => {
          void callbacksRef.current.handleFinalEscapeTrigger();
        },
        onPickupCoinOrShard: (pickupId) => {
          void callbacksRef.current.handlePickupCoinOrShard(pickupId);
        },
      },
    };

    const startOrRestartScene = () => {
      if (cancelled || gameRef.current !== game) return;
      const existing = game.scene.getScene('FrostpeakRescueScene') as FrostpeakRescueScene | null;
      if (existing) {
        game.scene.start('FrostpeakRescueScene', launchData);
        sceneRef.current = existing;
      } else {
        const added = game.scene.add(
          'FrostpeakRescueScene',
          FrostpeakRescueScene,
          true,
          launchData
        ) as FrostpeakRescueScene | null;
        sceneRef.current = added;
      }
    };

    if (gameReadyRef.current || game.scene?.isBooted) {
      startOrRestartScene();
    } else {
      game.events.once(Phaser.Core.Events.READY, startOrRestartScene);
    }

    return () => {
      cancelled = true;
      game.events.off(Phaser.Core.Events.READY, startOrRestartScene);
    };
  }, [hasAttempts, activeArea, sceneBootKey, skin.id]);

  const setTouchKey = (key: keyof TouchInputState, active: boolean) => {
    touchInputRef.current[key] = active;
    sceneRef.current?.setTouchInput(key, active);
    setPressedControls((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
  };

  const handleCollectFromModal = async (replaceSlotIndex?: number) => {
    if (!inspectTarget) return;
    const itemId =
      inspectTarget.kind === 'world' ? inspectTarget.object.itemId : inspectTarget.drop.itemId;
    if (!itemId) return;

    const dropPos =
      livePlayerPosRef.current.area === activeArea ? livePlayerPosRef.current : meta.playerPos;

    const outcome = collectItemIntoBackpack({
      state: rescueState,
      itemId,
      quantity: inspectTarget.kind === 'drop' ? inspectTarget.drop.quantity : 1,
      dropLocation: dropPos,
      sourceWorldObjectId:
        inspectTarget.kind === 'world' ? inspectTarget.object.objectId : undefined,
      sourceDropId: inspectTarget.kind === 'drop' ? inspectTarget.drop.dropId : undefined,
      replaceSlotIndex,
    });

    if (outcome.status === 'added' || outcome.status === 'replaced') {
      const saved = await persistState(outcome.nextState, outcome.message);
      if (saved) setInspectTarget(null);
    } else {
      setStatusNotice({ ok: false, text: outcome.message });
    }
  };

  const handleDropSlot = async (slotIndex: number) => {
    const dropPos =
      livePlayerPosRef.current.area === activeArea ? livePlayerPosRef.current : meta.playerPos;
    const dropped = dropBackpackSlotAtLocation(rescueState, slotIndex, dropPos);
    if (!dropped.ok) {
      setStatusNotice({ ok: false, text: dropped.message });
      return;
    }
    setSelectedSlotIndex(null);
    await persistState(dropped.nextState, dropped.message);
  };

  const handleCombineSlots = async (slotA: number, slotB: number) => {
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

  const handleDropOnPhaserCanvas = useCallback(
    (clientX: number, clientY: number, slotIdx: number) => {
      if (activeAnimRef.current || syncingRef.current) return;
      const hit = sceneRef.current?.getObstacleAtClientPoint(clientX, clientY);
      if (!hit) return;
      if (hit.kind === 'obstacle') {
        void triggerObstacleAttempt(hit.id, slotIdx, 'drag_drop');
      } else {
        void handleSnareAttempt(hit.id, slotIdx);
      }
    },
    [triggerObstacleAttempt, handleSnareAttempt]
  );

  const handleOpenHintModal = () => {
    soundFx.click();
    const nextUnresolved =
      areaCfg.obstacles.find((o) => !isObstacleResolved(rescueState, o.obstacleId)) ||
      areaCfg.obstacles[0];
    if (nextUnresolved) {
      setHintObstacleId(nextUnresolved.obstacleId);
      return;
    }
    // Fallback hint banner for Areas 3 & 5 reflecting current snare/evacuation stage
    setStatusNotice({
      ok: true,
      text: areaCfg.snare
        ? isSnareResolved(rescueState, areaCfg.snare.snareId)
          ? `${areaCfg.snare.title} is cleared! Guide ${
              getRescueNpcEntry(areaCfg.snare.targetNpcId).displayName
            } into ${areaCfg.shelterZone?.label || 'Safe Shelter'} to complete this zone.`
          : `${areaCfg.snare.title}: Apply ${areaCfg.snare.acceptedItemIds
              .map((id) => getRescueItemDef(id)?.shortLabel || id)
              .join(' or ')} from your Backpack, then confirm the freed villager at Safe Shelter!`
        : 'Explore Frostpeak, inspect objects, and guide every survivor to Safe Shelter.',
    });
  };

  const handleRequestNextHint = async (obstacleId: string) => {
    const res = requestNextObstacleHintTier(rescueState, obstacleId);
    if (!res.ok) {
      setStatusNotice({ ok: false, text: res.message });
      return;
    }
    soundFx.coin();
    await persistState(res.nextState, res.message);
  };

  const handleRestoreEssentials = async () => {
    const recovered = restoreMissingEssentialObjects(rescueState);
    if (recovered.restoredCount > 0) {
      soundFx.coin();
      await persistState(
        recovered.nextState,
        `Restored ${recovered.restoredCount} essential Frostpeak item(s) cleanly.`
      );
    }
  };

  const activeHintStatus = useMemo(
    () => (hintObstacleId ? getObstacleHintStatus(rescueState, hintObstacleId) : null),
    [rescueState, hintObstacleId]
  );
  const areaReady = areAreaObjectivesComplete(rescueState, activeArea);

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#061124] flex flex-col justify-between select-none">
      {/* Compact Top Expedition HUD */}
      <header className="relative z-20 px-3 py-1.5 bg-[#081730]/95 border-b border-sky-400/35 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              onBackToEntry();
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0d2244] border border-sky-400/45 text-xs font-extrabold text-white flex items-center gap-1 whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Event</span>
          </button>

          <LofiCharacter
            pose={hudHearts <= 1 ? 'avatarHurt' : 'avatar'}
            scarfColor={skin.scarfColor}
            scarfAccent={skin.scarfAccent}
            className="w-8 h-8 shrink-0"
          />

          <div className="flex items-center gap-1" aria-label={`${hudHearts} of 3 Hearts`}>
            {[0, 1, 2].map((i) => (
              <HeartIcon key={i} filled={i < hudHearts} className="w-4 h-4 sm:w-5 sm:h-5" />
            ))}
          </div>

          <div className="text-xs font-mono-num font-bold text-cyan-200 px-2 py-0.5 rounded bg-[#0c2345] border border-sky-400/30">
            Attempts {rescueState.rescueAttempts}/{RESCUE_ATTEMPTS_PER_ENTRY}
          </div>
        </div>

        {/* Continuous Area & Expedition Progress Indicator (non-selectable status) */}
        <div className="flex items-center gap-2 text-xs font-extrabold text-white">
          <Compass className="w-4 h-4 text-cyan-300 shrink-0" />
          <span className="whitespace-nowrap">
            Area {areaCfg.stepNumber}/5 &middot; {areaCfg.title}
          </span>
          <span className="hidden md:inline font-mono-num text-[11px] font-bold text-amber-200">
            ({rescueState.completedAreas.length}/5 Cleared{areaReady.complete ? ' · Trail Open' : ''})
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setShelterRosterOpen(true);
            }}
            className="min-h-[36px] px-2.5 py-1 rounded-lg bg-[#0d2244] border border-emerald-400/45 text-xs font-extrabold text-emerald-200 flex items-center gap-1 whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              Sheltered {shelteredNpcs.length}/{REQUIRED_RESCUED_NPC_IDS.length}
            </span>
          </button>

          <div className="hidden sm:flex items-center gap-1 px-2 py-1 rounded-lg bg-[#0c2345] border border-amber-400/45 text-xs font-mono-num font-bold text-amber-200">
            <GoldCoinIcon className="w-3.5 h-3.5" />
            <span>{profile.coins}</span>
          </div>

          <button
            type="button"
            onClick={() => {
              soundFx.click();
              setPaused((p) => !p);
            }}
            aria-label="Pause expedition"
            className="min-w-[36px] min-h-[36px] rounded-lg bg-[#0d2244] border border-sky-400/45 text-white flex items-center justify-center"
          >
            {paused ? <Play className="w-4 h-4" /> : <Pause className="w-4 h-4" />}
          </button>
        </div>
      </header>

      {/* Essential Item Anti-Softlock Banner */}
      {missingEssentialCount > 0 && (
        <div className="relative z-20 bg-amber-500/20 border-b border-amber-300/60 px-3 py-1 flex items-center justify-between gap-2 text-xs text-amber-100 shrink-0">
          <span className="font-bold flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-amber-300" />
            {missingEssentialCount} essential Frostpeak item(s) unaccounted for.
          </span>
          <button
            type="button"
            onClick={() => void handleRestoreEssentials()}
            className="px-2.5 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px]"
          >
            Restore Supply
          </button>
        </div>
      )}

      {/* Main Phaser 2D Platforming Canvas + Touchscreen Controls */}
      <div className="relative flex-1 min-h-0 overflow-hidden bg-[#061124]">
        <div ref={hostRef} className="w-full h-full outline-none" />

        {/* Contextual Hint / Nearby Prompt Pill */}
        {(nearbyPrompt || hintBanner || statusNotice) && (
          <div className="absolute top-2 left-1/2 -translate-x-1/2 z-20 max-w-xl w-[92%] flex flex-col items-center gap-1 pointer-events-none">
            {statusNotice && (
              <div
                className={`px-3 py-1 rounded-xl text-xs font-extrabold border shadow-lg text-center flex items-center justify-center gap-2 ${
                  statusNotice.ok
                    ? 'bg-emerald-950/95 border-emerald-400/60 text-emerald-100'
                    : 'bg-rose-950/95 border-rose-400/60 text-rose-100'
                }`}
              >
                <span>{statusNotice.text}</span>
                {!statusNotice.ok && runStartError && (
                  <button
                    type="button"
                    onClick={() => {
                      setRunStartError(null);
                      setRunStartNonce((n) => n + 1);
                    }}
                    className="pointer-events-auto px-2 py-0.5 rounded bg-rose-200 text-slate-950 font-black text-[11px]"
                  >
                    Retry
                  </button>
                )}
              </div>
            )}
            {(nearbyPrompt || hintBanner) && (
              <div className="px-3 py-1 rounded-xl bg-[#071326]/90 border border-cyan-300/45 text-[11px] font-bold text-cyan-100 shadow text-center">
                {nearbyPrompt || hintBanner}
              </div>
            )}
          </div>
        )}

        {/* Mobile / Touchscreen Controls Overlay (Pointer-captured Left/Right + HELP/ACT/JUMP) */}
        {profile.settings.showTouchControls !== 'keyboard_only' && (
          <div className="absolute inset-x-0 bottom-2 z-20 px-2.5 sm:px-3 flex items-end justify-between pointer-events-none select-none">
            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                aria-label="Move Left"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  setTouchKey('left', true);
                }}
                onPointerUp={() => setTouchKey('left', false)}
                onPointerCancel={() => setTouchKey('left', false)}
                onLostPointerCapture={() => setTouchKey('left', false)}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 text-white flex items-center justify-center touch-none select-none ${
                  pressedControls.left
                    ? 'bg-cyan-500/80 border-cyan-200 scale-95'
                    : 'bg-[#0b1f3f]/80 border-sky-300/70'
                }`}
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <button
                type="button"
                aria-label="Move Right"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  setTouchKey('right', true);
                }}
                onPointerUp={() => setTouchKey('right', false)}
                onPointerCancel={() => setTouchKey('right', false)}
                onLostPointerCapture={() => setTouchKey('right', false)}
                className={`w-12 h-12 sm:w-14 sm:h-14 rounded-2xl border-2 text-white flex items-center justify-center touch-none select-none ${
                  pressedControls.right
                    ? 'bg-cyan-500/80 border-cyan-200 scale-95'
                    : 'bg-[#0b1f3f]/80 border-sky-300/70'
                }`}
              >
                <ArrowRight className="w-5 h-5" />
              </button>
            </div>

            <div className="flex items-center gap-2 pointer-events-auto">
              <button
                type="button"
                onClick={handleOpenHintModal}
                aria-label="HELP"
                className="min-w-[46px] h-12 sm:h-13 px-2.5 rounded-2xl border-2 border-[#0b1c36] bg-amber-400/95 text-slate-950 font-black text-[10px] flex flex-col items-center justify-center shadow touch-manipulation"
              >
                <HelpCircle className="w-4 h-4" />
                <span>HELP</span>
              </button>
              <button
                type="button"
                onClick={() => sceneRef.current?.triggerInteract()}
                aria-label="Interact"
                className="w-12 h-12 sm:w-13 sm:h-13 rounded-2xl border-2 border-[#0b1c36] bg-emerald-400/95 text-slate-950 font-black text-[10px] flex flex-col items-center justify-center shadow touch-manipulation"
              >
                <Hand className="w-4 h-4" />
                <span>ACT</span>
              </button>
              <button
                type="button"
                aria-label="Jump"
                onPointerDown={(e) => {
                  e.preventDefault();
                  try {
                    e.currentTarget.setPointerCapture(e.pointerId);
                  } catch {}
                  setTouchKey('jump', true);
                }}
                onPointerUp={() => setTouchKey('jump', false)}
                onPointerCancel={() => setTouchKey('jump', false)}
                onLostPointerCapture={() => setTouchKey('jump', false)}
                className={`w-13 h-13 sm:w-14 sm:h-14 rounded-2xl border-2 border-[#0b1c36] text-slate-950 font-black text-[10px] flex flex-col items-center justify-center touch-none select-none shadow ${
                  pressedControls.jump ? 'bg-cyan-200 scale-95' : 'bg-cyan-400/95'
                }`}
              >
                <ArrowUp className="w-5 h-5" />
                <span>JUMP</span>
              </button>
            </div>
          </div>
        )}

        {/* Lofi Action Animation Overlay */}
        <LofiActionAnimationOverlay
          action={activeAnimation}
          scarfColor={skin.scarfColor}
          onComplete={handleAnimationComplete}
          onCancel={() => {
            setActiveAnimation(null);
            setStatusNotice({
              ok: false,
              text: 'Action interrupted before completion — your Backpack item was NOT consumed.',
            });
          }}
        />
      </div>

      {/* Bottom 5-Slot Rescue Backpack, Combine & Journal Dock */}
      <div className="relative z-20 px-2.5 py-1.5 bg-[#061124] border-t border-sky-400/30 shrink-0">
        <RescueBackpackBar
          backpack={rescueState.backpack}
          journalCount={rescueState.journal.length}
          selectedSlotIndex={selectedSlotIndex}
          busy={syncing || Boolean(activeAnimation)}
          combineFeedback={combineFeedback}
          onSelectSlot={setSelectedSlotIndex}
          onDropSlot={handleDropSlot}
          onCombineSlots={handleCombineSlots}
          onDropItemOnObstacle={(obsId, slotIdx) => {
            void triggerObstacleAttempt(obsId, slotIdx, 'drag_drop');
          }}
          onDropAtClientPoint={handleDropOnPhaserCanvas}
          onDragItemChange={setDraggedSlotIndex}
          onOpenJournal={() => setJournalOpen(true)}
          onClearFeedback={() => setCombineFeedback(null)}
        />
      </div>

      {/* Phase 4/5 Modals Reused Directly */}
      <InspectObjectModal
        target={inspectTarget}
        backpack={rescueState.backpack}
        busy={syncing}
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
        busy={syncing}
        onRequestNextHint={handleRequestNextHint}
        onClose={() => setHintObstacleId(null)}
      />

      {/* NPC & Shelter Interaction Modal */}
      {npcDialog && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <RescueNpcPortrait
                  npcId={npcDialog.npcId}
                  assetAvailable={Boolean(npcAssets[npcDialog.npcId])}
                  size="md"
                />
                <div>
                  <h3 className="font-display font-bold text-lg text-white">
                    {getRescueNpcEntry(npcDialog.npcId).displayName}
                  </h3>
                  <div className="text-xs text-cyan-200/85">
                    {getRescueNpcEntry(npcDialog.npcId).shelterLocation}
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setNpcDialog(null)}
                className="w-9 h-9 rounded-lg bg-slate-800 text-sky-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <p className="text-sm text-sky-100 leading-relaxed bg-[#071326] border border-sky-400/30 rounded-xl p-3">
              &ldquo;{npcDialog.text}&rdquo;
            </p>

            <div className="flex items-center justify-end gap-2">
              {npcDialog.canStartEvac && (
                <button
                  type="button"
                  onClick={async () => {
                    const res = startVillagerEvacuation(
                      rescueState,
                      activeArea,
                      npcDialog.npcId
                    );
                    setNpcDialog(null);
                    if (res.ok) {
                      soundFx.rescue();
                      await persistState(res.nextState, res.message);
                    }
                  }}
                  className="gold-cta min-h-[40px] px-4 py-2 rounded-xl font-display font-bold text-xs text-slate-950"
                >
                  Begin Evacuation to Shelter
                </button>
              )}
              <button
                type="button"
                onClick={() => setNpcDialog(null)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-slate-800 text-sky-100 text-xs font-bold"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Shelter Status & Post-Rescue NPC Roster Modal */}
      {shelterRosterOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-lg w-full p-5 flex flex-col gap-3 max-h-[88vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="font-display font-bold text-xl text-white">
                Safe Shelter Status ({shelteredNpcs.length}/{REQUIRED_RESCUED_NPC_IDS.length} Confirmed)
              </h3>
              <button
                type="button"
                onClick={() => setShelterRosterOpen(false)}
                className="w-9 h-9 rounded-lg bg-slate-800 text-sky-200 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-col gap-2">
              {FROSTPEAK_NPC_REGISTRY.map((npc) => {
                const status = getNpcRescueStatus(rescueState, npc.id);
                const statusText =
                  npc.id === 'village_elder'
                    ? 'Briefing & Lookout Guide'
                    : status === 'sheltered'
                    ? 'Confirmed Safe in Shelter'
                    : status === 'awaiting_shelter'
                    ? 'Evacuating (Unconfirmed)'
                    : 'Trapped in Frostpeak';
                return (
                  <div
                    key={npc.id}
                    className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <RescueNpcPortrait
                        npcId={npc.id}
                        assetAvailable={Boolean(npcAssets[npc.id])}
                        size="sm"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-extrabold text-white truncate">
                          {npc.displayName}
                        </div>
                        <div className="text-[11px] text-sky-200/75 truncate">
                          {npc.shelterLocation}
                        </div>
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-black shrink-0 ${
                        status === 'sheltered' || npc.id === 'village_elder'
                          ? 'text-emerald-300'
                          : status === 'awaiting_shelter'
                          ? 'text-amber-300'
                          : 'text-rose-300'
                      }`}
                    >
                      {statusText}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 3-Heart Mission Failure Modal */}
      {failureModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 text-center">
            <h3 className="font-display font-bold text-2xl text-rose-300">
              All 3 Hearts Lost
            </h3>
            <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
              {failureModal.reason} 1 Rescue Attempt was deducted. Confirmed shelters ({shelteredNpcs.length}), Journal entries, and cleared areas remain safely saved.
            </p>
            <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-3 text-xs font-mono-num text-cyan-200">
              Remaining Rescue Attempts: {failureModal.remainingAttempts} / {RESCUE_ATTEMPTS_PER_ENTRY}
            </div>

            {failureModal.remainingAttempts > 0 ? (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  setFailureModal(null);
                  initialHeartsRef.current = 3;
                  setHudHearts(3);
                  setSceneBootKey((k) => k + 1);
                }}
                className="gold-cta min-h-[44px] py-2.5 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Restart {EXPEDITION_AREAS[failureModal.restartsArea].title}</span>
              </button>
            ) : (
              <button
                type="button"
                disabled={profile.coins < RESCUE_ENTRY_COST_COINS}
                onClick={async () => {
                  const res = await onPurchaseEntry();
                  if (res.ok) {
                    setFailureModal(null);
                    initialHeartsRef.current = 3;
                    setHudHearts(3);
                    setSceneBootKey((k) => k + 1);
                  } else {
                    setStatusNotice({ ok: false, text: res.message });
                  }
                }}
                className="gold-cta disabled:opacity-50 min-h-[44px] py-2.5 rounded-xl font-display font-bold text-sm text-slate-950"
              >
                Re-Enter Rescue Mode ({RESCUE_ENTRY_COST_COINS} Coins)
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                setFailureModal(null);
                onBackToEntry();
              }}
              className="min-h-[40px] py-2 rounded-xl bg-slate-800 text-sky-200 text-xs font-bold"
            >
              Return to Event Screen
            </button>
          </div>
        </div>
      )}

      {/* Pending Network Retry Modal for 3-Heart Failure */}
      {pendingFailureRetry && !failureModal && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-4 sm:p-5 flex flex-col gap-3 text-center">
            <h3 className="font-display font-bold text-xl text-rose-300">
              Connection Interrupted
            </h3>
            <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
              {pendingFailureRetry.error} Retrying uses your saved idempotency key so only 1 Rescue Attempt is deducted.
            </p>
            <button
              type="button"
              onClick={() => void handleAllHeartsLost(pendingFailureRetry.reason)}
              className="gold-cta min-h-[44px] py-2.5 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Retry Mission Sync</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPendingFailureRetry(null);
                onBackToEntry();
              }}
              className="min-h-[40px] py-2 rounded-xl bg-slate-800 text-sky-200 text-xs font-bold"
            >
              Return to Event Screen
            </button>
          </div>
        </div>
      )}

      {/* Operation Complete Modal */}
      {operationVictoryOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-4 text-center">
            <div className="flex items-center justify-center gap-2 text-emerald-300">
              <Sparkles className="w-6 h-6" />
              <h3 className="font-display font-bold text-2xl text-white">
                Frostpeak Rescue Complete!
              </h3>
            </div>
            <p className="text-xs sm:text-sm text-sky-100 leading-relaxed">
              All 5 Frostpeak areas are cleared and every stranded villager has safely arrived at heated shelter!
            </p>
            <div className="rounded-xl bg-[#071326] border border-emerald-400/40 p-3 text-left text-xs text-sky-200 space-y-1">
              <div className="font-extrabold text-emerald-300 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" />
                <span>Operation Checklist Verified</span>
              </div>
              <div>&bull; Cleared Areas: {rescueState.completedAreas.length} / 5</div>
              <div>
                &bull; Confirmed Shelter Arrivals: {shelteredNpcs.length} / {REQUIRED_RESCUED_NPC_IDS.length}
              </div>
              <div>
                &bull; Off-Chain Rewards:{' '}
                {rewardConfig?.configured
                  ? 'Configured rewards ready'
                  : 'Pending Founder specification (no invented payouts)'}
              </div>
            </div>
            <div className="flex items-center justify-center gap-2">
              <button
                type="button"
                onClick={() => setOperationVictoryOpen(false)}
                className="min-h-[40px] px-4 py-2 rounded-xl bg-sky-500/20 border border-cyan-300/45 text-xs font-extrabold text-white"
              >
                Explore Shelters
              </button>
              <button
                type="button"
                onClick={() => {
                  setOperationVictoryOpen(false);
                  onBackToEntry();
                }}
                className="gold-cta min-h-[40px] px-5 py-2 rounded-xl font-display font-bold text-sm text-slate-950"
              >
                Return to Event Screen
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {paused && (
        <div className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4">
          <div className="navy-panel rounded-2xl max-w-sm w-full max-h-[92vh] overflow-y-auto p-5 flex flex-col gap-3 text-center">
            <h2 className="font-display font-bold text-2xl text-white">EXPEDITION PAUSED</h2>
            <p className="text-xs text-sky-200/80">
              Area {areaCfg.stepNumber}/5 &mdash; {areaCfg.title}
            </p>
            <button
              type="button"
              onClick={() => setPaused(false)}
              className="gold-cta min-h-[42px] py-2 rounded-xl font-display font-bold text-sm text-slate-950"
            >
              Resume Expedition
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                onOpenSettings();
              }}
              className="min-h-[40px] py-2 rounded-xl bg-slate-800 border border-sky-400/35 text-xs font-bold text-sky-100 flex items-center justify-center gap-1.5"
            >
              <Settings className="w-4 h-4" />
              <span>Settings</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setPaused(false);
                onBackToEntry();
              }}
              className="min-h-[40px] py-2 rounded-xl bg-rose-500/20 border border-rose-400/45 text-xs font-bold text-rose-100"
            >
              Return to Event Screen
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
