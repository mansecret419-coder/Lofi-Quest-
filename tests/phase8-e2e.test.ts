import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository';
import { RescueService } from '../server/rescue/rescueService';
import { getRescueRewardConfig } from '../server/rescue/rewardConfig';
import { EXPEDITION_AREAS, REQUIRED_RESCUED_NPC_IDS } from '../src/data/frostpeakExpedition';
import { ALL_LEVELS, ISLANDS } from '../src/data/levels';
import { INSPECTABLE_WORLD_OBJECTS } from '../src/data/rescueItems';
import { FROSTPEAK_NPC_REGISTRY } from '../src/data/rescueNpcRegistry';
import {
  areAreaObjectivesComplete,
  canFreeExpeditionNpc,
  completeFinalEscapeOperation,
  confirmVillagerShelterArrival,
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
  ORDERED_LEVEL_IDS,
} from '../src/services/storage/gameSave';
import {
  RESCUE_AREA_ORDER,
  RESCUE_ATTEMPTS_PER_ENTRY,
  RESCUE_ENTRY_COST_COINS,
  RESCUE_EVENT_DURATION_HOURS,
  RESCUE_MAX_BACKPACK_SLOTS,
  RescueAreaId,
  RescueExpeditionState,
} from '../src/types/rescue';

function recordPass(step: number, label: string) {
  console.log(`  [PASS ${step}] ${label}`);
}

async function runPhase8E2ETests() {
  console.log('=== PHASE 8: FULL END-TO-END VERIFICATION SUITE ===');

  // 1. Physics & platform geometry reachability + hazard clearance across all 5 Frostpeak areas
  {
    // BasePlatformScene jump physics: vy = -595, g = 1150 => max rise ~ 153.9px, flat jump ~ 274px + 52px body
    const MAX_SAFE_VERTICAL_RISE = 145;
    const MAX_SAFE_UNBRIDGED_GAP = 140;

    for (const areaId of RESCUE_AREA_ORDER) {
      const area = EXPEDITION_AREAS[areaId];
      assert.ok(area, `Missing area config for ${areaId}`);

      const surfaces = area.platforms.map((p) => ({
        startX: p.startX,
        endX: p.startX + p.count * 64,
        y: p.y,
      }));
      for (const obs of area.obstacles) {
        if (obs.spawnsBridge) {
          surfaces.push({
            startX: obs.spawnsBridge.startX,
            endX: obs.spawnsBridge.startX + obs.spawnsBridge.count * 74 + 22,
            y: obs.spawnsBridge.y,
          });
        }
      }

      // Sort surfaces left-to-right and confirm no impossible horizontal gap or step-up
      const sorted = [...surfaces].sort((a, b) => a.startX - b.startX);
      let maxReachedX = sorted[0].endX;
      for (let i = 1; i < sorted.length; i++) {
        const cur = sorted[i];
        if (cur.startX > maxReachedX) {
          const gap = cur.startX - maxReachedX;
          assert.ok(
            gap <= MAX_SAFE_UNBRIDGED_GAP,
            `Area ${areaId} horizontal gap ${gap}px exceeds safe jump reach`
          );
        }
        // Check that at least one overlapping/previous surface allows reaching cur.y within jump rise
        const reachableVertically = sorted.some(
          (prev) =>
            prev.endX + MAX_SAFE_UNBRIDGED_GAP >= cur.startX &&
            prev.y - cur.y <= MAX_SAFE_VERTICAL_RISE
        );
        assert.ok(
          reachableVertically,
          `Area ${areaId} platform at x=${cur.startX}, y=${cur.y} exceeds safe jump rise`
        );
        maxReachedX = Math.max(maxReachedX, cur.endX);
      }

      // Verify spike clearance against landing edges and interactive zones
      for (const sp of area.spikes) {
        const host = area.platforms.find(
          (p) =>
            Math.abs(p.y - sp.y) <= 4 &&
            sp.x >= p.startX &&
            sp.x + sp.count * 48 <= p.startX + p.count * 64
        );
        assert.ok(host, `Area ${areaId} spike at x=${sp.x} must sit cleanly on a platform`);
        if (host.startX > 0) {
          const leftClearance = sp.x - host.startX;
          assert.ok(
            leftClearance >= 90,
            `Area ${areaId} spike at x=${sp.x} too close to landing edge (${leftClearance}px)`
          );
        }

        const spCenterX = sp.x + sp.count * 24;
        for (const obs of area.obstacles) {
          if (Math.abs(obs.y - sp.y) <= 70) {
            assert.ok(
              Math.abs(obs.x - spCenterX) >= 80,
              `Area ${areaId} spike at x=${sp.x} overlaps obstacle ${obs.obstacleId}`
            );
          }
        }
        if (area.snare && Math.abs(area.snare.y - sp.y) <= 70) {
          assert.ok(
            Math.abs(area.snare.x - spCenterX) >= 80,
            `Area ${areaId} spike at x=${sp.x} overlaps snare ${area.snare.snareId}`
          );
        }
        for (const npc of area.npcs) {
          if (Math.abs(npc.y - sp.y) <= 70) {
            assert.ok(
              Math.abs(npc.x - spCenterX) >= 80,
              `Area ${areaId} spike at x=${sp.x} overlaps NPC ${npc.npcId}`
            );
          }
        }
      }

      // Verify Area 1 slime doesn't patrol straight into landslide wall
      if (areaId === 'blocked_mountain_pass') {
        const landslide = area.obstacles.find((o) => o.obstacleId === 'obs_pass_landslide');
        assert.ok(landslide);
        assert.ok(
          area.slimes[0].maxX < landslide.x - 60,
          'Area 1 Slime #1 must stop safely before landslide blocker'
        );
      }
    }
    recordPass(1, 'All 5 expedition areas pass jump reachability, landing clearance & hazard overlap checks');
  }

  // 2. Story Mode 15-stage World Map catalog & sequential unlock verification
  {
    assert.equal(ISLANDS.length, 3);
    assert.equal(ALL_LEVELS.length, 15);
    assert.equal(ORDERED_LEVEL_IDS.length, 15);

    let unlocked = computeUnlockedLevelIds([]);
    assert.deepEqual(unlocked, ['frostpeak-1']);

    const completed: string[] = [];
    for (let i = 0; i < ORDERED_LEVEL_IDS.length; i++) {
      const id = ORDERED_LEVEL_IDS[i];
      assert.ok(unlocked.includes(id), `Expected sequential stage ${id} unlocked`);
      completed.push(id);
      unlocked = computeUnlockedLevelIds(completed);
    }
    assert.equal(unlocked.length, 15);
    recordPass(2, 'All 3 islands and 15 World Map stages unlock sequentially');
  }

  // 3. Full sequential server + engine E2E journey from Guest boot through Final Escape & replay
  {
    const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p8-e2e-'));
    try {
      const repo = new FileRescueStorageRepository(tempDir);
      const svc = new RescueService(repo);

      // 3a. Guest boot starts at 0 Coins, 0 Rescue Attempts
      const guestBoot = await svc.createGuestSession();
      const playerId = guestBoot.player.playerId;
      assert.equal(guestBoot.player.coins, 0);
      assert.equal(guestBoot.player.rescue.rescueAttempts, 0);
      assert.equal(guestBoot.event.active, true);

      // 3b. Entry blocked below 200 Coins
      await assert.rejects(
        () => svc.purchaseRescueEntry(playerId, 'p8-entry-too-early'),
        (err: any) => err?.statusCode === 400
      );

      // 3c. Complete Story Mode stages on server to earn authoritative >= 200 Coins
      const s1 = await svc.recordStoryComplete(playerId, {
        idempotencyKey: 'p8-story-1',
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 120,
        suiShardsEarned: 2,
        durationSec: 42,
      });
      const expectedS1Coins = s1.player.coins;
      assert.ok(expectedS1Coins >= 120);

      // Duplicate idempotency replay does not double-grant Coins
      const s1Dup = await svc.recordStoryComplete(playerId, {
        idempotencyKey: 'p8-story-1',
        levelId: 'frostpeak-1',
        mode: 'story',
        won: true,
        stageCoins: 120,
        suiShardsEarned: 2,
        durationSec: 42,
      });
      assert.equal(s1Dup.player.coins, expectedS1Coins);
      assert.equal(s1Dup.idempotentReplay, true);

      const s2 = await svc.recordStoryComplete(playerId, {
        idempotencyKey: 'p8-story-2',
        levelId: 'frostpeak-2',
        mode: 'story',
        won: true,
        stageCoins: 90,
        suiShardsEarned: 1,
        durationSec: 48,
      });
      assert.ok(s2.player.coins >= RESCUE_ENTRY_COST_COINS);

      // 3d. Atomic 200-Coin purchase grants 3 Rescue Attempts & blocks duplicate purchase while active
      const coinsBeforeEntry = s2.player.coins;
      const entered = await svc.purchaseRescueEntry(playerId, 'p8-enter-1');
      assert.equal(entered.player.coins, coinsBeforeEntry - RESCUE_ENTRY_COST_COINS);
      assert.equal(entered.player.rescue.rescueAttempts, RESCUE_ATTEMPTS_PER_ENTRY);

      await assert.rejects(
        () => svc.purchaseRescueEntry(playerId, 'p8-enter-dup'),
        (err: any) => err?.statusCode === 409 && err?.code === 'ATTEMPTS_REMAINING'
      );

      // 3e. Start active server run in Area 1
      const run1 = await svc.startRescueRun(playerId, 'blocked_mountain_pass');
      assert.equal(run1.activeRun.hearts, 3);
      let state: RescueExpeditionState = run1.player.rescue;

      // Inspect non-collectible clues -> Journal only, 0 Backpack slots used
      const fissureObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_pass_fissure_clue')!;
      const wardenObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_pass_warden_sign')!;
      state = inspectWorldObjectInState(state, fissureObj).nextState;
      state = inspectWorldObjectInState(state, wardenObj).nextState;
      assert.equal(state.backpack.length, 0);
      assert.equal(state.journal.filter((j) => j.kind === 'clue').length, 2);

      // Fill all 5 Backpack slots & verify 5-slot cap + drop/recover
      const collectIds = [
        'obj_pass_pickaxe',
        'obj_pass_rope',
        'obj_pass_plank',
        'obj_pass_lantern_shell',
        'obj_pass_lantern_oil',
      ];
      for (const objId of collectIds) {
        const obj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === objId)!;
        const res = collectItemIntoBackpack({
          state,
          itemId: obj.itemId!,
          dropLocation: { area: 'blocked_mountain_pass', x: obj.x, y: obj.y },
          sourceWorldObjectId: obj.objectId,
        });
        assert.equal(res.status, 'added');
        if (res.status === 'added') state = res.nextState;
      }
      assert.equal(state.backpack.length, RESCUE_MAX_BACKPACK_SLOTS);

      const herbsObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_pass_herbs')!;
      const fullRes = collectItemIntoBackpack({
        state,
        itemId: herbsObj.itemId!,
        dropLocation: { area: 'blocked_mountain_pass', x: herbsObj.x, y: herbsObj.y },
        sourceWorldObjectId: herbsObj.objectId,
      });
      assert.equal(fullRes.status, 'backpack_full');

      // Drop Pickaxe, collect Herbs, then re-collect Pickaxe replacing Herbs? Wait: drop slot 4, recover it cleanly
      const dropped = dropBackpackSlotAtLocation(state, 0, {
        area: 'blocked_mountain_pass',
        x: 340,
        y: 260,
      });
      assert.equal(dropped.ok, true);
      state = dropped.nextState;
      assert.equal(state.droppedItems.length, 1);

      const recovered = collectItemIntoBackpack({
        state,
        itemId: dropped.droppedItem!.itemId,
        dropLocation: { area: 'blocked_mountain_pass', x: 340, y: 260 },
        sourceDropId: dropped.droppedItem!.dropId,
      });
      assert.equal(recovered.status, 'added');
      if (recovered.status === 'added') state = recovered.nextState;
      assert.equal(state.droppedItems.length, 0);

      // Craft Lashed Bridge Span + Lit Storm Lantern
      const ropeIdx = state.backpack.findIndex((s) => s.itemId === 'rope_coil');
      const plankIdx = state.backpack.findIndex((s) => s.itemId === 'timber_plank');
      const craftedBridge = combineBackpackSlots(state, ropeIdx, plankIdx, 'blocked_mountain_pass');
      assert.equal(craftedBridge.ok, true);
      state = craftedBridge.nextState;

      const shellIdx = state.backpack.findIndex((s) => s.itemId === 'empty_lantern');
      const oilIdx = state.backpack.findIndex((s) => s.itemId === 'lantern_oil');
      const craftedLantern = combineBackpackSlots(state, shellIdx, oilIdx, 'blocked_mountain_pass');
      assert.equal(craftedLantern.ok, true);
      state = craftedLantern.nextState;
      assert.equal(state.journal.filter((j) => j.kind === 'recipe').length, 2);

      // Now 3 slots occupied (pickaxe, bridge_kit, lit_lantern) -> collect Herbs cleanly
      const collectHerbs = collectItemIntoBackpack({
        state,
        itemId: herbsObj.itemId!,
        dropLocation: { area: 'blocked_mountain_pass', x: herbsObj.x, y: herbsObj.y },
        sourceWorldObjectId: herbsObj.objectId,
      });
      assert.equal(collectHerbs.status, 'added');
      if (collectHerbs.status === 'added') state = collectHerbs.nextState;

      // Test progressive hint unlock via 2 different wrong attempts on Landslide
      const bridgeIdx = state.backpack.findIndex((s) => s.itemId === 'bridge_kit');
      const wrong1 = evaluateObstacleAttempt({
        state,
        obstacleId: 'obs_pass_landslide',
        slotIndex: bridgeIdx,
        method: 'select_interact',
      });
      assert.equal(wrong1.kind, 'wrong_item');
      if (wrong1.kind === 'wrong_item') state = wrong1.nextState;

      const lanternIdx = state.backpack.findIndex((s) => s.itemId === 'lit_lantern');
      const wrong2 = evaluateObstacleAttempt({
        state,
        obstacleId: 'obs_pass_landslide',
        slotIndex: lanternIdx,
        method: 'drag_drop',
      });
      assert.equal(wrong2.kind, 'wrong_item');
      if (wrong2.kind === 'wrong_item') {
        assert.equal(wrong2.hintsUnlocked, true);
        state = wrong2.nextState;
      }

      const h1 = requestNextObstacleHintTier(state, 'obs_pass_landslide');
      assert.equal(h1.ok, true);
      state = h1.nextState;
      assert.equal(getObstacleHintStatus(state, 'obs_pass_landslide')?.revealedTier, 1);

      // Solve Landslide with reusable Sturdy Pickaxe
      const pickaxeIdx = state.backpack.findIndex((s) => s.itemId === 'sturdy_pickaxe');
      const evalPass = evaluateObstacleAttempt({
        state,
        obstacleId: 'obs_pass_landslide',
        slotIndex: pickaxeIdx,
        method: 'select_interact',
      });
      assert.equal(evalPass.kind, 'ready_to_animate');
      const commitPass = commitObstacleCompletion({
        state,
        obstacleId: 'obs_pass_landslide',
        slotIndex: pickaxeIdx,
        expectedItemId: 'sturdy_pickaxe',
      });
      assert.equal(commitPass.ok, true);
      assert.equal(commitPass.consumedItem, false);
      state = commitPass.nextState;

      // Persist to server and reload from fresh RescueService (refresh recovery)
      await svc.saveExpeditionState(playerId, state);
      const svcReload = new RescueService(new FileRescueStorageRepository(tempDir));
      const reloadedSession = await svcReload.getPlayerSession(playerId);
      assert.ok(reloadedSession);
      const reloaded = reloadedSession.player;
      assert.equal(isObstacleResolved(reloaded.rescue, 'obs_pass_landslide'), true);
      assert.equal(reloaded.rescue.journal.length, 4);

      // Transition Area 1 -> Area 2
      const t12 = transitionExpeditionArea(reloaded.rescue, 'first_discovery');
      assert.equal(t12.ok, true);
      state = t12.nextState;

      // Collect Crank Arm in Area 2 & solve Broken Chasm (bridge_kit) + Climber Aid (frost_herbs)
      const crankArmObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_discovery_crank_arm')!;
      const colArm = collectItemIntoBackpack({
        state,
        itemId: crankArmObj.itemId!,
        dropLocation: { area: 'first_discovery', x: crankArmObj.x, y: crankArmObj.y },
        sourceWorldObjectId: crankArmObj.objectId,
      });
      assert.equal(colArm.status, 'added');
      if (colArm.status === 'added') state = colArm.nextState;

      state = commitObstacleCompletion({
        state,
        obstacleId: 'obs_discovery_chasm',
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'bridge_kit'),
        expectedItemId: 'bridge_kit',
      }).nextState;
      state = commitObstacleCompletion({
        state,
        obstacleId: 'obs_discovery_climber_aid',
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'frost_herbs'),
        expectedItemId: 'frost_herbs',
      }).nextState;

      // Start evacuating The Family WITHOUT shelter arrival yet, then fail 3 hearts
      const evacFam = startVillagerEvacuation(state, 'first_discovery', 'the_family');
      assert.equal(evacFam.ok, true);
      state = evacFam.nextState;
      await svcReload.saveExpeditionState(playerId, state);

      await svcReload.recordHeartLoss(playerId, run1.activeRun.runId, 3, 2);
      await svcReload.recordHeartLoss(playerId, run1.activeRun.runId, 2, 1);
      const fail1 = await svcReload.confirmMissionFailure(playerId, run1.activeRun.runId, 'p8-fail-1');
      assert.equal(fail1.remainingAttempts, 2);
      assert.deepEqual(fail1.player.rescue.awaitingShelterNpcIds, []);
      assert.deepEqual(fail1.player.rescue.shelterArrivedNpcIds, []);
      assert.equal(isObstacleResolved(fail1.player.rescue, 'obs_discovery_chasm'), true);

      // Re-start Attempt #2, confirm The Family reaches shelter
      const run2 = await svcReload.startRescueRun(playerId, 'first_discovery');
      state = run2.player.rescue;
      state = startVillagerEvacuation(state, 'first_discovery', 'the_family').nextState;
      state = confirmVillagerShelterArrival(state, 'the_family').nextState;
      assert.deepEqual(state.shelterArrivedNpcIds, ['the_family']);

      // Transition Area 2 -> Area 3 (Lost Villagers)
      const t23 = transitionExpeditionArea(state, 'lost_villagers');
      assert.equal(t23.ok, true);
      state = t23.nextState;

      // Touching Explorer before Snare fails; Pickaxe breaks snare & Explorer shelters
      assert.equal(canFreeExpeditionNpc(state, 'lost_villagers', 'mountain_explorer').allowed, false);
      const snare3 = resolveExpeditionSnare({
        state,
        snare: EXPEDITION_AREAS.lost_villagers.snare!,
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'sturdy_pickaxe'),
      });
      assert.equal(snare3.ok, true);
      state = snare3.nextState;
      state = startVillagerEvacuation(state, 'lost_villagers', 'mountain_explorer').nextState;
      state = confirmVillagerShelterArrival(state, 'mountain_explorer').nextState;

      // Transition Area 3 -> Area 4 (Echoing Caves)
      const t34 = transitionExpeditionArea(state, 'echoing_caves');
      assert.equal(t34.ok, true);
      state = t34.nextState;

      // Collect Brass Gear, combine Crank, clear Dark Tunnel (Lit Lantern) & Hoist Gate (Crank)
      const gearObj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === 'obj_caves_gear')!;
      const colGear = collectItemIntoBackpack({
        state,
        itemId: gearObj.itemId!,
        dropLocation: { area: 'echoing_caves', x: gearObj.x, y: gearObj.y },
        sourceWorldObjectId: gearObj.objectId,
      });
      assert.equal(colGear.status, 'added');
      if (colGear.status === 'added') state = colGear.nextState;

      state = combineBackpackSlots(
        state,
        state.backpack.findIndex((s) => s.itemId === 'crank_handle'),
        state.backpack.findIndex((s) => s.itemId === 'gear_mechanism'),
        'echoing_caves'
      ).nextState;

      state = commitObstacleCompletion({
        state,
        obstacleId: 'obs_caves_dark_tunnel',
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'lit_lantern'),
        expectedItemId: 'lit_lantern',
      }).nextState;
      state = commitObstacleCompletion({
        state,
        obstacleId: 'obs_caves_hoist_gate',
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'crank'),
        expectedItemId: 'crank',
      }).nextState;

      state = startVillagerEvacuation(state, 'echoing_caves', 'village_miner').nextState;
      state = confirmVillagerShelterArrival(state, 'village_miner').nextState;
      await svcReload.saveExpeditionState(playerId, state);

      // Server MUST reject tampered premature final_escape completion while rescue_leader is unsheltered
      await assert.rejects(
        () => svcReload.saveExpeditionState(playerId, { completedAreas: [...RESCUE_AREA_ORDER] }),
        (err: any) => err?.statusCode === 400 && err?.code === 'FINAL_ESCAPE_REQUIREMENTS_UNMET'
      );

      // Transition Area 4 -> Area 5 (Final Escape)
      const t45 = transitionExpeditionArea(state, 'final_escape');
      assert.equal(t45.ok, true);
      state = t45.nextState;

      // Trigger a 2nd mission failure on Attempt #2 BEFORE Rescue Leader is sheltered -> 3 confirmed survivors survive!
      await svcReload.saveExpeditionState(playerId, state);
      await svcReload.recordHeartLoss(playerId, run2.activeRun.runId, 3, 2);
      await svcReload.recordHeartLoss(playerId, run2.activeRun.runId, 2, 1);
      const fail2 = await svcReload.confirmMissionFailure(playerId, run2.activeRun.runId, 'p8-fail-2');
      assert.equal(fail2.remainingAttempts, 1);
      assert.deepEqual(fail2.player.rescue.shelterArrivedNpcIds, [
        'the_family',
        'mountain_explorer',
        'village_miner',
      ]);

      // Anti-softlock check reports 0 unaccounted essentials
      assert.equal(restoreMissingEssentialObjects(fail2.player.rescue).restoredCount, 0);

      // Final Attempt #1: break Snare #5, shelter Rescue Leader, complete Final Escape
      const run3 = await svcReload.startRescueRun(playerId, 'final_escape');
      state = run3.player.rescue;
      const snare5 = resolveExpeditionSnare({
        state,
        snare: EXPEDITION_AREAS.final_escape.snare!,
        slotIndex: state.backpack.findIndex((s) => s.itemId === 'crank'),
      });
      assert.equal(snare5.ok, true);
      state = snare5.nextState;
      state = startVillagerEvacuation(state, 'final_escape', 'rescue_leader').nextState;
      state = confirmVillagerShelterArrival(state, 'rescue_leader').nextState;

      const fin = completeFinalEscapeOperation(state);
      assert.equal(fin.ok, true);
      state = fin.nextState;
      assert.deepEqual(getShelteredNpcsInGame(state), [...REQUIRED_RESCUED_NPC_IDS]);

      const finalSaved = await svcReload.saveExpeditionState(playerId, state);
      assert.deepEqual(finalSaved.player.rescue.completedAreas, [...RESCUE_AREA_ORDER]);
      assert.deepEqual(finalSaved.player.rescue.shelterArrivedNpcIds, [...REQUIRED_RESCUED_NPC_IDS]);

      // Replay back to Area 1 preserves all completed areas & shelters cleanly
      const backToStart = transitionExpeditionArea(finalSaved.player.rescue, 'blocked_mountain_pass');
      assert.equal(backToStart.ok, true);
      assert.deepEqual(backToStart.nextState.completedAreas, [...RESCUE_AREA_ORDER]);
      assert.deepEqual(backToStart.nextState.shelterArrivedNpcIds, [...REQUIRED_RESCUED_NPC_IDS]);
      assert.ok(areAreaObjectivesComplete(backToStart.nextState, 'final_escape').complete);

      // 3f. Closed 5-day event blocks entry purchase
      const closedRepoDir = await fs.mkdtemp(path.join(os.tmpdir(), 'lofi-p8-closed-'));
      try {
        const closedRepo = new FileRescueStorageRepository(closedRepoDir);
        const pastStart = Date.now() - (RESCUE_EVENT_DURATION_HOURS + 2) * 3600 * 1000;
        const pastEnd = pastStart + RESCUE_EVENT_DURATION_HOURS * 3600 * 1000;
        await closedRepo.saveEventSchedule({
          eventId: 'frostpeak-rescue-s1',
          title: 'Frostpeak Blizzard Rescue',
          startTimestamp: pastStart,
          endTimestamp: pastEnd,
          durationHours: RESCUE_EVENT_DURATION_HOURS,
          createdAt: new Date(pastStart).toISOString(),
        });
        const closedSvc = new RescueService(closedRepo);
        const sClosed = await closedSvc.createGuestSession();
        await closedSvc.recordStoryComplete(sClosed.player.playerId, {
          idempotencyKey: 'p8-closed-story',
          levelId: 'frostpeak-1',
          mode: 'story',
          won: true,
          stageCoins: 250,
          suiShardsEarned: 1,
          durationSec: 30,
        });
        await assert.rejects(
          () => closedSvc.purchaseRescueEntry(sClosed.player.playerId, 'p8-closed-enter'),
          (err: any) => err?.statusCode === 403 && err?.code === 'EVENT_CLOSED'
        );
      } finally {
        await fs.rm(closedRepoDir, { recursive: true, force: true });
      }

      recordPass(
        3,
        'Full E2E Guest -> Story Coins -> 200-Coin Entry -> 5 Areas -> 3-Heart Failures -> Shelter Confirm -> Final Escape & Closed Event verified'
      );
    } finally {
      await fs.rm(tempDir, { recursive: true, force: true });
    }
  }

  // 4. Verify Founder NPC registry & unconfigured rewards remain honest
  {
    assert.equal(Object.keys(FROSTPEAK_NPC_REGISTRY).length, 5);
    for (const entry of Object.values(FROSTPEAK_NPC_REGISTRY)) {
      assert.equal(entry.assetStatus, 'pending_founder_png');
      assert.ok(entry.expectedPublicPath.startsWith('/assets/rescue-npcs/'));
    }
    const rewardCfg = getRescueRewardConfig();
    assert.equal(rewardCfg.configured, false);
    assert.equal(rewardCfg.offChainOnly, true);
    recordPass(4, 'NPC asset registry (5/5 pending Founder PNGs) and unconfigured off-chain reward policy intact');
  }

  console.log('=== ALL PHASE 8 E2E VERIFICATIONS PASSED ===');
}

runPhase8E2ETests().catch((err) => {
  console.error('Phase 8 E2E test failed:', err);
  process.exit(1);
});
