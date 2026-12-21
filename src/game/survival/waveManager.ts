import {
  SURVIVAL_ACTIVE_BEAST_CAP,
  SURVIVAL_MAX_WAVES,
  getSurvivalActiveRegularCap,
  getSurvivalBeastMilestoneCount,
  getSurvivalRegularEnemyCount,
  isSurvivalMilestoneWave,
} from '../../data/survivalConfig.ts';
import { getSurvivalBattleground } from '../../data/survivalBattlegrounds.ts';
import {
  getBeastPoolForBattleground,
  getSmallMixedStarterPool,
  getSurvivalEnemiesForBattleground,
} from '../../data/survivalEnemies.ts';
import type {
  SurvivalBattlegroundId,
  SurvivalEnemyDef,
  SurvivalSpawnEntry,
  SurvivalWavePlan,
} from '../../types/survival.ts';

function pickDeterministic<T>(items: readonly T[], index: number): T {
  return items[((index % items.length) + items.length) % items.length];
}

/**
 * Pure, deterministic Survival wave planner (zero Phaser dependency for easy testing).
 * Rules:
 * - Wave 1 starts with 5 small mixed enemies (animals + birds).
 * - Regular quantity scales with Option A smooth linear curve.
 * - Milestone Beasts follow PDF schedule: W1-4: 0, W5: 1, W10: 2, W15: 3, W20: 4, W25: 5, W30: 6, W35-100: 7 cap.
 * - Persistent beasts remaining from earlier waves carry forward and reduce newly spawned beasts up to milestone total.
 * - Beasts always spawn gradually with staggered delays, never all simultaneously.
 */
export function buildSurvivalWavePlan(
  battlegroundId: SurvivalBattlegroundId,
  wave: number,
  persistentBeastsAlive = 0,
  seedOffset = 0
): SurvivalWavePlan {
  const safeWave = Math.max(1, Math.min(SURVIVAL_MAX_WAVES, Math.floor(wave)));
  const bg = getSurvivalBattleground(battlegroundId);
  const edgeCount = Math.max(1, bg.spawnEdges.length);

  const regularTotal = getSurvivalRegularEnemyCount(safeWave);
  const activeRegularCap = getSurvivalActiveRegularCap(safeWave);
  const beastMilestoneTotal = getSurvivalBeastMilestoneCount(safeWave);
  const isMilestone = isSurvivalMilestoneWave(safeWave);

  // Beasts persist across waves until calmed/cleared; spawn only missing quota gradually on milestone waves
  // (or replenish if player is on wave >= 5 and fewer than milestone target? Keep milestone-fair: only spawn new
  // beasts on milestone waves, never re-flooding every normal wave!).
  const safePersistent = Math.max(0, Math.floor(persistentBeastsAlive));
  const newBeastsToSpawn = isMilestone
    ? Math.max(0, beastMilestoneTotal - safePersistent)
    : 0;

  const starterPool = getSmallMixedStarterPool(battlegroundId);
  const fullPool = getSurvivalEnemiesForBattleground(battlegroundId);
  const beastPool = getBeastPoolForBattleground(battlegroundId);

  const eligibleRegularPool: SurvivalEnemyDef[] =
    safeWave <= 2 ? starterPool : safeWave <= 5 ? [...starterPool, ...fullPool.filter((e) => !e.specialVariant)] : fullPool;

  // Ensure Wave 1 explicitly mixes small animals and birds
  const smallAnimals = eligibleRegularPool.filter((e) => !e.flying);
  const smallBirds = eligibleRegularPool.filter((e) => e.flying);

  const regularQueue: SurvivalSpawnEntry[] = [];
  for (let i = 0; i < regularTotal; i++) {
    let chosen: SurvivalEnemyDef;
    if (safeWave === 1 && smallAnimals.length > 0 && smallBirds.length > 0) {
      chosen = i % 2 === 0
        ? pickDeterministic(smallAnimals, i + seedOffset)
        : pickDeterministic(smallBirds, i + seedOffset);
    } else {
      chosen = pickDeterministic(eligibleRegularPool, i * 3 + safeWave + seedOffset);
    }

    const baseGapMs = Math.max(380, 920 - safeWave * 5);
    const delayMs = i === 0 ? 150 : Math.min(950, baseGapMs + ((i % 3) * 140));

    regularQueue.push({
      enemyId: chosen.id,
      isBeast: false,
      delayMs,
      spawnEdgeIndex: (i + safeWave + seedOffset) % edgeCount,
      airborne: chosen.flying,
    });
  }

  // Gradual Beast spawning: never drop all beasts on the same frame
  const beastQueue: SurvivalSpawnEntry[] = [];
  const specialGuardians = bg.specialGuardians || [];
  for (let b = 0; b < newBeastsToSpawn; b++) {
    const useTundraSpecial =
      battlegroundId === 'frozen_tundra' && specialGuardians.length > 0 && b < specialGuardians.length;
    const chosenId = useTundraSpecial
      ? specialGuardians[(b + Math.floor(safeWave / 5) - 1) % specialGuardians.length]
      : pickDeterministic(beastPool, b + safeWave + seedOffset).id;

    const chosenDef = beastPool.find((e) => e.id === chosenId) || fullPool.find((e) => e.id === chosenId) || beastPool[0];
    // Stagger each beast by 4.5s–6.5s so they enter gradually across the wave
    const delayMs = 2600 + b * 4800;

    beastQueue.push({
      enemyId: chosenDef.id,
      isBeast: true,
      isTundraSpecial: useTundraSpecial,
      delayMs,
      spawnEdgeIndex: (b + 1 + safeWave) % edgeCount,
      airborne: chosenDef.flying,
    });
  }

  return {
    wave: safeWave,
    battleground: battlegroundId,
    regularTotal,
    beastMilestoneTotal,
    newBeastsToSpawn,
    persistentBeastsCarried: safePersistent,
    activeRegularCap,
    activeBeastCap: SURVIVAL_ACTIVE_BEAST_CAP,
    regularQueue,
    beastQueue,
    isMilestoneWave: isMilestone,
  };
}
