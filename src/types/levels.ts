import type { GameMode } from './game.ts';

export type IslandId = 'frostpeak' | 'moonruins' | 'glaciercitadel';

export interface LevelConfig {
  id: string;
  code: string;
  islandId: IslandId;
  islandName: string;
  orderInIsland: number;
  mode: GameMode;
  title: string;
  subtitle: string;
  objectiveTitle: string;
  objectiveTotal: number;
  playableInVerticalSlice: boolean;
  recommendedPower: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface IslandConfig {
  id: IslandId;
  name: string;
  subtitle: string;
  biome: 'alpine_day' | 'twilight_ruins' | 'citadel_summit';
  levels: LevelConfig[];
}
