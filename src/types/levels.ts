import { GameMode } from './game';

export type IslandId = 'frostpeak' | 'tundra' | 'frostfall' | 'moonruins';

export interface BossPhaseInfo {
  phase: number;
  title: string;
  description: string;
}

export interface LevelConfig {
  id: string;
  code: string;
  islandId: IslandId;
  islandName: string;
  orderInIsland: number;
  mode: GameMode;
  title: string;
  subtitle: string;
  storyIntro: string;
  objectivesList: string[];
  objectiveTitle: string;
  objectiveTotal: number;
  endingText: string;
  endingQuote?: string;
  closingLine?: string;
  isBoss?: boolean;
  bossName?: string;
  bossPhases?: BossPhaseInfo[];
  playableInVerticalSlice: boolean;
  recommendedPower: number;
  rewardCoins: number;
  rewardXp: number;
}

export interface IslandConfig {
  id: IslandId;
  worldNumber: number;
  name: string;
  worldLabel: string;
  subtitle: string;
  description: string;
  mode: GameMode;
  biome: 'alpine_day' | 'frozen_tundra' | 'frostfall_valley' | 'twilight_ruins';
  levels: LevelConfig[];
}
