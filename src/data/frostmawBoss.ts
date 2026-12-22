import type { FrostmawAnimationKey, SurvivalAbilityId } from '../types/survival.ts';

export interface FrostmawAnimationAsset {
  key: FrostmawAnimationKey;
  phaserKey: string;
  textureKey: string;
  url: string;
  frameWidth: number;
  frameHeight: number;
  frameCount: number;
  frameRate: number;
  repeat: number; // -1 loop, 0 play once
}

export const FROSTMAW_FRAME_WIDTH = 380;
export const FROSTMAW_FRAME_HEIGHT = 384;

/**
 * Approved recurring boss schedule: every 7 waves through Wave 98.
 */
export const FROSTMAW_APPEAR_WAVES: readonly number[] = [
  7, 14, 21, 28, 35, 42, 49, 56, 63, 70, 77, 84, 91, 98,
];

export function isFrostmawWave(wave: number): boolean {
  return FROSTMAW_APPEAR_WAVES.includes(wave);
}

/**
 * Centralized approved configuration for Frostmaw, The Arena Guardian.
 * Kept strictly separate from the 20-enemy SURVIVAL_ENEMIES roster.
 */
export const FROSTMAW_CONFIG = {
  id: 'frostmaw',
  name: 'FROSTMAW',
  subtitle: 'THE ARENA GUARDIAN',
  warningTitle: 'WARNING! FROSTMAW HAS ENTERED THE ARENA!',
  warningSubtitle: 'DEFEAT THE BEAST BEFORE IT DRAINS YOUR LIFE!',

  // Visual sizing tuned to ~200x160px visible body (matching approved sheet vs Lofi 0.78 scale)
  spriteScale: 0.58,
  bodyWidth: 162,
  bodyHeight: 132,

  // Approved flat percentage health & damage across all 14 appearances (NO hidden scaling/resistance)
  maxHpPct: 100,
  attackDamagePctToLofi: 15,
  lifeDrainPct: 5,
  lifeDrainIntervalMs: 5000,
  abilityDamagePctToBoss: {
    freeze: 20,
    wind_blast: 10,
    snow_ball: 5,
  } as Record<SurvivalAbilityId, number>,

  // Approved contact rule: walk/run/idle NEVER damage Lofi — attacks/active collision only
  contactDamageOnlyDuringAttack: true,

  // Approved configurable timings (ms)
  entranceDurationMs: 2600,
  attackCooldownMs: 2800,
  lateAttackCooldownMs: 2500,
  lateAttackWaveThreshold: 49,

  windupMs: {
    ground_slam: 650,
    ice_blast: 550,
    dive_attack: 750,
  },
  activeMs: {
    ground_slam: 420,
    ice_blast: 320,
    dive_attack: 620,
  },
  recoveryMs: {
    ground_slam: 700,
    ice_blast: 600,
    dive_attack: 800,
  },

  takeoffDurationMs: 720,
  flightHoverDurationMs: 1100,
  landingDurationMs: 720,
  hurtReactionMs: 350,
  defeatDurationMs: 1800,

  // Approved movement & attack speeds (px/s) and Ground Slam reach (px each side)
  speeds: {
    walk: 95,
    run: 175,
    flight: 150,
    dive: 460,
    projectile: 380,
  },
  groundSlamReachPx: 280,
  groundSlamTriggerDistPx: 290,
  iceBlastTriggerMinDistPx: 190,
  flightAltitudeOffsetPx: 210,

  // Separate configurable boss reward: NO Coins or XP yet; score scaled to existing Survival rewards
  // (scorePerWave = 150, scorePerBeast = 120 -> 300 = 2x a wave, 2.5x a Beast)
  rewards: {
    score: 300,
    coins: 0,
    xp: 0,
  },
} as const;

export function getFrostmawAttackCooldownMs(wave: number): number {
  return wave >= FROSTMAW_CONFIG.lateAttackWaveThreshold
    ? FROSTMAW_CONFIG.lateAttackCooldownMs
    : FROSTMAW_CONFIG.attackCooldownMs;
}

/**
 * Complete registry of all 12 distinct transparent RGBA animation spritesheets
 * plus 2 separate VFX sprites generated from the approved Frostmaw reference.
 */
export const FROSTMAW_ANIMATIONS: Record<FrostmawAnimationKey, FrostmawAnimationAsset> = {
  entrance: {
    key: 'entrance',
    phaserKey: 'frostmaw-anim-entrance',
    textureKey: 'frostmaw-tex-entrance',
    url: '/assets/frostmaw/frostmaw_entrance.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 4,
    repeat: 0,
  },
  idle: {
    key: 'idle',
    phaserKey: 'frostmaw-anim-idle',
    textureKey: 'frostmaw-tex-idle',
    url: '/assets/frostmaw/frostmaw_idle.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 5,
    repeat: -1,
  },
  walk: {
    key: 'walk',
    phaserKey: 'frostmaw-anim-walk',
    textureKey: 'frostmaw-tex-walk',
    url: '/assets/frostmaw/frostmaw_walk.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: -1,
  },
  run: {
    key: 'run',
    phaserKey: 'frostmaw-anim-run',
    textureKey: 'frostmaw-tex-run',
    url: '/assets/frostmaw/frostmaw_run.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 9,
    repeat: -1,
  },
  ground_slam: {
    key: 'ground_slam',
    phaserKey: 'frostmaw-anim-ground-slam',
    textureKey: 'frostmaw-tex-ground-slam',
    url: '/assets/frostmaw/frostmaw_ground_slam.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: 0,
  },
  ice_blast: {
    key: 'ice_blast',
    phaserKey: 'frostmaw-anim-ice-blast',
    textureKey: 'frostmaw-tex-ice-blast',
    url: '/assets/frostmaw/frostmaw_ice_blast.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: 0,
  },
  dive_attack: {
    key: 'dive_attack',
    phaserKey: 'frostmaw-anim-dive-attack',
    textureKey: 'frostmaw-tex-dive-attack',
    url: '/assets/frostmaw/frostmaw_dive_attack.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: 0,
  },
  flight: {
    key: 'flight',
    phaserKey: 'frostmaw-anim-flight',
    textureKey: 'frostmaw-tex-flight',
    url: '/assets/frostmaw/frostmaw_flight.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 7,
    repeat: -1,
  },
  takeoff: {
    key: 'takeoff',
    phaserKey: 'frostmaw-anim-takeoff',
    textureKey: 'frostmaw-tex-takeoff',
    url: '/assets/frostmaw/frostmaw_takeoff.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: 0,
  },
  landing: {
    key: 'landing',
    phaserKey: 'frostmaw-anim-landing',
    textureKey: 'frostmaw-tex-landing',
    url: '/assets/frostmaw/frostmaw_landing.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 6,
    repeat: 0,
  },
  hurt: {
    key: 'hurt',
    phaserKey: 'frostmaw-anim-hurt',
    textureKey: 'frostmaw-tex-hurt',
    url: '/assets/frostmaw/frostmaw_hurt.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 2,
    frameRate: 7,
    repeat: 0,
  },
  defeat: {
    key: 'defeat',
    phaserKey: 'frostmaw-anim-defeat',
    textureKey: 'frostmaw-tex-defeat',
    url: '/assets/frostmaw/frostmaw_defeat.png',
    frameWidth: FROSTMAW_FRAME_WIDTH,
    frameHeight: FROSTMAW_FRAME_HEIGHT,
    frameCount: 4,
    frameRate: 4,
    repeat: 0,
  },
};

export const FROSTMAW_VFX = {
  projectile: {
    textureKey: 'frostmaw-vfx-projectile',
    url: '/assets/frostmaw/frostmaw_vfx_projectile.png',
    width: 320,
    height: 160,
  },
  shockwave: {
    textureKey: 'frostmaw-vfx-shockwave',
    url: '/assets/frostmaw/frostmaw_vfx_shockwave.png',
    width: 320,
    height: 220,
  },
} as const;
