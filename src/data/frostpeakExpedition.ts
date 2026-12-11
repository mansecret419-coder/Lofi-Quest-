import type { RescueAreaId, RescueNpcId } from '../types/rescue.ts';

export interface ExpeditionPlatformRun {
  startX: number;
  y: number;
  count: number;
}

export interface ExpeditionSlimeSpawn {
  x: number;
  y: number;
  minX: number;
  maxX: number;
  speed: number;
}

export interface ExpeditionSpikeSpawn {
  x: number;
  y: number;
  count: number;
}

export interface ExpeditionWorldObjectPlacement {
  objectId: string;
  x: number;
  y: number;
}

export interface ExpeditionObstaclePlacement {
  obstacleId: string;
  x: number;
  y: number;
  /** Physical blocker width/height if this obstacle blocks movement until resolved. */
  blocksPath?: boolean;
  /** True if resolving spawns a solid bridge across a chasm. */
  spawnsBridge?: { startX: number; y: number; count: number };
}

export interface ExpeditionSnareDef {
  snareId: string;
  area: RescueAreaId;
  x: number;
  y: number;
  title: string;
  description: string;
  resolvedDescription: string;
  acceptedItemIds: string[];
  /** Snare clears strictly using reusable Backpack tools so failed runs never softlock. */
  consumesItem: false;
  targetNpcId: RescueNpcId;
}

export interface ExpeditionNpcPlacement {
  npcId: RescueNpcId;
  x: number;
  y: number;
  shelterX: number;
  shelterY: number;
  trappedPleas: string;
  evacuatingLine: string;
  shelterLine: string;
  /** Required obstacle / snare before this NPC can be freed & evacuated. */
  requiresObstacleId?: string;
  requiresSnareId?: string;
}

export interface ExpeditionAreaConfig {
  id: RescueAreaId;
  stepNumber: number;
  title: string;
  subtitle: string;
  worldWidth: number;
  worldHeight: number;
  tileKey: 'tile-snow-day' | 'tile-snow-night';
  skyTopColor: string;
  ambientDarkness: number;
  spawnLeft: { x: number; y: number };
  spawnRight: { x: number; y: number };
  platforms: ExpeditionPlatformRun[];
  coins: Array<{ x: number; y: number; count: number }>;
  shards: Array<{ x: number; y: number }>;
  slimes: ExpeditionSlimeSpawn[];
  spikes: ExpeditionSpikeSpawn[];
  worldObjects: ExpeditionWorldObjectPlacement[];
  obstacles: ExpeditionObstaclePlacement[];
  snare?: ExpeditionSnareDef;
  npcs: ExpeditionNpcPlacement[];
  shelterZone?: {
    x: number;
    y: number;
    label: string;
    npcId: RescueNpcId;
  };
  leftReturnArch?: { x: number; y: number; targetArea: RescueAreaId; label: string };
  rightNextArch?: { x: number; y: number; targetArea?: RescueAreaId; label: string; isFinalEscape?: boolean };
  requiredObstacles: string[];
  requiredNpcArrival?: RescueNpcId;
  requiredSnareId?: string;
}

/**
 * The 4 stranded Frostpeak villagers who must reach confirmed safe shelter
 * before Area 5 Final Escape can complete the operation.
 * Village Elder serves as Area 1 & basecamp coordinator.
 */
export const REQUIRED_RESCUED_NPC_IDS: readonly RescueNpcId[] = [
  'the_family',
  'mountain_explorer',
  'village_miner',
  'rescue_leader',
] as const;

export const EXPEDITION_AREAS: Record<RescueAreaId, ExpeditionAreaConfig> = {
  blocked_mountain_pass: {
    id: 'blocked_mountain_pass',
    stepNumber: 1,
    title: 'Blocked Mountain Pass',
    subtitle: 'Village Outskirts & Landslide',
    worldWidth: 2600,
    worldHeight: 720,
    tileKey: 'tile-snow-day',
    skyTopColor: '#13315c',
    ambientDarkness: 0,
    spawnLeft: { x: 110, y: 495 },
    spawnRight: { x: 2340, y: 495 },
    platforms: [
      { startX: 0, y: 600, count: 15 }, // 0..960
      { startX: 460, y: 470, count: 4 }, // upper cache ledge
      { startX: 1050, y: 580, count: 9 }, // 1050..1626
      { startX: 1180, y: 455, count: 4 }, // high ledge near jammed crate
      { startX: 1700, y: 600, count: 14 }, // 1700..2596
    ],
    coins: [
      { x: 500, y: 420, count: 3 },
      { x: 1220, y: 405, count: 3 },
      { x: 1900, y: 540, count: 4 },
    ],
    shards: [{ x: 1380, y: 405 }],
    slimes: [
      { x: 1320, y: 540, minX: 1120, maxX: 1450, speed: 78 },
      { x: 2040, y: 560, minX: 1840, maxX: 2230, speed: 85 },
    ],
    spikes: [{ x: 1270, y: 580, count: 1 }],
    worldObjects: [
      { objectId: 'obj_pass_pickaxe', x: 340, y: 560 },
      { objectId: 'obj_pass_fissure_clue', x: 780, y: 560 },
      { objectId: 'obj_pass_rope', x: 540, y: 430 },
      { objectId: 'obj_pass_plank', x: 1140, y: 540 },
      { objectId: 'obj_pass_warden_sign', x: 1300, y: 415 },
      { objectId: 'obj_pass_lantern_shell', x: 1840, y: 560 },
      { objectId: 'obj_pass_lantern_oil', x: 2060, y: 560 },
      { objectId: 'obj_pass_herbs', x: 2240, y: 560 },
    ],
    obstacles: [
      {
        obstacleId: 'obs_pass_landslide',
        x: 1560,
        y: 524,
        blocksPath: true,
      },
      {
        obstacleId: 'obs_pass_jammed_crate',
        x: 1960,
        y: 556,
        blocksPath: false,
      },
    ],
    npcs: [
      {
        npcId: 'village_elder',
        x: 210,
        y: 552,
        shelterX: 210,
        shelterY: 552,
        trappedPleas:
          'Lofi! The landslide sealed our upper pass. Grab the pickaxe near the post and inspect any clues you find.',
        evacuatingLine: 'Lead on toward First Discovery once the rubble clears!',
        shelterLine:
          'You opened the mountain pass! Keep every survivor moving safely into heated shelters.',
      },
    ],
    rightNextArch: {
      x: 2460,
      y: 516,
      targetArea: 'first_discovery',
      label: 'Trail to First Discovery',
    },
    requiredObstacles: ['obs_pass_landslide'],
  },

  first_discovery: {
    id: 'first_discovery',
    stepNumber: 2,
    title: 'First Discovery',
    subtitle: 'Outer Trail & Broken Crossing',
    worldWidth: 2800,
    worldHeight: 720,
    tileKey: 'tile-snow-night',
    skyTopColor: '#162447',
    ambientDarkness: 0.08,
    spawnLeft: { x: 180, y: 495 },
    spawnRight: { x: 2510, y: 495 },
    platforms: [
      { startX: 0, y: 600, count: 12 }, // 0..768 (gap at 768..1120 for broken bridge!)
      { startX: 480, y: 475, count: 4 },
      { startX: 1120, y: 600, count: 11 }, // 1120..1824
      { startX: 1320, y: 470, count: 4 },
      { startX: 1910, y: 585, count: 14 }, // 1910..2806 (shelter plateau)
    ],
    coins: [
      { x: 520, y: 425, count: 3 },
      { x: 1360, y: 420, count: 3 },
      { x: 2050, y: 525, count: 4 },
    ],
    shards: [{ x: 1480, y: 420 }],
    slimes: [
      { x: 1520, y: 560, minX: 1240, maxX: 1750, speed: 92 },
      { x: 2150, y: 545, minX: 1960, maxX: 2340, speed: 90 },
    ],
    spikes: [
      { x: 1220, y: 600, count: 1 },
      { x: 2030, y: 585, count: 1 },
    ],
    worldObjects: [
      { objectId: 'obj_discovery_birch', x: 560, y: 435 },
      { objectId: 'obj_discovery_wool', x: 1400, y: 430 },
      { objectId: 'obj_discovery_crank_arm', x: 1730, y: 560 },
    ],
    obstacles: [
      {
        obstacleId: 'obs_discovery_chasm',
        x: 740,
        y: 556,
        blocksPath: true,
        spawnsBridge: { startX: 768, y: 600, count: 5 },
      },
      {
        obstacleId: 'obs_discovery_climber_aid',
        x: 1580,
        y: 556,
        blocksPath: false,
      },
    ],
    npcs: [
      {
        npcId: 'the_family',
        x: 1640,
        y: 552,
        shelterX: 2430,
        shelterY: 538,
        requiresObstacleId: 'obs_discovery_climber_aid',
        trappedPleas:
          'The bridge collapsed behind us and we are freezing! Help warm us at the beacon before we can walk!',
        evacuatingLine:
          'We feel warm again! We are heading toward the Heated Village Shelter on the right ridge!',
        shelterLine:
          'We made it inside the Heated Village Shelter! Thank you, Lofi—please find the others!',
      },
    ],
    shelterZone: {
      x: 2430,
      y: 532,
      label: 'Heated Village Shelter',
      npcId: 'the_family',
    },
    leftReturnArch: {
      x: 75,
      y: 516,
      targetArea: 'blocked_mountain_pass',
      label: 'Back to Mountain Pass',
    },
    rightNextArch: {
      x: 2680,
      y: 500,
      targetArea: 'lost_villagers',
      label: 'Trail to Lost Villagers',
    },
    requiredObstacles: ['obs_discovery_chasm', 'obs_discovery_climber_aid'],
    requiredNpcArrival: 'the_family',
  },

  lost_villagers: {
    id: 'lost_villagers',
    stepNumber: 3,
    title: 'Lost Villagers',
    subtitle: 'Frozen Slopes & Frost Beasts',
    worldWidth: 2800,
    worldHeight: 720,
    tileKey: 'tile-snow-night',
    skyTopColor: '#1a2042',
    ambientDarkness: 0.12,
    spawnLeft: { x: 180, y: 495 },
    spawnRight: { x: 2510, y: 495 },
    platforms: [
      { startX: 0, y: 600, count: 10 }, // 0..640
      { startX: 730, y: 550, count: 8 }, // 730..1242
      { startX: 860, y: 425, count: 4 },
      { startX: 1340, y: 590, count: 10 }, // 1340..1980
      { startX: 1520, y: 455, count: 4 },
      { startX: 2070, y: 590, count: 12 }, // 2070..2838
    ],
    coins: [
      { x: 900, y: 375, count: 3 },
      { x: 1560, y: 405, count: 3 },
      { x: 2180, y: 530, count: 3 },
    ],
    shards: [{ x: 1650, y: 405 }],
    slimes: [
      { x: 960, y: 510, minX: 770, maxX: 1180, speed: 98 },
      { x: 1640, y: 550, minX: 1420, maxX: 1920, speed: 104 },
      { x: 2240, y: 550, minX: 2110, maxX: 2380, speed: 96 },
    ],
    spikes: [
      { x: 860, y: 550, count: 1 },
      { x: 1490, y: 590, count: 1 },
    ],
    worldObjects: [
      { objectId: 'obj_villagers_backup_herbs', x: 920, y: 385 },
      { objectId: 'obj_villagers_frost_totem', x: 1580, y: 415 },
    ],
    obstacles: [],
    snare: {
      snareId: 'snare_lost_villagers',
      area: 'lost_villagers',
      x: 1860,
      y: 544,
      title: 'Frostbound Cliff Snare',
      description:
        'Crystalline ice bars seal the Mountain Explorer inside a frozen alcove. Touching the bars is not enough—break them with your Sturdy Pickaxe (or Hoist Crank).',
      resolvedDescription:
        'The Frostbound Cliff Snare shattered, freeing the Mountain Explorer to evacuate!',
      acceptedItemIds: ['sturdy_pickaxe', 'crank'],
      consumesItem: false,
      targetNpcId: 'mountain_explorer',
    },
    npcs: [
      {
        npcId: 'mountain_explorer',
        x: 1920,
        y: 542,
        shelterX: 2450,
        shelterY: 542,
        requiresSnareId: 'snare_lost_villagers',
        trappedPleas:
          'Careful of the frost slimes! Shatter this ice cage with your Pickaxe so I can evacuate to the Emergency Cave!',
        evacuatingLine:
          'I am clear! Heading east to the Emergency Mountain Cave shelter now!',
        shelterLine:
          'Safe inside the Emergency Mountain Cave! Watch out in Echoing Caves—it is pitch dark below.',
      },
    ],
    shelterZone: {
      x: 2450,
      y: 536,
      label: 'Emergency Mountain Cave',
      npcId: 'mountain_explorer',
    },
    leftReturnArch: {
      x: 75,
      y: 516,
      targetArea: 'first_discovery',
      label: 'Back to First Discovery',
    },
    rightNextArch: {
      x: 2680,
      y: 506,
      targetArea: 'echoing_caves',
      label: 'Descend to Echoing Caves',
    },
    requiredObstacles: [],
    requiredSnareId: 'snare_lost_villagers',
    requiredNpcArrival: 'mountain_explorer',
  },

  echoing_caves: {
    id: 'echoing_caves',
    stepNumber: 4,
    title: 'Echoing Caves',
    subtitle: 'Subterranean Ice Chambers',
    worldWidth: 2900,
    worldHeight: 720,
    tileKey: 'tile-snow-night',
    skyTopColor: '#070a1c',
    ambientDarkness: 0.62,
    spawnLeft: { x: 180, y: 495 },
    spawnRight: { x: 2610, y: 495 },
    platforms: [
      { startX: 0, y: 600, count: 11 }, // 0..704
      { startX: 790, y: 550, count: 8 }, // 790..1302
      { startX: 980, y: 430, count: 4 },
      { startX: 1390, y: 590, count: 10 }, // 1390..2030
      { startX: 2120, y: 590, count: 13 }, // 2120..2952
    ],
    coins: [
      { x: 1020, y: 380, count: 3 },
      { x: 1550, y: 530, count: 4 },
      { x: 2240, y: 530, count: 3 },
    ],
    shards: [{ x: 1180, y: 380 }],
    slimes: [
      { x: 1020, y: 510, minX: 840, maxX: 1240, speed: 105 },
      { x: 1620, y: 550, minX: 1450, maxX: 1860, speed: 110 },
      { x: 2300, y: 550, minX: 2160, maxX: 2480, speed: 100 },
    ],
    spikes: [
      { x: 920, y: 550, count: 1 },
      { x: 1530, y: 590, count: 1 },
    ],
    worldObjects: [
      { objectId: 'obj_caves_gear', x: 1060, y: 390 },
      { objectId: 'obj_caves_resonance_pillar', x: 1660, y: 550 },
    ],
    obstacles: [
      {
        obstacleId: 'obs_caves_dark_tunnel',
        x: 520,
        y: 556,
        blocksPath: true,
      },
      {
        obstacleId: 'obs_caves_hoist_gate',
        x: 1930,
        y: 500,
        blocksPath: true,
      },
    ],
    npcs: [
      {
        npcId: 'village_miner',
        x: 2005,
        y: 542,
        shelterX: 2540,
        shelterY: 542,
        requiresObstacleId: 'obs_caves_hoist_gate',
        trappedPleas:
          'Lofi! Pair your Crank Arm with the Brass Gear up on the ledge and raise this iron hoist gate!',
        evacuatingLine:
          'The hoist gate lifted! I am retreating to the Protected Mining Station shelter!',
        shelterLine:
          'Made it into the Protected Mining Station! Only the Rescue Leader ahead in Final Escape remains.',
      },
    ],
    shelterZone: {
      x: 2540,
      y: 536,
      label: 'Protected Mining Station',
      npcId: 'village_miner',
    },
    leftReturnArch: {
      x: 75,
      y: 516,
      targetArea: 'lost_villagers',
      label: 'Back to Lost Villagers',
    },
    rightNextArch: {
      x: 2780,
      y: 506,
      targetArea: 'final_escape',
      label: 'Ascend to Final Escape',
    },
    requiredObstacles: ['obs_caves_dark_tunnel', 'obs_caves_hoist_gate'],
    requiredNpcArrival: 'village_miner',
  },

  final_escape: {
    id: 'final_escape',
    stepNumber: 5,
    title: 'Final Escape',
    subtitle: 'Ambush Chamber & Shelter Return',
    worldWidth: 2900,
    worldHeight: 720,
    tileKey: 'tile-snow-night',
    skyTopColor: '#1f163b',
    ambientDarkness: 0.14,
    spawnLeft: { x: 180, y: 495 },
    spawnRight: { x: 2620, y: 495 },
    platforms: [
      { startX: 0, y: 600, count: 10 }, // 0..640
      { startX: 730, y: 530, count: 6 }, // 730..1114
      { startX: 1210, y: 460, count: 5 }, // 1210..1530
      { startX: 1620, y: 560, count: 8 }, // 1620..2132
      { startX: 2220, y: 585, count: 12 }, // 2220..2988 (Heated Shelter Basecamp)
    ],
    coins: [
      { x: 780, y: 470, count: 3 },
      { x: 1260, y: 400, count: 3 },
      { x: 1700, y: 500, count: 4 },
    ],
    shards: [
      { x: 1380, y: 400 },
      { x: 1920, y: 500 },
    ],
    slimes: [
      { x: 920, y: 490, minX: 760, maxX: 1060, speed: 112 },
      { x: 1780, y: 520, minX: 1650, maxX: 2040, speed: 118 },
      { x: 2340, y: 545, minX: 2240, maxX: 2470, speed: 95 },
    ],
    spikes: [
      { x: 820, y: 530, count: 1 },
      { x: 1300, y: 460, count: 1 },
      { x: 1730, y: 560, count: 1 },
    ],
    worldObjects: [{ objectId: 'obj_escape_crystal_core', x: 1440, y: 420 }],
    obstacles: [],
    snare: {
      snareId: 'snare_final_escape',
      area: 'final_escape',
      x: 2010,
      y: 514,
      title: 'Crystalline Ambush Snare',
      description:
        'Resonant frost spikes lock the Rescue Leader inside the final chamber. Break the lock using your Sturdy Pickaxe, Hoist Crank, or Lit Storm Lantern.',
      resolvedDescription:
        'The Crystalline Ambush Snare collapsed, freeing the Rescue Leader for final evacuation!',
      acceptedItemIds: ['sturdy_pickaxe', 'crank', 'lit_lantern'],
      consumesItem: false,
      targetNpcId: 'rescue_leader',
    },
    npcs: [
      {
        npcId: 'rescue_leader',
        x: 2070,
        y: 512,
        shelterX: 2620,
        shelterY: 538,
        requiresSnareId: 'snare_final_escape',
        trappedPleas:
          'This ambush snare runs on the crystal surge! Break it open with your tools—do not leave without confirming everyone at shelter!',
        evacuatingLine:
          'Heading across to the Heated Village Shelter Basecamp right now! Follow me to finalize the rescue!',
        shelterLine:
          'Every rescued villager is confirmed inside the Heated Village Shelter Basecamp! Frostpeak is safe thanks to you, Lofi!',
      },
    ],
    shelterZone: {
      x: 2620,
      y: 532,
      label: 'Heated Shelter Basecamp',
      npcId: 'rescue_leader',
    },
    leftReturnArch: {
      x: 75,
      y: 516,
      targetArea: 'echoing_caves',
      label: 'Back to Echoing Caves',
    },
    rightNextArch: {
      x: 2790,
      y: 500,
      label: 'Complete Frostpeak Rescue',
      isFinalEscape: true,
    },
    requiredObstacles: [],
    requiredSnareId: 'snare_final_escape',
    requiredNpcArrival: 'rescue_leader',
  },
};
