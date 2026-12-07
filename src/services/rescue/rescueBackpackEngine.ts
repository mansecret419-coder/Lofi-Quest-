import {
  findRescueRecipe,
  getEssentialLineageTargets,
  getRescueItemDef,
  INSPECTABLE_WORLD_OBJECTS,
  InspectableWorldObject,
} from '../../data/rescueItems';
import {
  RESCUE_AREA_ORDER,
  RESCUE_MAX_BACKPACK_SLOTS,
  RescueAreaId,
  RescueBackpackSlot,
  RescueDroppedItem,
  RescueExpeditionState,
  RescueJournalEntry,
} from '../../types/rescue';

export interface WorldPoint {
  area: RescueAreaId;
  x: number;
  y: number;
}

export interface Phase4FieldKitMeta {
  collectedWorldObjectIds: string[];
  inspectedObjectIds: string[];
  playerPos: WorldPoint;
}

const DEFAULT_POINT: WorldPoint = {
  area: 'blocked_mountain_pass',
  x: 240,
  y: 250,
};

export function readFieldKitMeta(state: RescueExpeditionState): Phase4FieldKitMeta {
  const raw = state.puzzleStates?._fieldKit;
  if (!raw || typeof raw !== 'object') {
    return {
      collectedWorldObjectIds: [],
      inspectedObjectIds: [],
      playerPos: { ...DEFAULT_POINT, area: state.currentArea || DEFAULT_POINT.area },
    };
  }

  const collected = Array.isArray(raw.collectedWorldObjectIds)
    ? raw.collectedWorldObjectIds.filter((id): id is string => typeof id === 'string')
    : [];
  const inspected = Array.isArray(raw.inspectedObjectIds)
    ? raw.inspectedObjectIds.filter((id): id is string => typeof id === 'string')
    : [];

  const posRaw = raw.playerPos as Partial<WorldPoint> | undefined;
  const area =
    posRaw?.area && RESCUE_AREA_ORDER.includes(posRaw.area)
      ? posRaw.area
      : state.currentArea || DEFAULT_POINT.area;
  const x = typeof posRaw?.x === 'number' && Number.isFinite(posRaw.x) ? Math.round(posRaw.x) : DEFAULT_POINT.x;
  const y = typeof posRaw?.y === 'number' && Number.isFinite(posRaw.y) ? Math.round(posRaw.y) : DEFAULT_POINT.y;

  return {
    collectedWorldObjectIds: Array.from(new Set(collected)),
    inspectedObjectIds: Array.from(new Set(inspected)),
    playerPos: { area, x, y },
  };
}

function withFieldKitMeta(
  state: RescueExpeditionState,
  meta: Phase4FieldKitMeta
): RescueExpeditionState {
  return {
    ...state,
    puzzleStates: {
      ...(state.puzzleStates || {}),
      _fieldKit: {
        collectedWorldObjectIds: Array.from(new Set(meta.collectedWorldObjectIds)),
        inspectedObjectIds: Array.from(new Set(meta.inspectedObjectIds)),
        playerPos: meta.playerPos,
      },
    },
  };
}

export function upsertJournalEntry(
  journal: RescueJournalEntry[],
  entry: Omit<RescueJournalEntry, 'discoveredAt'> & { discoveredAt?: string }
): { journal: RescueJournalEntry[]; added: boolean } {
  if (journal.some((j) => j.id === entry.id)) {
    return { journal, added: false };
  }
  return {
    journal: [
      ...journal,
      {
        ...entry,
        discoveredAt: entry.discoveredAt || new Date().toISOString(),
      },
    ],
    added: true,
  };
}

function makeDropId(itemId: string): string {
  const rand =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 12)
      : `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
  return `drop_${itemId.slice(0, 16)}_${rand}`;
}

export function inspectWorldObjectInState(
  state: RescueExpeditionState,
  obj: InspectableWorldObject
): {
  nextState: RescueExpeditionState;
  clueRecorded: boolean;
} {
  const meta = readFieldKitMeta(state);
  const nextInspected = Array.from(new Set([...meta.inspectedObjectIds, obj.objectId]));
  let nextJournal = state.journal;
  let clueRecorded = false;

  if (obj.clueEntry) {
    const res = upsertJournalEntry(nextJournal, {
      id: obj.clueEntry.id,
      kind: 'clue',
      title: obj.clueEntry.title,
      body: obj.clueEntry.body,
      discoveredInArea: obj.area,
    });
    nextJournal = res.journal;
    clueRecorded = res.added;
  }

  const nextState = withFieldKitMeta(
    {
      ...state,
      journal: nextJournal,
    },
    {
      ...meta,
      inspectedObjectIds: nextInspected,
    }
  );

  return { nextState, clueRecorded };
}

export type CollectResult =
  | {
      status: 'added';
      nextState: RescueExpeditionState;
      message: string;
    }
  | {
      status: 'replaced';
      nextState: RescueExpeditionState;
      replacedItem: RescueBackpackSlot;
      droppedRecord: RescueDroppedItem;
      message: string;
    }
  | {
      status: 'backpack_full';
      message: string;
    }
  | {
      status: 'not_collectible';
      message: string;
    };

export function collectItemIntoBackpack(params: {
  state: RescueExpeditionState;
  itemId: string;
  quantity?: number;
  dropLocation: WorldPoint;
  sourceWorldObjectId?: string;
  sourceDropId?: string;
  replaceSlotIndex?: number;
}): CollectResult {
  const {
    state,
    itemId,
    quantity = 1,
    dropLocation,
    sourceWorldObjectId,
    sourceDropId,
    replaceSlotIndex,
  } = params;

  const def = getRescueItemDef(itemId);
  if (!def) {
    return { status: 'not_collectible', message: 'This object cannot be stored in your Backpack.' };
  }

  const meta = readFieldKitMeta(state);
  const existingStackIdx = def.stackable
    ? state.backpack.findIndex((s) => s.itemId === def.id && s.quantity < 99)
    : -1;

  let nextBackpack = [...state.backpack];
  let nextDropped = [...state.droppedItems];
  let replacedItem: RescueBackpackSlot | undefined;
  let droppedRecord: RescueDroppedItem | undefined;

  if (sourceDropId) {
    nextDropped = nextDropped.filter((d) => d.dropId !== sourceDropId);
  }

  if (existingStackIdx >= 0) {
    const target = nextBackpack[existingStackIdx];
    nextBackpack[existingStackIdx] = {
      ...target,
      quantity: Math.min(99, target.quantity + quantity),
    };
  } else if (nextBackpack.length < RESCUE_MAX_BACKPACK_SLOTS) {
    nextBackpack.push({
      itemId: def.id,
      name: def.name,
      quantity,
      category: def.category,
    });
  } else if (
    typeof replaceSlotIndex === 'number' &&
    replaceSlotIndex >= 0 &&
    replaceSlotIndex < RESCUE_MAX_BACKPACK_SLOTS
  ) {
    replacedItem = nextBackpack[replaceSlotIndex];
    droppedRecord = {
      dropId: makeDropId(replacedItem.itemId),
      itemId: replacedItem.itemId,
      name: replacedItem.name,
      quantity: replacedItem.quantity,
      category: replacedItem.category,
      area: dropLocation.area,
      x: Math.round(dropLocation.x),
      y: Math.round(dropLocation.y),
      droppedAt: new Date().toISOString(),
    };
    nextDropped.push(droppedRecord);
    nextBackpack[replaceSlotIndex] = {
      itemId: def.id,
      name: def.name,
      quantity,
      category: def.category,
    };
  } else {
    return {
      status: 'backpack_full',
      message: 'Backpack is full (5 / 5 slots). Choose an item to replace or leave this object.',
    };
  }

  const nextCollected = sourceWorldObjectId
    ? Array.from(new Set([...meta.collectedWorldObjectIds, sourceWorldObjectId]))
    : meta.collectedWorldObjectIds;

  const updated = withFieldKitMeta(
    {
      ...state,
      backpack: nextBackpack,
      droppedItems: nextDropped,
    },
    {
      ...meta,
      collectedWorldObjectIds: nextCollected,
    }
  );

  if (replacedItem && droppedRecord) {
    return {
      status: 'replaced',
      nextState: updated,
      replacedItem,
      droppedRecord,
      message: `Collected ${def.name} and left ${replacedItem.name} on the ground at (${droppedRecord.x}, ${droppedRecord.y}).`,
    };
  }

  return {
    status: 'added',
    nextState: updated,
    message: `Collected ${def.name} into Backpack (${nextBackpack.length}/${RESCUE_MAX_BACKPACK_SLOTS}).`,
  };
}

export function dropBackpackSlotAtLocation(
  state: RescueExpeditionState,
  slotIndex: number,
  dropLocation: WorldPoint
): {
  ok: boolean;
  nextState: RescueExpeditionState;
  droppedItem?: RescueDroppedItem;
  message: string;
} {
  if (slotIndex < 0 || slotIndex >= state.backpack.length) {
    return { ok: false, nextState: state, message: 'Select a valid Backpack item to drop.' };
  }

  const slot = state.backpack[slotIndex];
  const nextBackpack = state.backpack.filter((_, idx) => idx !== slotIndex);
  const droppedItem: RescueDroppedItem = {
    dropId: makeDropId(slot.itemId),
    itemId: slot.itemId,
    name: slot.name,
    quantity: slot.quantity,
    category: slot.category,
    area: dropLocation.area,
    x: Math.round(dropLocation.x),
    y: Math.round(dropLocation.y),
    droppedAt: new Date().toISOString(),
  };

  return {
    ok: true,
    nextState: {
      ...state,
      backpack: nextBackpack,
      droppedItems: [...state.droppedItems, droppedItem],
    },
    droppedItem,
    message: `Dropped ${slot.name} at ${dropLocation.area.replace(/_/g, ' ')} (${droppedItem.x}, ${droppedItem.y}). You can recover it anytime.`,
  };
}

export interface CombineResult {
  ok: boolean;
  nextState: RescueExpeditionState;
  craftedItemId?: string;
  recipeRecorded?: boolean;
  message: string;
}

export function combineBackpackSlots(
  state: RescueExpeditionState,
  slotIndexA: number,
  slotIndexB: number,
  area: RescueAreaId
): CombineResult {
  if (
    slotIndexA === slotIndexB ||
    slotIndexA < 0 ||
    slotIndexB < 0 ||
    slotIndexA >= state.backpack.length ||
    slotIndexB >= state.backpack.length
  ) {
    return {
      ok: false,
      nextState: state,
      message: 'Select two different Backpack items to combine. No items were used.',
    };
  }

  const slotA = state.backpack[slotIndexA];
  const slotB = state.backpack[slotIndexB];
  const recipe = findRescueRecipe(slotA.itemId, slotB.itemId);

  if (!recipe) {
    return {
      ok: false,
      nextState: state,
      message: `${slotA.name} + ${slotB.name} cannot be combined. Nothing was consumed.`,
    };
  }

  const resultDef = getRescueItemDef(recipe.resultItemId);
  if (!resultDef) {
    return {
      ok: false,
      nextState: state,
      message: 'Recipe output is unavailable right now. Nothing was consumed.',
    };
  }

  // Consume 1 unit of each ingredient, keeping empty freed slots cleanly removable
  const nextBackpack: RescueBackpackSlot[] = [];
  let inserted = false;

  for (let i = 0; i < state.backpack.length; i++) {
    const slot = state.backpack[i];
    if (i === slotIndexA || i === slotIndexB) {
      if (slot.quantity > 1) {
        nextBackpack.push({ ...slot, quantity: slot.quantity - 1 });
      }
      continue;
    }
    nextBackpack.push(slot);
  }

  if (resultDef.stackable) {
    const existingIdx = nextBackpack.findIndex((s) => s.itemId === resultDef.id && s.quantity < 99);
    if (existingIdx >= 0) {
      nextBackpack[existingIdx] = {
        ...nextBackpack[existingIdx],
        quantity: nextBackpack[existingIdx].quantity + 1,
      };
      inserted = true;
    }
  }

  if (!inserted) {
    if (nextBackpack.length >= RESCUE_MAX_BACKPACK_SLOTS) {
      return {
        ok: false,
        nextState: state,
        message: 'Not enough Backpack space for stacked output. Free 1 slot first; nothing was consumed.',
      };
    }
    nextBackpack.push({
      itemId: resultDef.id,
      name: resultDef.name,
      quantity: 1,
      category: resultDef.category,
    });
  }

  const journalRes = upsertJournalEntry(state.journal, {
    id: recipe.id,
    kind: 'recipe',
    title: recipe.journalTitle,
    body: recipe.journalBody,
    discoveredInArea: area,
  });

  return {
    ok: true,
    nextState: {
      ...state,
      backpack: nextBackpack,
      journal: journalRes.journal,
    },
    craftedItemId: resultDef.id,
    recipeRecorded: journalRes.added,
    message: recipe.feedbackText,
  };
}

/**
 * Anti-softlock safeguard: ensures essential items never permanently vanish.
 * Checks if any collected essential world object is missing from BOTH backpack
 * and droppedItems (including any valid crafted derivative) and makes it recoverable again.
 */
export function findUnaccountedEssentialObjectIds(state: RescueExpeditionState): string[] {
  const meta = readFieldKitMeta(state);
  const obstaclesRaw = state.puzzleStates?._obstacles as
    | { resolvedByItem?: Record<string, unknown> }
    | undefined;
  const spentOnObstacles = new Set<string>(
    obstaclesRaw &&
    typeof obstaclesRaw === 'object' &&
    obstaclesRaw.resolvedByItem &&
    typeof obstaclesRaw.resolvedByItem === 'object'
      ? Object.values(obstaclesRaw.resolvedByItem).filter(
          (val): val is string => typeof val === 'string'
        )
      : []
  );

  const ownedIds = new Set<string>([
    ...state.backpack.map((s) => s.itemId),
    ...state.droppedItems.map((d) => d.itemId),
  ]);

  const missing: string[] = [];
  for (const objId of meta.collectedWorldObjectIds) {
    const obj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === objId);
    if (!obj || !obj.collectible || !obj.itemId) continue;
    const def = getRescueItemDef(obj.itemId);
    if (!def || !def.essential) continue;

    const lineage = getEssentialLineageTargets(def.id);
    const present = lineage.some((targetId) => ownedIds.has(targetId));
    const spentLegitimately = lineage.some((targetId) => spentOnObstacles.has(targetId));
    if (!present && !spentLegitimately) {
      missing.push(objId);
    }
  }
  return missing;
}

export function restoreMissingEssentialObjects(state: RescueExpeditionState): {
  nextState: RescueExpeditionState;
  restoredCount: number;
} {
  const missingIds = findUnaccountedEssentialObjectIds(state);
  if (missingIds.length === 0) {
    return { nextState: state, restoredCount: 0 };
  }
  const missingSet = new Set(missingIds);
  const meta = readFieldKitMeta(state);
  const nextState = withFieldKitMeta(state, {
    ...meta,
    collectedWorldObjectIds: meta.collectedWorldObjectIds.filter((id) => !missingSet.has(id)),
  });
  return { nextState, restoredCount: missingIds.length };
}

export function moveFieldKitPlayer(
  state: RescueExpeditionState,
  point: WorldPoint
): RescueExpeditionState {
  const meta = readFieldKitMeta(state);
  const clampedX = Math.max(48, Math.min(860, Math.round(point.x)));
  const clampedY = Math.max(88, Math.min(340, Math.round(point.y)));
  return withFieldKitMeta(
    {
      ...state,
      currentArea: point.area,
    },
    {
      ...meta,
      playerPos: { area: point.area, x: clampedX, y: clampedY },
    }
  );
}
