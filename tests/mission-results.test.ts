import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import { STORY_ISLANDS, STORY_LEVELS } from '../src/data/levels.ts';
import { getStoryRewardRelic } from '../src/services/storage/gameSave.ts';

test('Universal MissionResultsScreen is wired across Story Mode, Christmas Event, and Survival Mode', () => {
  const sharedSrc = fs.readFileSync('src/components/common/MissionResultsScreen.tsx', 'utf8');
  const progressionSrc = fs.readFileSync('src/components/modals/ProgressionModals.tsx', 'utf8');
  const christmasSrc = fs.readFileSync('src/components/screens/ChristmasEventScreen.tsx', 'utf8');
  const survivalSrc = fs.readFileSync('src/components/screens/SurvivalGameScreen.tsx', 'utf8');
  const appSrc = fs.readFileSync('src/App.tsx', 'utf8');

  // Shared component uses approved Lofi sprites and both states
  assert.match(sharedSrc, /LofiCharacter/);
  assert.match(sharedSrc, /pose=\{isVictory \? 'celebrate' : 'hurt'\}/);
  assert.match(sharedSrc, /'COMPLETE!'/);
  assert.match(sharedSrc, /'FAILED'/);

  // Every results surface uses MissionResultsScreen
  assert.match(progressionSrc, /<MissionResultsScreen/);
  assert.match(christmasSrc, /<MissionResultsScreen/);
  assert.match(survivalSrc, /<MissionResultsScreen/);
  assert.match(appSrc, /onReturnToModes=/);

  // Legacy generic results copy & invented defeat text removed
  assert.doesNotMatch(progressionSrc, /TRY AGAIN, EXPLORER!/);
  assert.doesNotMatch(progressionSrc, /Lofi ran out of hearts in the frozen ruins/);
  assert.doesNotMatch(christmasSrc, /Event Run Ended/);
  assert.doesNotMatch(survivalSrc, /REACHED WAVE \$\{result\.highestWave\}/);
});

test('Story Mode campaign structure and relic mapping remain intact', () => {
  assert.equal(STORY_ISLANDS.length, 3);
  assert.equal(STORY_LEVELS.length, 15);
  assert.equal(getStoryRewardRelic('frostpeak-4')?.name, 'Heart of Winter Fragment I');
  assert.equal(getStoryRewardRelic('tundra-3')?.name, 'Heart of Winter Fragment II');
  assert.equal(getStoryRewardRelic('frostfall-3')?.name, 'Heart of Winter Fragment III');
  assert.equal(getStoryRewardRelic('frostfall-5')?.name, 'Restored Heart of Winter');
  assert.equal(getStoryRewardRelic('frostpeak-1'), null);
});

test('Christmas Event victory/defeat actions omit unsupported Continue and keep Retry Scene', () => {
  const christmasSrc = fs.readFileSync('src/components/screens/ChristmasEventScreen.tsx', 'utf8');
  assert.match(christmasSrc, /Retry Scene \$\{hud\.sceneNumber\}/);
  assert.match(christmasSrc, /Return to Game Modes/);
  assert.match(christmasSrc, /Play Again/);
  assert.doesNotMatch(christmasSrc, /label:\s*'Next Level'|label:\s*'Continue'/);
});
