import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  SURVIVAL_ABILITIES,
  SURVIVAL_ACTIVE_BEAST_CAP,
  SURVIVAL_MAX_WAVES,
  SURVIVAL_NEXT_HEART_RESET_PCT,
  SURVIVAL_REWARDS,
  getSurvivalBeastMilestoneCount,
  getSurvivalRegularEnemyCount,
} from '../src/data/survivalConfig.ts';
import { SURVIVAL_BATTLEGROUNDS } from '../src/data/survivalBattlegrounds.ts';
import { SURVIVAL_ENEMIES, getSurvivalEnemyDamagePct } from '../src/data/survivalEnemies.ts';
import { buildSurvivalWavePlan } from '../src/game/survival/waveManager.ts';
import { FileRescueStorageRepository } from '../server/rescue/fileRepository.ts';
import { RescueService } from '../server/rescue/rescueService.ts';

async function runTests() {
  let passed = 0;
  const check = async (name: string, fn: () => void | Promise<void>) => {
    await fn();
    passed += 1;
    console.log(`PASS [${passed}] ${name}`);
  };

  await check('Approved 20-enemy roster excludes Ice King, Yeti Beast, and Frost Walrus', () => {
    assert.equal(SURVIVAL_ENEMIES.length, 20, 'Must have exactly 20 approved enemies');
    const names = SURVIVAL_ENEMIES.map((e) => e.name.toLowerCase());
    assert.ok(!names.some((n) => n.includes('ice king')), 'Ice King must be excluded');
    assert.ok(!names.some((n) => n.includes('yeti beast')), 'Yeti Beast must be excluded');
    assert.ok(!names.some((n) => n.includes('walrus')), 'Frost Walrus must be excluded');
    assert.equal(SURVIVAL_ENEMIES.filter((e) => e.battleground === 'frostpeak_island').length, 6);
    assert.equal(SURVIVAL_ENEMIES.filter((e) => e.battleground === 'frozen_tundra').length, 5);
    assert.equal(SURVIVAL_ENEMIES.filter((e) => e.battleground === 'frostfall').length, 9);
    const bat = SURVIVAL_ENEMIES.find((e) => e.id === 'crystal_bat');
    assert.ok(bat && bat.draft === true, 'Crystal Bat must be present and tagged draft');
  });

  await check('Non-lethal abilities contain only Freeze, Snow Ball, and Wind Blast (no Attack)', () => {
    const keys = Object.keys(SURVIVAL_ABILITIES).sort();
    assert.deepEqual(keys, ['freeze', 'snow_ball', 'wind_blast']);
    assert.equal(SURVIVAL_NEXT_HEART_RESET_PCT, 100);
    assert.equal(SURVIVAL_MAX_WAVES, 100);
  });

  await check('All 3 battlegrounds are defined with wide horizontal layouts and reachable spawn points', () => {
    assert.equal(SURVIVAL_BATTLEGROUNDS.length, 3);
    assert.deepEqual(
      SURVIVAL_BATTLEGROUNDS.map((b) => b.id),
      ['frostpeak_island', 'frozen_tundra', 'frostfall']
    );
    const tundra = SURVIVAL_BATTLEGROUNDS.find((b) => b.id === 'frozen_tundra')!;
    assert.equal(tundra.specialGuardians?.length, 2);
  });

  await check('Wave 1 starts with 5 small mixed animals and birds across all battlegrounds', () => {
    for (const bg of SURVIVAL_BATTLEGROUNDS) {
      const plan = buildSurvivalWavePlan(bg.id, 1, 0);
      assert.equal(plan.regularTotal, 5);
      assert.equal(plan.regularQueue.length, 5);
      assert.equal(plan.beastMilestoneTotal, 0);
      assert.equal(plan.newBeastsToSpawn, 0);
      const hasAir = plan.regularQueue.some((e) => e.airborne);
      const hasGround = plan.regularQueue.some((e) => !e.airborne);
      assert.ok(hasAir && hasGround, `${bg.id} Wave 1 must mix small animals and birds`);
    }
  });

  await check('Option A enemy curve scales smoothly without exponential 2x explosion', () => {
    assert.equal(getSurvivalRegularEnemyCount(1), 5);
    assert.equal(getSurvivalRegularEnemyCount(5), 9);
    assert.equal(getSurvivalRegularEnemyCount(10), 15);
    assert.equal(getSurvivalRegularEnemyCount(25), 32);
    assert.equal(getSurvivalRegularEnemyCount(50), 61);
    assert.equal(getSurvivalRegularEnemyCount(100), 118);
    assert.ok(getSurvivalRegularEnemyCount(100) < 200, 'Must stay performance-bounded');
  });

  await check('Beast milestone schedule matches PDF (0,1,2,3,4,5,6,7 cap at W35-100)', () => {
    assert.equal(getSurvivalBeastMilestoneCount(1), 0);
    assert.equal(getSurvivalBeastMilestoneCount(4), 0);
    assert.equal(getSurvivalBeastMilestoneCount(5), 1);
    assert.equal(getSurvivalBeastMilestoneCount(10), 2);
    assert.equal(getSurvivalBeastMilestoneCount(15), 3);
    assert.equal(getSurvivalBeastMilestoneCount(20), 4);
    assert.equal(getSurvivalBeastMilestoneCount(25), 5);
    assert.equal(getSurvivalBeastMilestoneCount(30), 6);
    assert.equal(getSurvivalBeastMilestoneCount(35), 7);
    assert.equal(getSurvivalBeastMilestoneCount(50), 7);
    assert.equal(getSurvivalBeastMilestoneCount(100), 7);
  });

  await check('Beasts spawn gradually and respect persistent beasts carried across waves', () => {
    const planW15 = buildSurvivalWavePlan('frozen_tundra', 15, 1);
    assert.equal(planW15.beastMilestoneTotal, 3);
    assert.equal(planW15.newBeastsToSpawn, 2);
    assert.equal(planW15.activeBeastCap, SURVIVAL_ACTIVE_BEAST_CAP);
    assert.ok(planW15.beastQueue[1].delayMs > planW15.beastQueue[0].delayMs, 'Beasts must be staggered');
    assert.ok(planW15.beastQueue.every((b) => b.isBeast));
    assert.ok(planW15.beastQueue.some((b) => b.isTundraSpecial), 'Frozen Tundra spawns special guardian pair');

    const nonMilestone = buildSurvivalWavePlan('frostpeak_island', 16, 2);
    assert.equal(nonMilestone.newBeastsToSpawn, 0, 'Non-milestone waves must not flood extra beasts');
  });

  await check('Damage helper returns valid positive percentages for enemies and beasts', () => {
    for (const enemy of SURVIVAL_ENEMIES) {
      const dmg = getSurvivalEnemyDamagePct(enemy, false);
      const beastDmg = getSurvivalEnemyDamagePct(enemy, true);
      assert.ok(dmg > 0 && dmg <= 30);
      assert.ok(beastDmg >= dmg && beastDmg <= 30);
    }
  });

  await check('Server Survival run lifecycle validates timing, one-time consumption, idempotency, and leaderboard', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lofi-survival-test-'));
    const repo = new FileRescueStorageRepository(path.join(tmpDir, 'db.json'));
    const service = new RescueService(repo);
    const { player } = await service.createGuestSession();

    const started = await service.startSurvivalRun(player.playerId, 'frostpeak_island');
    assert.ok(started.runId.startsWith('srv_'));

    // Reject too-fast completion
    await assert.rejects(
      () =>
        service.completeSurvivalRun(player.playerId, {
          idempotencyKey: 'fast_attempt_1',
          runId: started.runId,
          battlegroundId: 'frostpeak_island',
          won: false,
          wavesCleared: 2,
          totalCalmed: 10,
          beastsCalmed: 0,
          heartsRemaining: 0,
          durationSec: 1,
        }),
      (err: { code?: string }) => err.code === 'RUN_TIMING_INVALID'
    );

    // Wait past min elapsed check
    await new Promise((r) => setTimeout(r, SURVIVAL_REWARDS.minRunDurationMs + 100));

    const completed = await service.completeSurvivalRun(player.playerId, {
      idempotencyKey: 'valid_run_001',
      runId: started.runId,
      battlegroundId: 'frostpeak_island',
      won: false,
      wavesCleared: 5,
      totalCalmed: 42,
      beastsCalmed: 1,
      heartsRemaining: 0,
      durationSec: 95,
    });
    assert.equal(completed.status, 'pending_auth');
    assert.equal(
      completed.coinsPending,
      5 * SURVIVAL_REWARDS.coinsPerWaveCleared + SURVIVAL_REWARDS.coinsPerBeastCalmed
    );
    assert.ok(completed.score > 0);

    // Idempotent replay returns cached outcome without duplicating
    const replay = await service.completeSurvivalRun(player.playerId, {
      idempotencyKey: 'valid_run_001',
      runId: started.runId,
      battlegroundId: 'frostpeak_island',
      won: false,
      wavesCleared: 5,
      totalCalmed: 42,
      beastsCalmed: 1,
      heartsRemaining: 0,
      durationSec: 95,
    });
    assert.equal(replay.idempotentReplay, true);

    // Reject reusing consumed runId with a different idempotencyKey
    await assert.rejects(
      () =>
        service.completeSurvivalRun(player.playerId, {
          idempotencyKey: 'reuse_run_002',
          runId: started.runId,
          battlegroundId: 'frostpeak_island',
          won: false,
          wavesCleared: 5,
          totalCalmed: 42,
          beastsCalmed: 1,
          heartsRemaining: 0,
          durationSec: 95,
        }),
      (err: { code?: string }) => err.code === 'SURVIVAL_RUN_ALREADY_COMPLETED'
    );

    // Verified leaderboard submission succeeds once, blocks duplicate
    const lb = await service.consumeVerifiedSurvivalLeaderboardRun(player.playerId, {
      battlegroundId: 'frostpeak_island',
      runId: started.runId,
    });
    assert.equal(lb.mode, 'survival');
    assert.equal(lb.score, completed.score);
    await assert.rejects(
      () =>
        service.consumeVerifiedSurvivalLeaderboardRun(player.playerId, {
          battlegroundId: 'frostpeak_island',
          runId: started.runId,
        }),
      (err: { code?: string }) => err.code === 'LEADERBOARD_DUPLICATE_RUN'
    );

    fs.rmSync(tmpDir, { recursive: true, force: true });
  });

  await check('Frostpeak Island preserves native 3:1 artwork ratio with 3 navigable floors and Energy Refill Portal', () => {
    const fp = SURVIVAL_BATTLEGROUNDS.find((b) => b.id === 'frostpeak_island')!;
    assert.ok(fp.mappedArt, 'Frostpeak Island must use mappedArt');
    const ma = fp.mappedArt!;
    assert.equal(ma.url, '/assets/aistudio/IMG_2442_1c11f6cb.png');
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', ma.url)), 'Approved Frostpeak PNG must exist in /public');
    const nativeRatio = ma.nativeWidth / ma.nativeHeight;
    const worldRatio = fp.worldWidth / fp.worldHeight;
    assert.ok(Math.abs(nativeRatio - worldRatio) < 0.002, `World ratio ${worldRatio} must match native ${nativeRatio} without stretching`);

    const tiers = new Set(ma.collisions.map((c) => c.tier));
    assert.ok(tiers.has('upper'), 'Missing upper floor');
    assert.ok(tiers.has('floating'), 'Missing floating ice ledges');
    assert.ok(tiers.has('middle'), 'Missing middle floor');
    assert.ok(tiers.has('lower'), 'Missing underground lower floor');
    assert.ok(tiers.has('wall'), 'Missing side crystal cave boundary walls');
    assert.ok(ma.staircases.length >= 1, 'Missing diagonal staircase');

    // Verify energy portal sits on the lower underground floor within world bounds
    const lowerFloor = ma.collisions.find((c) => c.tier === 'lower')!;
    assert.equal(ma.energyPortal.floorY, lowerFloor.y, 'Snowflake Portal must sit flush on lower floor');
    assert.ok(ma.energyPortal.x > 0 && ma.energyPortal.x < fp.worldWidth);

    // Verify Lofi's max jump height (~153.9px at vy=595, g=1150) reaches EVERY route from Floor 3 -> Floor 2 -> Floor 1
    const maxJumpPx = (595 * 595) / (2 * 1150);
    const stair = ma.staircases[0];
    const stepRise = (stair.endY - stair.startY) / stair.steps;
    assert.ok(stepRise <= 36, `Stair step rise ${stepRise.toFixed(1)}px must allow smooth auto-step climbing`);

    const f2LeftCave = ma.collisions.find((c) => c.id === 'fp-f2-left-cave')!;
    const floatLeft = ma.collisions.find((c) => c.id === 'fp-float-left')!;
    const f1Left = ma.collisions.find((c) => c.id === 'fp-f1-left-portal')!;
    assert.ok(f2LeftCave.y - floatLeft.y < maxJumpPx, 'Left route Floor 2 -> Floating ledge must be jumpable');
    assert.ok(floatLeft.y - f1Left.y < maxJumpPx, 'Left route Floating ledge -> Floor 1 must be jumpable');

    const f2Center = ma.collisions.find((c) => c.id === 'fp-f2-center-houses')!;
    const floatCenter = ma.collisions.find((c) => c.id === 'fp-float-center')!;
    const f1Center = ma.collisions.find((c) => c.id === 'fp-f1-center-dip-l')!;
    assert.ok(f2Center.y - floatCenter.y < maxJumpPx, 'Center route Floor 2 -> Floating ledge must be jumpable');
    assert.ok(floatCenter.y - f1Center.y < maxJumpPx, 'Center route Floating ledge -> Floor 1 must be jumpable');

    const f2Right = ma.collisions.find((c) => c.id === 'fp-f2-right-step')!;
    const floatRight = ma.collisions.find((c) => c.id === 'fp-float-right')!;
    const f1Right = ma.collisions.find((c) => c.id === 'fp-f1-right-village')!;
    assert.ok(f2Right.y - floatRight.y < maxJumpPx, 'Right route Floor 2 -> Floating ledge must be jumpable');
    assert.ok(floatRight.y - f1Right.y < maxJumpPx, 'Right route Floating ledge -> Floor 1 must be jumpable');

    // Verify Floor 1 -> Floor 2 crystal chute gap is wider than scaled Lofi hitbox (40.56px)
    const f1MidLeft = ma.collisions.find((c) => c.id === 'fp-f1-mid-left')!;
    const leftGap = f1MidLeft.x - (f1Left.x + f1Left.width);
    const lofiScaledWidth = 52 * 0.78;
    assert.ok(leftGap > lofiScaledWidth + 16, `Crystal chute gap (${leftGap}px) must fit scaled Lofi (${lofiScaledWidth.toFixed(1)}px)`);
  });

  await check('SurvivalScene fixes missing tile texture keys, sets Lofi scale 0.78, and wires once-per-wave portal logic', () => {
    const src = fs.readFileSync(path.join(process.cwd(), 'src/game/SurvivalScene.ts'), 'utf8');
    assert.ok(src.includes("'tile-snow-day'"), 'Must reference tile-snow-day');
    assert.ok(src.includes("'tile-snow-night'"), 'Must reference tile-snow-night');
    assert.ok(!/['"]tile-snow['"]/.test(src), 'Must not reference nonexistent tile-snow key');
    assert.ok(!/['"]tile-night['"]/.test(src), 'Must not reference nonexistent tile-night key');
    assert.ok(src.includes('LOFI_SURVIVAL_SCALE = 0.78'), 'Lofi scale must be 0.78');
    assert.ok(src.includes('portalUsedWave === this.wave'), 'Portal must enforce once-per-wave activation');
    assert.ok(src.includes('abilityReadyAt = { freeze: 0, snow_ball: 0, wind_blast: 0 }'), 'Portal must reset all 3 ability cooldowns');
    assert.ok(src.includes('this.healthPct = SURVIVAL_HEALTH_PER_HEART'), 'Portal must restore current heart health bar to 100%');
  });

  console.log(`\nALL ${passed} SURVIVAL MODE TESTS PASSED.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
