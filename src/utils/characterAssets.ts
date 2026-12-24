import type Phaser from 'phaser';

export type CharacterAssetId =
  | 'frostpeak-sentinel'
  | 'tundra-behemoth'
  | 'the-guardian'
  | 'thaw-fox'
  | 'frost-spirit'
  | 'dark-crystal-stalker'
  | 'dark-crystal-beast';

export type CharacterAnimState =
  | 'idle'
  | 'walk'
  | 'run'
  | 'jump'
  | 'attack'
  | 'slam'
  | 'projectile'
  | 'charge'
  | 'jump-attack'
  | 'roar'
  | 'barrier'
  | 'hurt'
  | 'defeat'
  | 'float'
  | 'cast'
  | 'heal'
  | 'teleport'
  | 'disappear'
  | 'sit'
  | 'sleep';

export type CharacterExpressionKey =
  | 'closeup'
  | 'neutral'
  | 'happy'
  | 'serious'
  | 'surprised'
  | 'sad'
  | 'angry'
  | 'confused';

export type PoseFacing = 'right' | 'left' | 'front';

export interface CharacterFrameMeta {
  frame: string;
  url: string;
  w: number;
  h: number;
  anchorX: number;
  anchorY: number;
  facing: PoseFacing;
  /** True when the pose only has a single static keyframe. */
  isSingleKeyframe: boolean;
}

export interface CharacterStateMapping {
  frame: string;
  /** Optional multi-frame sequence keys inside the character atlas. */
  frames?: string[];
  /** Playback rate in FPS for multi-frame sequences. */
  frameRate?: number;
  /** Repeat count (-1 loops indefinitely, 0 plays once). Defaults to -1 for multi-frame states. */
  repeat?: number;
  isFallback?: boolean;
  note?: string;
}

export interface CharacterAssetSpec {
  id: CharacterAssetId;
  displayName: string;
  role: 'boss' | 'final-boss' | 'mini-boss' | 'enemy' | 'companion' | 'npc';
  world: 'frostpeak' | 'tundra' | 'frostfall';
  /** Guardrail: Dark Crystal Beast mini-boss placement is not yet approved for any level. */
  placementApproved: boolean;
  /** Existing procedural texture key in src/game/textures.ts / StoryScene.ts that this character corresponds to. */
  legacyTextureKey: string | null;
  sourceSheetUrl: string;
  atlasKey: string;
  atlasImageUrl: string;
  atlasJsonUrl: string;
  atlasSize: [number, number];
  /** Suggested uniform sprite scale relative to Lofi's 128px body height. */
  recommendedDisplayScale: number;
  /** Suggested Arcade Physics hitbox in unscaled sprite space (centered horizontally above ground anchor). */
  physicsBody: { width: number; height: number };
  turnarounds: {
    front: string;
    side: string;
    back: string;
  };
  expressions: Partial<Record<CharacterExpressionKey, string>>;
  poses: Record<string, CharacterFrameMeta>;
  states: Partial<Record<CharacterAnimState, CharacterStateMapping>>;
  animationLimitations: string[];
}

const CHAR_BASE = '/assets/characters';

function poseUrl(id: CharacterAssetId, name: string): string {
  return `${CHAR_BASE}/${id}/poses/${name}.png`;
}

function exprUrl(id: CharacterAssetId, name: string): string {
  return `${CHAR_BASE}/${id}/expressions/${name}.png`;
}

export const CHARACTER_ASSET_REGISTRY: Record<CharacterAssetId, CharacterAssetSpec> = {
  'frostpeak-sentinel': {
    id: 'frostpeak-sentinel',
    displayName: 'Frostpeak Sentinel',
    role: 'boss',
    world: 'frostpeak',
    placementApproved: true,
    legacyTextureKey: 'boss-sentinel',
    sourceSheetUrl: '/assets/aistudio/file_00000000c67082108f21d0d51860b316_ccf251cc.png',
    atlasKey: 'char-frostpeak-sentinel',
    atlasImageUrl: `${CHAR_BASE}/frostpeak-sentinel/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/frostpeak-sentinel/atlas.json`,
    atlasSize: [1771, 659],
    recommendedDisplayScale: 0.6,
    physicsBody: { width: 120, height: 175 },
    turnarounds: {
      front: poseUrl('frostpeak-sentinel', 'front'),
      side: poseUrl('frostpeak-sentinel', 'side'),
      back: poseUrl('frostpeak-sentinel', 'back'),
    },
    expressions: {
      closeup: exprUrl('frostpeak-sentinel', 'closeup'),
    },
    poses: {
      'idle-0': { frame: 'idle-0', url: poseUrl('frostpeak-sentinel', 'idle-0'), w: 227, h: 218, anchorX: 0.49397, anchorY: 0.99541, facing: 'front', isSingleKeyframe: false },
      'idle-1': { frame: 'idle-1', url: poseUrl('frostpeak-sentinel', 'idle-1'), w: 223, h: 218, anchorX: 0.49359, anchorY: 0.99541, facing: 'front', isSingleKeyframe: false },
      'idle-2': { frame: 'idle-2', url: poseUrl('frostpeak-sentinel', 'idle-2'), w: 220, h: 218, anchorX: 0.49244, anchorY: 0.99541, facing: 'front', isSingleKeyframe: false },
      'idle-3': { frame: 'idle-3', url: poseUrl('frostpeak-sentinel', 'idle-3'), w: 235, h: 218, anchorX: 0.49152, anchorY: 0.99541, facing: 'front', isSingleKeyframe: false },
      'walk-0': { frame: 'walk-0', url: poseUrl('frostpeak-sentinel', 'walk-0'), w: 190, h: 216, anchorX: 0.49781, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'walk-1': { frame: 'walk-1', url: poseUrl('frostpeak-sentinel', 'walk-1'), w: 183, h: 216, anchorX: 0.49825, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'walk-2': { frame: 'walk-2', url: poseUrl('frostpeak-sentinel', 'walk-2'), w: 187, h: 216, anchorX: 0.50642, anchorY: 0.99074, facing: 'right', isSingleKeyframe: false },
      'walk-3': { frame: 'walk-3', url: poseUrl('frostpeak-sentinel', 'walk-3'), w: 197, h: 216, anchorX: 0.48901, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'run-0': { frame: 'run-0', url: poseUrl('frostpeak-sentinel', 'run-0'), w: 195, h: 206, anchorX: 0.49462, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-1': { frame: 'run-1', url: poseUrl('frostpeak-sentinel', 'run-1'), w: 217, h: 206, anchorX: 0.51521, anchorY: 0.99515, facing: 'right', isSingleKeyframe: false },
      'run-2': { frame: 'run-2', url: poseUrl('frostpeak-sentinel', 'run-2'), w: 213, h: 206, anchorX: 0.50191, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-3': { frame: 'run-3', url: poseUrl('frostpeak-sentinel', 'run-3'), w: 215, h: 206, anchorX: 0.53601, anchorY: 0.99515, facing: 'right', isSingleKeyframe: false },
      punch: { frame: 'punch', url: poseUrl('frostpeak-sentinel', 'punch'), w: 209, h: 199, anchorX: 0.50055, anchorY: 0.98995, facing: 'right', isSingleKeyframe: true },
      'ground-slam': { frame: 'ground-slam', url: poseUrl('frostpeak-sentinel', 'ground-slam'), w: 274, h: 176, anchorX: 0.55621, anchorY: 0.98864, facing: 'front', isSingleKeyframe: true },
      'ice-blast': { frame: 'ice-blast', url: poseUrl('frostpeak-sentinel', 'ice-blast'), w: 339, h: 217, anchorX: 0.49244, anchorY: 0.99078, facing: 'front', isSingleKeyframe: true },
      charge: { frame: 'charge', url: poseUrl('frostpeak-sentinel', 'charge'), w: 403, h: 201, anchorX: 0.46742, anchorY: 0.99005, facing: 'right', isSingleKeyframe: true },
      'jump-attack': { frame: 'jump-attack', url: poseUrl('frostpeak-sentinel', 'jump-attack'), w: 305, h: 226, anchorX: 0.50042, anchorY: 0.99115, facing: 'right', isSingleKeyframe: true },
      'take-hit': { frame: 'take-hit', url: poseUrl('frostpeak-sentinel', 'take-hit'), w: 281, h: 208, anchorX: 0.47407, anchorY: 0.99038, facing: 'right', isSingleKeyframe: true },
      defeat: { frame: 'defeat', url: poseUrl('frostpeak-sentinel', 'defeat'), w: 439, h: 167, anchorX: 0.53992, anchorY: 0.98802, facing: 'front', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle-0', frames: ['idle-0', 'idle-1', 'idle-2', 'idle-3'], frameRate: 5, repeat: -1 },
      walk: { frame: 'walk-0', frames: ['walk-0', 'walk-1', 'walk-2', 'walk-3'], frameRate: 6.5, repeat: -1 },
      run: { frame: 'run-0', frames: ['run-0', 'run-1', 'run-2', 'run-3'], frameRate: 9.5, repeat: -1 },
      attack: { frame: 'punch' },
      slam: { frame: 'ground-slam' },
      projectile: { frame: 'ice-blast' },
      charge: { frame: 'charge' },
      'jump-attack': { frame: 'jump-attack' },
      hurt: { frame: 'take-hit' },
      defeat: { frame: 'defeat' },
    },
    animationLimitations: [
      'idle, walk, and run use 4-frame loops; special attack/hit/defeat poses remain single keyframes.',
    ],
  },

  'tundra-behemoth': {
    id: 'tundra-behemoth',
    displayName: 'Tundra Behemoth',
    role: 'boss',
    world: 'tundra',
    placementApproved: true,
    legacyTextureKey: 'boss-behemoth',
    sourceSheetUrl: '/assets/aistudio/file_000000003eb88210a28d40dd09a3cf88_9551eeed.png',
    atlasKey: 'char-tundra-behemoth',
    atlasImageUrl: `${CHAR_BASE}/tundra-behemoth/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/tundra-behemoth/atlas.json`,
    atlasSize: [1861, 684],
    recommendedDisplayScale: 0.58,
    physicsBody: { width: 155, height: 165 },
    turnarounds: {
      front: poseUrl('tundra-behemoth', 'front'),
      side: poseUrl('tundra-behemoth', 'side'),
      back: poseUrl('tundra-behemoth', 'back'),
    },
    expressions: {
      closeup: exprUrl('tundra-behemoth', 'closeup'),
    },
    poses: {
      'idle-0': { frame: 'idle-0', url: poseUrl('tundra-behemoth', 'idle-0'), w: 231, h: 220, anchorX: 0.49128, anchorY: 0.99545, facing: 'right', isSingleKeyframe: false },
      'idle-1': { frame: 'idle-1', url: poseUrl('tundra-behemoth', 'idle-1'), w: 226, h: 220, anchorX: 0.49257, anchorY: 0.99545, facing: 'right', isSingleKeyframe: false },
      'idle-2': { frame: 'idle-2', url: poseUrl('tundra-behemoth', 'idle-2'), w: 223, h: 220, anchorX: 0.49366, anchorY: 0.99545, facing: 'right', isSingleKeyframe: false },
      'idle-3': { frame: 'idle-3', url: poseUrl('tundra-behemoth', 'idle-3'), w: 230, h: 220, anchorX: 0.49242, anchorY: 0.99545, facing: 'right', isSingleKeyframe: false },
      'walk-0': { frame: 'walk-0', url: poseUrl('tundra-behemoth', 'walk-0'), w: 223, h: 216, anchorX: 0.49906, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'walk-1': { frame: 'walk-1', url: poseUrl('tundra-behemoth', 'walk-1'), w: 216, h: 216, anchorX: 0.48819, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'walk-2': { frame: 'walk-2', url: poseUrl('tundra-behemoth', 'walk-2'), w: 223, h: 216, anchorX: 0.48535, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'walk-3': { frame: 'walk-3', url: poseUrl('tundra-behemoth', 'walk-3'), w: 219, h: 216, anchorX: 0.50149, anchorY: 0.99537, facing: 'right', isSingleKeyframe: false },
      'run-0': { frame: 'run-0', url: poseUrl('tundra-behemoth', 'run-0'), w: 231, h: 216, anchorX: 0.49783, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-1': { frame: 'run-1', url: poseUrl('tundra-behemoth', 'run-1'), w: 224, h: 216, anchorX: 0.51851, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-2': { frame: 'run-2', url: poseUrl('tundra-behemoth', 'run-2'), w: 242, h: 216, anchorX: 0.51494, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-3': { frame: 'run-3', url: poseUrl('tundra-behemoth', 'run-3'), w: 243, h: 216, anchorX: 0.50933, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'swipe-attack': { frame: 'swipe-attack', url: poseUrl('tundra-behemoth', 'swipe-attack'), w: 280, h: 215, anchorX: 0.56271, anchorY: 0.9907, facing: 'right', isSingleKeyframe: true },
      'ground-slam': { frame: 'ground-slam', url: poseUrl('tundra-behemoth', 'ground-slam'), w: 253, h: 181, anchorX: 0.50495, anchorY: 0.98895, facing: 'front', isSingleKeyframe: true },
      'ice-breath': { frame: 'ice-breath', url: poseUrl('tundra-behemoth', 'ice-breath'), w: 291, h: 223, anchorX: 0.44522, anchorY: 0.99103, facing: 'right', isSingleKeyframe: true },
      charge: { frame: 'charge', url: poseUrl('tundra-behemoth', 'charge'), w: 419, h: 205, anchorX: 0.46633, anchorY: 0.99024, facing: 'right', isSingleKeyframe: true },
      'jump-attack': { frame: 'jump-attack', url: poseUrl('tundra-behemoth', 'jump-attack'), w: 266, h: 237, anchorX: 0.50448, anchorY: 0.99156, facing: 'right', isSingleKeyframe: true },
      'take-hit': { frame: 'take-hit', url: poseUrl('tundra-behemoth', 'take-hit'), w: 362, h: 230, anchorX: 0.58533, anchorY: 0.9913, facing: 'right', isSingleKeyframe: true },
      defeat: { frame: 'defeat', url: poseUrl('tundra-behemoth', 'defeat'), w: 441, h: 123, anchorX: 0.5406, anchorY: 0.98374, facing: 'front', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle-0', frames: ['idle-0', 'idle-1', 'idle-2', 'idle-3'], frameRate: 5, repeat: -1 },
      walk: { frame: 'walk-0', frames: ['walk-0', 'walk-1', 'walk-2', 'walk-3'], frameRate: 6.5, repeat: -1 },
      run: { frame: 'run-0', frames: ['run-0', 'run-1', 'run-2', 'run-3'], frameRate: 9.5, repeat: -1 },
      attack: { frame: 'swipe-attack' },
      slam: { frame: 'ground-slam' },
      projectile: { frame: 'ice-breath' },
      charge: { frame: 'charge' },
      'jump-attack': { frame: 'jump-attack' },
      hurt: { frame: 'take-hit' },
      defeat: { frame: 'defeat' },
    },
    animationLimitations: [
      'idle, walk, and run use 4-frame loops; special attack/hit/defeat poses remain single keyframes.',
    ],
  },

  'the-guardian': {
    id: 'the-guardian',
    displayName: 'The Guardian',
    role: 'final-boss',
    world: 'frostfall',
    placementApproved: true,
    legacyTextureKey: 'boss-guardian',
    sourceSheetUrl: '/assets/aistudio/file_00000000b89882109ff95f69573d3c25_d4f4fe81.png',
    atlasKey: 'char-the-guardian',
    atlasImageUrl: `${CHAR_BASE}/the-guardian/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/the-guardian/atlas.json`,
    atlasSize: [1779, 688],
    recommendedDisplayScale: 0.68,
    physicsBody: { width: 118, height: 175 },
    turnarounds: {
      front: poseUrl('the-guardian', 'front'),
      side: poseUrl('the-guardian', 'side'),
      back: poseUrl('the-guardian', 'back'),
    },
    expressions: {},
    poses: {
      'idle-0': { frame: 'idle-0', url: poseUrl('the-guardian', 'idle-0'), w: 192, h: 216, anchorX: 0.49501, anchorY: 0.99537, facing: 'front', isSingleKeyframe: false },
      'idle-1': { frame: 'idle-1', url: poseUrl('the-guardian', 'idle-1'), w: 188, h: 216, anchorX: 0.49447, anchorY: 0.99074, facing: 'front', isSingleKeyframe: false },
      'idle-2': { frame: 'idle-2', url: poseUrl('the-guardian', 'idle-2'), w: 185, h: 216, anchorX: 0.49701, anchorY: 0.99537, facing: 'front', isSingleKeyframe: false },
      'idle-3': { frame: 'idle-3', url: poseUrl('the-guardian', 'idle-3'), w: 192, h: 216, anchorX: 0.49476, anchorY: 0.99074, facing: 'front', isSingleKeyframe: false },
      'walk-0': { frame: 'walk-0', url: poseUrl('the-guardian', 'walk-0'), w: 148, h: 211, anchorX: 0.46865, anchorY: 0.99052, facing: 'right', isSingleKeyframe: false },
      'walk-1': { frame: 'walk-1', url: poseUrl('the-guardian', 'walk-1'), w: 139, h: 211, anchorX: 0.46439, anchorY: 0.99052, facing: 'right', isSingleKeyframe: false },
      'walk-2': { frame: 'walk-2', url: poseUrl('the-guardian', 'walk-2'), w: 149, h: 211, anchorX: 0.4507, anchorY: 0.99052, facing: 'right', isSingleKeyframe: false },
      'walk-3': { frame: 'walk-3', url: poseUrl('the-guardian', 'walk-3'), w: 167, h: 211, anchorX: 0.44142, anchorY: 0.99052, facing: 'right', isSingleKeyframe: false },
      'run-0': { frame: 'run-0', url: poseUrl('the-guardian', 'run-0'), w: 198, h: 206, anchorX: 0.47889, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-1': { frame: 'run-1', url: poseUrl('the-guardian', 'run-1'), w: 195, h: 206, anchorX: 0.48151, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-2': { frame: 'run-2', url: poseUrl('the-guardian', 'run-2'), w: 208, h: 206, anchorX: 0.51388, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      'run-3': { frame: 'run-3', url: poseUrl('the-guardian', 'run-3'), w: 189, h: 206, anchorX: 0.46514, anchorY: 0.996, facing: 'right', isSingleKeyframe: false },
      jump: { frame: 'jump', url: poseUrl('the-guardian', 'jump'), w: 164, h: 182, anchorX: 0.43088, anchorY: 0.99451, facing: 'right', isSingleKeyframe: true },
      'energy-orb': { frame: 'energy-orb', url: poseUrl('the-guardian', 'energy-orb'), w: 274, h: 203, anchorX: 0.47705, anchorY: 0.99507, facing: 'right', isSingleKeyframe: true },
      'ground-slam': { frame: 'ground-slam', url: poseUrl('the-guardian', 'ground-slam'), w: 213, h: 170, anchorX: 0.45806, anchorY: 0.98235, facing: 'front', isSingleKeyframe: true },
      roar: { frame: 'roar', url: poseUrl('the-guardian', 'roar'), w: 211, h: 212, anchorX: 0.48623, anchorY: 0.99528, facing: 'front', isSingleKeyframe: true },
      'energy-slash': { frame: 'energy-slash', url: poseUrl('the-guardian', 'energy-slash'), w: 376, h: 248, anchorX: 0.53502, anchorY: 0.99597, facing: 'left', isSingleKeyframe: true },
      'crystal-eruption': { frame: 'crystal-eruption', url: poseUrl('the-guardian', 'crystal-eruption'), w: 400, h: 257, anchorX: 0.49436, anchorY: 0.98444, facing: 'front', isSingleKeyframe: true },
      'crystal-barrier': { frame: 'crystal-barrier', url: poseUrl('the-guardian', 'crystal-barrier'), w: 214, h: 234, anchorX: 0.47821, anchorY: 0.99573, facing: 'front', isSingleKeyframe: true },
      'take-hit': { frame: 'take-hit', url: poseUrl('the-guardian', 'take-hit'), w: 193, h: 187, anchorX: 0.54124, anchorY: 0.99465, facing: 'right', isSingleKeyframe: true },
      defeat: { frame: 'defeat', url: poseUrl('the-guardian', 'defeat'), w: 276, h: 105, anchorX: 0.47173, anchorY: 0.99048, facing: 'front', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle-0', frames: ['idle-0', 'idle-1', 'idle-2', 'idle-3'], frameRate: 5, repeat: -1 },
      walk: { frame: 'walk-0', frames: ['walk-0', 'walk-1', 'walk-2', 'walk-3'], frameRate: 6.5, repeat: -1 },
      run: { frame: 'run-0', frames: ['run-0', 'run-1', 'run-2', 'run-3'], frameRate: 9.5, repeat: -1 },
      jump: { frame: 'jump' },
      projectile: { frame: 'energy-orb' },
      slam: { frame: 'ground-slam' },
      roar: { frame: 'roar' },
      attack: { frame: 'energy-slash' },
      charge: { frame: 'crystal-eruption', note: 'Phase 2/3 area crystal eruption attack' },
      barrier: { frame: 'crystal-barrier' },
      hurt: { frame: 'take-hit' },
      defeat: { frame: 'defeat' },
    },
    animationLimitations: [
      'idle, walk, and run use 4-frame loops; special attack/hit/defeat poses remain single keyframes.',
      'energy-slash natively faces left on the sheet (animator automatically handles flipX).',
    ],
  },

  'thaw-fox': {
    id: 'thaw-fox',
    displayName: 'Thaw Fox',
    role: 'companion',
    world: 'frostfall',
    placementApproved: true,
    legacyTextureKey: 'thaw-fox',
    sourceSheetUrl: '/assets/aistudio/file_00000000bfc481f48cf1eaf5d039c65f_0607b057.png',
    atlasKey: 'char-thaw-fox',
    atlasImageUrl: `${CHAR_BASE}/thaw-fox/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/thaw-fox/atlas.json`,
    atlasSize: [1815, 736],
    recommendedDisplayScale: 0.24,
    physicsBody: { width: 140, height: 150 },
    turnarounds: {
      front: poseUrl('thaw-fox', 'front'),
      side: poseUrl('thaw-fox', 'side'),
      back: poseUrl('thaw-fox', 'back'),
    },
    expressions: {
      closeup: exprUrl('thaw-fox', 'closeup'),
      neutral: exprUrl('thaw-fox', 'neutral'),
      happy: exprUrl('thaw-fox', 'happy'),
      serious: exprUrl('thaw-fox', 'serious'),
      surprised: exprUrl('thaw-fox', 'surprised'),
      sad: exprUrl('thaw-fox', 'sad'),
      angry: exprUrl('thaw-fox', 'angry'),
      confused: exprUrl('thaw-fox', 'confused'),
    },
    poses: {
      'sit-0': { frame: 'sit-0', url: poseUrl('thaw-fox', 'sit-0'), w: 200, h: 252, anchorX: 0.64307, anchorY: 0.99206, facing: 'front', isSingleKeyframe: false },
      'sit-1': { frame: 'sit-1', url: poseUrl('thaw-fox', 'sit-1'), w: 221, h: 252, anchorX: 0.61574, anchorY: 0.99206, facing: 'front', isSingleKeyframe: false },
      'sit-2': { frame: 'sit-2', url: poseUrl('thaw-fox', 'sit-2'), w: 200, h: 252, anchorX: 0.64362, anchorY: 0.99206, facing: 'front', isSingleKeyframe: false },
      'sit-3': { frame: 'sit-3', url: poseUrl('thaw-fox', 'sit-3'), w: 198, h: 252, anchorX: 0.64331, anchorY: 0.99206, facing: 'front', isSingleKeyframe: false },
      'walk-0': { frame: 'walk-0', url: poseUrl('thaw-fox', 'walk-0'), w: 343, h: 234, anchorX: 0.64918, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'walk-1': { frame: 'walk-1', url: poseUrl('thaw-fox', 'walk-1'), w: 336, h: 234, anchorX: 0.65351, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'walk-2': { frame: 'walk-2', url: poseUrl('thaw-fox', 'walk-2'), w: 343, h: 234, anchorX: 0.6498, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'walk-3': { frame: 'walk-3', url: poseUrl('thaw-fox', 'walk-3'), w: 339, h: 234, anchorX: 0.65194, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'run-0': { frame: 'run-0', url: poseUrl('thaw-fox', 'run-0'), w: 339, h: 234, anchorX: 0.6548, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'run-1': { frame: 'run-1', url: poseUrl('thaw-fox', 'run-1'), w: 325, h: 234, anchorX: 0.65025, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'run-2': { frame: 'run-2', url: poseUrl('thaw-fox', 'run-2'), w: 334, h: 234, anchorX: 0.65046, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      'run-3': { frame: 'run-3', url: poseUrl('thaw-fox', 'run-3'), w: 333, h: 234, anchorX: 0.65366, anchorY: 0.99145, facing: 'right', isSingleKeyframe: false },
      jump: { frame: 'jump', url: poseUrl('thaw-fox', 'jump'), w: 285, h: 245, anchorX: 0.55382, anchorY: 0.99592, facing: 'right', isSingleKeyframe: true },
      sleep: { frame: 'sleep', url: poseUrl('thaw-fox', 'sleep'), w: 282, h: 202, anchorX: 0.52028, anchorY: 0.97525, facing: 'front', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'sit-0', frames: ['sit-0', 'sit-1', 'sit-2', 'sit-3'], frameRate: 3.5, repeat: -1 },
      walk: { frame: 'walk-0', frames: ['walk-0', 'walk-1', 'walk-2', 'walk-3'], frameRate: 8.5, repeat: -1 },
      run: { frame: 'run-0', frames: ['run-0', 'run-1', 'run-2', 'run-3'], frameRate: 11, repeat: -1 },
      jump: { frame: 'jump' },
      sit: { frame: 'sit-0', frames: ['sit-0', 'sit-1', 'sit-2', 'sit-3'], frameRate: 3.5, repeat: -1 },
      sleep: { frame: 'sleep' },
    },
    animationLimitations: [
      'sit/idle, walk, and run use 4-frame loops; jump and sleep remain single keyframes.',
    ],
  },

  'frost-spirit': {
    id: 'frost-spirit',
    displayName: 'Frost Spirit',
    role: 'npc',
    world: 'frostfall',
    placementApproved: true,
    legacyTextureKey: 'frost-spirit',
    sourceSheetUrl: '/assets/aistudio/file_000000001f3482109772359cda8ca74a_13aa51e9.png',
    atlasKey: 'char-frost-spirit',
    atlasImageUrl: `${CHAR_BASE}/frost-spirit/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/frost-spirit/atlas.json`,
    atlasSize: [1840, 766],
    recommendedDisplayScale: 0.34,
    physicsBody: { width: 120, height: 180 },
    turnarounds: {
      front: poseUrl('frost-spirit', 'front'),
      side: poseUrl('frost-spirit', 'side'),
      back: poseUrl('frost-spirit', 'back'),
    },
    expressions: {
      closeup: exprUrl('frost-spirit', 'closeup'),
      neutral: exprUrl('frost-spirit', 'neutral'),
      happy: exprUrl('frost-spirit', 'happy'),
      serious: exprUrl('frost-spirit', 'serious'),
      surprised: exprUrl('frost-spirit', 'surprised'),
      sad: exprUrl('frost-spirit', 'sad'),
      angry: exprUrl('frost-spirit', 'angry'),
      confused: exprUrl('frost-spirit', 'confused'),
    },
    poses: {
      'idle-float-0': { frame: 'idle-float-0', url: poseUrl('frost-spirit', 'idle-float-0'), w: 195, h: 266, anchorX: 0.51504, anchorY: 0.975, facing: 'front', isSingleKeyframe: false },
      'idle-float-1': { frame: 'idle-float-1', url: poseUrl('frost-spirit', 'idle-float-1'), w: 196, h: 266, anchorX: 0.51351, anchorY: 0.975, facing: 'front', isSingleKeyframe: false },
      'idle-float-2': { frame: 'idle-float-2', url: poseUrl('frost-spirit', 'idle-float-2'), w: 200, h: 266, anchorX: 0.51559, anchorY: 0.975, facing: 'front', isSingleKeyframe: false },
      'idle-float-3': { frame: 'idle-float-3', url: poseUrl('frost-spirit', 'idle-float-3'), w: 190, h: 266, anchorX: 0.51429, anchorY: 0.975, facing: 'front', isSingleKeyframe: false },
      'teleport-0': { frame: 'teleport-0', url: poseUrl('frost-spirit', 'teleport-0'), w: 301, h: 228, anchorX: 0.59928, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'teleport-1': { frame: 'teleport-1', url: poseUrl('frost-spirit', 'teleport-1'), w: 408, h: 228, anchorX: 0.67598, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'teleport-2': { frame: 'teleport-2', url: poseUrl('frost-spirit', 'teleport-2'), w: 359, h: 228, anchorX: 0.59331, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'teleport-3': { frame: 'teleport-3', url: poseUrl('frost-spirit', 'teleport-3'), w: 327, h: 228, anchorX: 0.60034, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'casting-magic-0': { frame: 'casting-magic-0', url: poseUrl('frost-spirit', 'casting-magic-0'), w: 193, h: 256, anchorX: 0.51609, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'casting-magic-1': { frame: 'casting-magic-1', url: poseUrl('frost-spirit', 'casting-magic-1'), w: 271, h: 256, anchorX: 0.32999, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'casting-magic-2': { frame: 'casting-magic-2', url: poseUrl('frost-spirit', 'casting-magic-2'), w: 299, h: 256, anchorX: 0.31971, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      'casting-magic-3': { frame: 'casting-magic-3', url: poseUrl('frost-spirit', 'casting-magic-3'), w: 270, h: 256, anchorX: 0.33486, anchorY: 0.975, facing: 'right', isSingleKeyframe: false },
      healing: { frame: 'healing', url: poseUrl('frost-spirit', 'healing'), w: 260, h: 265, anchorX: 0.46299, anchorY: 0.97736, facing: 'front', isSingleKeyframe: true },
      disappear: { frame: 'disappear', url: poseUrl('frost-spirit', 'disappear'), w: 291, h: 237, anchorX: 0.58679, anchorY: 0.9789, facing: 'right', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle-float-0', frames: ['idle-float-0', 'idle-float-1', 'idle-float-2', 'idle-float-3'], frameRate: 5.5, repeat: -1 },
      float: { frame: 'idle-float-0', frames: ['idle-float-0', 'idle-float-1', 'idle-float-2', 'idle-float-3'], frameRate: 5.5, repeat: -1 },
      cast: { frame: 'casting-magic-0', frames: ['casting-magic-0', 'casting-magic-1', 'casting-magic-2', 'casting-magic-3'], frameRate: 8, repeat: -1 },
      attack: { frame: 'casting-magic-0', frames: ['casting-magic-0', 'casting-magic-1', 'casting-magic-2', 'casting-magic-3'], frameRate: 8, repeat: -1 },
      heal: { frame: 'healing' },
      teleport: { frame: 'teleport-0', frames: ['teleport-0', 'teleport-1', 'teleport-2', 'teleport-3'], frameRate: 9, repeat: -1 },
      walk: { frame: 'teleport-0', frames: ['teleport-0', 'teleport-1', 'teleport-2', 'teleport-3'], frameRate: 9, repeat: -1 },
      disappear: { frame: 'disappear' },
    },
    animationLimitations: [
      'float/idle, teleport/walk, and cast use 4-frame loops; healing and disappear remain single keyframes.',
    ],
  },

  'dark-crystal-stalker': {
    id: 'dark-crystal-stalker',
    displayName: 'Dark Crystal Stalker',
    role: 'enemy',
    world: 'frostfall',
    placementApproved: true,
    legacyTextureKey: 'slime-0',
    sourceSheetUrl: '/assets/aistudio/file_000000005fec821080a095de89537602_1384e967.png',
    atlasKey: 'char-dark-crystal-stalker',
    atlasImageUrl: `${CHAR_BASE}/dark-crystal-stalker/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/dark-crystal-stalker/atlas.json`,
    atlasSize: [1576, 279],
    recommendedDisplayScale: 0.36,
    physicsBody: { width: 125, height: 90 },
    turnarounds: {
      front: poseUrl('dark-crystal-stalker', 'front'),
      side: poseUrl('dark-crystal-stalker', 'side'),
      back: poseUrl('dark-crystal-stalker', 'back'),
    },
    expressions: {},
    poses: {
      idle: { frame: 'idle', url: poseUrl('dark-crystal-stalker', 'idle'), w: 160, h: 135, anchorX: 0.53631, anchorY: 0.99259, facing: 'front', isSingleKeyframe: true },
      walk: { frame: 'walk', url: poseUrl('dark-crystal-stalker', 'walk'), w: 198, h: 129, anchorX: 0.5403, anchorY: 0.99225, facing: 'right', isSingleKeyframe: true },
      run: { frame: 'run', url: poseUrl('dark-crystal-stalker', 'run'), w: 232, h: 130, anchorX: 0.51783, anchorY: 0.99231, facing: 'right', isSingleKeyframe: true },
      'attack-swipe': { frame: 'attack-swipe', url: poseUrl('dark-crystal-stalker', 'attack-swipe'), w: 363, h: 156, anchorX: 0.46823, anchorY: 0.98718, facing: 'right', isSingleKeyframe: true },
      'jump-attack': { frame: 'jump-attack', url: poseUrl('dark-crystal-stalker', 'jump-attack'), w: 330, h: 156, anchorX: 0.50276, anchorY: 0.98718, facing: 'right', isSingleKeyframe: true },
      'get-hit': { frame: 'get-hit', url: poseUrl('dark-crystal-stalker', 'get-hit'), w: 265, h: 135, anchorX: 0.45622, anchorY: 0.99259, facing: 'right', isSingleKeyframe: true },
      defeat: { frame: 'defeat', url: poseUrl('dark-crystal-stalker', 'defeat'), w: 340, h: 111, anchorX: 0.48795, anchorY: 0.98198, facing: 'right', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle' },
      walk: { frame: 'walk' },
      run: { frame: 'run' },
      attack: { frame: 'attack-swipe' },
      'jump-attack': { frame: 'jump-attack' },
      hurt: { frame: 'get-hit' },
      defeat: { frame: 'defeat' },
    },
    animationLimitations: [
      'Single keyframe pose per state (walk/run/attack/hit/defeat are 1 frame each).',
    ],
  },

  'dark-crystal-beast': {
    id: 'dark-crystal-beast',
    displayName: 'Dark Crystal Beast',
    role: 'mini-boss',
    world: 'frostfall',
    placementApproved: false,
    legacyTextureKey: null,
    sourceSheetUrl: '/assets/aistudio/file_000000005fec821080a095de89537602_1384e967.png',
    atlasKey: 'char-dark-crystal-beast',
    atlasImageUrl: `${CHAR_BASE}/dark-crystal-beast/atlas.png`,
    atlasJsonUrl: `${CHAR_BASE}/dark-crystal-beast/atlas.json`,
    atlasSize: [1535, 176],
    recommendedDisplayScale: 0.85,
    physicsBody: { width: 175, height: 130 },
    turnarounds: {
      front: poseUrl('dark-crystal-beast', 'front'),
      side: poseUrl('dark-crystal-beast', 'side'),
      back: poseUrl('dark-crystal-beast', 'back'),
    },
    expressions: {},
    poses: {
      idle: { frame: 'idle', url: poseUrl('dark-crystal-beast', 'idle'), w: 261, h: 168, anchorX: 0.5553, anchorY: 0.9524, facing: 'front', isSingleKeyframe: true },
      walk: { frame: 'walk', url: poseUrl('dark-crystal-beast', 'walk'), w: 274, h: 151, anchorX: 0.6131, anchorY: 0.9603, facing: 'right', isSingleKeyframe: true },
      run: { frame: 'run', url: poseUrl('dark-crystal-beast', 'run'), w: 271, h: 150, anchorX: 0.65, anchorY: 0.96, facing: 'right', isSingleKeyframe: true },
      'attack-charge': { frame: 'attack-charge', url: poseUrl('dark-crystal-beast', 'attack-charge'), w: 215, h: 165, anchorX: 0.494, anchorY: 0.9697, facing: 'front', isSingleKeyframe: true },
      roar: { frame: 'roar', url: poseUrl('dark-crystal-beast', 'roar'), w: 213, h: 167, anchorX: 0.5857, anchorY: 0.9641, facing: 'right', isSingleKeyframe: true },
      'tail-slam': { frame: 'tail-slam', url: poseUrl('dark-crystal-beast', 'tail-slam'), w: 273, h: 150, anchorX: 0.5875, anchorY: 0.9467, facing: 'right', isSingleKeyframe: true },
    },
    states: {
      idle: { frame: 'idle' },
      walk: { frame: 'walk' },
      run: { frame: 'run' },
      charge: { frame: 'attack-charge' },
      attack: { frame: 'attack-charge' },
      roar: { frame: 'roar' },
      slam: { frame: 'tail-slam' },
      hurt: { frame: 'roar', isFallback: true, note: 'No dedicated get-hit pose on reference sheet.' },
      defeat: { frame: 'tail-slam', isFallback: true, note: 'No dedicated defeat pose on reference sheet.' },
    },
    animationLimitations: [
      'Mini-boss level placement is NOT approved yet; keep unspawned in levels.',
      'Missing dedicated get-hit and defeat poses on the reference sheet.',
      'walk and attack-charge have subtle dark under-chest shadow due to dark volcanic stone tone.',
      'Single keyframe pose per state.',
    ],
  },
};

export const ALL_CHARACTER_ASSET_IDS: CharacterAssetId[] = Object.keys(
  CHARACTER_ASSET_REGISTRY
) as CharacterAssetId[];

export const APPROVED_CHARACTER_ASSET_IDS: CharacterAssetId[] = ALL_CHARACTER_ASSET_IDS.filter(
  (id) => CHARACTER_ASSET_REGISTRY[id].placementApproved
);

export function getCharacterSpec(id: CharacterAssetId): CharacterAssetSpec {
  return CHARACTER_ASSET_REGISTRY[id];
}

export function getExpressionUrl(
  id: CharacterAssetId,
  expression: CharacterExpressionKey
): string | null {
  const spec = CHARACTER_ASSET_REGISTRY[id];
  return spec.expressions[expression] ?? spec.expressions.neutral ?? spec.expressions.closeup ?? null;
}

export function resolveCharacterFrame(
  id: CharacterAssetId,
  state: CharacterAnimState
): CharacterFrameMeta | null {
  const spec = CHARACTER_ASSET_REGISTRY[id];
  const mapping = spec.states[state] ?? spec.states.idle;
  if (!mapping) return null;
  return spec.poses[mapping.frame] ?? null;
}

/**
 * Queues Phaser 4 Texture Atlas loads in a scene's preload() without forcing unused assets
 * or altering Lofi's existing asset loading pipeline.
 */
export function preloadCharacterAtlases(
  scene: Phaser.Scene,
  ids: CharacterAssetId[] = ALL_CHARACTER_ASSET_IDS
): void {
  for (const id of ids) {
    const spec = CHARACTER_ASSET_REGISTRY[id];
    if (!scene.textures.exists(spec.atlasKey)) {
      scene.load.atlas(spec.atlasKey, spec.atlasImageUrl, spec.atlasJsonUrl);
    }
  }
}
