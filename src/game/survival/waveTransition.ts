import type { SurvivalWaveTransitionPhase, SurvivalWaveTransitionSnapshot } from '../../types/survival';

/** Duration of the centered "WAVE {N} CLEARED!" celebration banner. */
export const WAVE_CLEARED_BANNER_MS = 1800;

/** Total countdown seconds displayed as 5 -> 4 -> 3 -> 2 -> 1. */
export const WAVE_COUNTDOWN_SECONDS = 5;

/** Total countdown duration in milliseconds. */
export const WAVE_COUNTDOWN_MS = WAVE_COUNTDOWN_SECONDS * 1000;

/** Duration of the "WAVE {N+1}" start announcement before combat resumes. */
export const NEXT_WAVE_BANNER_MS = 1100;

/** Duration of the final Wave 100 conquered celebration banner before results screen. */
export const FINAL_VICTORY_BANNER_MS = 2200;

/**
 * Clamp single-frame delta so backgrounded tabs, mobile app-switching, or frame
 * hitches can never skip countdown beats or jump past the intermission.
 */
export const MAX_TRANSITION_DELTA_MS = 100;

export interface SurvivalWaveTransitionTickResult extends SurvivalWaveTransitionSnapshot {
  phaseChanged: boolean;
  /** Emitted once per integer second (5, 4, 3, 2, 1) during countdown, otherwise null. */
  countdownTick: number | null;
  /** True exactly once when the next wave announcement finishes and next wave should start. */
  startNextWave: boolean;
  /** Target wave number to pass to prepareWave when startNextWave is true. */
  targetNextWave: number;
  /** True exactly once when the final Wave 100 celebration finishes. */
  finishFinalVictory: boolean;
}

const PHASE_DURATIONS: Record<SurvivalWaveTransitionPhase, number> = {
  none: 0,
  wave_cleared: WAVE_CLEARED_BANNER_MS,
  countdown: WAVE_COUNTDOWN_MS,
  next_wave: NEXT_WAVE_BANNER_MS,
  final_victory: FINAL_VICTORY_BANNER_MS,
};

/**
 * Pure, framework-free, pause-safe state machine for Survival Mode wave completion,
 * 5-second countdown, next-wave announcement, and Wave 100 victory finale.
 *
 * Uses delta-accumulated simulation time rather than wall-clock deadlines so
 * pause/resume and tab suspension always preserve the exact remaining time.
 */
export class SurvivalWaveTransitionController {
  private phase: SurvivalWaveTransitionPhase = 'none';
  private clearedWave = 0;
  private nextWave = 0;
  private phaseElapsedMs = 0;
  private lastCompletedWave = 0;
  private lastEmittedCountdown = 0;

  public reset(): void {
    this.phase = 'none';
    this.clearedWave = 0;
    this.nextWave = 0;
    this.phaseElapsedMs = 0;
    this.lastCompletedWave = 0;
    this.lastEmittedCountdown = 0;
  }

  public isActive(): boolean {
    return this.phase !== 'none';
  }

  public getPhase(): SurvivalWaveTransitionPhase {
    return this.phase;
  }

  public getLastCompletedWave(): number {
    return this.lastCompletedWave;
  }

  /**
   * Starts a wave transition exactly once per wave.
   * Returns false if a transition is already active or this wave was already completed.
   */
  public begin(clearedWave: number, isFinalWave: boolean): boolean {
    if (this.phase !== 'none') return false;
    if (!Number.isFinite(clearedWave) || clearedWave <= 0) return false;
    if (clearedWave <= this.lastCompletedWave) return false;

    this.lastCompletedWave = clearedWave;
    this.clearedWave = clearedWave;
    this.nextWave = isFinalWave ? 0 : clearedWave + 1;
    this.phase = isFinalWave ? 'final_victory' : 'wave_cleared';
    this.phaseElapsedMs = 0;
    this.lastEmittedCountdown = 0;
    return true;
  }

  public tick(deltaMs: number, paused: boolean): SurvivalWaveTransitionTickResult {
    if (this.phase === 'none' || paused || !Number.isFinite(deltaMs) || deltaMs <= 0) {
      return {
        ...this.getSnapshot(),
        phaseChanged: false,
        countdownTick: null,
        startNextWave: false,
        targetNextWave: 0,
        finishFinalVictory: false,
      };
    }

    const safeDelta = Math.min(deltaMs, MAX_TRANSITION_DELTA_MS);
    this.phaseElapsedMs += safeDelta;

    let phaseChanged = false;
    let countdownTick: number | null = null;
    let startNextWave = false;
    let targetNextWave = 0;
    let finishFinalVictory = false;

    if (this.phase === 'wave_cleared') {
      if (this.phaseElapsedMs >= WAVE_CLEARED_BANNER_MS) {
        const overflow = Math.min(this.phaseElapsedMs - WAVE_CLEARED_BANNER_MS, MAX_TRANSITION_DELTA_MS);
        this.phase = 'countdown';
        this.phaseElapsedMs = Math.max(0, overflow);
        phaseChanged = true;
        const val = this.computeCountdownValue();
        this.lastEmittedCountdown = val;
        countdownTick = val;
      }
    } else if (this.phase === 'countdown') {
      if (this.phaseElapsedMs >= WAVE_COUNTDOWN_MS) {
        const overflow = Math.min(this.phaseElapsedMs - WAVE_COUNTDOWN_MS, MAX_TRANSITION_DELTA_MS);
        this.phase = 'next_wave';
        this.phaseElapsedMs = Math.max(0, overflow);
        this.lastEmittedCountdown = 0;
        phaseChanged = true;
      } else {
        const val = this.computeCountdownValue();
        if (val !== this.lastEmittedCountdown) {
          this.lastEmittedCountdown = val;
          countdownTick = val;
        }
      }
    } else if (this.phase === 'next_wave') {
      if (this.phaseElapsedMs >= NEXT_WAVE_BANNER_MS) {
        targetNextWave = this.nextWave;
        this.phase = 'none';
        this.phaseElapsedMs = 0;
        this.lastEmittedCountdown = 0;
        phaseChanged = true;
        startNextWave = targetNextWave > 0;
      }
    } else if (this.phase === 'final_victory') {
      if (this.phaseElapsedMs >= FINAL_VICTORY_BANNER_MS) {
        this.phase = 'none';
        this.phaseElapsedMs = 0;
        this.lastEmittedCountdown = 0;
        phaseChanged = true;
        finishFinalVictory = true;
      }
    }

    return {
      ...this.getSnapshot(),
      phaseChanged,
      countdownTick,
      startNextWave,
      targetNextWave,
      finishFinalVictory,
    };
  }

  public getSnapshot(): SurvivalWaveTransitionSnapshot {
    const countdownValue = this.phase === 'countdown' ? this.computeCountdownValue() : 0;
    return {
      phase: this.phase,
      clearedWave: this.clearedWave,
      nextWave: this.nextWave,
      countdownValue,
      phaseElapsedMs: Math.round(this.phaseElapsedMs),
      phaseDurationMs: PHASE_DURATIONS[this.phase],
    };
  }

  private computeCountdownValue(): number {
    const remainingMs = Math.max(0, WAVE_COUNTDOWN_MS - this.phaseElapsedMs);
    return Math.max(1, Math.min(WAVE_COUNTDOWN_SECONDS, Math.ceil(remainingMs / 1000)));
  }
}
