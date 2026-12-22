import { FROSTMAW_CONFIG, getFrostmawAttackCooldownMs } from '../../data/frostmawBoss.ts';
import type {
  FrostmawAnimationKey,
  FrostmawBossHudSnapshot,
  SurvivalAbilityId,
} from '../../types/survival.ts';

export type FrostmawState = FrostmawAnimationKey | 'inactive';
export type FrostmawAttackSubphase = 'none' | 'windup' | 'active' | 'recovery';
export type FrostmawPlannedAttack = 'ground_slam' | 'ice_blast' | 'air_dive';

export interface FrostmawTickEvents {
  entranceLanded: boolean;
  entranceComplete: boolean;
  groundSlamImpact: boolean;
  iceBlastFire: boolean;
  diveLaunched: boolean;
  diveImpact: boolean;
  lifeDrainTicks: number;
  defeatFinished: boolean;
  stateChanged: boolean;
}

export interface FrostmawHitResult {
  accepted: boolean;
  damagePct: number;
  hpPct: number;
  justDefeated: boolean;
  reason?: 'inactive' | 'invulnerable_entrance' | 'already_defeated' | 'duplicate_hit';
}

const MAX_BOSS_DELTA_MS = 100;

/**
 * Pure, pause-safe, delta-clamped state machine for Frostmaw, The Arena Guardian.
 * - Independent of regular enemies[] and wave counts.
 * - Flat percentage damage (Freeze 20%, Wind Blast 10%, Snow Ball 5%) with single-hit dedupe.
 * - Contact damage allowed ONLY during active attack states (never walk/run/idle).
 * - Rotates cleanly across Ground Slam, Ice Blast, and Takeoff -> Flight -> Dive Attack -> Landing.
 */
export class FrostmawController {
  private state: FrostmawState = 'inactive';
  private subphase: FrostmawAttackSubphase = 'none';
  private wave = 0;
  private hpPct = 0;
  private stateElapsedMs = 0;
  private attackCooldownMs = 0;
  private hurtFlashMs = 0;
  private entranceLandEmitted = false;
  private attackImpactEmitted = false;
  private attackPatternIdx = 0;
  private prevStateBeforeHurt: FrostmawState = 'idle';
  private defeatedWaves = new Set<number>();
  private processedHitIds = new Set<string>();
  private activeAttackDamaging = false;
  private lifeDrainAccumMs = 0;

  public reset(): void {
    this.state = 'inactive';
    this.subphase = 'none';
    this.wave = 0;
    this.hpPct = 0;
    this.stateElapsedMs = 0;
    this.attackCooldownMs = 0;
    this.hurtFlashMs = 0;
    this.entranceLandEmitted = false;
    this.attackImpactEmitted = false;
    this.attackPatternIdx = 0;
    this.prevStateBeforeHurt = 'idle';
    this.defeatedWaves.clear();
    this.processedHitIds.clear();
    this.activeAttackDamaging = false;
    this.lifeDrainAccumMs = 0;
  }

  public isActive(): boolean {
    return this.state !== 'inactive';
  }

  public isAlive(): boolean {
    return this.state !== 'inactive' && this.state !== 'defeat';
  }

  public isDefeating(): boolean {
    return this.state === 'defeat';
  }

  public hasDefeatedWave(wave: number): boolean {
    return this.defeatedWaves.has(wave);
  }

  public getState(): FrostmawState {
    return this.state;
  }

  public getSubphase(): FrostmawAttackSubphase {
    return this.subphase;
  }

  public getHpPct(): number {
    return this.hpPct;
  }

  public getWave(): number {
    return this.wave;
  }

  public getAttackCooldownMs(): number {
    return Math.round(this.attackCooldownMs);
  }

  /**
   * Approved contact-damage rule: Frostmaw only damages Lofi during active attack windows.
   * Walking, running, idle, entrance, takeoff, flight, landing, hurt, and defeat return false.
   */
  public isAttackDamaging(): boolean {
    return this.activeAttackDamaging;
  }

  public spawnForWave(wave: number): boolean {
    if (this.state !== 'inactive') return false;
    if (this.defeatedWaves.has(wave)) return false;

    this.wave = wave;
    this.hpPct = FROSTMAW_CONFIG.maxHpPct;
    this.state = 'entrance';
    this.subphase = 'none';
    this.stateElapsedMs = 0;
    this.attackCooldownMs = getFrostmawAttackCooldownMs(wave) * 0.65;
    this.hurtFlashMs = 0;
    this.entranceLandEmitted = false;
    this.attackImpactEmitted = false;
    this.attackPatternIdx = 0;
    this.prevStateBeforeHurt = 'idle';
    this.activeAttackDamaging = false;
    this.lifeDrainAccumMs = 0;
    this.processedHitIds.clear();
    return true;
  }

  /**
   * Applies a single successful ability hit to Frostmaw with flat percentage damage.
   * Prevents damage during entrance (invulnerable), after defeat, or from duplicate hitIds.
   */
  public applyAbilityHit(abilityId: SurvivalAbilityId, hitId: string): FrostmawHitResult {
    if (this.state === 'inactive') {
      return { accepted: false, damagePct: 0, hpPct: 0, justDefeated: false, reason: 'inactive' };
    }
    if (this.state === 'entrance') {
      return {
        accepted: false,
        damagePct: 0,
        hpPct: this.hpPct,
        justDefeated: false,
        reason: 'invulnerable_entrance',
      };
    }
    if (this.state === 'defeat') {
      return {
        accepted: false,
        damagePct: 0,
        hpPct: 0,
        justDefeated: false,
        reason: 'already_defeated',
      };
    }
    if (this.processedHitIds.has(hitId)) {
      return {
        accepted: false,
        damagePct: 0,
        hpPct: this.hpPct,
        justDefeated: false,
        reason: 'duplicate_hit',
      };
    }

    this.processedHitIds.add(hitId);
    // Keep dedupe set bounded across very long fights
    if (this.processedHitIds.size > 256) {
      const oldest = this.processedHitIds.values().next().value;
      if (oldest !== undefined) this.processedHitIds.delete(oldest);
    }

    const damagePct = FROSTMAW_CONFIG.abilityDamagePctToBoss[abilityId];
    this.hpPct = Math.max(0, this.hpPct - damagePct);
    this.hurtFlashMs = FROSTMAW_CONFIG.hurtReactionMs;

    if (this.hpPct <= 0) {
      this.enterState('defeat');
      this.activeAttackDamaging = false;
      this.lifeDrainAccumMs = 0;
      this.defeatedWaves.add(this.wave);
      return { accepted: true, damagePct, hpPct: 0, justDefeated: true };
    }

    // Play dedicated hurt animation cleanly when interrupted during neutral ground/flight states
    if (this.state === 'idle' || this.state === 'walk' || this.state === 'run') {
      this.prevStateBeforeHurt = 'idle';
      this.enterState('hurt');
    }

    return { accepted: true, damagePct, hpPct: this.hpPct, justDefeated: false };
  }

  public tick(
    deltaMs: number,
    paused: boolean,
    distToPlayerPx: number,
    hasAirborneAltitude = false
  ): FrostmawTickEvents {
    const events: FrostmawTickEvents = {
      entranceLanded: false,
      entranceComplete: false,
      groundSlamImpact: false,
      iceBlastFire: false,
      diveLaunched: false,
      diveImpact: false,
      lifeDrainTicks: 0,
      defeatFinished: false,
      stateChanged: false,
    };

    if (this.state === 'inactive' || paused || !Number.isFinite(deltaMs) || deltaMs <= 0) {
      return events;
    }

    const dt = Math.min(deltaMs, MAX_BOSS_DELTA_MS);
    this.stateElapsedMs += dt;
    this.hurtFlashMs = Math.max(0, this.hurtFlashMs - dt);
    this.activeAttackDamaging = false;

    // Continuous aura drain: exactly 5% every 5s while Frostmaw is alive & active,
    // independent of distance, attack hits, or animation/movement state changes.
    if (this.isAlive()) {
      this.lifeDrainAccumMs += dt;
      while (this.lifeDrainAccumMs >= FROSTMAW_CONFIG.lifeDrainIntervalMs) {
        this.lifeDrainAccumMs -= FROSTMAW_CONFIG.lifeDrainIntervalMs;
        events.lifeDrainTicks += 1;
      }
    } else {
      this.lifeDrainAccumMs = 0;
    }

    const prevState = this.state;

    if (this.state === 'entrance') {
      if (!this.entranceLandEmitted && this.stateElapsedMs >= 650) {
        this.entranceLandEmitted = true;
        events.entranceLanded = true;
      }
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.entranceDurationMs) {
        this.enterState('idle');
        events.entranceComplete = true;
      }
    } else if (this.state === 'hurt') {
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.hurtReactionMs) {
        this.enterState(this.prevStateBeforeHurt === 'hurt' ? 'idle' : this.prevStateBeforeHurt);
      }
    } else if (this.state === 'defeat') {
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.defeatDurationMs) {
        this.state = 'inactive';
        this.subphase = 'none';
        this.stateElapsedMs = 0;
        events.defeatFinished = true;
      }
    } else if (this.state === 'ground_slam') {
      const w = FROSTMAW_CONFIG.windupMs.ground_slam;
      const a = FROSTMAW_CONFIG.activeMs.ground_slam;
      const r = FROSTMAW_CONFIG.recoveryMs.ground_slam;
      if (this.stateElapsedMs < w) {
        this.subphase = 'windup';
      } else if (this.stateElapsedMs < w + a) {
        this.subphase = 'active';
        this.activeAttackDamaging = true;
        if (!this.attackImpactEmitted) {
          this.attackImpactEmitted = true;
          events.groundSlamImpact = true;
        }
      } else if (this.stateElapsedMs < w + a + r) {
        this.subphase = 'recovery';
      } else {
        this.attackCooldownMs = getFrostmawAttackCooldownMs(this.wave);
        this.enterState('idle');
      }
    } else if (this.state === 'ice_blast') {
      const w = FROSTMAW_CONFIG.windupMs.ice_blast;
      const a = FROSTMAW_CONFIG.activeMs.ice_blast;
      const r = FROSTMAW_CONFIG.recoveryMs.ice_blast;
      if (this.stateElapsedMs < w) {
        this.subphase = 'windup';
      } else if (this.stateElapsedMs < w + a) {
        this.subphase = 'active';
        if (!this.attackImpactEmitted) {
          this.attackImpactEmitted = true;
          events.iceBlastFire = true;
        }
      } else if (this.stateElapsedMs < w + a + r) {
        this.subphase = 'recovery';
      } else {
        this.attackCooldownMs = getFrostmawAttackCooldownMs(this.wave);
        this.enterState('idle');
      }
    } else if (this.state === 'takeoff') {
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.takeoffDurationMs) {
        this.enterState('flight');
      }
    } else if (this.state === 'flight') {
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.flightHoverDurationMs || (hasAirborneAltitude && distToPlayerPx < 240 && this.stateElapsedMs >= 650)) {
        this.enterState('dive_attack');
        events.diveLaunched = true;
      }
    } else if (this.state === 'dive_attack') {
      const w = FROSTMAW_CONFIG.windupMs.dive_attack;
      const a = FROSTMAW_CONFIG.activeMs.dive_attack;
      const r = FROSTMAW_CONFIG.recoveryMs.dive_attack;
      if (this.stateElapsedMs < w) {
        this.subphase = 'windup';
      } else if (this.stateElapsedMs < w + a) {
        this.subphase = 'active';
        this.activeAttackDamaging = true;
        if (!this.attackImpactEmitted && this.stateElapsedMs >= w + a * 0.65) {
          this.attackImpactEmitted = true;
          events.diveImpact = true;
        }
      } else if (this.stateElapsedMs < w + a + r) {
        this.subphase = 'recovery';
      } else {
        this.enterState('landing');
      }
    } else if (this.state === 'landing') {
      if (this.stateElapsedMs >= FROSTMAW_CONFIG.landingDurationMs) {
        this.attackCooldownMs = getFrostmawAttackCooldownMs(this.wave);
        this.enterState('idle');
      }
    } else {
      // Ground neutral states: idle, walk, run
      this.attackCooldownMs = Math.max(0, this.attackCooldownMs - dt);
      if (this.attackCooldownMs <= 0) {
        const nextAttack = this.pickNextAttack(distToPlayerPx);
        if (nextAttack === 'ground_slam') {
          this.enterState('ground_slam');
        } else if (nextAttack === 'ice_blast') {
          this.enterState('ice_blast');
        } else {
          this.enterState('takeoff');
        }
      } else {
        // Choose heavy walk vs powerful forward run based on distance to Lofi
        if (distToPlayerPx > 320) {
          this.state = 'run';
        } else if (distToPlayerPx > 140) {
          this.state = 'walk';
        } else {
          this.state = 'idle';
        }
      }
    }

    events.stateChanged = this.state !== prevState;
    return events;
  }

  public getMoveSpeed(): number {
    switch (this.state) {
      case 'walk':
        return FROSTMAW_CONFIG.speeds.walk;
      case 'run':
        return FROSTMAW_CONFIG.speeds.run;
      case 'flight':
        return FROSTMAW_CONFIG.speeds.flight;
      case 'dive_attack':
        return this.subphase === 'active' ? FROSTMAW_CONFIG.speeds.dive : 0;
      default:
        return 0;
    }
  }

  public getHudSnapshot(): FrostmawBossHudSnapshot {
    return {
      active: this.state !== 'inactive',
      name: FROSTMAW_CONFIG.name,
      subtitle: FROSTMAW_CONFIG.subtitle,
      wave: this.wave,
      hpPct: Math.round(this.hpPct),
      state: this.state,
      entering: this.state === 'entrance',
      defeated: this.state === 'defeat',
      hurtFlash: this.hurtFlashMs > 0,
      warningTitle: FROSTMAW_CONFIG.warningTitle,
      warningSubtitle: FROSTMAW_CONFIG.warningSubtitle,
    };
  }

  private pickNextAttack(distToPlayerPx: number): FrostmawPlannedAttack {
    const cycle: FrostmawPlannedAttack[] = ['ground_slam', 'ice_blast', 'air_dive'];
    let chosen = cycle[this.attackPatternIdx % cycle.length];
    this.attackPatternIdx += 1;
    // Keep attacks readable and fair at range (still rotating so every attack appears!)
    if (chosen === 'ground_slam' && distToPlayerPx > FROSTMAW_CONFIG.groundSlamTriggerDistPx + 140) {
      chosen = 'ice_blast';
    }
    return chosen;
  }

  private enterState(next: FrostmawState): void {
    this.state = next;
    this.stateElapsedMs = 0;
    this.attackImpactEmitted = false;
    this.subphase =
      next === 'ground_slam' || next === 'ice_blast' || next === 'dive_attack'
        ? 'windup'
        : 'none';
  }
}
