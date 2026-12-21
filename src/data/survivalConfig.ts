import type { SurvivalAbilityConfig, SurvivalAbilityId } from '../types/survival.ts';

/**
 * Single centralized balancing & tuning file for Survival Mode.
 * Confirmed product rules:
 * - Solo-only Survival Mode
 * - Non-lethal design only (Freeze, Snow Ball, Wind Blast — no Attack button)
 * - Max 100 waves; Wave 1 starts with 5 small mixed enemies
 * - Option A capped smooth linear curve: 5 + floor((wave - 1) * 1.15)
 * - Milestone Beasts: W1-4: 0, W5-9: 1, W10-14: 2, W15-19: 3, W20-24: 4, W25-29: 5, W30-34: 6, W35-100: 7 cap
 * - Clear regular wave before next wave starts; active Beasts persist until calmed/cleared
 * - 3 hearts, each with a 100% active health bar; losing 1 heart resets next heart to 100%
 */

export const SURVIVAL_MAX_WAVES = 100;
export const SURVIVAL_MAX_HEARTS = 3;
export const SURVIVAL_HEALTH_PER_HEART = 100;
export const SURVIVAL_NEXT_HEART_RESET_PCT = 100;
export const SURVIVAL_INVULN_AFTER_HIT_MS = 720;
export const SURVIVAL_INVULN_AFTER_HEART_LOSS_MS = 1650;

export const SURVIVAL_WAVE_INTRO_MS = 1800;
export const SURVIVAL_WAVE_CLEAR_PAUSE_MS = 2200;

export const SURVIVAL_ACTIVE_BEAST_CAP = 3;

/**
 * Controls flying enemy hit damage:
 * - 'card': uses Reference B per-card values (Snowy Owl 6%, Frost Raven 6%, Ice Moth 8%, Crystal Bat draft 6%).
 * - 'flat_2': uses Reference B footnote ("Flying enemies deal 2% per hit").
 */
export const SURVIVAL_FLYING_DAMAGE_MODE: 'card' | 'flat_2' = 'card';

/**
 * Option A — Smooth linear ramp with mobile-safe active enemy cap.
 */
export function getSurvivalRegularEnemyCount(wave: number): number {
  const clamped = Math.max(1, Math.min(SURVIVAL_MAX_WAVES, Math.floor(wave)));
  return 5 + Math.floor((clamped - 1) * 1.15);
}

/**
 * Caps active regular creatures on screen simultaneously for smooth mobile framerates.
 */
export function getSurvivalActiveRegularCap(wave: number): number {
  if (wave < 10) return 10;
  if (wave < 30) return 12;
  return 14;
}

/**
 * Approved PDF beast milestone schedule (p. 3):
 * W1-4: 0 | W5-9: 1 | W10-14: 2 | W15-19: 3 | W20-24: 4 | W25-29: 5 | W30-34: 6 | W35-100: 7 (cap)
 */
export function getSurvivalBeastMilestoneCount(wave: number): number {
  const clamped = Math.max(1, Math.min(SURVIVAL_MAX_WAVES, Math.floor(wave)));
  if (clamped < 5) return 0;
  return Math.min(7, Math.floor(clamped / 5));
}

/**
 * True on waves where beast milestone increases (5, 10, 15, 20, 25, 30, 35, and repeat check every 5 waves).
 */
export function isSurvivalMilestoneWave(wave: number): boolean {
  return wave >= 5 && wave % 5 === 0;
}

export const SURVIVAL_ABILITIES: Record<SurvivalAbilityId, SurvivalAbilityConfig> = {
  freeze: {
    id: 'freeze',
    label: 'Freeze',
    keyHint: 'Q',
    cooldownMs: 3600,
    rangePx: 235,
    calmPower: 52,
    weaknessMultiplier: 1.75,
    knockbackX: 85,
    knockbackY: -40,
    statusEffect: 'freeze',
    statusDurationMs: 2800,
    slowFactor: 0,
    colorHex: '#67e8f9',
    description: 'Freezes nearby threats solid in frost crystals and builds high calm.',
  },
  snow_ball: {
    id: 'snow_ball',
    label: 'Snow Ball',
    keyHint: 'E',
    cooldownMs: 780,
    rangePx: 540,
    calmPower: 38,
    weaknessMultiplier: 1.65,
    knockbackX: 215,
    knockbackY: -120,
    statusEffect: 'chill_slow',
    statusDurationMs: 2200,
    slowFactor: 0.48,
    projectileSpeed: 640,
    colorHex: '#e0f2fe',
    description: 'Tosses a frosty snowball that slows and calms the target it bonks.',
  },
  wind_blast: {
    id: 'wind_blast',
    label: 'Wind Blast',
    keyHint: 'R',
    cooldownMs: 2400,
    rangePx: 295,
    calmPower: 30,
    weaknessMultiplier: 1.75,
    knockbackX: 430,
    knockbackY: -220,
    statusEffect: 'gust_disrupt',
    statusDurationMs: 1700,
    slowFactor: 0.55,
    colorHex: '#93c5fd',
    description: 'Wide non-lethal gust that pushes enemies back and disrupts dives and charges.',
  },
};

export const SURVIVAL_REWARDS = {
  coinsPerWaveCleared: 18,
  xpPerWaveCleared: 28,
  coinsPerBeastCalmed: 25,
  xpPerBeastCalmed: 40,
  wave100ClearBonusCoins: 450,
  wave100ClearBonusXp: 600,
  maxCoinsPerWaveCap: 60,
  maxXpPerWaveCap: 90,
  minRunDurationMs: 2500,
  runExpiryMs: 4 * 60 * 60 * 1000, // 4 hours for long endurance runs
  scorePerWave: 150,
  scorePerCalmed: 25,
  scorePerBeast: 120,
  scorePerHeartRemaining: 100,
} as const;
