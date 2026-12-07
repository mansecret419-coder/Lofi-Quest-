import { getRescueItemDef, RESCUE_RECIPES } from '../../data/rescueItems';
import {
  getRescueObstacleById,
  LofiInteractionAnimationType,
  RescueObstacleDef,
  RescueObstacleHintTier,
} from '../../data/rescueObstacles';
import { RescueBackpackSlot, RescueExpeditionState } from '../../types/rescue';
import { readFieldKitMeta } from './rescueBackpackEngine';

export const HINT_UNLOCK_ATTEMPTS_REQUIRED = 2;

export type ObstacleInteractionMethod = 'select_interact' | 'drag_drop';

export interface ObstacleProgressMeta {
  resolvedIds: string[];
  resolvedByItem: Record<string, string>;
}

export interface HintProgressMeta {
  attemptsByObstacle: Record<string, string[]>;
  revealedTierByObstacle: Record<string, number>;
}

export function readObstacleProgress(state: RescueExpeditionState): ObstacleProgressMeta {
  const raw = state.puzzleStates?._obstacles;
  if (!raw || typeof raw !== 'object') {
    return { resolvedIds: [], resolvedByItem: {} };
  }
  const resolvedIds = Array.isArray(raw.resolvedIds)
    ? Array.from(new Set(raw.resolvedIds.filter((id): id is string => typeof id === 'string')))
    : [];
  const resolvedByItem: Record<string, string> = {};
  if (raw.resolvedByItem && typeof raw.resolvedByItem === 'object' && !Array.isArray(raw.resolvedByItem)) {
    for (const [k, v] of Object.entries(raw.resolvedByItem as Record<string, unknown>)) {
      if (typeof v === 'string') resolvedByItem[k] = v;
    }
  }
  return { resolvedIds, resolvedByItem };
}

export function readHintProgress(state: RescueExpeditionState): HintProgressMeta {
  const raw = state.puzzleStates?._hints;
  if (!raw || typeof raw !== 'object') {
    return { attemptsByObstacle: {}, revealedTierByObstacle: {} };
  }
  const attemptsByObstacle: Record<string, string[]> = {};
  if (
    raw.attemptsByObstacle &&
    typeof raw.attemptsByObstacle === 'object' &&
    !Array.isArray(raw.attemptsByObstacle)
  ) {
    for (const [obsId, list] of Object.entries(raw.attemptsByObstacle as Record<string, unknown>)) {
      if (Array.isArray(list)) {
        attemptsByObstacle[obsId] = Array.from(
          new Set(list.filter((x): x is string => typeof x === 'string'))
        );
      }
    }
  }

  const revealedTierByObstacle: Record<string, number> = {};
  if (
    raw.revealedTierByObstacle &&
    typeof raw.revealedTierByObstacle === 'object' &&
    !Array.isArray(raw.revealedTierByObstacle)
  ) {
    for (const [obsId, tierVal] of Object.entries(
      raw.revealedTierByObstacle as Record<string, unknown>
    )) {
      const n = Number(tierVal);
      if (Number.isInteger(n) && n >= 0 && n <= 3) {
        revealedTierByObstacle[obsId] = n;
      }
    }
  }

  return { attemptsByObstacle, revealedTierByObstacle };
}

function withObstacleAndHintMeta(
  state: RescueExpeditionState,
  obstaclesMeta: ObstacleProgressMeta,
  hintsMeta: HintProgressMeta,
  extraHintCount?: number
): RescueExpeditionState {
  return {
    ...state,
    hintUnlockCount:
      typeof extraHintCount === 'number'
        ? Math.max(state.hintUnlockCount, extraHintCount)
        : state.hintUnlockCount,
    puzzleStates: {
      ...(state.puzzleStates || {}),
      _obstacles: {
        resolvedIds: Array.from(new Set(obstaclesMeta.resolvedIds)),
        resolvedByItem: obstaclesMeta.resolvedByItem,
      },
      _hints: {
        attemptsByObstacle: hintsMeta.attemptsByObstacle,
        revealedTierByObstacle: hintsMeta.revealedTierByObstacle,
      },
    },
  };
}

export function isObstacleResolved(state: RescueExpeditionState, obstacleId: string): boolean {
  return readObstacleProgress(state).resolvedIds.includes(obstacleId);
}

/**
 * Shared target-compatibility predicate used by BOTH Select & Interact and Drag & Drop highlights.
 */
export function isItemCompatibleWithObstacle(
  state: RescueExpeditionState,
  obstacleId: string,
  itemId: string | null | undefined
): boolean {
  if (!itemId || isObstacleResolved(state, obstacleId)) return false;
  const obstacle = getRescueObstacleById(obstacleId);
  if (!obstacle) return false;
  return obstacle.acceptedItemIds.includes(itemId);
}

export type ObstacleAttemptEvaluation =
  | {
      kind: 'invalid_target';
      message: string;
    }
  | {
      kind: 'already_resolved';
      obstacle: RescueObstacleDef;
      message: string;
    }
  | {
      kind: 'no_item_selected';
      obstacle: RescueObstacleDef;
      message: string;
    }
  | {
      kind: 'wrong_item';
      obstacle: RescueObstacleDef;
      attemptedItemId: string;
      nextState: RescueExpeditionState;
      newAttemptRecorded: boolean;
      meaningfulAttempts: number;
      hintsUnlocked: boolean;
      message: string;
    }
  | {
      kind: 'ready_to_animate';
      obstacle: RescueObstacleDef;
      slotIndex: number;
      item: RescueBackpackSlot;
      consumesItem: boolean;
      animationType: LofiInteractionAnimationType;
      animationDurationMs: number;
      animationLabel: string;
    };

/**
 * Single shared validation path invoked identically by Select & Interact (Method A)
 * and Drag & Drop (Method B). Does NOT consume items or Rescue Attempts here.
 */
export function evaluateObstacleAttempt(params: {
  state: RescueExpeditionState;
  obstacleId: string;
  slotIndex: number | null;
  method: ObstacleInteractionMethod;
}): ObstacleAttemptEvaluation {
  const { state, obstacleId, slotIndex } = params;
  const obstacle = getRescueObstacleById(obstacleId);
  if (!obstacle) {
    return {
      kind: 'invalid_target',
      message: 'Target obstacle could not be found.',
    };
  }

  const obsMeta = readObstacleProgress(state);
  if (obsMeta.resolvedIds.includes(obstacleId)) {
    return {
      kind: 'already_resolved',
      obstacle,
      message: `${obstacle.title} is already resolved. No items were consumed.`,
    };
  }

  if (slotIndex === null || slotIndex < 0 || slotIndex >= state.backpack.length) {
    return {
      kind: 'no_item_selected',
      obstacle,
      message: `Select an item in your Backpack or drag it onto ${obstacle.title} to interact.`,
    };
  }

  const slot = state.backpack[slotIndex];
  const itemDef = getRescueItemDef(slot.itemId);

  if (!obstacle.acceptedItemIds.includes(slot.itemId)) {
    const hintsMeta = readHintProgress(state);
    const prevList = hintsMeta.attemptsByObstacle[obstacleId] || [];
    const alreadyTried = prevList.includes(slot.itemId);
    const nextList = alreadyTried ? prevList : [...prevList, slot.itemId];

    const nextHintsMeta: HintProgressMeta = {
      ...hintsMeta,
      attemptsByObstacle: {
        ...hintsMeta.attemptsByObstacle,
        [obstacleId]: nextList,
      },
    };

    const nextState = alreadyTried
      ? state
      : withObstacleAndHintMeta(state, obsMeta, nextHintsMeta);

    const meaningfulAttempts = nextList.length;
    const hintsUnlocked = meaningfulAttempts >= HINT_UNLOCK_ATTEMPTS_REQUIRED;

    const unlockNote =
      !alreadyTried && meaningfulAttempts === HINT_UNLOCK_ATTEMPTS_REQUIRED
        ? ' Hint Tier 1 is now unlocked under HELP!'
        : '';

    return {
      kind: 'wrong_item',
      obstacle,
      attemptedItemId: slot.itemId,
      nextState,
      newAttemptRecorded: !alreadyTried,
      meaningfulAttempts,
      hintsUnlocked,
      message: `${slot.name} cannot resolve ${obstacle.title}. Nothing was consumed.${unlockNote}`,
    };
  }

  const consumesItem = Boolean(obstacle.consumesItem && itemDef && !itemDef.reusable);

  return {
    kind: 'ready_to_animate',
    obstacle,
    slotIndex,
    item: slot,
    consumesItem,
    animationType: obstacle.animationType,
    animationDurationMs: obstacle.animationDurationMs,
    animationLabel: obstacle.animationLabel,
  };
}

export interface ObstacleCompletionOutcome {
  ok: boolean;
  duplicatePrevented: boolean;
  consumedItem: boolean;
  nextState: RescueExpeditionState;
  message: string;
}

/**
 * Commits obstacle completion ONLY after the Lofi animation finishes cleanly.
 * Reusable tools remain in the Backpack; consumable items decrement only here.
 */
export function commitObstacleCompletion(params: {
  state: RescueExpeditionState;
  obstacleId: string;
  slotIndex: number;
  expectedItemId: string;
}): ObstacleCompletionOutcome {
  const { state, obstacleId, slotIndex, expectedItemId } = params;
  const obstacle = getRescueObstacleById(obstacleId);
  if (!obstacle) {
    return {
      ok: false,
      duplicatePrevented: false,
      consumedItem: false,
      nextState: state,
      message: 'Obstacle definition not found.',
    };
  }

  const obsMeta = readObstacleProgress(state);
  if (obsMeta.resolvedIds.includes(obstacleId)) {
    return {
      ok: false,
      duplicatePrevented: true,
      consumedItem: false,
      nextState: state,
      message: `${obstacle.title} is already completed. No extra items consumed.`,
    };
  }

  const slot = state.backpack[slotIndex];
  if (!slot || slot.itemId !== expectedItemId || !obstacle.acceptedItemIds.includes(slot.itemId)) {
    return {
      ok: false,
      duplicatePrevented: false,
      consumedItem: false,
      nextState: state,
      message: 'Required item is no longer in that Backpack slot. Nothing was changed.',
    };
  }

  const itemDef = getRescueItemDef(slot.itemId);
  const shouldConsume = Boolean(obstacle.consumesItem && itemDef && !itemDef.reusable);

  let nextBackpack = [...state.backpack];
  if (shouldConsume) {
    if (slot.quantity > 1) {
      nextBackpack[slotIndex] = { ...slot, quantity: slot.quantity - 1 };
    } else {
      nextBackpack = nextBackpack.filter((_, idx) => idx !== slotIndex);
    }
  }

  const hintsMeta = readHintProgress(state);
  const nextObsMeta: ObstacleProgressMeta = {
    resolvedIds: Array.from(new Set([...obsMeta.resolvedIds, obstacleId])),
    resolvedByItem: {
      ...obsMeta.resolvedByItem,
      [obstacleId]: slot.itemId,
    },
  };

  const nextState = withObstacleAndHintMeta(
    {
      ...state,
      backpack: nextBackpack,
    },
    nextObsMeta,
    hintsMeta
  );

  const suffix = shouldConsume
    ? `${slot.name} was used.`
    : `${slot.name} remains safely in your Backpack.`;

  return {
    ok: true,
    duplicatePrevented: false,
    consumedItem: shouldConsume,
    nextState,
    message: `${obstacle.resolvedDescription} (${suffix})`,
  };
}

export interface ContextualHintTierDisplay {
  tier: 1 | 2 | 3;
  label: 'Observation' | 'Direction' | 'Strong Clue';
  text: string;
}

export interface ObstacleHintStatus {
  obstacleId: string;
  obstacleTitle: string;
  resolved: boolean;
  meaningfulAttempts: number;
  attemptsRequired: number;
  unlocked: boolean;
  revealedTier: number;
  maxTier: 3;
  canRevealNext: boolean;
  revealedHints: ContextualHintTierDisplay[];
}

function isHintContextDiscovered(
  hintTier: RescueObstacleHintTier,
  state: RescueExpeditionState
): boolean {
  const fieldMeta = readFieldKitMeta(state);
  const discoveredObjects = new Set([
    ...fieldMeta.inspectedObjectIds,
    ...fieldMeta.collectedWorldObjectIds,
  ]);
  const ownedItems = new Set([
    ...state.backpack.map((s) => s.itemId),
    ...state.droppedItems.map((d) => d.itemId),
  ]);

  const objMatch = (hintTier.relevantObjectIds || []).some((id) => discoveredObjects.has(id));
  const itemMatch = (hintTier.relevantItemIds || []).some((id) => ownedItems.has(id));

  if (!hintTier.relevantObjectIds?.length && !hintTier.relevantItemIds?.length) {
    return true;
  }
  return objMatch || itemMatch;
}

export function buildContextualHintText(
  obstacle: RescueObstacleDef,
  hintTier: RescueObstacleHintTier,
  state: RescueExpeditionState
): string {
  // If crafted result is already held/dropped, adjust Tier 2/3 dynamically so we never give stale crafting advice
  const ownedItems = new Set([
    ...state.backpack.map((s) => s.itemId),
    ...state.droppedItems.map((d) => d.itemId),
  ]);
  const heldSolutionId = obstacle.acceptedItemIds.find((id) => ownedItems.has(id));
  if (heldSolutionId && hintTier.tier >= 2) {
    const solDef = getRescueItemDef(heldSolutionId);
    if (solDef) {
      if (hintTier.tier === 2) {
        return `You already have ${solDef.name} ready in your supplies—select or drag it onto ${obstacle.title}.`;
      }
      return `Use ${solDef.name} directly on ${obstacle.title} via Select & Interact or Drag & Drop.${solDef.reusable ? ' This tool is reusable.' : ''}`;
    }
  }

  // If both ingredients of a required recipe are held/dropped (not yet combined), suggest Combine cleanly
  for (const acceptedId of obstacle.acceptedItemIds) {
    const recipe = RESCUE_RECIPES.find((r) => r.resultItemId === acceptedId);
    if (recipe && ownedItems.has(recipe.ingredientA) && ownedItems.has(recipe.ingredientB) && hintTier.tier >= 2) {
      const defA = getRescueItemDef(recipe.ingredientA);
      const defB = getRescueItemDef(recipe.ingredientB);
      const defOut = getRescueItemDef(recipe.resultItemId);
      if (defA && defB && defOut) {
        return hintTier.tier === 2
          ? `You already carry both ${defA.name} and ${defB.name}. Try Combine in your Backpack.`
          : `Open Combine in your Backpack and pair ${defA.name} + ${defB.name} to craft ${defOut.name} for ${obstacle.title}.`;
      }
    }
  }

  return isHintContextDiscovered(hintTier, state)
    ? hintTier.discoveredText
    : hintTier.undiscoveredText;
}

export function getObstacleHintStatus(
  state: RescueExpeditionState,
  obstacleId: string
): ObstacleHintStatus | null {
  const obstacle = getRescueObstacleById(obstacleId);
  if (!obstacle) return null;

  const resolved = isObstacleResolved(state, obstacleId);
  const hintsMeta = readHintProgress(state);
  const attempts = hintsMeta.attemptsByObstacle[obstacleId] || [];
  const meaningfulAttempts = attempts.length;
  const unlocked = !resolved && meaningfulAttempts >= HINT_UNLOCK_ATTEMPTS_REQUIRED;
  const revealedTier = resolved ? 0 : Math.min(3, hintsMeta.revealedTierByObstacle[obstacleId] || 0);

  const revealedHints: ContextualHintTierDisplay[] = [];
  if (!resolved) {
    for (let t = 1; t <= revealedTier; t++) {
      const tierDef = obstacle.hints[t - 1];
      if (tierDef) {
        revealedHints.push({
          tier: tierDef.tier,
          label: tierDef.label,
          text: buildContextualHintText(obstacle, tierDef, state),
        });
      }
    }
  }

  return {
    obstacleId,
    obstacleTitle: obstacle.title,
    resolved,
    meaningfulAttempts,
    attemptsRequired: HINT_UNLOCK_ATTEMPTS_REQUIRED,
    unlocked,
    revealedTier,
    maxTier: 3,
    canRevealNext: unlocked && revealedTier < 3,
    revealedHints,
  };
}

export function requestNextObstacleHintTier(
  state: RescueExpeditionState,
  obstacleId: string
): {
  ok: boolean;
  nextState: RescueExpeditionState;
  revealedHint?: ContextualHintTierDisplay;
  message: string;
} {
  const status = getObstacleHintStatus(state, obstacleId);
  const obstacle = getRescueObstacleById(obstacleId);
  if (!status || !obstacle) {
    return { ok: false, nextState: state, message: 'Unknown obstacle puzzle.' };
  }

  if (status.resolved) {
    return {
      ok: false,
      nextState: state,
      message: `${obstacle.title} is already solved—no hint needed.`,
    };
  }

  if (!status.unlocked) {
    const remaining = Math.max(0, HINT_UNLOCK_ATTEMPTS_REQUIRED - status.meaningfulAttempts);
    return {
      ok: false,
      nextState: state,
      message: `Hints unlock after ${HINT_UNLOCK_ATTEMPTS_REQUIRED} different meaningful attempts (${remaining} more needed).`,
    };
  }

  if (status.revealedTier >= 3) {
    return {
      ok: false,
      nextState: state,
      message: 'All 3 Hint tiers are already revealed for this obstacle.',
    };
  }

  const nextTier = (status.revealedTier + 1) as 1 | 2 | 3;
  const tierDef = obstacle.hints[nextTier - 1];
  const hintsMeta = readHintProgress(state);
  const obsMeta = readObstacleProgress(state);

  const nextHintsMeta: HintProgressMeta = {
    ...hintsMeta,
    revealedTierByObstacle: {
      ...hintsMeta.revealedTierByObstacle,
      [obstacleId]: nextTier,
    },
  };

  const totalRevealed = Object.values(nextHintsMeta.revealedTierByObstacle).reduce(
    (sum, n) => sum + (Number.isFinite(n) ? n : 0),
    0
  );

  const nextState = withObstacleAndHintMeta(state, obsMeta, nextHintsMeta, totalRevealed);
  const text = buildContextualHintText(obstacle, tierDef, nextState);

  return {
    ok: true,
    nextState,
    revealedHint: {
      tier: nextTier,
      label: tierDef.label,
      text,
    },
    message: `Unlocked Hint Tier ${nextTier} (${tierDef.label}). Free — no Coins, Hearts, or Attempts spent.`,
  };
}
