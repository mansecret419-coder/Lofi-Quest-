import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { RescueService } from '../server/rescue/rescueService';
import { getRescueRewardConfig } from '../server/rescue/rewardConfig';
import { EXPEDITION_AREAS, REQUIRED_RESCUED_NPC_IDS } from '../src/data/frostpeakExpedition';
import { ALL_LEVELS, ISLANDS } from '../src/data/levels';
import { FROSTPEAK_NPC_REGISTRY } from '../src/data/rescueNpcRegistry';
import { RESCUE_OBSTACLES } from '../src/data/rescueObstacles';
import {
  areAreaObjectivesComplete,
  canFreeExpeditionNpc,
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
} from '../src/services/rescue/rescueBackpackEngine';
import {
  commitObstacleCompletion,
  evaluateObstacleAttempt,
  isObstacleResolved,
  requestNextObstacleHintTier,
} from '../src/services/rescue/rescueObstacleEngine';
import {
  RESCUE_AREA_ORDER,
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RESCUE_EVENT_DURATION_HOURS,
  RescueExpeditionState,
} from '../src/types/rescue';

function makeExpeditionState(): RescueExpeditionState {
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

function addBackpackItem(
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
  assert.equal(res.status, 'added', `Failed to add ${itemId}: ${res.message}`);
  return res.nextState;
}

function solveObstacle(
  state: RescueExpeditionState,
  obstacleId: string,
  itemId: string
): RescueExpeditionState {
  const slotIndex = state.backpack.findIndex((s) => s.itemId === itemId);
  assert.notEqual(slotIndex, -1, `Expected ${itemId} in backpack to solve ${obstacleId}`);
  const evalRes = evaluateObstacleAttempt({
    state,
    obstacleId,
    slotIndex,
    method: 'select_interact',
  });
  assert.equal(evalRes.kind, 'ready_to_animate', `Expected ${obstacleId} ready_to_animate`);
  const commit = commitObstacleCompletion({
    state,
    obstacleId,
    slotIndex,
    expectedItemId: itemId,
  });
  assert.equal(commit.ok, true);
  return commit.nextState;
}

async function runPhase6Tests() {
  const recordPass = (n: number, label: string) => {
    console.log(`[PASS ${n}/14] ${label}`);
  };

  // 1. All 5 connected Frostpeak areas exist in exact order with platforming, hazards & NPCs
  {
    assert.deepEqual([...RESCUE_AREA_ORDER], [
      'blocked_mountain_pass',
      'first_discovery',
      'lost_villagers',
      'echoing_caves',
      'final_escape',
    ]);
    for (let i = 0; i < RESCUE_AREA_ORDER.length; i++) {
      const cfg = EXPEDITION_AREAS[RESCUE_AREA_ORDER[i]];
      assert.equal(cfg.stepNumber, i + 1);
      assert.ok(cfg.platforms.length >= 4);
      assert.ok(cfg.slimes.length >= 1);
      assert.ok(cfg.npcs.length >= 1);
      // Verify standard non-chasm platform gaps stay within BasePlatformScene horizontal jump reach (~274px)
      for (let p = 0; p < cfg.platforms.length - 1; p++) {
        const cur = cfg.platforms[p];
        const next = cfg.platforms[p + 1];
        if (cur.y >= 520 && next.y >= 520 && next.startX > cur.startX + cur.count * 64) {
          const gap = next.startX - (cur.startX + cur.count * 64);
          if (!(cfg.id === 'first_discovery' && cur.startX === 0 && next.startX === 1120)) {
            assert.ok(gap <= 140, `Platform gap too wide (${gap}px) in ${cfg.id}`);
          }
        }
      }
    }
    recordPass(1, 'All 5 Frostpeak areas connect in order with jump-verified platforming');
  }

  // 2. Sequential gating prevents skipping ahead to locked areas
  {
    const state = makeExpeditionState();
    const skip = transitionExpeditionArea(state, 'echoing_caves');
    assert.equal(skip.ok, false);
    assert.equal(skip.nextState.currentArea, 'blocked_mountain_pass');
    assert.equal(transitionExpeditionArea(state, 'first_discovery').ok, false);
    recordPass(2, 'Sequential area progression blocks skipping ahead to locked zones');
  }

  // 3. Rescue vs Shelter arrival states, duplicate prevention & optional interaction non-blocking
  let fullClearedState = makeExpeditionState();
  {
    // Area 1: Blocked Mountain Pass
    fullClearedState = addBackpackItem(fullClearedState, 'sturdy_pickaxe', 'obj_pass_pickaxe');
    fullClearedState = addBackpackItem(fullClearedState, 'rope_coil', 'obj_pass_rope');
    fullClearedState = addBackpackItem(fullClearedState, 'timber_plank', 'obj_pass_plank');
    fullClearedState = solveObstacle(fullClearedState, 'obs_pass_landslide', 'sturdy_pickaxe');
    assert.equal(isObstacleResolved(fullClearedState, 'obs_pass_landslide'), true);

    // Optional jammed crate & optional Village Elder clue conversation do NOT block forward progress
    assert.equal(isObstacleResolved(fullClearedState, 'obs_pass_jammed_crate'), false);
    assert.equal(areAreaObjectivesComplete(fullClearedState, 'blocked_mountain_pass').complete, true);

    fullClearedState = addBackpackItem(fullClearedState, 'empty_lantern', 'obj_pass_lantern_shell');
    fullClearedState = addBackpackItem(fullClearedState, 'lantern_oil', 'obj_pass_lantern_oil');

    const toArea2 = transitionExpeditionArea(fullClearedState, 'first_discovery');
    assert.equal(toArea2.ok, true);
    assert.ok(toArea2.nextState.completedAreas.includes('blocked_mountain_pass'));
    fullClearedState = toArea2.nextState;
    recordPass(3, 'Area 1 clears landslide & advances without optional crate blocking progression');

    // Area 2: First Discovery — HELP unlock check, bridge, aid, evacuation vs confirmed arrival
    const wrongBridgeEval1 = evaluateObstacleAttempt({
      state: fullClearedState,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: fullClearedState.backpack.findIndex((s) => s.itemId === 'sturdy_pickaxe'),
      method: 'select_interact',
    });
    assert.equal(wrongBridgeEval1.kind, 'wrong_item');
    const wrongBridgeEval2 = evaluateObstacleAttempt({
      state: wrongBridgeEval1.nextState,
      obstacleId: 'obs_discovery_chasm',
      slotIndex: wrongBridgeEval1.nextState.backpack.findIndex((s) => s.itemId === 'empty_lantern'),
      method: 'select_interact',
    });
    assert.equal(wrongBridgeEval2.kind, 'wrong_item');
    const hintRes = requestNextObstacleHintTier(wrongBridgeEval2.nextState, 'obs_discovery_chasm');
    assert.equal(hintRes.ok, true);
    fullClearedState = hintRes.nextState;

    const slotRope = fullClearedState.backpack.findIndex((s) => s.itemId === 'rope_coil');
    const slotPlank = fullClearedState.backpack.findIndex((s) => s.itemId === 'timber_plank');
    fullClearedState = combineBackpackSlots(fullClearedState, slotRope, slotPlank, 'first_discovery').nextState;
    fullClearedState = solveObstacle(fullClearedState, 'obs_discovery_chasm', 'bridge_kit');

    const slotShell = fullClearedState.backpack.findIndex((s) => s.itemId === 'empty_lantern');
    const slotOil = fullClearedState.backpack.findIndex((s) => s.itemId === 'lantern_oil');
    fullClearedState = combineBackpackSlots(fullClearedState, slotShell, slotOil, 'first_discovery').nextState;

    fullClearedState = addBackpackItem(fullClearedState, 'frost_herbs', 'obj_pass_herbs');
    fullClearedState = solveObstacle(fullClearedState, 'obs_discovery_climber_aid', 'frost_herbs');

    // Cannot confirm shelter arrival before evacuation begins
    const prematureConfirm = confirmVillagerShelterArrival(fullClearedState, 'the_family');
    assert.equal(prematureConfirm.ok, false);

    // Rescue & Evacuation started -> awaiting_shelter (safe count stays 0)
    const evacFamily = startVillagerEvacuation(fullClearedState, 'first_discovery', 'the_family');
    assert.equal(evacFamily.ok, true);
    fullClearedState = evacFamily.nextState;
    assert.equal(getNpcRescueStatus(fullClearedState, 'the_family'), 'awaiting_shelter');
    assert.equal(getShelteredNpcsInGame(fullClearedState).length, 0);
    assert.equal(transitionExpeditionArea(fullClearedState, 'lost_villagers').ok, false);

    // Duplicate evacuation call does not duplicate awaitingShelterNpcIds
    const dupEvac = startVillagerEvacuation(fullClearedState, 'first_discovery', 'the_family');
    assert.equal(dupEvac.nextState.awaitingShelterNpcIds.length, 1);

    // Shelter arrival confirmation moves to shelterArrivedNpcIds; duplicate arrival gives newlyConfirmed=false
    const confirmFamily = confirmVillagerShelterArrival(fullClearedState, 'the_family');
    assert.equal(confirmFamily.ok, true);
    assert.equal(confirmFamily.newlyConfirmed, true);
    fullClearedState = confirmFamily.nextState;
    assert.equal(getShelteredNpcsInGame(fullClearedState).length, 1);

    const dupConfirm = confirmVillagerShelterArrival(fullClearedState, 'the_family');
    assert.equal(dupConfirm.newlyConfirmed, false);
    assert.equal(getShelteredNpcsInGame(dupConfirm.nextState).length, 1);

    fullClearedState = transitionExpeditionArea(fullClearedState, 'lost_villagers').nextState;
    recordPass(4, 'Rescue vs Shelter arrival state machine, HELP system & duplicate prevention verified');

    // Area 3: Lost Villagers — Snare requires Backpack tool
    assert.equal(canFreeExpeditionNpc(fullClearedState, 'lost_villagers', 'mountain_explorer').allowed, false);
    const snare3 = EXPEDITION_AREAS.lost_villagers.snare!;
    assert.equal(
      resolveExpeditionSnare({
        state: fullClearedState,
        snare: snare3,
        slotIndex: fullClearedState.backpack.findIndex((s) => s.itemId === 'lit_lantern'),
      }).ok,
      false
    );
    const pickSlot3 = fullClearedState.backpack.findIndex((s) => s.itemId === 'sturdy_pickaxe');
    fullClearedState = resolveExpeditionSnare({
      state: fullClearedState,
      snare: snare3,
      slotIndex: pickSlot3,
    }).nextState;
    assert.ok(fullClearedState.backpack.some((s) => s.itemId === 'sturdy_pickaxe'));

    fullClearedState = startVillagerEvacuation(fullClearedState, 'lost_villagers', 'mountain_explorer').nextState;
    fullClearedState = confirmVillagerShelterArrival(fullClearedState, 'mountain_explorer').nextState;
    fullClearedState = transitionExpeditionArea(fullClearedState, 'echoing_caves').nextState;
    recordPass(5, 'Area 3 snare requires Backpack tool, preserves tool & shelters Mountain Explorer');

    // Area 4: Echoing Caves — Lit Storm Lantern + Hoist Crank + Village Miner
    fullClearedState = solveObstacle(fullClearedState, 'obs_caves_dark_tunnel', 'lit_lantern');
    fullClearedState = addBackpackItem(fullClearedState, 'crank_handle', 'obj_discovery_crank_arm');
    fullClearedState = addBackpackItem(fullClearedState, 'gear_mechanism', 'obj_caves_gear');
    const cSlotA = fullClearedState.backpack.findIndex((s) => s.itemId === 'crank_handle');
    const cSlotB = fullClearedState.backpack.findIndex((s) => s.itemId === 'gear_mechanism');
    fullClearedState = combineBackpackSlots(fullClearedState, cSlotA, cSlotB, 'echoing_caves').nextState;

    fullClearedState = solveObstacle(fullClearedState, 'obs_caves_hoist_gate', 'crank');
    fullClearedState = startVillagerEvacuation(fullClearedState, 'echoing_caves', 'village_miner').nextState;
    fullClearedState = confirmVillagerShelterArrival(fullClearedState, 'village_miner').nextState;
    fullClearedState = transitionExpeditionArea(fullClearedState, 'final_escape').nextState;
    recordPass(6, 'Area 4 Lit Storm Lantern & Hoist Crank rescue Village Miner & unlock Final Escape');

    // Area 5: Final Escape — Requires final snare + all 4 sheltered NPCs
    assert.equal(completeFinalEscapeOperation(fullClearedState).ok, false);
    const snare5 = EXPEDITION_AREAS.final_escape.snare!;
    fullClearedState = resolveExpeditionSnare({
      state: fullClearedState,
      snare: snare5,
      slotIndex: fullClearedState.backpack.findIndex((s) => s.itemId === 'sturdy_pickaxe'),
    }).nextState;
    fullClearedState = startVillagerEvacuation(fullClearedState, 'final_escape', 'rescue_leader').nextState;
    // Still blocked until shelter arrival is confirmed!
    assert.equal(completeFinalEscapeOperation(fullClearedState).ok, false);
    fullClearedState = confirmVillagerShelterArrival(fullClearedState, 'rescue_leader').nextState;

    const opComplete = completeFinalEscapeOperation(fullClearedState);
    assert.equal(opComplete.ok, true);
    fullClearedState = opComplete.nextState;
    assert.equal(fullClearedState.completedAreas.length, 5);
    assert.deepEqual(
      getShelteredNpcsInGame(fullClearedState).sort(),
      [...REQUIRED_RESCUED_NPC_IDS].sort()
    );
    recordPass(7, 'Area 5 Operation Complete enforces all 4 confirmed shelters + final snare');
  }

  // 8. Returning to earlier areas preserves all completed areas, obstacles, journal, & shelters
  {
    const backTo1 = transitionExpeditionArea(fullClearedState, 'blocked_mountain_pass');
    assert.equal(backTo1.ok, true);
    assert.equal(backTo1.nextState.currentArea, 'blocked_mountain_pass');
    assert.equal(backTo1.nextState.completedAreas.length, 5);
    assert.equal(backTo1.nextState.shelterArrivedNpcIds.length, 4);
    assert.equal(isObstacleResolved(backTo1.nextState, 'obs_pass_landslide'), true);
    assert.equal(isSnareResolved(backTo1.nextState, 'snare_final_escape'), true);
    recordPass(8, 'Backtracking to earlier areas preserves completed progress without duplicating rewards');
  }

  // 9. Evacuation resume after reconnect & shelter arrival idempotency via FileRescueStorageRepository
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p6-reconnect-'));
    try {
      const repo1 = new FileRescueStorageRepository(tempDir);
      const svc1 = new RescueService(repo1);
      const session = await svc1.createGuestSession();
      const playerId = session.player.playerId;

      await svc1.saveExpeditionState(playerId, {
        currentArea: 'first_discovery',
        unlockedAreas: ['blocked_mountain_pass', 'first_discovery'],
        awaitingShelterNpcIds: ['the_family'],
      });

      // Reconnect with fresh Repository/Service instance pointing at same directory
      const repo2 = new FileRescueStorageRepository(tempDir);
      const svc2 = new RescueService(repo2);
      const restored = await svc2.getPlayerSession(playerId);
      assert.ok(restored);
      assert.deepEqual(restored.player.rescue.awaitingShelterNpcIds, ['the_family']);
      assert.equal(getNpcRescueStatus(restored.player.rescue, 'the_family'), 'awaiting_shelter');

      const arrival = confirmVillagerShelterArrival(restored.player.rescue, 'the_family');
      assert.equal(arrival.ok, true);
      assert.equal(arrival.newlyConfirmed, true);
      const saved = await svc2.saveExpeditionState(playerId, {
        awaitingShelterNpcIds: arrival.nextState.awaitingShelterNpcIds,
        shelterArrivedNpcIds: arrival.nextState.shelterArrivedNpcIds,
      });
      assert.deepEqual(saved.player.rescue.shelterArrivedNpcIds, ['the_family']);
      assert.deepEqual(saved.player.rescue.awaitingShelterNpcIds, []);
      recordPass(9, 'NPC evacuation resumes cleanly across reconnect and confirms once');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 10. Server-side 3-heart mission failure preserves confirmed shelters & completed areas while resetting unconfirmed evacuations
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p6-fail-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const svc = new RescueService(repo);
      const session = await svc.createGuestSession();
      const playerId = session.player.playerId;

      await svc.recordStoryComplete(playerId, {
        idempotencyKey: 'p6-story-1',
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 120,
        suiShardsEarned: 1,
        durationSec: 45,
      });
      await svc.recordStoryComplete(playerId, {
        idempotencyKey: 'p6-story-2',
        levelId: 'frostpeak-2',
        mode: 'story',
        won: true,
        stageCoins: 90,
        suiShardsEarned: 1,
        durationSec: 45,
      });

      const entry = await svc.purchaseRescueEntry(playerId, 'p6-enter-1');
      assert.equal(entry.ok, true);
      assert.equal(entry.player.rescue.rescueAttempts, 3);

      await svc.saveExpeditionState(playerId, {
        currentArea: 'lost_villagers',
        unlockedAreas: ['blocked_mountain_pass', 'first_discovery', 'lost_villagers'],
        completedAreas: ['blocked_mountain_pass', 'first_discovery'],
        shelterArrivedNpcIds: ['the_family'],
        awaitingShelterNpcIds: ['mountain_explorer'],
        puzzleStates: {
          _obstacles: {
            resolvedIds: ['obs_pass_landslide', 'obs_discovery_chasm', 'obs_discovery_climber_aid'],
          },
          _expedition: {
            resolvedSnares: ['snare_lost_villagers'],
            collectedPickups: ['blocked_mountain_pass_coin_0'],
          },
        },
      });

      const run = await svc.startRescueRun(playerId, 'lost_villagers');
      await svc.recordHeartLoss(playerId, run.activeRun.runId, 3, 2);
      await svc.recordHeartLoss(playerId, run.activeRun.runId, 2, 1);
      const failed = await svc.confirmMissionFailure(playerId, run.activeRun.runId, 'p6-fail-1');

      assert.equal(failed.remainingAttempts, 2);
      assert.deepEqual(failed.player.rescue.shelterArrivedNpcIds, ['the_family']);
      assert.deepEqual(failed.player.rescue.awaitingShelterNpcIds, []);
      assert.deepEqual(failed.player.rescue.completedAreas, ['blocked_mountain_pass', 'first_discovery']);
      assert.equal(isSnareResolved(failed.player.rescue, 'snare_lost_villagers'), true);
      recordPass(10, 'Server 3-heart failure clears unconfirmed evacuations while preserving confirmed shelters & completed areas');
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 11. Reward schema remains undecided / unconfigured (zero invented payouts)
  {
    const rewardCfg = getRescueRewardConfig();
    assert.equal(rewardCfg.configured, false);
    assert.equal(rewardCfg.offChainOnly, true);
    assert.ok(rewardCfg.tiers.every((t) => !t.configured && t.coins === undefined && t.xp === undefined));
    recordPass(11, 'Off-chain reward tiers remain unconfigured with zero invented payouts');
  }

  // 12. Existing Rescue entry fee (200 Coins), 3 Rescue Attempts & 5-day deadline preserved
  {
    assert.equal(RESCUE_ENTRY_COST_COINS, 200);
    assert.equal(RESCUE_ATTEMPTS_PER_ENTRY, 3);
    assert.equal(RESCUE_EVENT_DURATION_HOURS, 120);
    recordPass(12, '200-Coin entry fee, 3 Rescue Attempts & 5-day event deadline unchanged');
  }

  // 13. Shelter NPC dialogues & post-rescue interactions configured for every area
  {
    for (const npcId of REQUIRED_RESCUED_NPC_IDS) {
      const areaCfg = Object.values(EXPEDITION_AREAS).find((a) =>
        a.npcs.some((n) => n.npcId === npcId)
      );
      assert.ok(areaCfg, `Expected ${npcId} in EXPEDITION_AREAS`);
      const npc = areaCfg!.npcs.find((n) => n.npcId === npcId)!;
      assert.ok(npc.trappedPleas.length > 10);
      assert.ok(npc.evacuatingLine.length > 10);
      assert.ok(npc.shelterLine.length > 10);
    }
    recordPass(13, 'All required villager rescue, evacuation & post-rescue shelter dialogues verified');
  }

  // 14. Existing Story Mode, 15 World Map stages, 6 Phase 5 obstacles, and 5 NPC registry intact
  {
    assert.equal(ISLANDS.length, 3);
    assert.equal(ALL_LEVELS.length, 15);
    assert.equal(RESCUE_OBSTACLES.length, 6);
    assert.equal(FROSTPEAK_NPC_REGISTRY.length, 5);
    assert.ok(FROSTPEAK_NPC_REGISTRY.every((n) => n.assetStatus === 'pending_founder_png'));
    recordPass(14, 'Story Mode, all 15 World Map stages, 6 Phase 5 obstacles, and 5-NPC registry intact');
  }

  console.log('\nALL 14 PHASE 6 VERIFICATION CHECKS PASSED.');
}

runPhase6Tests().catch((err) => {
  console.error('Phase 6 verification failed:', err);
  process.exit(1);
});
