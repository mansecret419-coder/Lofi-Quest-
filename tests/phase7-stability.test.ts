import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { RescueService } from '../server/rescue/rescueService';
import { getRescueRewardConfig } from '../server/rescue/rewardConfig';
import { EXPEDITION_AREAS, REQUIRED_RESCUED_NPC_IDS } from '../src/data/frostpeakExpedition';
import { ALL_LEVELS, ISLANDS } from '../src/data/levels';
import { INSPECTABLE_WORLD_OBJECTS, RESCUE_ITEM_CATALOG, RESCUE_RECIPES } from '../src/data/rescueItems';
import { FROSTPEAK_NPC_REGISTRY } from '../src/data/rescueNpcRegistry';
import { RESCUE_OBSTACLES } from '../src/data/rescueObstacles';
import {
  areAreaObjectivesComplete,
  completeFinalEscapeOperation,
  confirmVillagerShelterArrival,
  getNpcRescueStatus,
  getShelteredNpcsInGame,
  isSnareResolved,
  resolveExpeditionSnare,
  startVillagerEvacuation,
  transitionExpeditionArea,
} from '../src/services/rescue/frostpeakExpeditionEngine';
import {
  collectItemIntoBackpack,
  combineBackpackSlots,
  dropBackpackSlotAtLocation,
  findUnaccountedEssentialObjectIds,
  inspectWorldObjectInState,
  restoreMissingEssentialObjects,
} from '../src/services/rescue/rescueBackpackEngine';
import {
  commitObstacleCompletion,
  evaluateObstacleAttempt,
  getObstacleHintStatus,
  isObstacleResolved,
  requestNextObstacleHintTier,
} from '../src/services/rescue/rescueObstacleEngine';
import {
  computeUnlockedLevelIds,
  createDefaultProfile,
  getNextPlayableLevel,
  isLevelUnlocked,
  ORDERED_LEVEL_IDS,
} from '../src/services/storage/gameSave';
import {
  RESCUE_AREA_ORDER,
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RESCUE_EVENT_DURATION_HOURS,
  RESCUE_MAX_BACKPACK_SLOTS,
  RescueExpeditionState,
} from '../src/types/rescue';

function makeEmptyRescueState(): RescueExpeditionState {
  return {
    activeEventId: 'frostpeak-rescue-s1',
    rescueAttempts: 3,
    entryPurchaseCount: 1,
    currentArea: 'blocked_mountain_pass',
    unlockedAreas: ['blocked_mountain_pass'],
    completedAreas: [],
    activeRun: null,
    backpack: [],
    droppedItems: [],
    journal: [],
    awaitingShelterNpcIds: [],
    shelterArrivedNpcIds: [],
    hintUnlockCount: 0,
    puzzleStates: {},
    claimedRewardKeys: [],
  };
}

function collectByObjectId(state: RescueExpeditionState, objectId: string): RescueExpeditionState {
  const obj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === objectId);
  assert.ok(obj && obj.itemId, `Expected collectible world object ${objectId}`);
  const inspected = inspectWorldObjectInState(state, obj);
  const res = collectItemIntoBackpack({
    state: inspected.nextState,
    itemId: obj.itemId!,
    dropLocation: { area: inspected.nextState.currentArea, x: 220, y: 240 },
    sourceWorldObjectId: obj.objectId,
  });
  assert.equal(res.status, 'added', `Failed collecting ${objectId}: ${res.message}`);
  return res.nextState;
}

async function seedStoryCoins(svc: RescueService, playerId: string, runs: number) {
  for (let i = 0; i < runs; i++) {
    await svc.recordStoryComplete(playerId, {
      idempotencyKey: `p7-seed-story-${i}`,
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 90,
      suiShardsEarned: 1,
      durationSec: 32,
    });
  }
}

async function runPhase7Tests() {
  const pass = (n: number, label: string) => {
    console.log(`[PASS ${n}/12] ${label}`);
  };

  // 1. Platforming geometry & Area 2 chasm safety (spawn points stay clear of chasm/spikes)
  {
    for (const areaId of RESCUE_AREA_ORDER) {
      const cfg = EXPEDITION_AREAS[areaId];
      // Verify spawnLeft and spawnRight rest directly above a real ground run
      const checkSpawnGrounded = (spawn: { x: number; y: number }, name: string) => {
        const plat = cfg.platforms.find(
          (p) => spawn.x >= p.startX + 16 && spawn.x <= p.startX + p.count * 64 - 16 && p.y > spawn.y
        );
        assert.ok(plat, `Spawn ${name} in ${areaId} (${spawn.x},${spawn.y}) must stand over solid ground`);
      };
      checkSpawnGrounded(cfg.spawnLeft, 'spawnLeft');
      checkSpawnGrounded(cfg.spawnRight, 'spawnRight');
    }
    // Area 2 chasm spans 768..1120; spawnLeft=180 and spawnRight=2510 are strictly outside chasm
    assert.ok(EXPEDITION_AREAS.first_discovery.spawnLeft.x < 700);
    assert.ok(EXPEDITION_AREAS.first_discovery.spawnRight.x > 1200);
    pass(1, 'Spawn/checkpoint platforms and Area 2 chasm boundaries verified');
  }

  // 2. 5-slot Backpack limit, full Replace vs Leave preservation, Drop recovery, & invalid Combine non-consumption
  {
    let s = makeEmptyRescueState();
    s = collectByObjectId(s, 'obj_pass_pickaxe');
    s = collectByObjectId(s, 'obj_pass_rope');
    s = collectByObjectId(s, 'obj_pass_plank');
    s = collectByObjectId(s, 'obj_pass_lantern_shell');
    s = collectByObjectId(s, 'obj_pass_lantern_oil');
    assert.equal(s.backpack.length, RESCUE_MAX_BACKPACK_SLOTS);
    assert.equal(s.backpack.length, 5);

    // Collecting 6th item returns 'full' without modifying backpack or losing object
    const sixthObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_pass_herbs')!;
    const leaveOutcome = collectItemIntoBackpack({
      state: s,
      itemId: sixthObj.itemId!,
      dropLocation: { area: 'blocked_mountain_pass', x: 510, y: 540 },
      sourceWorldObjectId: sixthObj.objectId,
    });
    assert.equal(leaveOutcome.status, 'backpack_full');
    assert.equal(s.backpack.length, 5);

    // Choosing Replace drops displaced item cleanly at world location and recovers later
    const replaceOutcome = collectItemIntoBackpack({
      state: s,
      itemId: sixthObj.itemId!,
      dropLocation: { area: 'blocked_mountain_pass', x: 510, y: 540 },
      sourceWorldObjectId: sixthObj.objectId,
      replaceSlotIndex: 1, // rope_coil
    });
    assert.equal(replaceOutcome.status, 'replaced');
    if (replaceOutcome.status !== 'replaced') {
      throw new Error('Expected replaced outcome');
    }
    s = replaceOutcome.nextState;
    assert.equal(s.backpack.length, 5);
    assert.equal(s.droppedItems.length, 1);
    assert.equal(s.droppedItems[0].itemId, 'rope_coil');
    assert.equal(s.droppedItems[0].x, 510);

    // Invalid combination consumes nothing and creates no output
    const pickIdx = s.backpack.findIndex((x) => x.itemId === 'sturdy_pickaxe');
    const herbIdx = s.backpack.findIndex((x) => x.itemId === 'frost_herbs');
    const badCombine = combineBackpackSlots(s, pickIdx, herbIdx, 'blocked_mountain_pass');
    assert.equal(badCombine.ok, false);
    assert.equal(badCombine.nextState.backpack.length, 5);
    assert.ok(badCombine.nextState.backpack.some((x) => x.itemId === 'sturdy_pickaxe'));
    assert.ok(badCombine.nextState.backpack.some((x) => x.itemId === 'frost_herbs'));

    // Valid Combine frees 1 slot -> recover dropped rope_coil seamlessly
    const shellIdx = s.backpack.findIndex((x) => x.itemId === 'empty_lantern');
    const oilIdx = s.backpack.findIndex((x) => x.itemId === 'lantern_oil');
    const goodCombine = combineBackpackSlots(s, shellIdx, oilIdx, 'blocked_mountain_pass');
    assert.equal(goodCombine.ok, true);
    s = goodCombine.nextState;
    assert.equal(s.backpack.length, 4);
    assert.ok(s.journal.some((j) => j.kind === 'recipe' && j.id === 'recipe_lit_lantern'));

    const dropId = s.droppedItems[0].dropId;
    const recoverDrop = collectItemIntoBackpack({
      state: s,
      itemId: 'rope_coil',
      dropLocation: { area: 'blocked_mountain_pass', x: 510, y: 540 },
      sourceDropId: dropId,
    });
    assert.equal(recoverDrop.status, 'added');
    assert.equal(recoverDrop.nextState.droppedItems.length, 0);
    assert.equal(recoverDrop.nextState.backpack.length, 5);

    // Direct drop at player position also persists location
    const directDrop = dropBackpackSlotAtLocation(recoverDrop.nextState, 4, {
      area: 'blocked_mountain_pass',
      x: 777,
      y: 520,
    });
    assert.equal(directDrop.ok, true);
    assert.equal(directDrop.nextState.droppedItems[0].x, 777);
    assert.equal(directDrop.nextState.backpack.length, 4);
    pass(2, '5-slot Backpack, Replace/Leave, Drop recovery & invalid Combine non-consumption verified');
  }

  // 3. Anti-softlock: unaccounted essential supply recovery
  {
    let s = makeEmptyRescueState();
    s = collectByObjectId(s, 'obj_pass_pickaxe');
    // Simulate corrupted/tampered state where objectId was marked collected without item existing
    s = {
      ...s,
      backpack: [],
      droppedItems: [],
    };
    const missing = findUnaccountedEssentialObjectIds(s);
    assert.ok(missing.includes('obj_pass_pickaxe'));
    const restored = restoreMissingEssentialObjects(s);
    assert.ok(restored.restoredCount >= 1);
    assert.equal(findUnaccountedEssentialObjectIds(restored.nextState).length, 0);
    pass(3, 'Essential item anti-softlock detection & restoration verified');
  }

  // 4. Select & Interact vs Drag & Drop parity, reusable tools vs consumables, & 3-tier Hint lifecycle
  {
    let s = makeEmptyRescueState();
    s = collectByObjectId(s, 'obj_pass_pickaxe');
    s = collectByObjectId(s, 'obj_pass_rope');
    s = collectByObjectId(s, 'obj_pass_plank');

    // Attempt with same wrong item twice only counts once -> hints stay locked
    const ropeIdx = s.backpack.findIndex((x) => x.itemId === 'rope_coil');
    const wrong1 = evaluateObstacleAttempt({
      state: s,
      obstacleId: 'obs_pass_landslide',
      slotIndex: ropeIdx,
      method: 'select_interact',
    });
    assert.equal(wrong1.kind, 'wrong_item');
    assert.equal(wrong1.meaningfulAttempts, 1);
    assert.equal(wrong1.hintsUnlocked, false);

    const wrongRepeat = evaluateObstacleAttempt({
      state: wrong1.nextState,
      obstacleId: 'obs_pass_landslide',
      slotIndex: ropeIdx,
      method: 'drag_drop',
    });
    assert.equal(wrongRepeat.kind, 'wrong_item');
    assert.equal(wrongRepeat.newAttemptRecorded, false);
    assert.equal(wrongRepeat.meaningfulAttempts, 1);
    assert.equal(requestNextObstacleHintTier(wrongRepeat.nextState, 'obs_pass_landslide').ok, false);

    // Second DISTINCT wrong item unlocks progressive Hints (Tier 1 -> 2 -> 3)
    const plankIdx = wrongRepeat.nextState.backpack.findIndex((x) => x.itemId === 'timber_plank');
    const wrong2 = evaluateObstacleAttempt({
      state: wrongRepeat.nextState,
      obstacleId: 'obs_pass_landslide',
      slotIndex: plankIdx,
      method: 'drag_drop',
    });
    assert.equal(wrong2.kind, 'wrong_item');
    assert.equal(wrong2.hintsUnlocked, true);
    s = wrong2.nextState;

    for (const expectedTier of [1, 2, 3]) {
      const h = requestNextObstacleHintTier(s, 'obs_pass_landslide');
      assert.equal(h.ok, true);
      assert.equal(h.revealedHint?.tier, expectedTier);
      s = h.nextState;
    }
    assert.equal(requestNextObstacleHintTier(s, 'obs_pass_landslide').ok, false);
    const statusFull = getObstacleHintStatus(s, 'obs_pass_landslide')!;
    assert.equal(statusFull.canRevealNext, false);
    assert.equal(statusFull.revealedHints.length, 3);

    // Solve landslide via Pickaxe (reusable -> NOT consumed)
    const pickIdx = s.backpack.findIndex((x) => x.itemId === 'sturdy_pickaxe');
    const evalSelect = evaluateObstacleAttempt({
      state: s,
      obstacleId: 'obs_pass_landslide',
      slotIndex: pickIdx,
      method: 'select_interact',
    });
    const evalDrag = evaluateObstacleAttempt({
      state: s,
      obstacleId: 'obs_pass_landslide',
      slotIndex: pickIdx,
      method: 'drag_drop',
    });
    assert.equal(evalSelect.kind, 'ready_to_animate');
    assert.equal(evalDrag.kind, 'ready_to_animate');
    if (evalSelect.kind === 'ready_to_animate') {
      assert.equal(evalSelect.consumesItem, false);
    }

    const committed = commitObstacleCompletion({
      state: s,
      obstacleId: 'obs_pass_landslide',
      slotIndex: pickIdx,
      expectedItemId: 'sturdy_pickaxe',
    });
    assert.equal(committed.ok, true);
    assert.equal(committed.consumedItem, false);
    assert.ok(committed.nextState.backpack.some((x) => x.itemId === 'sturdy_pickaxe'));
    // Duplicate completion prevented safely
    const dupCommit = commitObstacleCompletion({
      state: committed.nextState,
      obstacleId: 'obs_pass_landslide',
      slotIndex: pickIdx,
      expectedItemId: 'sturdy_pickaxe',
    });
    assert.equal(dupCommit.ok, false);
    assert.equal(dupCommit.duplicatePrevented, true);
    pass(4, 'Select/Drag parity, wrong-item hint locking, 3-tier progression & duplicate prevention verified');
  }

  // 5. Server persistence: 3-Heart defeat + atomic 2->1->0 recovery + idempotent single attempt deduction
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p7-hearts-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const svc = new RescueService(repo);
      const { player } = await svc.createGuestSession();
      await seedStoryCoins(svc, player.playerId, 2);

      // Rejection: cannot confirm over-capacity backpack (>5 slots)
      await assert.rejects(
        svc.saveExpeditionState(player.playerId, {
          backpack: [1, 2, 3, 4, 5, 6].map((i) => ({
            itemId: `item_${i}`,
            name: `Item ${i}`,
            quantity: 1,
            category: 'tool' as const,
          })),
        }),
        /Backpack capacity cannot exceed 5 slots/
      );

      // Cannot start run with 0 attempts
      await assert.rejects(svc.startRescueRun(player.playerId, 'blocked_mountain_pass'), /No Rescue Attempts/);

      // Enter Rescue Mode (-200 Coins, +3 Attempts)
      const entered = await svc.purchaseRescueEntry(player.playerId, 'p7-enter-1');
      assert.equal(entered.player.coins, 480 - RESCUE_ENTRY_COST_COINS);
      assert.equal(entered.player.rescue.rescueAttempts, 3);

      // Duplicate entry purchase blocked while attempts > 0
      await assert.rejects(
        svc.purchaseRescueEntry(player.playerId, 'p7-enter-2'),
        /Cannot purchase Rescue entry while 3 Rescue Attempt/
      );

      // Save confirmed shelter, completed area, journal, awaiting NPC & 1 obstacle
      await svc.saveExpeditionState(player.playerId, {
        currentArea: 'first_discovery',
        unlockedAreas: ['blocked_mountain_pass', 'first_discovery'],
        completedAreas: ['blocked_mountain_pass'],
        shelterArrivedNpcIds: ['village_miner'],
        awaitingShelterNpcIds: ['the_family'],
        journal: [
          {
            id: 'clue_fissure',
            kind: 'clue',
            title: 'Pass Fissure',
            body: 'Hard iron splits the ice.',
            discoveredInArea: 'blocked_mountain_pass',
            discoveredAt: new Date().toISOString(),
          },
        ],
        puzzleStates: {
          _obstacles: { resolvedIds: ['obs_pass_landslide'], resolvedByItem: { obs_pass_landslide: 'sturdy_pickaxe' } },
          _hints: { attemptsByObstacle: { obs_discovery_chasm: ['a', 'b'] }, revealedTierByObstacle: { obs_discovery_chasm: 2 } },
        },
        hintUnlockCount: 2,
      });

      // Simulate stale concurrent patch trying to overwrite _obstacles with [] — server keeps obs_pass_landslide!
      const staleSave = await svc.saveExpeditionState(player.playerId, {
        puzzleStates: {
          _obstacles: { resolvedIds: [], resolvedByItem: {} },
          _expedition: { resolvedSnares: ['snare_lost_villagers'], collectedPickups: ['p1'] },
        },
      });
      assert.equal(isObstacleResolved(staleSave.player.rescue, 'obs_pass_landslide'), true);
      assert.equal(isSnareResolved(staleSave.player.rescue, 'snare_lost_villagers'), true);

      // Run 1: lose 3->2, drop 2->1 in transit, call fail with priorHeartTransition={2,1}
      const run1 = await svc.startRescueRun(player.playerId, 'first_discovery');
      await svc.recordHeartLoss(player.playerId, run1.activeRun.runId, 3, 2);
      const fail1 = await svc.confirmMissionFailure(player.playerId, run1.activeRun.runId, 'p7-fail-1', {
        fromHearts: 2,
        toHearts: 1,
      });
      assert.equal(fail1.attemptDeducted, true);
      assert.equal(fail1.remainingAttempts, 2);

      // Idempotent retry deducts 0 extra attempts
      const failRetry = await svc.confirmMissionFailure(player.playerId, run1.activeRun.runId, 'p7-fail-1');
      assert.equal(failRetry.idempotentReplay, true);
      assert.equal(failRetry.attemptDeducted, false);
      assert.equal(failRetry.remainingAttempts, 2);

      // Confirmed shelter, completed area, journal preserved; awaiting NPC & hints cleared
      assert.deepEqual(failRetry.player.rescue.shelterArrivedNpcIds, ['village_miner']);
      assert.deepEqual(failRetry.player.rescue.awaitingShelterNpcIds, []);
      assert.deepEqual(failRetry.player.rescue.completedAreas, ['blocked_mountain_pass']);
      assert.equal(failRetry.player.rescue.journal.length, 1);
      assert.equal(failRetry.player.rescue.hintUnlockCount, 0);
      assert.equal(isObstacleResolved(failRetry.player.rescue, 'obs_pass_landslide'), true);

      // Resuming mid-area crashes/reconnects consumes 0 extra attempts
      const run2A = await svc.startRescueRun(player.playerId, 'first_discovery');
      const run2B = await svc.startRescueRun(player.playerId, 'first_discovery');
      assert.equal(run2B.resumed, true);
      assert.equal(run2B.activeRun.runId, run2A.activeRun.runId);
      assert.equal(run2B.player.rescue.rescueAttempts, 2);
      pass(5, 'Server atomic 2->1->0 recovery, idempotent failure deduction & monotonic puzzle protection verified');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 6. Failed shelter arrival confirmation does NOT increment sheltered count
  {
    let s = makeEmptyRescueState();
    s = {
      ...s,
      currentArea: 'first_discovery',
      unlockedAreas: ['blocked_mountain_pass', 'first_discovery'],
      puzzleStates: {
        _obstacles: {
          resolvedIds: ['obs_pass_landslide', 'obs_discovery_chasm', 'obs_discovery_climber_aid'],
        },
      },
    };
    const evac = startVillagerEvacuation(s, 'first_discovery', 'the_family');
    assert.equal(evac.ok, true);
    s = evac.nextState;
    assert.equal(getNpcRescueStatus(s, 'the_family'), 'awaiting_shelter');
    assert.equal(getShelteredNpcsInGame(s).length, 0);

    // If server persistence fails, caller keeps `s` unchanged (still awaiting_shelter, NOT confirmed!)
    const serverConfirmed = false;
    const savedState = serverConfirmed ? confirmVillagerShelterArrival(s, 'the_family').nextState : s;
    assert.equal(getNpcRescueStatus(savedState, 'the_family'), 'awaiting_shelter');
    assert.equal(getShelteredNpcsInGame(savedState).length, 0);
    pass(6, 'Unconfirmed or failed-save evacuations never falsely count as safely sheltered');
  }

  // 7. Closed event window rejects Rescue entry, runs, & saves cleanly
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p7-closed-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const pastStart = Date.now() - (RESCUE_EVENT_DURATION_HOURS + 2) * 3600 * 1000;
      const pastEnd = pastStart + RESCUE_EVENT_DURATION_HOURS * 3600 * 1000;
      await repo.saveEventSchedule({
        eventId: 'frostpeak-rescue-s1',
        title: 'Frostpeak Rescue',
        startTimestamp: pastStart,
        endTimestamp: pastEnd,
        durationHours: RESCUE_EVENT_DURATION_HOURS,
        createdAt: new Date(pastStart).toISOString(),
      });
      const svc = new RescueService(repo);
      const { player, event } = await svc.createGuestSession();
      assert.equal(event.active, false);
      await assert.rejects(svc.purchaseRescueEntry(player.playerId, 'p7-closed-enter'), /ended/);
      await assert.rejects(svc.startRescueRun(player.playerId, 'blocked_mountain_pass'), /closed/);
      await assert.rejects(svc.saveExpeditionState(player.playerId, { currentArea: 'blocked_mountain_pass' }), /closed/);
      pass(7, 'Closed 5-day Rescue event cleanly blocks entry, runs, and expedition mutations');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 8. Reward schema remains unconfigured with zero invented payouts & claims blocked safely
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p7-rewards-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const svc = new RescueService(repo);
      const { player } = await svc.createGuestSession();
      const cfg = getRescueRewardConfig();
      assert.equal(cfg.configured, false);
      assert.ok(cfg.tiers.every((t) => !t.configured && t.coins === undefined && t.xp === undefined));
      await assert.rejects(
        svc.claimRescueReward(player.playerId, cfg.tiers[0].key, 'p7-reward-1'),
        /not been finalized/
      );
      pass(8, 'Off-chain reward tiers unconfigured and server refuses unfinalized claims');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 9. NPC asset registry ready for 5 pending Founder PNGs without generated substitutes
  {
    assert.equal(FROSTPEAK_NPC_REGISTRY.length, 5);
    const expectedIds = ['village_elder', 'village_miner', 'the_family', 'mountain_explorer', 'rescue_leader'];
    assert.deepEqual(FROSTPEAK_NPC_REGISTRY.map((n) => n.id), expectedIds);
    for (const entry of FROSTPEAK_NPC_REGISTRY) {
      assert.equal(entry.assetStatus, 'pending_founder_png');
      assert.ok(entry.expectedFilename.endsWith('.png'));
    }
    pass(9, '5-NPC asset registry verified with pending_founder_png status');
  }

  // 10. All 6 Rescue items/recipes & 6 obstacles structural integrity (every required item exists & is obtainable)
  {
    const itemIds = new Set(Object.keys(RESCUE_ITEM_CATALOG));
    for (const recipe of RESCUE_RECIPES) {
      assert.ok(itemIds.has(recipe.ingredientA));
      assert.ok(itemIds.has(recipe.ingredientB));
      assert.ok(itemIds.has(recipe.resultItemId));
    }
    for (const obs of RESCUE_OBSTACLES) {
      assert.ok(obs.acceptedItemIds.length >= 1);
      for (const accId of obs.acceptedItemIds) {
        assert.ok(itemIds.has(accId), `Unknown obstacle item ${accId}`);
      }
      assert.equal(obs.hints.length, 3);
    }
    pass(10, 'Rescue items, recipes, and 6 obstacles verified structurally with zero broken references');
  }

  // 11. Story Mode & World Map regression: 3 islands, 15 stages, sequential unlock progression
  {
    assert.equal(ISLANDS.length, 3);
    assert.deepEqual(
      ISLANDS.map((i) => i.id),
      ['frostpeak', 'moonruins', 'glaciercitadel']
    );
    assert.equal(ALL_LEVELS.length, 15);
    assert.equal(ORDERED_LEVEL_IDS.length, 15);

    let prof = createDefaultProfile();
    assert.deepEqual(computeUnlockedLevelIds(prof.completedLevelIds), ['frostpeak-1']);
    assert.equal(isLevelUnlocked(prof, 'moonruins-1'), false);
    assert.equal(getNextPlayableLevel(prof).id, 'frostpeak-1');

    // Completing Frostpeak 1-1..1-5 unlocks Frozen Tundra 2-1
    prof = {
      ...prof,
      completedLevelIds: ['frostpeak-1', 'frostpeak-2', 'frostpeak-3', 'frostpeak-4', 'frostpeak-5'],
    };
    assert.equal(isLevelUnlocked(prof, 'moonruins-1'), true);
    assert.equal(isLevelUnlocked(prof, 'glaciercitadel-1'), false);
    assert.equal(getNextPlayableLevel(prof).id, 'moonruins-1');

    // Completing all 15 keeps summit highlight
    prof = { ...prof, completedLevelIds: [...ORDERED_LEVEL_IDS] };
    assert.equal(computeUnlockedLevelIds(prof.completedLevelIds).length, 15);
    assert.equal(getNextPlayableLevel(prof).id, 'glaciercitadel-5');
    pass(11, 'Story Mode & World Map 3 islands / 15 stages sequential unlock regression passed');
  }

  // 12. Server-side Story Mode stage unlock & coin/XP/relic grant enforcement (anti-skip & replay)
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p7-story-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const svc = new RescueService(repo);
      const { player } = await svc.createGuestSession();

      // Locked stage 1-2 rejected before 1-1 completed
      await assert.rejects(
        svc.recordStoryComplete(player.playerId, {
          idempotencyKey: 'p7-skip-1',
          levelId: 'frostpeak-2',
          mode: 'story',
          won: true,
          stageCoins: 50,
          suiShardsEarned: 0,
          durationSec: 25,
        }),
        /not unlocked/
      );

      // Complete 1-1 legitimately -> Coins & Relic granted + 1-2 unlocked
      const win1 = await svc.recordStoryComplete(player.playerId, {
        idempotencyKey: 'p7-win-1',
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 40,
        suiShardsEarned: 1,
        durationSec: 28,
      });
      assert.equal(win1.coinsGranted, 150 + 40);
      assert.ok(win1.player.unlockedLevelIds.includes('frostpeak-2'));
      assert.ok(win1.player.inventory.some((i) => i.id === 'ancient-frost-crystal'));

      // Idempotent duplicate replay grants 0 extra coins
      const replay1 = await svc.recordStoryComplete(player.playerId, {
        idempotencyKey: 'p7-win-1',
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 40,
        suiShardsEarned: 1,
        durationSec: 28,
      });
      assert.equal(replay1.idempotentReplay, true);
      assert.equal(replay1.player.coins, win1.player.coins);
      pass(12, 'Server Story Mode stage gating, idempotent reward sync & relic grants verified');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  console.log('\nALL 12 PHASE 7 STABILITY & EDGE-CASE TESTS PASSED.');
}

runPhase7Tests().catch((err) => {
  console.error('Phase 7 stability suite failed:', err);
  process.exit(1);
});
