import {
  EXPEDITION_AREAS,
  ExpeditionSnareDef,
  REQUIRED_RESCUED_NPC_IDS,
} from '../../data/frostpeakExpedition';
import { getRescueItemDef } from '../../data/rescueItems';
import { getRescueNpcEntry } from '../../data/rescueNpcRegistry';
import {
  RESCUE_AREA_ORDER,
  RescueAreaId,
  RescueExpeditionState,
  RescueNpcId,
} from '../../types/rescue';
import { isObstacleResolved } from './rescueObstacleEngine';

export interface ExpeditionMeta {
  resolvedSnares: string[];
  /** Optional area-level coins/shard pickup IDs collected so re-entering a cleared area does not infinitely refarm. */
  collectedPickups: string[];
}

export function readExpeditionMeta(state: RescueExpeditionState): ExpeditionMeta {
  const raw = state.puzzleStates?._expedition;
  if (!raw || typeof raw !== 'object') {
    return { resolvedSnares: [], collectedPickups: [] };
  }
  const resolvedSnares = Array.isArray(raw.resolvedSnares)
    ? Array.from(new Set(raw.resolvedSnares.filter((x): x is string => typeof x === 'string')))
    : [];
  const collectedPickups = Array.isArray(raw.collectedPickups)
    ? Array.from(new Set(raw.collectedPickups.filter((x): x is string => typeof x === 'string')))
    : [];
  return { resolvedSnares, collectedPickups };
}

function withExpeditionMeta(
  state: RescueExpeditionState,
  meta: ExpeditionMeta
): RescueExpeditionState {
  return {
    ...state,
    puzzleStates: {
      ...(state.puzzleStates || {}),
      _expedition: {
        resolvedSnares: Array.from(new Set(meta.resolvedSnares)),
        collectedPickups: Array.from(new Set(meta.collectedPickups)),
      },
    },
  };
}

export function recordExpeditionPickup(
  state: RescueExpeditionState,
  pickupId: string
): RescueExpeditionState {
  if (!pickupId) return state;
  const meta = readExpeditionMeta(state);
  if (meta.collectedPickups.includes(pickupId)) return state;
  return withExpeditionMeta(state, {
    ...meta,
    collectedPickups: [...meta.collectedPickups, pickupId],
  });
}

export function isSnareResolved(state: RescueExpeditionState, snareId: string): boolean {
  return readExpeditionMeta(state).resolvedSnares.includes(snareId);
}

export function isItemCompatibleWithSnare(
  state: RescueExpeditionState,
  snare: ExpeditionSnareDef,
  itemId: string | null | undefined
): boolean {
  if (!itemId || isSnareResolved(state, snare.snareId)) return false;
  return snare.acceptedItemIds.includes(itemId);
}

/**
 * Resolves an Area 3 or Area 5 environmental snare using an eligible reusable Backpack tool.
 * Touching a villager cage alone NEVER counts—player must apply an eligible tool cleanly.
 */
export function resolveExpeditionSnare(params: {
  state: RescueExpeditionState;
  snare: ExpeditionSnareDef;
  slotIndex: number | null;
}): {
  ok: boolean;
  nextState: RescueExpeditionState;
  message: string;
} {
  const { state, snare, slotIndex } = params;
  if (isSnareResolved(state, snare.snareId)) {
    return {
      ok: true,
      nextState: state,
      message: `${snare.title} is already cleared.`,
    };
  }

  if (slotIndex === null || slotIndex < 0 || slotIndex >= state.backpack.length) {
    return {
      ok: false,
      nextState: state,
      message: `Select a tool in your Backpack (${snare.acceptedItemIds
        .map((id) => getRescueItemDef(id)?.shortLabel || id)
        .join(' or ')}) to clear ${snare.title}.`,
    };
  }

  const slot = state.backpack[slotIndex];
  if (!snare.acceptedItemIds.includes(slot.itemId)) {
    return {
      ok: false,
      nextState: state,
      message: `${slot.name} cannot break ${snare.title}. Nothing was consumed.`,
    };
  }

  const meta = readExpeditionMeta(state);
  const nextState = withExpeditionMeta(state, {
    ...meta,
    resolvedSnares: [...meta.resolvedSnares, snare.snareId],
  });

  return {
    ok: true,
    nextState,
    message: `${snare.resolvedDescription} (${slot.name} remains safely in your Backpack.)`,
  };
}

export function getNpcRescueStatus(
  state: RescueExpeditionState,
  npcId: RescueNpcId
): 'trapped' | 'awaiting_shelter' | 'sheltered' {
  if (state.shelterArrivedNpcIds.includes(npcId)) return 'sheltered';
  if (state.awaitingShelterNpcIds.includes(npcId)) return 'awaiting_shelter';
  return 'trapped';
}

export function canFreeExpeditionNpc(
  state: RescueExpeditionState,
  areaId: RescueAreaId,
  npcId: RescueNpcId
): { allowed: boolean; reason?: string } {
  const area = EXPEDITION_AREAS[areaId];
  const npcCfg = area.npcs.find((n) => n.npcId === npcId);
  if (!npcCfg) {
    return { allowed: false, reason: 'Villager is not in this area.' };
  }

  if (npcCfg.requiresObstacleId && !isObstacleResolved(state, npcCfg.requiresObstacleId)) {
    return {
      allowed: false,
      reason: 'Resolve the local obstacle or aid requirement first before freeing this villager.',
    };
  }

  if (npcCfg.requiresSnareId && !isSnareResolved(state, npcCfg.requiresSnareId)) {
    return {
      allowed: false,
      reason: 'Break the crystalline snare with a Backpack tool first—touching alone cannot free them.',
    };
  }

  return { allowed: true };
}

/**
 * Marks a freed NPC as actively evacuating (`awaitingShelterNpcIds`).
 * They are NOT counted as safely rescued until `confirmVillagerShelterArrival` runs!
 */
export function startVillagerEvacuation(
  state: RescueExpeditionState,
  areaId: RescueAreaId,
  npcId: RescueNpcId
): { ok: boolean; nextState: RescueExpeditionState; message: string } {
  const status = getNpcRescueStatus(state, npcId);
  const entry = getRescueNpcEntry(npcId);

  if (status === 'sheltered') {
    return {
      ok: true,
      nextState: state,
      message: `${entry.displayName} is already safe inside ${entry.shelterLocation}.`,
    };
  }
  if (status === 'awaiting_shelter') {
    return {
      ok: true,
      nextState: state,
      message: `${entry.displayName} is already evacuating toward ${entry.shelterLocation}.`,
    };
  }

  const check = canFreeExpeditionNpc(state, areaId, npcId);
  if (!check.allowed) {
    return {
      ok: false,
      nextState: state,
      message: check.reason || 'Complete the rescue requirement first.',
    };
  }

  return {
    ok: true,
    nextState: {
      ...state,
      awaitingShelterNpcIds: Array.from(new Set([...state.awaitingShelterNpcIds, npcId])),
    },
    message: `${entry.displayName} is heading toward ${entry.shelterLocation}! Confirm safe arrival at the shelter.`,
  };
}

/**
 * Confirms an evacuating NPC has physically reached safe shelter.
 * Moves `npcId` from `awaitingShelterNpcIds` to monotonic `shelterArrivedNpcIds`.
 */
export function confirmVillagerShelterArrival(
  state: RescueExpeditionState,
  npcId: RescueNpcId
): { ok: boolean; newlyConfirmed: boolean; nextState: RescueExpeditionState; message: string } {
  const entry = getRescueNpcEntry(npcId);
  if (state.shelterArrivedNpcIds.includes(npcId)) {
    return {
      ok: true,
      newlyConfirmed: false,
      nextState: state,
      message: `${entry.displayName} is confirmed safe in ${entry.shelterLocation}.`,
    };
  }

  if (!state.awaitingShelterNpcIds.includes(npcId)) {
    return {
      ok: false,
      newlyConfirmed: false,
      nextState: state,
      message: `${entry.displayName} must be freed and begin evacuating before shelter arrival can be confirmed.`,
    };
  }

  return {
    ok: true,
    newlyConfirmed: true,
    nextState: {
      ...state,
      awaitingShelterNpcIds: state.awaitingShelterNpcIds.filter((id) => id !== npcId),
      shelterArrivedNpcIds: Array.from(new Set([...state.shelterArrivedNpcIds, npcId])),
    },
    message: `Safe arrival confirmed! ${entry.displayName} is protected inside ${entry.shelterLocation}.`,
  };
}

export function areAreaObjectivesComplete(
  state: RescueExpeditionState,
  areaId: RescueAreaId
): { complete: boolean; missingReasons: string[] } {
  const area = EXPEDITION_AREAS[areaId];
  const missingReasons: string[] = [];

  for (const obsId of area.requiredObstacles) {
    if (!isObstacleResolved(state, obsId)) {
      missingReasons.push(`Resolve area obstacle (${obsId}).`);
    }
  }

  if (area.requiredSnareId && !isSnareResolved(state, area.requiredSnareId)) {
    missingReasons.push(`Break ${area.snare?.title || 'the snare'} using a Backpack tool.`);
  }

  if (area.requiredNpcArrival && !state.shelterArrivedNpcIds.includes(area.requiredNpcArrival)) {
    const entry = getRescueNpcEntry(area.requiredNpcArrival);
    missingReasons.push(
      `Free ${entry.displayName} and confirm safe arrival at ${entry.shelterLocation}.`
    );
  }

  if (areaId === 'final_escape') {
    for (const reqNpc of REQUIRED_RESCUED_NPC_IDS) {
      if (!state.shelterArrivedNpcIds.includes(reqNpc)) {
        const entry = getRescueNpcEntry(reqNpc);
        if (!missingReasons.some((r) => r.includes(entry.displayName))) {
          missingReasons.push(`Confirm ${entry.displayName} safe arrival at shelter.`);
        }
      }
    }
  }

  return {
    complete: missingReasons.length === 0,
    missingReasons,
  };
}

/**
 * Transitions continuously between connected Frostpeak areas.
 * - Completing an area marks it completed and unlocks the next sequential area.
 * - Returning to an earlier unlocked/completed area preserves all completed progress & shelters.
 * - Players cannot jump ahead into locked areas.
 */
export function transitionExpeditionArea(
  state: RescueExpeditionState,
  targetArea: RescueAreaId
): {
  ok: boolean;
  nextState: RescueExpeditionState;
  unlockedNewArea?: RescueAreaId;
  message: string;
} {
  const currentIdx = RESCUE_AREA_ORDER.indexOf(state.currentArea);
  const targetIdx = RESCUE_AREA_ORDER.indexOf(targetArea);

  if (currentIdx === -1 || targetIdx === -1) {
    return { ok: false, nextState: state, message: 'Unknown Frostpeak area.' };
  }

  // Returning backward (or staying in an already unlocked area)
  if (state.unlockedAreas.includes(targetArea) && targetIdx <= currentIdx) {
    return {
      ok: true,
      nextState: {
        ...state,
        currentArea: targetArea,
      },
      message: `Returned to ${EXPEDITION_AREAS[targetArea].title}.`,
    };
  }

  // Advancing forward to next area requires strict sequential adjacency + current area completion
  if (targetIdx !== currentIdx + 1 && !state.unlockedAreas.includes(targetArea)) {
    return {
      ok: false,
      nextState: state,
      message: 'Areas must be explored sequentially—complete the active zone first.',
    };
  }

  const readiness = areAreaObjectivesComplete(state, state.currentArea);
  if (!readiness.complete && !state.unlockedAreas.includes(targetArea)) {
    return {
      ok: false,
      nextState: state,
      message: readiness.missingReasons[0] || 'Complete current area objectives before advancing.',
    };
  }

  const nextCompleted = readiness.complete
    ? Array.from(new Set([...state.completedAreas, state.currentArea]))
    : state.completedAreas;
  const nextUnlocked = Array.from(new Set([...state.unlockedAreas, targetArea]));

  return {
    ok: true,
    nextState: {
      ...state,
      currentArea: targetArea,
      completedAreas: nextCompleted,
      unlockedAreas: nextUnlocked,
    },
    unlockedNewArea: state.unlockedAreas.includes(targetArea) ? undefined : targetArea,
    message: `Entered Area ${EXPEDITION_AREAS[targetArea].stepNumber}: ${EXPEDITION_AREAS[targetArea].title}!`,
  };
}

/**
 * Completes the 5-area operation ONLY after Area 5 objectives AND all 4 required
 * villagers are confirmed in `shelterArrivedNpcIds`.
 */
export function completeFinalEscapeOperation(state: RescueExpeditionState): {
  ok: boolean;
  nextState: RescueExpeditionState;
  message: string;
} {
  for (const areaId of RESCUE_AREA_ORDER) {
    const check = areAreaObjectivesComplete(state, areaId);
    if (!check.complete) {
      return {
        ok: false,
        nextState: state,
        message: check.missingReasons[0] || `Complete ${EXPEDITION_AREAS[areaId].title} first.`,
      };
    }
  }

  const allCompleted = Array.from(new Set([...state.completedAreas, ...RESCUE_AREA_ORDER]));
  return {
    ok: true,
    nextState: {
      ...state,
      currentArea: 'final_escape',
      completedAreas: allCompleted,
      unlockedAreas: [...RESCUE_AREA_ORDER],
    },
    message:
      'All 5 Frostpeak areas cleared and every survivor confirmed safe at shelter! Operation Complete!',
  };
}

export function getShelteredNpcsInGame(state: RescueExpeditionState): RescueNpcId[] {
  return REQUIRED_RESCUED_NPC_IDS.filter((id) => state.shelterArrivedNpcIds.includes(id));
}
