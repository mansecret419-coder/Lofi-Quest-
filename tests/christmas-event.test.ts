import assert from 'node:assert/strict';
import test from 'node:test';
import {
  CHRISTMAS_EVENT_ARENA,
  CHRISTMAS_EVENT_CLUES,
  CHRISTMAS_EVENT_GIFTS,
  CHRISTMAS_EVENT_SCENES,
  CHRISTMAS_EVENT_WORLD_WIDTH,
  getSceneForX,
} from '../src/data/christmasEvent.ts';
import { STORY_LEVELS, RESCUE_LEVELS } from '../src/data/levels.ts';
import {
  CHRISTMAS_EVENT_STORAGE_KEY,
  createDefaultChristmasEventProgress,
  recordChristmasEventCompletion,
  recordChristmasEventSceneReached,
} from '../src/services/storage/christmasEventSave.ts';

test('Exactly 3 continuous scenes on one extra-wide Frozen Tundra map', () => {
  assert.equal(CHRISTMAS_EVENT_SCENES.length, 3);
  assert.equal(CHRISTMAS_EVENT_SCENES[0].startX, 0);
  assert.equal(CHRISTMAS_EVENT_SCENES[0].endX, CHRISTMAS_EVENT_SCENES[1].startX);
  assert.equal(CHRISTMAS_EVENT_SCENES[1].endX, CHRISTMAS_EVENT_SCENES[2].startX);
  assert.equal(CHRISTMAS_EVENT_SCENES[2].endX, CHRISTMAS_EVENT_WORLD_WIDTH);

  assert.equal(getSceneForX(100).scene, 1);
  assert.equal(getSceneForX(2200).scene, 2);
  assert.equal(getSceneForX(4400).scene, 3);
  assert.equal(getSceneForX(6500).scene, 3);
});

test('Scene 1 clues, Scene 3 sequential bosses, and approved ability damage ratios', () => {
  assert.equal(CHRISTMAS_EVENT_CLUES.length, 3);
  assert.ok(CHRISTMAS_EVENT_GIFTS.length >= 1);
  assert.deepEqual(CHRISTMAS_EVENT_ARENA.bossOrder, ['frostpeak-sentinel', 'tundra-behemoth']);
  assert.deepEqual(CHRISTMAS_EVENT_ARENA.abilityDamagePct, {
    freeze: 20,
    wind_blast: 10,
    snow_ball: 5,
  });
  // Existing Story Mode 15-level campaign and Rescue Mode remain untouched
  assert.equal(STORY_LEVELS.length, 15);
  assert.ok(RESCUE_LEVELS.length >= 1);
});

test('Separate event save blocks incomplete clears and prevents duplicate reward grants', () => {
  assert.notEqual(CHRISTMAS_EVENT_STORAGE_KEY, 'lofi_quest_save_v1');

  let prog = createDefaultChristmasEventProgress();
  prog = recordChristmasEventSceneReached(prog, 2, ['sleigh', 'footprints', 'gear']);
  assert.equal(prog.highestSceneReached, 2);
  assert.equal(prog.cluesFound.length, 3);

  // Incomplete boss defeat MUST NOT mark event complete
  const partial = recordChristmasEventCompletion(prog, {
    durationSec: 120,
    giftsFound: 3,
    cluesFound: ['sleigh', 'footprints', 'gear'],
    sentinelDefeated: true,
    behemothDefeated: false,
    santaFreed: false,
  });
  assert.equal(partial.newlyCompleted, false);
  assert.equal(partial.progress.completed, false);
  assert.equal(partial.progress.rewardGranted, false);

  // First full rescue grants completion once
  const firstClear = recordChristmasEventCompletion(prog, {
    durationSec: 185,
    giftsFound: 5,
    cluesFound: ['sleigh', 'footprints', 'gear'],
    sentinelDefeated: true,
    behemothDefeated: true,
    santaFreed: true,
  });
  assert.equal(firstClear.newlyCompleted, true);
  assert.equal(firstClear.progress.completed, true);
  assert.equal(firstClear.progress.rewardGranted, true);

  // Replay / reload MUST NOT grant duplicate rewards
  const replay = recordChristmasEventCompletion(firstClear.progress, {
    durationSec: 150,
    giftsFound: 7,
    cluesFound: ['sleigh', 'footprints', 'gear'],
    sentinelDefeated: true,
    behemothDefeated: true,
    santaFreed: true,
  });
  assert.equal(replay.newlyCompleted, false);
  assert.equal(replay.progress.bestDurationSec, 150);
  assert.equal(replay.progress.bestGiftsFound, 7);
});

test('Scene 1 clues stay inside Scene 1 and Scene 3 boss layout prevents skipping Santa', () => {
  const scene1 = CHRISTMAS_EVENT_SCENES[0];
  for (const clue of CHRISTMAS_EVENT_CLUES) {
    assert.ok(clue.x > scene1.startX && clue.x < scene1.endX, `Clue ${clue.id} must be inside Scene 1`);
  }
  assert.ok(CHRISTMAS_EVENT_ARENA.gateX < CHRISTMAS_EVENT_ARENA.behemothSleepX);
  assert.ok(CHRISTMAS_EVENT_ARENA.behemothSleepX < CHRISTMAS_EVENT_ARENA.cageX);
  assert.ok(CHRISTMAS_EVENT_ARENA.cageX < CHRISTMAS_EVENT_ARENA.sentinelStartX);
});

test('Christmas Event uses multi-stomp boss combat, has no ability buttons, and removes old Rescue event files', async () => {
  const fs = await import('node:fs');

  // Multiple stomps required on both large beasts
  const sentinelDmg = Math.max(1, Math.round((CHRISTMAS_EVENT_ARENA.sentinelMaxHp * CHRISTMAS_EVENT_ARENA.stompDamagePct) / 100));
  const behemothDmg = Math.max(1, Math.round((CHRISTMAS_EVENT_ARENA.behemothMaxHp * CHRISTMAS_EVENT_ARENA.stompDamagePct) / 100));
  assert.ok(Math.ceil(CHRISTMAS_EVENT_ARENA.sentinelMaxHp / sentinelDmg) > 1);
  assert.ok(Math.ceil(CHRISTMAS_EVENT_ARENA.behemothMaxHp / behemothDmg) > 1);

  // Ability buttons removed from Christmas Event HUD only
  const screenSrc = fs.readFileSync('src/components/screens/ChristmasEventScreen.tsx', 'utf8');
  assert.doesNotMatch(screenSrc, /FREEZE|WIND|SNOW|SURVIVAL_ABILITIES/);
  assert.doesNotMatch(screenSrc, /Wind Blast|Snow Ball|Breeze/);

  // Christmas Event scene uses stomp-only combat (no ability casting or snowball firing)
  const sceneSrc = fs.readFileSync('src/game/ChristmasEventScene.ts', 'utf8');
  assert.doesNotMatch(sceneSrc, /castAbility|updateSnowballs|SURVIVAL_ABILITIES/);

  // Shared survival abilities remain intact outside Christmas Event
  assert.ok(fs.existsSync('src/data/survivalConfig.ts'));
  assert.ok(fs.existsSync('src/components/screens/SurvivalGameScreen.tsx'));
  assert.ok(fs.existsSync('src/game/SurvivalScene.ts'));

  // Removed exclusive old Rescue Mode event files stay absent
  for (const deleted of [
    'src/components/screens/FrostpeakRescueEntryScreen.tsx',
    'src/components/screens/FrostpeakRescueExpeditionScreen.tsx',
    'src/components/screens/FrostpeakFieldKitScreen.tsx',
    'src/game/FrostpeakRescueScene.ts',
    'src/game/frostpeakTextures.ts',
    'src/game/RescueScene.ts',
  ]) {
    assert.equal(fs.existsSync(deleted), false, `${deleted} should remain deleted`);
  }

  // Story Mode remains intact
  assert.ok(fs.existsSync('src/game/StoryScene.ts'));
  assert.equal(STORY_LEVELS.length, 15);
});

test('Boss sprite atlases fit PNG dimensions and Tundra Behemoth hitbox matches visible head height', async () => {
  const fs = await import('node:fs');
  const { CHARACTER_ASSET_REGISTRY } = await import('../src/utils/characterAssets.ts');

  const readPngSize = (filePath: string) => {
    const buf = fs.readFileSync(filePath);
    assert.equal(buf.subarray(1, 4).toString('ascii'), 'PNG', `${filePath} must be a PNG`);
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  };

  for (const key of ['tundra-behemoth', 'frostpeak-sentinel'] as const) {
    const pngSize = readPngSize(`public/assets/characters/${key}/atlas.png`);
    const atlas = JSON.parse(fs.readFileSync(`public/assets/characters/${key}/atlas.json`, 'utf8'));
    assert.equal(atlas.meta.size.w, pngSize.w, `${key} atlas.json width must match PNG`);
    assert.equal(atlas.meta.size.h, pngSize.h, `${key} atlas.json height must match PNG`);
    assert.equal(CHARACTER_ASSET_REGISTRY[key].atlasSize[0], pngSize.w);
    assert.equal(CHARACTER_ASSET_REGISTRY[key].atlasSize[1], pngSize.h);

    for (const [frameName, frame] of Object.entries<any>(atlas.frames)) {
      const { x, y, w, h } = frame.frame;
      assert.ok(x >= 0 && y >= 0, `${key}:${frameName} negative origin`);
      assert.ok(x + w <= pngSize.w, `${key}:${frameName} exceeds PNG width (${x + w} > ${pngSize.w})`);
      assert.ok(y + h <= pngSize.h, `${key}:${frameName} exceeds PNG height (${y + h} > ${pngSize.h})`);
      if (frame.anchor) {
        assert.ok(
          frame.anchor.y >= 0.95 && frame.anchor.y <= 1.0,
          `${key}:${frameName} anchorY should be grounded (${frame.anchor.y})`
        );
      }
    }
  }

  // Ensure idle-0 alias remains available for StoryScene compatibility
  const behemothAtlas = JSON.parse(fs.readFileSync('public/assets/characters/tundra-behemoth/atlas.json', 'utf8'));
  assert.ok(behemothAtlas.frames['idle'], 'tundra-behemoth idle frame missing');
  assert.ok(behemothAtlas.frames['idle-0'], 'tundra-behemoth idle-0 alias missing');

  // Hitbox height must stay close to visible idle height so head stomps align with the rendered head
  const idleHeight = behemothAtlas.frames['idle'].frame.h;
  const bodyHeight = CHARACTER_ASSET_REGISTRY['tundra-behemoth'].physicsBody.height;
  assert.ok(bodyHeight >= idleHeight - 20, `tundra-behemoth bodyHeight ${bodyHeight} too short for idleHeight ${idleHeight}`);
  assert.ok(bodyHeight <= idleHeight + 5, `tundra-behemoth bodyHeight ${bodyHeight} taller than idleHeight ${idleHeight}`);
});

