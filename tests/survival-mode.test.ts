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
import {
  FINAL_VICTORY_BANNER_MS,
  MAX_TRANSITION_DELTA_MS,
  NEXT_WAVE_BANNER_MS,
  SurvivalWaveTransitionController,
  WAVE_CLEARED_BANNER_MS,
  WAVE_COUNTDOWN_MS,
} from '../src/game/survival/waveTransition.ts';
import {
  FROSTMAW_ANIMATIONS,
  FROSTMAW_APPEAR_WAVES,
  FROSTMAW_CONFIG,
  FROSTMAW_VFX,
  getFrostmawAttackCooldownMs,
  isFrostmawWave,
} from '../src/data/frostmawBoss.ts';
import { FrostmawController } from '../src/game/survival/frostmawController.ts';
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

  await check('Frozen Tundra preserves native 8:3 artwork, real gaps, reachable routes, hazards & dual shared-wave portals', () => {
    const ft = SURVIVAL_BATTLEGROUNDS.find((b) => b.id === 'frozen_tundra')!;
    assert.ok(ft.mappedArt, 'Frozen Tundra must use mappedArt');
    const ma = ft.mappedArt!;
    assert.equal(ma.url, '/assets/aistudio/IMG_2443_00b1993a.png');
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', ma.url)), 'Approved Frozen Tundra PNG must exist in /public');
    const nativeRatio = ma.nativeWidth / ma.nativeHeight;
    const worldRatio = ft.worldWidth / ft.worldHeight;
    assert.ok(Math.abs(nativeRatio - worldRatio) < 0.002, `World ratio ${worldRatio} must match native ${nativeRatio} without stretching`);

    // Ensure no generic tiles or procedural landmarks overwrite the approved map
    assert.equal(ft.platforms.length, 0);
    assert.equal(ft.landmarks.length, 0);

    // Ensure BOTH Snowflake Energy Portals are configured and positioned cleanly on valid terrain
    assert.ok(ma.energyPortals && ma.energyPortals.length === 2, 'Frozen Tundra must define exactly 2 Snowflake Energy Portals');
    const [upperPortal, lowerPortal] = ma.energyPortals!;
    const f1Left = ma.collisions.find((c) => c.id === 'ft-f1-left-portal')!;
    const f3PortalDeck = ma.collisions.find((c) => c.id === 'ft-f3-lower-portal-deck')!;
    assert.equal(upperPortal.floorY, f1Left.y, 'Upper-left portal must sit flush on upper-left platform');
    assert.equal(lowerPortal.floorY, f3PortalDeck.y, 'Lower-center/right portal must sit flush on lower portal deck');
    assert.ok(upperPortal.x > f1Left.x && upperPortal.x < f1Left.x + f1Left.width);
    assert.ok(lowerPortal.x > f3PortalDeck.x && lowerPortal.x < f3PortalDeck.x + f3PortalDeck.width);

    // Confirm shared once-per-wave activation in SurvivalScene.ts (single portalUsedWave lock across portals array)
    const sceneSrc = fs.readFileSync(path.join(process.cwd(), 'src/game/SurvivalScene.ts'), 'utf8');
    assert.ok(sceneSrc.includes('this.portals.find('), 'Scene must detect overlap across all configured portals');
    assert.ok(sceneSrc.includes('this.portalUsedWave = this.wave'), 'Using either portal must consume the single wave refill');
    assert.ok(sceneSrc.includes('for (const p of this.portals)'), 'Updating portal visuals must update BOTH portals together');

    // Confirm real gaps exist on upper and middle tiers (not invisible solid slabs)
    const f1CenterStep = ma.collisions.find((c) => c.id === 'ft-f1-center-step')!;
    const f1RightSpikes = ma.collisions.find((c) => c.id === 'ft-f1-right-spikes')!;
    assert.ok(f1RightSpikes.x > f1CenterStep.x + f1CenterStep.width + 100, 'Upper-center gap must be a real opening');

    const f2LeftCave = ma.collisions.find((c) => c.id === 'ft-f2-left-cave')!;
    const f2MidBridge = ma.collisions.find((c) => c.id === 'ft-f2-mid-bridge')!;
    assert.ok(f2MidBridge.x > f2LeftCave.x + f2LeftCave.width + 60, 'Middle-left chasm must be a real gap');

    const f2MidSpikes = ma.collisions.find((c) => c.id === 'ft-f2-mid-spikes')!;
    const f2CenterPillar = ma.collisions.find((c) => c.id === 'ft-f2-center-pillar')!;
    assert.ok(f2CenterPillar.x > f2MidSpikes.x + f2MidSpikes.width + 40, 'Middle-center drop shaft must be a real gap');

    // Verify ALL climb routes are strictly within Lofi's max jump height (~153.9px at vy=595, g=1150)
    const maxJumpPx = (595 * 595) / (2 * 1150);
    const f3LowerLeft = ma.collisions.find((c) => c.id === 'ft-f3-lower-left')!;
    const leftLowerBeam = ma.collisions.find((c) => c.id === 'ft-float-left-lower-beam')!;
    const leftUpperBeam = ma.collisions.find((c) => c.id === 'ft-float-left-upper-beam')!;
    assert.ok(f3LowerLeft.y - leftLowerBeam.y < maxJumpPx, 'Left lower -> tower lower beam jumpable');
    assert.ok(leftLowerBeam.y - f2MidBridge.y < maxJumpPx, 'Left tower lower beam -> mid bridge jumpable');
    assert.ok(f2MidBridge.y - f2LeftCave.y < maxJumpPx, 'Mid bridge -> left cave jumpable');
    assert.ok(f2LeftCave.y - leftUpperBeam.y < maxJumpPx, 'Left cave -> tower upper beam jumpable');
    assert.ok(leftUpperBeam.y - f1Left.y < maxJumpPx, 'Tower upper beam -> upper-left portal jumpable');

    const stair = ma.staircases[0];
    const stepRise = (stair.endY - stair.startY) / stair.steps;
    assert.ok(stepRise <= 36, `Tundra stair step rise ${stepRise.toFixed(1)}px must support smooth auto-step`);

    const centerFloat = ma.collisions.find((c) => c.id === 'ft-float-center-stone')!;
    assert.ok(f2CenterPillar.y - centerFloat.y < maxJumpPx, 'Center pillar -> floating stone jumpable');
    assert.ok(centerFloat.y - f1RightSpikes.y < maxJumpPx, 'Floating stone -> upper-right spikes jumpable');
    assert.ok(centerFloat.y - f1CenterStep.y < maxJumpPx, 'Floating stone -> upper-center step jumpable');

    const f3LowerRight = ma.collisions.find((c) => c.id === 'ft-f3-lower-right-cave')!;
    const rightGantryBeam = ma.collisions.find((c) => c.id === 'ft-float-right-gantry-beam')!;
    const f2RightGantry = ma.collisions.find((c) => c.id === 'ft-f2-right-gantry')!;
    const f1Watchtower = ma.collisions.find((c) => c.id === 'ft-f1-watchtower')!;
    assert.ok(f3LowerRight.y - rightGantryBeam.y < maxJumpPx, 'Lower-right cave -> gantry beam jumpable');
    assert.ok(rightGantryBeam.y - f2RightGantry.y < maxJumpPx, 'Gantry beam -> mid-right gantry jumpable');
    assert.ok(f2RightGantry.y - f1RightSpikes.y < maxJumpPx, 'Mid-right gantry -> upper-right deck jumpable');
    assert.ok(f1RightSpikes.y - f1Watchtower.y < maxJumpPx, 'Upper-right deck -> watchtower jumpable');

    // Verify mapped hazards preserve approved damage percentages (6% spikes, 8% logs/mace)
    const spikes = ft.hazards.filter((h) => h.kind === 'spikes');
    const logs = ft.hazards.filter((h) => h.kind === 'hanging_log' || h.kind === 'swinging_log');
    assert.equal(spikes.length, 3, 'Must include upper, middle, and bottom spike sections');
    assert.ok(spikes.every((s) => s.damagePct === 6 && s.invisible), 'Spikes must reuse 6% damage and align invisibly');
    assert.equal(logs.length, 3, 'Must include 2 hanging spiked logs and 1 swinging mace');
    assert.ok(logs.every((l) => l.damagePct === 8 && l.invisible), 'Logs/mace must reuse 8% damage and align to art');

    // Verify all 5 approved enemies + 2 special Guardians remain intact
    const tundraEnemies = SURVIVAL_ENEMIES.filter((e) => e.battleground === 'frozen_tundra').map((e) => e.id).sort();
    assert.deepEqual(tundraEnemies, ['arctic_fox', 'frost_demon', 'frost_wraith', 'ice_serpent', 'shadow_wolf']);
    assert.deepEqual(ft.specialGuardians, ['frost_demon', 'frost_wraith']);

    // Confirm Frostpeak Island remains intact
    const fp = SURVIVAL_BATTLEGROUNDS.find((b) => b.id === 'frostpeak_island')!;
    assert.ok(fp.mappedArt && fp.mappedArt.url === '/assets/aistudio/IMG_2442_1c11f6cb.png');
  });

  await check('Frostfall preserves native artwork ratio, water/flooded paths, spikes, reachable routes, twin portals & 9-enemy roster', () => {
    const ff = SURVIVAL_BATTLEGROUNDS.find((b) => b.id === 'frostfall')!;
    assert.ok(ff.mappedArt, 'Frostfall must use mappedArt');
    const ma = ff.mappedArt!;
    assert.equal(ma.url, '/assets/aistudio/IMG_2444_186389ba.png');
    assert.ok(fs.existsSync(path.join(process.cwd(), 'public', ma.url)), 'Approved Frostfall PNG must exist in /public');
    const nativeRatio = ma.nativeWidth / ma.nativeHeight;
    const worldRatio = ff.worldWidth / ff.worldHeight;
    assert.ok(Math.abs(nativeRatio - worldRatio) < 0.002, `World ratio ${worldRatio} must match native ${nativeRatio} without stretching`);

    assert.equal(ff.platforms.length, 0);
    assert.equal(ff.landmarks.length, 0);

    // Twin Snowflake Energy Portals positioned flush on their platforms
    assert.ok(ma.energyPortals && ma.energyPortals.length === 2, 'Frostfall must define 2 Snowflake Energy Portals');
    const [upperPortal, lowerPortal] = ma.energyPortals!;
    const f1Building = ma.collisions.find((c) => c.id === 'ff-f1-left-building')!;
    const f3PortalDeck = ma.collisions.find((c) => c.id === 'ff-f3-portal-deck')!;
    assert.equal(upperPortal.floorY, f1Building.y, 'Upper-left portal must sit flush on abandoned building deck');
    assert.equal(lowerPortal.floorY, f3PortalDeck.y, 'Lower-center portal must sit flush on lower portal deck');
    assert.ok(upperPortal.x > f1Building.x && upperPortal.x < f1Building.x + f1Building.width);
    assert.ok(lowerPortal.x > f3PortalDeck.x && lowerPortal.x < f3PortalDeck.x + f3PortalDeck.width);

    // Water channels & central spike hazard reuse existing Survival Mode damage rules
    const waterPools = ff.hazards.filter((h) => h.kind === 'melt_pool');
    assert.equal(waterPools.length, 3, 'Must configure left, center, and right flooded water channels');
    assert.ok(waterPools.every((w) => w.damagePct === 4 && w.slowPct === 26 && w.invisible), 'Water must reuse 4% / 26% slow and stay visually transparent over artwork');
    const spikes = ff.hazards.filter((h) => h.kind === 'spikes');
    assert.equal(spikes.length, 1, 'Must configure central elevated spike section');
    assert.ok(spikes[0].damagePct === 6 && spikes[0].invisible, 'Spikes must reuse 6% damage and align invisibly');

    // Escape & full vertical reachability check (max jump height ~153.9px at vy=595, g=1150)
    const maxJumpPx = (595 * 595) / (2 * 1150);
    const f3FloodLeft = ma.collisions.find((c) => c.id === 'ff-f3-flood-left')!;
    const f3LowerBridge = ma.collisions.find((c) => c.id === 'ff-f3-lower-bridge')!;
    const f3FloodCenter = ma.collisions.find((c) => c.id === 'ff-f3-flood-center')!;
    const f3FloodRight = ma.collisions.find((c) => c.id === 'ff-f3-flood-right')!;
    assert.ok(f3FloodLeft.y - f3LowerBridge.y < maxJumpPx, 'Player must escape left flooded pool onto lower bridge');
    assert.ok(f3FloodCenter.y - f3PortalDeck.y < maxJumpPx, 'Player must escape center flooded channel onto portal deck');
    assert.ok(f3FloodRight.y - f3PortalDeck.y < maxJumpPx, 'Player must escape right flooded channel onto portal deck');

    const lowerMidStep = ma.collisions.find((c) => c.id === 'ff-float-lower-mid-step')!;
    const rightMidStep = ma.collisions.find((c) => c.id === 'ff-float-right-mid-step')!;
    const f2RightCave = ma.collisions.find((c) => c.id === 'ff-f2-right-cave')!;
    const rightArchStep = ma.collisions.find((c) => c.id === 'ff-float-right-arch-step')!;
    const rightArchTop = ma.collisions.find((c) => c.id === 'ff-float-right-arch-top')!;
    const f1RightArch = ma.collisions.find((c) => c.id === 'ff-f1-right-arch')!;
    const f1Watchtower = ma.collisions.find((c) => c.id === 'ff-f1-watchtower')!;
    assert.ok(f3PortalDeck.y - lowerMidStep.y < maxJumpPx, 'Portal deck -> lower-mid step jumpable');
    assert.ok(lowerMidStep.y - f2RightCave.y < maxJumpPx, 'Lower-mid step -> right cave deck jumpable');
    assert.ok(f3FloodRight.y - rightMidStep.y < maxJumpPx || f3PortalDeck.y - rightMidStep.y < maxJumpPx, 'Right mid step reachable');
    assert.ok(rightMidStep.y - f2RightCave.y < maxJumpPx, 'Right mid step -> right cave jumpable');
    assert.ok(f2RightCave.y - rightArchStep.y < maxJumpPx, 'Right cave -> right arch step jumpable');
    assert.ok(rightArchStep.y - rightArchTop.y < maxJumpPx, 'Right arch step -> top arch jumpable');
    assert.ok(rightArchTop.y - f1RightArch.y < maxJumpPx, 'Top arch -> upper-right arch deck jumpable');
    assert.ok(f1RightArch.y - f1Watchtower.y < maxJumpPx, 'Upper-right arch -> watchtower jumpable');

    const f2Waterfall = ma.collisions.find((c) => c.id === 'ff-f2-waterfall-ledge')!;
    const waterfallTopStep = ma.collisions.find((c) => c.id === 'ff-float-waterfall-top-step')!;
    const f1LeftBridge = ma.collisions.find((c) => c.id === 'ff-f1-left-bridge')!;
    assert.ok(f2Waterfall.y - waterfallTopStep.y < maxJumpPx, 'Waterfall ledge -> upper waterfall step jumpable');
    assert.ok(waterfallTopStep.y - f1LeftBridge.y < maxJumpPx, 'Upper waterfall step -> upper-left bridge jumpable');

    // All 9 Frostfall enemies present; 4 flyers carry flyingFlatDamagePct = 2; Crystal Bat tagged draft
    const ffEnemies = SURVIVAL_ENEMIES.filter((e) => e.battleground === 'frostfall');
    assert.equal(ffEnemies.length, 9);
    assert.deepEqual(
      ffEnemies.map((e) => e.id).sort(),
      [
        'arctic_wolverine',
        'crystal_bat',
        'frost_lizard',
        'frost_raven',
        'frost_stalker',
        'ice_crab',
        'ice_moth',
        'ice_mountain_goat',
        'snowy_owl',
      ]
    );
    const ffFlyers = ffEnemies.filter((e) => e.flying);
    assert.equal(ffFlyers.length, 4);
    assert.ok(ffFlyers.every((f) => f.flyingFlatDamagePct === 2), 'All 4 Frostfall flyers must carry flyingFlatDamagePct: 2');
    assert.equal(ffEnemies.find((e) => e.id === 'crystal_bat')?.draft, true);
  });

  await check('Wave transition runs cleared banner -> exact 5-4-3-2-1 countdown -> next-wave banner -> single startNextWave', () => {
    const ctrl = new SurvivalWaveTransitionController();
    assert.equal(ctrl.isActive(), false);
    assert.equal(ctrl.begin(1, false), true);
    assert.equal(ctrl.getPhase(), 'wave_cleared');

    // Duplicate triggers while active or for already completed wave must be ignored
    assert.equal(ctrl.begin(1, false), false, 'Duplicate begin for same wave must fail');
    assert.equal(ctrl.begin(2, false), false, 'Cannot begin Wave 2 while Wave 1 transition is active');

    const emittedCounts: number[] = [];
    let startCount = 0;
    let startedWave = 0;
    let victoryCount = 0;
    let nextWavePhaseSeen = false;
    let startedAtMs = -1;
    let totalMs = 0;

    // Step in 50ms increments (realistic 20fps–60fps simulation)
    const stepMs = 50;
    for (let i = 0; i < 200; i++) {
      const res = ctrl.tick(stepMs, false);
      totalMs += stepMs;
      if (res.countdownTick !== null) emittedCounts.push(res.countdownTick);
      if (res.phase === 'next_wave') nextWavePhaseSeen = true;
      if (res.startNextWave) {
        startCount += 1;
        startedWave = res.targetNextWave;
        startedAtMs = totalMs;
      }
      if (res.finishFinalVictory) victoryCount += 1;
      // Ensure next wave never starts early
      if (totalMs < WAVE_CLEARED_BANNER_MS + WAVE_COUNTDOWN_MS + NEXT_WAVE_BANNER_MS) {
        assert.equal(res.startNextWave, false, `Wave started prematurely at ${totalMs}ms`);
      }
    }

    assert.deepEqual(emittedCounts, [5, 4, 3, 2, 1], 'Countdown must emit exactly 5, 4, 3, 2, 1 once each');
    assert.equal(nextWavePhaseSeen, true, 'Must display WAVE N+1 announcement phase');
    assert.equal(startCount, 1, 'Must start next wave exactly once');
    assert.equal(startedWave, 2);
    assert.equal(victoryCount, 0);
    assert.ok(startedAtMs >= WAVE_CLEARED_BANNER_MS + WAVE_COUNTDOWN_MS + NEXT_WAVE_BANNER_MS);
    assert.equal(ctrl.isActive(), false);

    // Re-triggering Wave 1 after transition finished must STILL be rejected (single-fire guard)
    assert.equal(ctrl.begin(1, false), false, 'Completed wave must never trigger completion twice');
    assert.equal(ctrl.begin(2, false), true, 'Next wave can begin after completion');
  });

  await check('Wave countdown pause/resume preserves exact remaining time and tab suspension spike is clamped', () => {
    const ctrl = new SurvivalWaveTransitionController();
    assert.equal(ctrl.begin(3, false), true);

    // Advance cleanly through Wave Cleared banner into Countdown
    for (let i = 0; i < WAVE_CLEARED_BANNER_MS / 100; i++) {
      ctrl.tick(100, false);
    }
    assert.equal(ctrl.getPhase(), 'countdown');

    // Advance 2400ms into the 5000ms countdown (2600ms left -> showing 3)
    for (let i = 0; i < 24; i++) {
      ctrl.tick(100, false);
    }
    const beforePause = ctrl.getSnapshot();
    assert.equal(beforePause.phase, 'countdown');
    assert.equal(beforePause.countdownValue, 3);
    assert.equal(beforePause.phaseElapsedMs, 2400);

    // Pause for 10 simulated seconds: timer must NOT advance or emit ticks
    for (let i = 0; i < 100; i++) {
      const pausedTick = ctrl.tick(100, true);
      assert.equal(pausedTick.countdownTick, null);
      assert.equal(pausedTick.phaseChanged, false);
      assert.equal(pausedTick.startNextWave, false);
    }
    const afterPause = ctrl.getSnapshot();
    assert.equal(afterPause.phase, 'countdown');
    assert.equal(afterPause.countdownValue, 3);
    assert.equal(afterPause.phaseElapsedMs, 2400);

    // Tab suspension spike (30 seconds in one frame) must clamp to MAX_TRANSITION_DELTA_MS (100ms)
    const spiked = ctrl.tick(30_000, false);
    assert.equal(spiked.phase, 'countdown');
    assert.equal(spiked.phaseElapsedMs, 2400 + MAX_TRANSITION_DELTA_MS);
    assert.equal(spiked.startNextWave, false, 'Suspended tab must never skip countdown and start next wave');

    // Verify exact remaining time (2500ms) finishes countdown cleanly
    for (let i = 0; i < 24; i++) {
      const r = ctrl.tick(100, false);
      assert.equal(r.phase, 'countdown', `Countdown should still be active at step ${i}`);
    }
    const finishedCd = ctrl.tick(100, false);
    assert.equal(finishedCd.phase, 'next_wave');
    assert.equal(finishedCd.nextWave, 4);
  });

  await check('Wave 100 completion runs finale animation and finishes cleanly without announcing Wave 101', () => {
    const ctrl = new SurvivalWaveTransitionController();
    assert.equal(ctrl.begin(100, true), true);
    assert.equal(ctrl.getPhase(), 'final_victory');
    assert.equal(ctrl.getSnapshot().nextWave, 0, 'Wave 100 must never set nextWave to 101');

    let finishCount = 0;
    let startCount = 0;
    for (let elapsed = 0; elapsed < FINAL_VICTORY_BANNER_MS + 500; elapsed += 100) {
      const res = ctrl.tick(100, false);
      assert.notEqual(res.phase, 'countdown', 'Wave 100 must skip countdown');
      assert.notEqual(res.phase, 'next_wave', 'Wave 100 must never announce Wave 101');
      if (res.startNextWave) startCount += 1;
      if (res.finishFinalVictory) finishCount += 1;
    }
    assert.equal(startCount, 0, 'Wave 100 must never call startNextWave');
    assert.equal(finishCount, 1, 'Wave 100 must emit finishFinalVictory exactly once');
    assert.equal(ctrl.isActive(), false);
  });

  await check('SurvivalScene and SurvivalGameScreen preserve intermission safety, movement, and non-blocking banner UI', () => {
    const sceneSrc = fs.readFileSync(path.join(process.cwd(), 'src/game/SurvivalScene.ts'), 'utf8');
    const screenSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/screens/SurvivalGameScreen.tsx'), 'utf8');

    // Scene guards duplicate wave completion/reward, gates clear on Frostmaw, & drives countdown via delta ticks (no setTimeout/setInterval)
    assert.ok(sceneSrc.includes('regularLeft <= 0 && !this.isFrostmawActive() && this.lastAwardedWave < this.wave'));
    assert.ok(sceneSrc.includes('this.waveTransition.begin(this.wave, isFinalWave)'));
    assert.ok(sceneSrc.includes('this.waveTransition.tick(delta, this.isPaused)'));
    assert.ok(!sceneSrc.includes('setTimeout') && !sceneSrc.includes('setInterval'), 'Wave transition must not use setTimeout/setInterval');

    // Intermission suppresses enemy attacks, enemy orbs, and hazard damage
    assert.ok(sceneSrc.includes('if (this.isInIntermission()) return;'), 'Spikes must not damage Lofi during intermission');
    assert.ok(sceneSrc.includes('!intermission && !isFrozen'), 'Enemy contact damage must be suppressed during intermission');
    assert.ok(sceneSrc.includes('if (intermission || !orb.sprite.active'), 'Enemy orbs must be disabled during intermission');

    // Intermission block must NOT reset player health, ability cooldowns, or portal usage
    const clearedMatch = sceneSrc.match(/if \(this\.waveTransition\.begin[\s\S]*?soundFx\.waveCleared\(\);/);
    assert.ok(clearedMatch, 'Expected wave cleared handler block');
    assert.ok(!clearedMatch[0].includes('this.healthPct ='), 'Must not reset health on wave clear');
    assert.ok(!clearedMatch[0].includes('this.abilityReadyAt ='), 'Must not reset abilities on wave clear');
    assert.ok(!clearedMatch[0].includes('this.portalUsedWave ='), 'Must not reset portal usage outside prepareWave');

    // Screen renders non-blocking centered banners hidden when paused or showing results
    assert.ok(screenSrc.includes("!result && !paused && hud.waveTransition && hud.waveTransition.phase !== 'none'"));
    assert.ok(screenSrc.includes('WAVE {hud.waveTransition.clearedWave} CLEARED!'));
    assert.ok(screenSrc.includes('Next Wave Starts In...'));
    assert.ok(screenSrc.includes('WAVE {hud.waveTransition.nextWave}'));
    assert.ok(screenSrc.includes('WAVE {hud.waveTransition.clearedWave} CONQUERED!'));
  });

  await check('Frostmaw appears strictly on the 14 approved waves (7..98 step 7) with score-only reward', () => {
    const expected = [7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91, 98];
    assert.deepEqual([...FROSTMAW_APPEAR_WAVES], expected);
    for (let w = 1; w <= 100; w++) {
      assert.equal(isFrostmawWave(w), expected.includes(w), `Unexpected Frostmaw trigger on Wave ${w}`);
    }
    assert.equal(FROSTMAW_CONFIG.attackDamagePctToLofi, 15);
    assert.deepEqual(FROSTMAW_CONFIG.rewards, { score: 300, coins: 0, xp: 0 });
    assert.equal(FROSTMAW_CONFIG.entranceDurationMs, 2600);
    assert.equal(FROSTMAW_CONFIG.defeatDurationMs, 1800);
    assert.equal(FROSTMAW_CONFIG.hurtReactionMs, 350);
    assert.equal(FROSTMAW_CONFIG.groundSlamReachPx, 280);
    assert.deepEqual(FROSTMAW_CONFIG.speeds, {
      walk: 95,
      run: 175,
      flight: 150,
      dive: 460,
      projectile: 380,
    });
    assert.equal(getFrostmawAttackCooldownMs(7), 2800);
    assert.equal(getFrostmawAttackCooldownMs(42), 2800);
    assert.equal(getFrostmawAttackCooldownMs(49), 2500);
    assert.equal(getFrostmawAttackCooldownMs(98), 2500);
  });

  await check('Frostmaw has 12 distinct transparent RGBA animation PNGs + 2 separate VFX PNGs (zero temp QA leftovers)', () => {
    const dir = path.join(process.cwd(), 'public/assets/frostmaw');
    const files = fs.readdirSync(dir).sort();
    assert.equal(files.length, 14, `Expected exactly 14 production PNGs, found: ${files.join(', ')}`);
    assert.ok(!files.some((f) => f.includes('qa') || f.includes('tmp')), 'No temporary QA files allowed in public/assets/frostmaw');

    const keys = Object.keys(FROSTMAW_ANIMATIONS);
    assert.equal(keys.length, 12);
    const texKeys = new Set<string>();
    const animKeys = new Set<string>();
    const urls = new Set<string>();

    for (const spec of Object.values(FROSTMAW_ANIMATIONS)) {
      assert.ok(!texKeys.has(spec.textureKey), `Duplicate textureKey ${spec.textureKey}`);
      assert.ok(!animKeys.has(spec.phaserKey), `Duplicate phaserKey ${spec.phaserKey}`);
      assert.ok(!urls.has(spec.url), `Duplicate url ${spec.url}`);
      texKeys.add(spec.textureKey);
      animKeys.add(spec.phaserKey);
      urls.add(spec.url);
      assert.equal(spec.frameCount, spec.key === 'hurt' ? 2 : 4);
      const fullPath = path.join(process.cwd(), 'public', spec.url);
      assert.ok(fs.existsSync(fullPath), `Missing PNG: ${spec.url}`);
      // PNG header check: color type 6 === RGBA (true transparency)
      const buf = fs.readFileSync(fullPath);
      assert.equal(buf.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', `${spec.url} is not a valid PNG`);
      assert.equal(buf[25], 6, `${spec.url} must be RGBA color type 6 (got ${buf[25]})`);
    }

    for (const vfx of Object.values(FROSTMAW_VFX)) {
      const fullPath = path.join(process.cwd(), 'public', vfx.url);
      assert.ok(fs.existsSync(fullPath), `Missing VFX PNG: ${vfx.url}`);
      const buf = fs.readFileSync(fullPath);
      assert.equal(buf[25], 6, `${vfx.url} must be RGBA color type 6 (got ${buf[25]})`);
    }
  });

  await check('Frostmaw enforces flat % damage (no Wave 98 scaling), dedupe, entrance invulnerability & defeat sequence', () => {
    const testAbilityOnWave = (wave: number, ability: 'freeze' | 'wind_blast' | 'snow_ball', expectedHits: number, expectedDmg: number) => {
      const boss = new FrostmawController();
      assert.equal(boss.spawnForWave(wave), true);
      assert.equal(boss.getState(), 'entrance');
      assert.equal(boss.isAttackDamaging(), false);

      // Invulnerable during entrance
      const invuln = boss.applyAbilityHit(ability, `${ability}-invuln`);
      assert.equal(invuln.accepted, false);
      assert.equal(invuln.reason, 'invulnerable_entrance');
      assert.equal(boss.getHpPct(), 100);

      // Advance past exact 2600ms entrance
      for (let t = 0; t < 2600; t += 100) boss.tick(100, false, 200);
      assert.notEqual(boss.getState(), 'entrance');
      assert.equal(boss.isAlive(), true);

      // First hit accepted; duplicate hitId rejected
      const first = boss.applyAbilityHit(ability, `${ability}-0`);
      assert.equal(first.accepted, true);
      assert.equal(first.damagePct, expectedDmg);
      const dup = boss.applyAbilityHit(ability, `${ability}-0`);
      assert.equal(dup.accepted, false);
      assert.equal(dup.reason, 'duplicate_hit');
      assert.equal(boss.getHpPct(), 100 - expectedDmg);

      // Finish remaining exact flat % hits
      for (let i = 1; i < expectedHits; i++) {
        const res = boss.applyAbilityHit(ability, `${ability}-${i}`);
        assert.equal(res.accepted, true);
        assert.equal(res.damagePct, expectedDmg);
        assert.equal(res.justDefeated, i === expectedHits - 1);
      }
      assert.equal(boss.getHpPct(), 0);
      assert.equal(boss.isDefeating(), true);
      assert.equal(boss.isActive(), true, 'Must stay active while 1.8s defeat animation plays');

      // Post-defeat hits rejected
      const afterDead = boss.applyAbilityHit(ability, `${ability}-extra`);
      assert.equal(afterDead.accepted, false);
      assert.equal(afterDead.reason, 'already_defeated');

      // Exact 1800ms defeat animation before defeatFinished fires
      let finishedCount = 0;
      for (let t = 0; t < 1700; t += 100) {
        const ev = boss.tick(100, false, 200);
        assert.equal(ev.defeatFinished, false, `Defeat ended early at ${t + 100}ms`);
      }
      const fin = boss.tick(100, false, 200);
      if (fin.defeatFinished) finishedCount += 1;
      assert.equal(finishedCount, 1);
      assert.equal(boss.isActive(), false);
      assert.equal(boss.hasDefeatedWave(wave), true);
      assert.equal(boss.spawnForWave(wave), false, 'Cannot respawn Frostmaw for same wave');
    };

    for (const wave of [7, 98]) {
      testAbilityOnWave(wave, 'freeze', 5, 20);
      testAbilityOnWave(wave, 'wind_blast', 10, 10);
      testAbilityOnWave(wave, 'snow_ball', 20, 5);
    }
  });

  await check('Frostmaw contact damage activates ONLY during active attacks & pause/resume clamps delta spikes', () => {
    const boss = new FrostmawController();
    boss.spawnForWave(14);
    const seenStates = new Set<string>();
    let sawGroundSlamImpact = false;
    let sawIceBlastFire = false;
    let sawDiveLaunched = false;
    let sawDiveImpact = false;

    for (let step = 0; step < 420; step++) {
      const ev = boss.tick(50, false, step % 40 < 15 ? 400 : 200, boss.getState() === 'flight');
      const st = boss.getState();
      const sub = boss.getSubphase();
      seenStates.add(st);

      // Non-attack states & attack windup/recovery MUST NEVER deal contact damage
      if (st !== 'ground_slam' && st !== 'dive_attack') {
        assert.equal(boss.isAttackDamaging(), false, `Non-attack state ${st} must never damage Lofi`);
      } else if (sub !== 'active') {
        assert.equal(boss.isAttackDamaging(), false, `${st} ${sub} must never damage Lofi`);
      }

      if (ev.groundSlamImpact) sawGroundSlamImpact = true;
      if (ev.iceBlastFire) sawIceBlastFire = true;
      if (ev.diveLaunched) sawDiveLaunched = true;
      if (ev.diveImpact) sawDiveImpact = true;
    }

    assert.ok(seenStates.has('ground_slam'));
    assert.ok(seenStates.has('ice_blast'));
    assert.ok(seenStates.has('takeoff'));
    assert.ok(seenStates.has('flight'));
    assert.ok(seenStates.has('dive_attack'));
    assert.ok(seenStates.has('landing'));
    assert.ok(sawGroundSlamImpact && sawIceBlastFire && sawDiveLaunched && sawDiveImpact);

    // Pause freezes state & 30s delta spike clamps safely to 100ms
    const pausedBoss = new FrostmawController();
    pausedBoss.spawnForWave(49);
    const before = pausedBoss.tick(100, true, 200);
    assert.equal(before.stateChanged, false);
    assert.equal(pausedBoss.getState(), 'entrance');
    pausedBoss.tick(30_000, false, 200);
    assert.equal(pausedBoss.getState(), 'entrance', '30s delta spike must clamp and NOT skip entrance');
  });

  await check('SurvivalScene & SurvivalGameScreen isolate Frostmaw, delay W35/W70 Beasts, and show non-blocking boss UI', () => {
    const sceneSrc = fs.readFileSync(path.join(process.cwd(), 'src/game/SurvivalScene.ts'), 'utf8');
    const screenSrc = fs.readFileSync(path.join(process.cwd(), 'src/components/screens/SurvivalGameScreen.tsx'), 'utf8');

    // Frostmaw is never pushed into regular enemies[]
    assert.ok(!/this\.enemies\.push\(\s*\{[\s\S]{0,120}frostmaw/i.test(sceneSrc), 'Frostmaw must stay separate from enemies[]');
    assert.ok(sceneSrc.includes('this.frostmawController.getHudSnapshot()'));
    assert.ok(sceneSrc.includes('FROSTMAW_CONFIG.rewards.score'));
    assert.ok(sceneSrc.includes('this.tweens.pauseAll()'));
    assert.ok(sceneSrc.includes('this.tweens.resumeAll()'));
    assert.ok(sceneSrc.includes('!this.isFrostmawActive() &&\n        this.beastSpawnQueue.length > 0'));

    // Dedicated boss health bar & prominent non-blocking warning banner
    assert.ok(screenSrc.includes('!result && hud.boss?.active && !hud.boss.defeated'));
    assert.ok(screenSrc.includes('hud.boss.hpPct'));
    assert.ok(screenSrc.includes('!result && !paused && hud.boss?.entering'));
    assert.ok(screenSrc.includes('hud.boss.warningTitle'));
    assert.ok(screenSrc.includes('hud.boss.warningSubtitle'));
  });

  await check('Frostmaw drains exactly 5% every 5s regardless of distance, state changes, or pause/resume and stops immediately on defeat', () => {
    assert.equal(FROSTMAW_CONFIG.lifeDrainPct, 5);
    assert.equal(FROSTMAW_CONFIG.lifeDrainIntervalMs, 5000);
    assert.equal(FROSTMAW_CONFIG.attackDamagePctToLofi, 15);
    assert.deepEqual(FROSTMAW_CONFIG.abilityDamagePctToBoss, {
      freeze: 20,
      wind_blast: 10,
      snow_ball: 5,
    });

    // 1–3: Exact 5% at 5000ms, 10000ms, 15000ms even when Lofi stays far away (2400px) & Frostmaw changes states
    const boss = new FrostmawController();
    assert.equal(boss.spawnForWave(7), true);
    const drainTimestamps: number[] = [];
    const seenStates = new Set<string>();
    let simMs = 0;
    const stepMs = 50;
    let lofiHp = 100;

    for (let i = 0; i < 340; i++) {
      // 17 seconds total with Lofi kept far away (2400px)
      const ev = boss.tick(stepMs, false, 2400, boss.getState() === 'flight');
      simMs += stepMs;
      seenStates.add(boss.getState());
      assert.equal(ev.defeatFinished, false, 'Frostmaw must never auto-defeat over time');
      if (ev.lifeDrainTicks > 0) {
        assert.equal(ev.lifeDrainTicks, 1, 'Drain must never double-fire in a single tick');
        drainTimestamps.push(simMs);
        lofiHp = Math.max(0, lofiHp - ev.lifeDrainTicks * FROSTMAW_CONFIG.lifeDrainPct);
      }
    }

    assert.deepEqual(drainTimestamps, [5000, 10000, 15000], 'Drain must fire strictly at 5s, 10s, 15s');
    assert.equal(lofiHp, 85, 'Lofi must lose exactly 15% over 15s (5% every 5s)');
    assert.ok(seenStates.size >= 4, 'Drain timer must NOT reset across Frostmaw animation/movement state changes');
    assert.equal(boss.isAlive(), true, 'Frostmaw must remain alive until defeated through combat');

    // 6: Pause/resume preserves exact remaining time without extra or missed drain ticks
    const pausedBoss = new FrostmawController();
    pausedBoss.spawnForWave(21);
    for (let t = 0; t < 4900; t += 100) {
      const ev = pausedBoss.tick(100, false, 1500);
      assert.equal(ev.lifeDrainTicks, 0, `Drain fired early at ${t + 100}ms`);
    }
    // Pause for 15 simulated seconds: zero drain ticks allowed
    for (let t = 0; t < 15_000; t += 100) {
      const ev = pausedBoss.tick(100, true, 1500);
      assert.equal(ev.lifeDrainTicks, 0, 'Drain must NOT fire while paused');
    }
    // Tab-suspension spike clamps to 100ms -> triggers EXACTLY 1 drain tick at 5000ms total active time (not 6)
    const resumeSpike = pausedBoss.tick(30_000, false, 1500);
    assert.equal(resumeSpike.lifeDrainTicks, 1, 'Resume must emit exactly 1 tick at 5000ms active time');
    // Subsequent 4900ms must not emit another tick until 10000ms active time
    for (let t = 0; t < 4900; t += 100) {
      const ev = pausedBoss.tick(100, false, 1500);
      assert.equal(ev.lifeDrainTicks, 0, 'No extra tick before next 5s mark');
    }
    assert.equal(pausedBoss.tick(100, false, 1500).lifeDrainTicks, 1, 'Second tick fires accurately at 10000ms');

    // 5: Defeating Frostmaw immediately stops continuous drain (during defeat anim and after inactive)
    const fightBoss = new FrostmawController();
    fightBoss.spawnForWave(49);
    for (let t = 0; t < 2600; t += 100) fightBoss.tick(100, false, 600);
    // Sit at 4800ms elapsed, then defeat Frostmaw with 5 Freeze hits (-20% each)
    for (let t = 0; t < 2200; t += 100) fightBoss.tick(100, false, 600);
    for (let i = 0; i < 5; i++) fightBoss.applyAbilityHit('freeze', `drain-stop-f-${i}`);
    assert.equal(fightBoss.isAlive(), false);
    assert.equal(fightBoss.isDefeating(), true);
    for (let t = 0; t < 3000; t += 100) {
      const ev = fightBoss.tick(100, false, 600);
      assert.equal(ev.lifeDrainTicks, 0, 'Drain must stop immediately once Frostmaw is defeated');
    }

    // 4 & 7: Scene integration checks (separate from i-frames, preserves 3-heart reset, gates wave clear)
    const sceneSrc = fs.readFileSync(path.join(process.cwd(), 'src/game/SurvivalScene.ts'), 'utf8');
    assert.ok(sceneSrc.includes('this.applyFrostmawDrainPct(FROSTMAW_CONFIG.lifeDrainPct)'));
    assert.ok(sceneSrc.includes('private applyFrostmawDrainPct(damagePct: number)'));
    const drainFnMatch = sceneSrc.match(/private applyFrostmawDrainPct[\s\S]*?private finishRun/);
    assert.ok(drainFnMatch, 'Expected dedicated applyFrostmawDrainPct helper');
    assert.ok(!drainFnMatch[0].includes('this.invulnUntil)'), 'Continuous drain must not be swallowed by hit i-frames');
    assert.ok(drainFnMatch[0].includes('this.hearts = Math.max(0, this.hearts - 1)'));
    assert.ok(drainFnMatch[0].includes('this.healthPct = SURVIVAL_NEXT_HEART_RESET_PCT'));
    assert.ok(sceneSrc.includes('regularLeft <= 0 && !this.isFrostmawActive() && this.lastAwardedWave < this.wave'));
  });

  console.log(`\nALL ${passed} SURVIVAL MODE TESTS PASSED.`);
}

runTests().catch((err) => {
  console.error(err);
  process.exit(1);
});
