import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { RescueService } from '../server/rescue/rescueService';
import { getRescueRewardConfig } from '../server/rescue/rewardConfig';
import { ALL_LEVELS, ISLANDS } from '../src/data/levels';
import { INSPECTABLE_WORLD_OBJECTS } from '../src/data/rescueItems';
import { FROSTPEAK_NPC_REGISTRY } from '../src/data/rescueNpcRegistry';
import { getRescueObstacleById, RESCUE_OBSTACLES } from '../src/data/rescueObstacles';
import {
  collectItemIntoBackpack,
  combineBackpackSlots,
  dropBackpackSlotAtLocation,
  findUnaccountedEssentialObjectIds,
  inspectWorldObjectInState,
  restoreMissingEssentialObjects,
} from '../src/services/rescue/rescueBackpackEngine';
import {
  buildContextualHintText,
  commitObstacleCompletion,
  evaluateObstacleAttempt,
  getObstacleHintStatus,
  HINT_UNLOCK_ATTEMPTS_REQUIRED,
  isItemCompatibleWithObstacle,
  isObstacleResolved,
  readHintProgress,
  requestNextObstacleHintTier,
} from '../src/services/rescue/rescueObstacleEngine';
import {
  RESCUE_MAX_BACKPACK_SLOTS,
  RescueExpeditionState,
} from '../src/types/rescue';

function makeEmptyRescueState(): RescueExpeditionState {
  return {
    activeEventId: 'frostpeak-rescue-s1',
    rescueAttempts: 3,
    entryPurchaseCount: 1,
    currentArea: 'blocked_mountain_pass',
    unlockedAreas: ['blocked_mountain_pass', 'first_discovery', 'echoing_caves'],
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

function addItem(
  state: RescueExpeditionState,
  itemId: string,
  sourceWorldObjectId?: string
): RescueExpeditionState {
  const res = collectItemIntoBackpack({
    state,
    itemId,
    dropLocation: { area: state.currentArea, x: 240, y: 240 },
    sourceWorldObjectId,
  });
  assert.equal(res.status, 'added', `Expected ${itemId} to be added cleanly`);
  return res.nextState;
}

async function runPhase5Tests() {
  const results: string[] = [];

  const recordPass = (num: number, title: string) => {
    const line = `[PASS ${num}/16] ${title}`;
    results.push(line);
    console.log(line);
  };

  // 1. Correct item used on the correct obstacle
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'sturdy_pickaxe', 'obj_pass_pickaxe');
    assert.equal(isItemCompatibleWithObstacle(state, 'obs_pass_landslide', 'sturdy_pickaxe'), true);

    const evalRes = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_landslide',
      slotIndex: 0,
      method: 'select_interact',
    });
    assert.equal(evalRes.kind, 'ready_to_animate');
    assert.equal(evalRes.animationType, 'use_tool');

    const commitRes = commitObstacleCompletion({
      state,
      obstacleId: 'obs_pass_landslide',
      slotIndex: 0,
      expectedItemId: 'sturdy_pickaxe',
    });
    assert.equal(commitRes.ok, true);
    assert.equal(isObstacleResolved(commitRes.nextState, 'obs_pass_landslide'), true);
    recordPass(1, 'Correct item used on the correct obstacle');
  }

  // 2. Wrong item rejected without consumption
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'rope_coil', 'obj_pass_rope');
    assert.equal(isItemCompatibleWithObstacle(state, 'obs_pass_landslide', 'rope_coil'), false);

    const evalRes = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_landslide',
      slotIndex: 0,
      method: 'select_interact',
    });
    assert.equal(evalRes.kind, 'wrong_item');
    assert.equal(evalRes.nextState.backpack.length, 1);
    assert.equal(evalRes.nextState.backpack[0].itemId, 'rope_coil');
    assert.equal(evalRes.nextState.backpack[0].quantity, 1);
    assert.equal(evalRes.nextState.rescueAttempts, state.rescueAttempts);
    assert.equal(isObstacleResolved(evalRes.nextState, 'obs_pass_landslide'), false);
    recordPass(2, 'Wrong item rejected without consumption');
  }

  // 3. Select & Interact and Drag & Drop producing identical validation results
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'sturdy_pickaxe');
    state = addItem(state, 'rope_coil');

    // Valid pair across both methods
    const selectValid = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_jammed_crate',
      slotIndex: 0,
      method: 'select_interact',
    });
    const dragValid = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_jammed_crate',
      slotIndex: 0,
      method: 'drag_drop',
    });
    assert.equal(selectValid.kind, 'ready_to_animate');
    assert.equal(dragValid.kind, 'ready_to_animate');
    if (selectValid.kind === 'ready_to_animate' && dragValid.kind === 'ready_to_animate') {
      assert.equal(selectValid.obstacle.id, dragValid.obstacle.id);
      assert.equal(selectValid.consumesItem, dragValid.consumesItem);
      assert.equal(selectValid.animationType, dragValid.animationType);
    }

    // Invalid pair across both methods
    const selectWrong = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_jammed_crate',
      slotIndex: 1,
      method: 'select_interact',
    });
    const dragWrong = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_pass_jammed_crate',
      slotIndex: 1,
      method: 'drag_drop',
    });
    assert.equal(selectWrong.kind, 'wrong_item');
    assert.equal(dragWrong.kind, 'wrong_item');
    if (selectWrong.kind === 'wrong_item' && dragWrong.kind === 'wrong_item') {
      assert.equal(selectWrong.attemptedItemId, dragWrong.attemptedItemId);
      assert.equal(selectWrong.meaningfulAttempts, dragWrong.meaningfulAttempts);
    }
    recordPass(3, 'Select & Interact and Drag & Drop produce identical validation results');
  }

  // 4. Reusable tool remaining in Backpack after successful use
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'sturdy_pickaxe', 'obj_pass_pickaxe');
    state = addItem(state, 'lit_lantern');
    state = addItem(state, 'crank');

    const r1 = commitObstacleCompletion({
      state,
      obstacleId: 'obs_pass_landslide',
      slotIndex: 0,
      expectedItemId: 'sturdy_pickaxe',
    });
    assert.equal(r1.ok, true);
    assert.equal(r1.consumedItem, false);
    assert.equal(r1.nextState.backpack[0]?.itemId, 'sturdy_pickaxe');

    const r2 = commitObstacleCompletion({
      state: r1.nextState,
      obstacleId: 'obs_caves_dark_tunnel',
      slotIndex: 1,
      expectedItemId: 'lit_lantern',
    });
    assert.equal(r2.ok, true);
    assert.equal(r2.consumedItem, false);
    assert.equal(r2.nextState.backpack[1]?.itemId, 'lit_lantern');

    const r3 = commitObstacleCompletion({
      state: r2.nextState,
      obstacleId: 'obs_caves_hoist_gate',
      slotIndex: 2,
      expectedItemId: 'crank',
    });
    assert.equal(r3.ok, true);
    assert.equal(r3.consumedItem, false);
    assert.equal(r3.nextState.backpack.length, 3);
    recordPass(4, 'Reusable tools remain in Backpack after successful use');
  }

  // 5. Consumable item consumed only after successful completion
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'bridge_kit');

    const evalRes = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: 0,
      method: 'drag_drop',
    });
    assert.equal(evalRes.kind, 'ready_to_animate');
    assert.equal(evalRes.consumesItem, true);
    // Still present prior to animation completion
    assert.equal(state.backpack.length, 1);

    const commitRes = commitObstacleCompletion({
      state,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: 0,
      expectedItemId: 'bridge_kit',
    });
    assert.equal(commitRes.ok, true);
    assert.equal(commitRes.consumedItem, true);
    assert.equal(commitRes.nextState.backpack.length, 0);
    assert.equal(isObstacleResolved(commitRes.nextState, 'obs_discovery_chasm'), true);
    recordPass(5, 'Consumable item consumed only after successful completion');
  }

  // 6. Repeated interaction on already resolved obstacle causes no duplicate completion or extra consumption
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'frost_herbs');
    state = addItem(state, 'field_stretcher');

    const first = commitObstacleCompletion({
      state,
      obstacleId: 'obs_discovery_climber_aid',
      slotIndex: 0,
      expectedItemId: 'frost_herbs',
    });
    assert.equal(first.ok, true);
    assert.equal(first.consumedItem, true);
    assert.equal(first.nextState.backpack.length, 1);
    assert.equal(first.nextState.backpack[0].itemId, 'field_stretcher');

    const evalAgain = evaluateObstacleAttempt({
      state: first.nextState,
      obstacleId: 'obs_discovery_climber_aid',
      slotIndex: 0,
      method: 'select_interact',
    });
    assert.equal(evalAgain.kind, 'already_resolved');

    const commitAgain = commitObstacleCompletion({
      state: first.nextState,
      obstacleId: 'obs_discovery_climber_aid',
      slotIndex: 0,
      expectedItemId: 'field_stretcher',
    });
    assert.equal(commitAgain.ok, false);
    assert.equal(commitAgain.duplicatePrevented, true);
    assert.equal(commitAgain.consumedItem, false);
    assert.equal(commitAgain.nextState.backpack.length, 1);
    recordPass(6, 'Repeated interaction on already resolved obstacle causes no duplicate completion or consumption');
  }

  // 7. Interrupted interaction does not lose items or mark obstacle complete
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'bridge_kit');

    const evalRes = evaluateObstacleAttempt({
      state,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: 0,
      method: 'select_interact',
    });
    assert.equal(evalRes.kind, 'ready_to_animate');

    // User cancels animation before completion -> commitObstacleCompletion is NOT called
    assert.equal(isObstacleResolved(state, 'obs_discovery_chasm'), false);
    assert.equal(state.backpack.length, 1);
    assert.equal(state.backpack[0].itemId, 'bridge_kit');
    recordPass(7, 'Interrupted interaction does not lose items or mark obstacle complete');
  }

  // 8 & 13 & 14 require real FileRescueStorageRepository + RescueService persistence
  const tmpDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-phase5-test-'));
  try {
    const repo1 = new FileRescueStorageRepository(tmpDir);
    const svc1 = new RescueService(repo1);
    const { player: createdGuest } = await svc1.createGuestSession();
    await svc1.recordStoryComplete(createdGuest.playerId, {
      idempotencyKey: 'phase5_seed_story_1',
      levelId: 'frostpeak-1',
      mode: 'story',
      won: true,
      stageCoins: 200,
      suiShardsEarned: 1,
      durationSec: 45,
    });
    const entered = await svc1.purchaseRescueEntry(createdGuest.playerId, 'enter_phase5_1');
    assert.equal(entered.player.rescue.rescueAttempts, 3);

    // 8. Completed obstacle state surviving refresh & reconnect
    let expState = entered.player.rescue;
    expState = addItem(expState, 'sturdy_pickaxe', 'obj_pass_pickaxe');
    const solved = commitObstacleCompletion({
      state: expState,
      obstacleId: 'obs_pass_landslide',
      slotIndex: 0,
      expectedItemId: 'sturdy_pickaxe',
    });
    assert.equal(solved.ok, true);

    await svc1.saveExpeditionState(createdGuest.playerId, {
      currentArea: solved.nextState.currentArea,
      backpack: solved.nextState.backpack,
      droppedItems: solved.nextState.droppedItems,
      journal: solved.nextState.journal,
      hintUnlockCount: solved.nextState.hintUnlockCount,
      puzzleStates: solved.nextState.puzzleStates,
    });

    // Simulate reconnect / server restart with fresh repository & service instance
    const repo2 = new FileRescueStorageRepository(tmpDir);
    const svc2 = new RescueService(repo2);
    const reloaded = await svc2.getPlayerSession(createdGuest.playerId);
    assert.ok(reloaded, 'Reloaded session should exist');
    assert.equal(isObstacleResolved(reloaded.player.rescue, 'obs_pass_landslide'), true);
    assert.equal(reloaded.player.rescue.backpack[0]?.itemId, 'sturdy_pickaxe');
    recordPass(8, 'Completed obstacle state survives refresh & reconnect');

    // 9. Hint unlocking strictly after 2 meaningful unsuccessful attempts
    let hintState = reloaded.player.rescue;
    hintState = addItem(hintState, 'rope_coil', 'obj_pass_rope'); // slot 1
    hintState = addItem(hintState, 'timber_plank', 'obj_pass_plank'); // slot 2

    const statusBefore = getObstacleHintStatus(hintState, 'obs_discovery_chasm');
    assert.ok(statusBefore);
    assert.equal(statusBefore.unlocked, false);
    assert.equal(statusBefore.meaningfulAttempts, 0);
    assert.equal(HINT_UNLOCK_ATTEMPTS_REQUIRED, 2);

    const earlyReq = requestNextObstacleHintTier(hintState, 'obs_discovery_chasm');
    assert.equal(earlyReq.ok, false);

    // Wrong attempt #1: rope_coil
    const wrong1 = evaluateObstacleAttempt({
      state: hintState,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: 1,
      method: 'select_interact',
    });
    assert.equal(wrong1.kind, 'wrong_item');
    if (wrong1.kind === 'wrong_item') {
      assert.equal(wrong1.meaningfulAttempts, 1);
      assert.equal(wrong1.hintsUnlocked, false);
      hintState = wrong1.nextState;
    }

    // 10. Repeated identical wrong actions do NOT unlock hints early
    for (let i = 0; i < 3; i++) {
      const repeatWrong = evaluateObstacleAttempt({
        state: hintState,
        obstacleId: 'obs_discovery_chasm',
        slotIndex: 1, // same rope_coil repeated
        method: 'drag_drop',
      });
      assert.equal(repeatWrong.kind, 'wrong_item');
      if (repeatWrong.kind === 'wrong_item') {
        assert.equal(repeatWrong.newAttemptRecorded, false);
        assert.equal(repeatWrong.meaningfulAttempts, 1);
        assert.equal(repeatWrong.hintsUnlocked, false);
        hintState = repeatWrong.nextState;
      }
    }
    recordPass(10, 'Repeated identical wrong actions do not unlock hints early');

    // Wrong attempt #2: different item timber_plank
    const wrong2 = evaluateObstacleAttempt({
      state: hintState,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: 2,
      method: 'drag_drop',
    });
    assert.equal(wrong2.kind, 'wrong_item');
    if (wrong2.kind === 'wrong_item') {
      assert.equal(wrong2.newAttemptRecorded, true);
      assert.equal(wrong2.meaningfulAttempts, 2);
      assert.equal(wrong2.hintsUnlocked, true);
      hintState = wrong2.nextState;
    }
    const statusAfterTwo = getObstacleHintStatus(hintState, 'obs_discovery_chasm');
    assert.ok(statusAfterTwo);
    assert.equal(statusAfterTwo.unlocked, true);
    assert.equal(statusAfterTwo.revealedTier, 0);
    recordPass(9, 'Hint unlocks strictly after 2 meaningful unsuccessful attempts');

    // 11. Three hint tiers (Observation -> Direction -> Strong Clue) appear progressively at 0 cost
    const coinsBeforeHints = reloaded.player.coins;
    const attemptsBeforeHints = hintState.rescueAttempts;
    const backpackBeforeHints = hintState.backpack.length;

    const t1 = requestNextObstacleHintTier(hintState, 'obs_discovery_chasm');
    assert.equal(t1.ok, true);
    assert.equal(t1.revealedHint?.tier, 1);
    assert.equal(t1.revealedHint?.label, 'Observation');
    hintState = t1.nextState;
    assert.equal(getObstacleHintStatus(hintState, 'obs_discovery_chasm')?.revealedTier, 1);

    const t2 = requestNextObstacleHintTier(hintState, 'obs_discovery_chasm');
    assert.equal(t2.ok, true);
    assert.equal(t2.revealedHint?.tier, 2);
    assert.equal(t2.revealedHint?.label, 'Direction');
    hintState = t2.nextState;
    assert.equal(getObstacleHintStatus(hintState, 'obs_discovery_chasm')?.revealedTier, 2);

    const t3 = requestNextObstacleHintTier(hintState, 'obs_discovery_chasm');
    assert.equal(t3.ok, true);
    assert.equal(t3.revealedHint?.tier, 3);
    assert.equal(t3.revealedHint?.label, 'Strong Clue');
    hintState = t3.nextState;
    assert.equal(getObstacleHintStatus(hintState, 'obs_discovery_chasm')?.revealedTier, 3);

    const t4 = requestNextObstacleHintTier(hintState, 'obs_discovery_chasm');
    assert.equal(t4.ok, false);
    assert.equal(hintState.rescueAttempts, attemptsBeforeHints);
    assert.equal(hintState.backpack.length, backpackBeforeHints);
    assert.equal(reloaded.player.coins, coinsBeforeHints);
    recordPass(11, 'Three hint tiers (Observation -> Direction -> Strong Clue) appear progressively at 0 cost');

    // 12. Hints respect discovered objects and current puzzle state
    {
      const hoistObs = getRescueObstacleById('obs_caves_hoist_gate')!;
      const freshState = makeEmptyRescueState();
      const preText = buildContextualHintText(hoistObs, hoistObs.hints[1], freshState);
      assert.equal(preText, hoistObs.hints[1].undiscoveredText);

      const armObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_discovery_crank_arm')!;
      const inspected = inspectWorldObjectInState(freshState, armObj).nextState;
      const postInspectText = buildContextualHintText(hoistObs, hoistObs.hints[1], inspected);
      assert.equal(postInspectText, hoistObs.hints[1].discoveredText);

      // When both crank ingredients are held -> suggests Combine specifically
      let bothState = addItem(freshState, 'crank_handle', 'obj_discovery_crank_arm');
      bothState = addItem(bothState, 'gear_mechanism', 'obj_caves_gear');
      const combineHint = buildContextualHintText(hoistObs, hoistObs.hints[1], bothState);
      assert.match(combineHint, /Combine/i);

      // When crafted crank is already held -> tells player it's ready in supplies
      const combined = combineBackpackSlots(bothState, 0, 1, 'echoing_caves');
      assert.equal(combined.ok, true);
      const readyHint = buildContextualHintText(hoistObs, hoistObs.hints[1], combined.nextState);
      assert.match(readyHint, /already have/i);
      recordPass(12, 'Hints respect discovered objects and current puzzle state');
    }

    // 13. Hint progress survives reconnect
    await svc2.saveExpeditionState(createdGuest.playerId, {
      hintUnlockCount: hintState.hintUnlockCount,
      puzzleStates: hintState.puzzleStates,
      backpack: hintState.backpack,
      journal: [
        {
          id: 'clue_preserve_test',
          kind: 'clue',
          title: 'Elder Warning',
          body: 'Confirmed clue preserved across failures.',
          discoveredInArea: 'blocked_mountain_pass',
          discoveredAt: new Date().toISOString(),
        },
      ],
      completedAreas: ['blocked_mountain_pass'],
      unlockedAreas: ['blocked_mountain_pass', 'first_discovery'],
      shelterArrivedNpcIds: ['the_family'],
    });

    const repo3 = new FileRescueStorageRepository(tmpDir);
    const svc3 = new RescueService(repo3);
    const reloadedHints = await svc3.getPlayerSession(createdGuest.playerId);
    assert.ok(reloadedHints);
    const persistedHintStatus = getObstacleHintStatus(
      reloadedHints.player.rescue,
      'obs_discovery_chasm'
    );
    assert.ok(persistedHintStatus);
    assert.equal(persistedHintStatus.unlocked, true);
    assert.equal(persistedHintStatus.revealedTier, 3);
    assert.equal(persistedHintStatus.meaningfulAttempts, 2);
    recordPass(13, 'Hint progress survives reconnect');

    // 14. Hint progress resets after genuine mission failure (all 3 hearts lost) and restart
    const runStarted = await svc3.startRescueRun(createdGuest.playerId, 'first_discovery');
    const runId = runStarted.activeRun.runId;
    await svc3.recordHeartLoss(createdGuest.playerId, runId, 3, 2);
    await svc3.recordHeartLoss(createdGuest.playerId, runId, 2, 1);
    const failureRes = await svc3.confirmMissionFailure(
      createdGuest.playerId,
      runId,
      'fail_phase5_reset_1'
    );
    assert.equal(failureRes.ok, true);
    assert.equal(failureRes.attemptDeducted, true);
    assert.equal(failureRes.remainingAttempts, 2);

    const postFailState = failureRes.player.rescue;
    const hintMetaAfterFail = readHintProgress(postFailState);
    assert.deepEqual(hintMetaAfterFail.attemptsByObstacle, {});
    assert.deepEqual(hintMetaAfterFail.revealedTierByObstacle, {});
    assert.equal(postFailState.hintUnlockCount, 0);

    const postFailStatus = getObstacleHintStatus(postFailState, 'obs_discovery_chasm');
    assert.ok(postFailStatus);
    assert.equal(postFailStatus.unlocked, false);
    assert.equal(postFailStatus.meaningfulAttempts, 0);
    assert.equal(postFailStatus.revealedTier, 0);

    // Also verify monotonic preserved items after mission failure (completedAreas, journal, shelterArrivedNpcIds)
    assert.ok(postFailState.completedAreas.includes('blocked_mountain_pass'));
    assert.ok(postFailState.journal.some((j) => j.id === 'clue_preserve_test'));
    assert.ok(postFailState.shelterArrivedNpcIds.includes('the_family'));
    recordPass(14, 'Hint progress resets after genuine 3-heart mission failure and restart');
  } finally {
    await fs.rm(tmpDir, { recursive: true, force: true });
  }

  // 15. Existing Phase 4 Backpack, Journal, drop/recovery, Combine & anti-softlock essential checks
  {
    let state = makeEmptyRescueState();
    state = addItem(state, 'sturdy_pickaxe', 'obj_pass_pickaxe');
    state = addItem(state, 'rope_coil', 'obj_pass_rope');
    state = addItem(state, 'timber_plank', 'obj_pass_plank');
    state = addItem(state, 'empty_lantern', 'obj_pass_lantern_shell');
    state = addItem(state, 'lantern_oil', 'obj_pass_lantern_oil');
    assert.equal(state.backpack.length, RESCUE_MAX_BACKPACK_SLOTS);

    // Backpack full -> requires replacement choice
    const fullCheck = collectItemIntoBackpack({
      state,
      itemId: 'frost_herbs',
      dropLocation: { area: 'blocked_mountain_pass', x: 300, y: 240 },
      sourceWorldObjectId: 'obj_pass_herbs',
    });
    assert.equal(fullCheck.status, 'backpack_full');

    // Combine Rope + Plank -> Lashed Bridge Span (records recipe in Journal)
    const crafted = combineBackpackSlots(state, 1, 2, 'blocked_mountain_pass');
    assert.equal(crafted.ok, true);
    assert.equal(crafted.craftedItemId, 'bridge_kit');
    assert.equal(crafted.recipeRecorded, true);
    assert.equal(crafted.nextState.journal.some((j) => j.id === 'recipe_bridge_kit'), true);
    state = crafted.nextState;

    // Drop & recover at coordinates
    const dropped = dropBackpackSlotAtLocation(state, 0, {
      area: 'first_discovery',
      x: 412,
      y: 199,
    });
    assert.equal(dropped.ok, true);
    assert.equal(dropped.droppedItem?.x, 412);
    assert.equal(dropped.droppedItem?.y, 199);
    state = dropped.nextState;

    // Anti-softlock check stays clear while bridge_kit is in backpack and pickaxe is on ground
    assert.deepEqual(findUnaccountedEssentialObjectIds(state), []);

    // Spending bridge_kit on obs_discovery_chasm must NOT trigger false-positive missing essential
    const bridgeIdx = state.backpack.findIndex((s) => s.itemId === 'bridge_kit');
    const usedBridge = commitObstacleCompletion({
      state,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: bridgeIdx,
      expectedItemId: 'bridge_kit',
    });
    assert.equal(usedBridge.ok, true);
    assert.deepEqual(findUnaccountedEssentialObjectIds(usedBridge.nextState), []);

    // If an essential world object was somehow missing without being spent/carried/dropped, restore detects it
    const brokenState: RescueExpeditionState = {
      ...usedBridge.nextState,
      droppedItems: [], // simulate pickaxe vanishing unexpectedly
    };
    const missing = findUnaccountedEssentialObjectIds(brokenState);
    assert.ok(missing.includes('obj_pass_pickaxe'));
    const restored = restoreMissingEssentialObjects(brokenState);
    assert.equal(restored.restoredCount >= 1, true);
    recordPass(15, 'Existing Phase 4 Backpack, Journal, drop/recovery, Combine & anti-softlock checks still pass');
  }

  // 16. Existing Story Mode and all 15 World Map stages, NPC registry, and undecided reward schema remain intact
  {
    assert.equal(ISLANDS.length, 3);
    assert.equal(ALL_LEVELS.length, 15);
    assert.equal(RESCUE_OBSTACLES.length, 6);
    assert.equal(FROSTPEAK_NPC_REGISTRY.length, 5);
    assert.equal(
      FROSTPEAK_NPC_REGISTRY.every((n) => n.assetStatus === 'pending_founder_png'),
      true
    );
    const rewardCfg = getRescueRewardConfig();
    assert.equal(rewardCfg.configured, false);
    assert.equal(rewardCfg.offChainOnly, true);
    recordPass(16, 'Existing Story Mode, 15 World Map stages, NPC registry & undecided rewards remain intact');
  }

  console.log(`\nALL ${results.length} PHASE 5 VERIFICATION CHECKS PASSED.`);
}

runPhase5Tests().catch((err) => {
  console.error('PHASE 5 TEST SUITE FAILED:', err);
  process.exitCode = 1;
});
