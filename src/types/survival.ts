export type SurvivalBattlegroundId = 'frostpeak_island' | 'frozen_tundra' | 'frostfall';

export type SurvivalAbilityId = 'freeze' | 'snow_ball' | 'wind_blast';

export type SurvivalEnemySpeedTier = 'slow' | 'medium' | 'fast' | 'very_fast' | 'flyer';

export type SurvivalEnemyRole =
  | 'dasher'
  | 'charger'
  | 'leaper'
  | 'spider_slow'
  | 'bruiser'
  | 'golem'
  | 'ambusher'
  | 'caster'
  | 'flyer_diver'
  | 'flyer_dust'
  | 'flyer_bat'
  | 'guardian';

export interface SurvivalEnemyPalette {
  body: string;
  accent: string;
  highlight: string;
  eye: string;
  outline: string;
}

export interface SurvivalEnemyDef {
  id: string;
  name: string;
  battleground: SurvivalBattlegroundId;
  /** Draft percentage damage against the active 100% heart health bar (Ref B). */
  damagePct: number;
  /** Optional flat flying-hit damage override when flyingDamageMode === 'flat_2'. */
  flyingFlatDamagePct?: number;
  speedTier: SurvivalEnemySpeedTier;
  moveSpeed: number;
  role: SurvivalEnemyRole;
  specialLabel: string;
  weakness: SurvivalAbilityId;
  flying: boolean;
  /** Non-lethal Chill / Calm meter capacity before the creature retreats peacefully. */
  calmThreshold: number;
  /** Base visual scale in world space. */
  scale: number;
  /** Width & height of hitbox in world pixels. */
  bodyWidth: number;
  bodyHeight: number;
  /** Small agile enemies eligible from Wave 1. */
  starterEligible: boolean;
  /** True when promoted as a Frozen Tundra special guardian or milestone beast template. */
  specialVariant?: boolean;
  /** True for Crystal Bat (in p.4 table but omitted from Ref B graphic). */
  draft?: boolean;
  /** Non-lethal status effect applied to Lofi on special hit. */
  appliesSlowPct?: number;
  slowDurationMs?: number;
  palette: SurvivalEnemyPalette;
  shape:
    | 'wolf'
    | 'boar'
    | 'leopard'
    | 'spider'
    | 'bear'
    | 'golem'
    | 'fox'
    | 'serpent'
    | 'wraith'
    | 'demon'
    | 'goat'
    | 'lizard'
    | 'crab'
    | 'wolverine'
    | 'moth'
    | 'owl'
    | 'raven'
    | 'stalker'
    | 'bat';
}

export interface SurvivalPlatformDef {
  id: string;
  x: number;
  y: number;
  widthTiles: number;
  kind: 'solid' | 'bridge' | 'unstable' | 'collapsing';
  /** Optional elevated prop decoration tag rendered cleanly without blocking movement. */
  prop?: 'cabin' | 'watchtower' | 'arch' | 'cave' | 'waterfall' | 'ruin' | 'tree' | 'crystal';
}

export interface SurvivalHazardDef {
  id: string;
  kind: 'spikes' | 'swinging_log' | 'hanging_log' | 'melt_pool';
  x: number;
  y: number;
  width?: number;
  height?: number;
  damagePct: number;
  slowPct?: number;
  swingRadius?: number;
  /** When true, aligns collision hitbox directly onto baked map artwork instead of drawing placeholder shapes. */
  invisible?: boolean;
}

export interface SurvivalCollisionRect {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  oneWay?: boolean;
  tier: 'upper' | 'floating' | 'middle' | 'stair' | 'lower' | 'wall';
}

export interface SurvivalStaircaseDef {
  id: string;
  /** Top step left-edge world coordinate */
  startX: number;
  startY: number;
  /** Bottom step right-edge world coordinate */
  endX: number;
  endY: number;
  steps: number;
}

export interface SurvivalEnergyPortalDef {
  id: string;
  label: string;
  /** World center X of the portal */
  x: number;
  /** World Y of the floor right beneath the portal */
  floorY: number;
  width: number;
  height: number;
}

export interface SurvivalMappedArtDef {
  textureKey: string;
  url: string;
  nativeWidth: number;
  nativeHeight: number;
  uniformScale: number;
  cameraZoom: number;
  collisions: SurvivalCollisionRect[];
  staircases: SurvivalStaircaseDef[];
  energyPortal: SurvivalEnergyPortalDef;
  /** Optional list of multiple portals sharing the SAME single once-per-wave refill rule. */
  energyPortals?: SurvivalEnergyPortalDef[];
  upperPortal?: { x: number; floorY: number };
}

export interface SurvivalBattlegroundDef {
  id: SurvivalBattlegroundId;
  name: string;
  subtitle: string;
  difficultyLabel: string;
  biome: 'alpine_day' | 'moonlit_tundra' | 'stormy_frostfall';
  backdropKey: 'bg-story' | 'bg-rescue';
  tintHex: number;
  skyOverlayHex: string;
  worldWidth: number;
  worldHeight: number;
  spawnPoint: { x: number; y: number };
  spawnEdges: Array<{ x: number; y: number }>;
  skySpawnY: { min: number; max: number };
  platforms: SurvivalPlatformDef[];
  hazards: SurvivalHazardDef[];
  landmarks: Array<{
    kind: 'cabin' | 'watchtower' | 'arch' | 'cave' | 'waterfall' | 'ruin' | 'tree' | 'lighthouse' | 'crystal';
    x: number;
    y: number;
    scale?: number;
  }>;
  mappedArt?: SurvivalMappedArtDef;
  specialGuardians?: string[];
  accentColor: string;
  badgeColor: string;
}

export interface SurvivalAbilityConfig {
  id: SurvivalAbilityId;
  label: string;
  keyHint: string;
  cooldownMs: number;
  rangePx: number;
  calmPower: number;
  weaknessMultiplier: number;
  knockbackX: number;
  knockbackY: number;
  statusEffect: 'freeze' | 'chill_slow' | 'gust_disrupt';
  statusDurationMs: number;
  slowFactor: number;
  projectileSpeed?: number;
  colorHex: string;
  description: string;
}

export interface SurvivalSpawnEntry {
  enemyId: string;
  isBeast: boolean;
  isTundraSpecial?: boolean;
  delayMs: number;
  spawnEdgeIndex: number;
  airborne: boolean;
}

export interface SurvivalWavePlan {
  wave: number;
  battleground: SurvivalBattlegroundId;
  regularTotal: number;
  beastMilestoneTotal: number;
  newBeastsToSpawn: number;
  persistentBeastsCarried: number;
  activeRegularCap: number;
  activeBeastCap: number;
  regularQueue: SurvivalSpawnEntry[];
  beastQueue: SurvivalSpawnEntry[];
  isMilestoneWave: boolean;
}

export type SurvivalWaveTransitionPhase =
  | 'none'
  | 'wave_cleared'
  | 'countdown'
  | 'next_wave'
  | 'final_victory';

export interface SurvivalWaveTransitionSnapshot {
  phase: SurvivalWaveTransitionPhase;
  clearedWave: number;
  nextWave: number;
  countdownValue: number;
  phaseElapsedMs: number;
  phaseDurationMs: number;
}

export type FrostmawAnimationKey =
  | 'entrance'
  | 'idle'
  | 'walk'
  | 'run'
  | 'ground_slam'
  | 'ice_blast'
  | 'dive_attack'
  | 'flight'
  | 'takeoff'
  | 'landing'
  | 'hurt'
  | 'defeat';

export interface FrostmawBossHudSnapshot {
  active: boolean;
  name: string;
  subtitle: string;
  wave: number;
  hpPct: number; // 0..100
  state: FrostmawAnimationKey | 'inactive';
  entering: boolean;
  defeated: boolean;
  hurtFlash: boolean;
  warningTitle: string;
  warningSubtitle: string;
}

export interface SurvivalHudSnapshot {
  battlegroundId: SurvivalBattlegroundId;
  battlegroundName: string;
  hearts: number;
  maxHearts: number;
  healthPct: number;
  wave: number;
  maxWaves: number;
  waveState: 'intro' | 'active' | 'cleared' | 'victory' | 'defeat';
  regularRemaining: number;
  activeBeasts: number;
  enemiesRemainingTotal: number;
  totalCalmed: number;
  beastsCalmed: number;
  score: number;
  coinsEarned: number;
  elapsedSec: number;
  paused: boolean;
  hintText: string | null;
  playerSlowed: boolean;
  abilityCooldownsMs: Record<SurvivalAbilityId, number>;
  abilityMaxCooldownsMs: Record<SurvivalAbilityId, number>;
  specialBeastActive: boolean;
  waveTransition?: SurvivalWaveTransitionSnapshot;
  boss?: FrostmawBossHudSnapshot;
}

export interface SurvivalRunResult {
  battlegroundId: SurvivalBattlegroundId;
  battlegroundName: string;
  won: boolean;
  reason?: string;
  wavesCleared: number;
  highestWave: number;
  totalCalmed: number;
  beastsCalmed: number;
  score: number;
  coinsEarned: number;
  xpEarned: number;
  durationSec: number;
  heartsRemaining: number;
  healthPctRemaining: number;
}

export interface SurvivalRunStartResponse {
  ok: boolean;
  runId: string;
  battlegroundId: SurvivalBattlegroundId;
  startedAt: string;
  expiresAt: string;
}

export interface SurvivalRunCompleteResponse {
  status: 'claimed' | 'pending_auth';
  runId: string;
  score: number;
  coinsGranted: number;
  xpGranted: number;
  coinsPending?: number;
  xpPending?: number;
  idempotentReplay: boolean;
  player: import('./rescue').PlayerServerSnapshot;
}
