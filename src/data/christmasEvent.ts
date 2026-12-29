export type ChristmasEventSceneNumber = 1 | 2 | 3;

export interface ChristmasEventSceneDef {
  scene: ChristmasEventSceneNumber;
  title: string;
  subtitle: string;
  startX: number;
  endX: number;
  spawnX: number;
  spawnY: number;
  difficultyLabel: 'Moderate' | 'Hard' | 'Very Hard';
}

export interface ChristmasClueDef {
  id: 'sleigh' | 'footprints' | 'gear';
  x: number;
  y: number;
  title: string;
  speaker: string;
  dialogue: string;
}

export const CHRISTMAS_EVENT_ID = 'event-last-christmas-gift';
export const CHRISTMAS_EVENT_TITLE = 'The Last Christmas Gift';
export const CHRISTMAS_EVENT_LOCATION = 'Frozen Tundra';
export const CHRISTMAS_EVENT_WORLD_WIDTH = 6600;
export const CHRISTMAS_EVENT_WORLD_HEIGHT = 720;
export const CHRISTMAS_EVENT_FLOOR_Y = 584;

export const CHRISTMAS_EVENT_SCENES: ChristmasEventSceneDef[] = [
  {
    scene: 1,
    title: 'Scene 1: Find the Clues',
    subtitle: 'Investigate the village edge and follow Santa’s damaged sleigh trail.',
    startX: 0,
    endX: 2200,
    spawnX: 195,
    spawnY: 470,
    difficultyLabel: 'Moderate',
  },
  {
    scene: 2,
    title: 'Scene 2: The Dangerous Trail',
    subtitle: 'Cross the icy pass past Thaw Fox patrols, spikes, swinging traps, and crumbling ledges.',
    startX: 2200,
    endX: 4400,
    spawnX: 2290,
    spawnY: 470,
    difficultyLabel: 'Hard',
  },
  {
    scene: 3,
    title: 'Scene 3: The Rescue',
    subtitle: 'Defeat the Frostpeak Sentinel, wake and overcome the Tundra Behemoth, and free Santa.',
    startX: 4400,
    endX: 6600,
    spawnX: 4540,
    spawnY: 470,
    difficultyLabel: 'Very Hard',
  },
];

export const CHRISTMAS_EVENT_INTRO_DIALOGUE = {
  speaker: 'Villager',
  text: 'Lofi... Christmas has passed, but Santa never came. The children are still waiting, and we don’t know what happened!',
};

export const CHRISTMAS_EVENT_REUNION_DIALOGUE = [
  {
    speaker: 'Santa',
    text: 'Ho... ho... Thank you, brave Lofi! Those two guardians ambushed my sleigh on the ridge, hid the gifts, and locked me in this lair.',
  },
  {
    speaker: 'Santa',
    text: 'Thanks to your courage, the trail is clear. Let’s gather the gifts and return to the village before the New Year!',
  },
];

export const CHRISTMAS_EVENT_CLUES: ChristmasClueDef[] = [
  {
    id: 'sleigh',
    x: 920,
    y: CHRISTMAS_EVENT_FLOOR_Y,
    title: 'Abandoned Sleigh',
    speaker: 'Investigation',
    dialogue: 'Santa’s sleigh wasn’t parked — the runner is snapped and frost marks cover the rails. Someone ambushed him!',
  },
  {
    id: 'footprints',
    x: 1380,
    y: CHRISTMAS_EVENT_FLOOR_Y,
    title: 'Giant Boot & Claw Prints',
    speaker: 'Investigation',
    dialogue: 'Heavy clawed tracks drag Santa’s boot prints straight east toward the Frozen Tundra pass.',
  },
  {
    id: 'gear',
    x: 1790,
    y: CHRISTMAS_EVENT_FLOOR_Y - 128,
    title: 'Torn Delivery Gear',
    speaker: 'Investigation',
    dialogue: 'A torn ribbon and broken harness buckle point directly into the dangerous trail ahead.',
  },
];

export const CHRISTMAS_EVENT_ARENA = {
  gateX: 4425,
  leftBound: 4460,
  rightBound: 6480,
  cageX: 5480,
  cageY: CHRISTMAS_EVENT_FLOOR_Y,
  behemothSleepX: 5175,
  sentinelStartX: 5890,
  sentinelMaxHp: 100,
  behemothMaxHp: 120,
  /** Uses approved Survival Mode boss ability damage percentages where applicable. */
  abilityDamagePct: {
    freeze: 20,
    wind_blast: 10,
    snow_ball: 5,
  },
  /** Stomp hit deals a consistent Story Mode hit step. */
  stompDamagePct: 15,
  /** Unlocks the lair completion only after both sequential phases end. */
  bossOrder: ['frostpeak-sentinel', 'tundra-behemoth'] as const,
};

export const CHRISTMAS_EVENT_GIFTS = [
  { id: 'gift-1', x: 640, y: CHRISTMAS_EVENT_FLOOR_Y - 18 },
  { id: 'gift-2', x: 1185, y: CHRISTMAS_EVENT_FLOOR_Y - 154 },
  { id: 'gift-3', x: 2030, y: CHRISTMAS_EVENT_FLOOR_Y - 196 },
  { id: 'gift-4', x: 2630, y: CHRISTMAS_EVENT_FLOOR_Y - 166 },
  { id: 'gift-5', x: 3560, y: CHRISTMAS_EVENT_FLOOR_Y - 192 },
  { id: 'gift-6', x: 4220, y: CHRISTMAS_EVENT_FLOOR_Y - 186 },
  { id: 'gift-7', x: 6260, y: CHRISTMAS_EVENT_FLOOR_Y - 220 },
] as const;

export function getSceneForX(x: number): ChristmasEventSceneDef {
  if (x >= CHRISTMAS_EVENT_SCENES[2].startX) return CHRISTMAS_EVENT_SCENES[2];
  if (x >= CHRISTMAS_EVENT_SCENES[1].startX) return CHRISTMAS_EVENT_SCENES[1];
  return CHRISTMAS_EVENT_SCENES[0];
}
