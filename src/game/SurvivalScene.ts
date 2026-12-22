import Phaser from 'phaser';
import { COSMETIC_CATALOG } from '../data/cosmetics';
import { getSurvivalBattleground } from '../data/survivalBattlegrounds';
import {
  SURVIVAL_ABILITIES,
  SURVIVAL_HEALTH_PER_HEART,
  SURVIVAL_INVULN_AFTER_HEART_LOSS_MS,
  SURVIVAL_INVULN_AFTER_HIT_MS,
  SURVIVAL_MAX_HEARTS,
  SURVIVAL_MAX_WAVES,
  SURVIVAL_NEXT_HEART_RESET_PCT,
  SURVIVAL_REWARDS,
  SURVIVAL_WAVE_INTRO_MS,
} from '../data/survivalConfig';
import {
  FROSTMAW_ANIMATIONS,
  FROSTMAW_CONFIG,
  FROSTMAW_VFX,
  isFrostmawWave,
} from '../data/frostmawBoss';
import { getSurvivalEnemyById, getSurvivalEnemyDamagePct } from '../data/survivalEnemies';
import { PlayerCosmetic } from '../types/game';
import type {
  FrostmawAnimationKey,
  SurvivalAbilityId,
  SurvivalBattlegroundId,
  SurvivalBattlegroundDef,
  SurvivalEnemyDef,
  SurvivalHudSnapshot,
  SurvivalRunResult,
  SurvivalSpawnEntry,
  SurvivalWavePlan,
} from '../types/survival';
import { soundFx } from '../utils/audio';
import {
  LOFI_ANIMATIONS,
  LOFI_GAMEPLAY_FRAMES,
  LOFI_SPRITESHEET_KEY,
  LofiAnimationKey,
} from '../utils/lofiSprites';
import { generateGameTextures } from './textures';
import { generateSurvivalTextures, getEnemyTextureKey } from './survival/survivalTextures';
import { buildSurvivalWavePlan } from './survival/waveManager';
import { SurvivalWaveTransitionController } from './survival/waveTransition';
import { FrostmawController } from './survival/frostmawController';

export interface SurvivalTouchState {
  left: boolean;
  right: boolean;
  jump: boolean;
}

export interface SurvivalSceneLaunchData {
  battlegroundId: SurvivalBattlegroundId;
  cosmetic: PlayerCosmetic;
  touchInput: SurvivalTouchState;
  callbacks: {
    onHudUpdate: (snapshot: SurvivalHudSnapshot) => void;
    onRunComplete: (result: SurvivalRunResult) => void;
    onTogglePauseRequest: () => void;
  };
}

interface ActiveEnemy {
  sprite: Phaser.Physics.Arcade.Sprite;
  def: SurvivalEnemyDef;
  isBeast: boolean;
  isTundraSpecial: boolean;
  calmMeter: number;
  calmMax: number;
  frozenUntil: number;
  slowedUntil: number;
  slowFactor: number;
  nextActionAt: number;
  phaseOffset: number;
  baseY: number;
  hpBarBg: Phaser.GameObjects.Rectangle;
  hpBarFill: Phaser.GameObjects.Rectangle;
  badgeText: Phaser.GameObjects.Text;
  freezeOverlay: Phaser.GameObjects.Rectangle;
  calmed: boolean;
}

interface CollapsingPlatform {
  tiles: Phaser.Physics.Arcade.Sprite[];
  originY: number;
  state: 'solid' | 'shaking' | 'gone';
  stateUntil: number;
}

interface SwingingLogHazard {
  pivotX: number;
  pivotY: number;
  radius: number;
  damagePct: number;
  arm: Phaser.GameObjects.Line;
  bob: Phaser.GameObjects.Rectangle;
  phase: number;
}

const LOFI_SURVIVAL_SCALE = 0.78;
const LOFI_UNSCALED_BODY_W = 52;
const LOFI_UNSCALED_BODY_H = 142;
const LOFI_UNSCALED_OFFSET_X = 74;
const LOFI_UNSCALED_OFFSET_Y = 52;

export class SurvivalScene extends Phaser.Scene {
  private launchData!: SurvivalSceneLaunchData;
  private bgDef!: SurvivalBattlegroundDef;
  private player!: Phaser.Physics.Arcade.Sprite;
  private groundGroup!: Phaser.Physics.Arcade.StaticGroup;
  private oneWayGroup!: Phaser.Physics.Arcade.StaticGroup;
  private spikesGroup!: Phaser.Physics.Arcade.StaticGroup;
  private meltZones: Array<{ x: number; y: number; width: number; damagePct: number; slowPct: number }> = [];
  private collapsingPlatforms: CollapsingPlatform[] = [];
  private swingingLogs: SwingingLogHazard[] = [];
  private stairSteps: Array<{ x: number; y: number; width: number; topY: number }> = [];
  private hangingLogs: Array<{ x: number; y: number; width: number; height: number; damagePct: number; phase: number; label: string }> = [];

  // Energy refill portals (all portals on a map share ONE single once-per-wave activation)
  private portals: Array<{
    zone: Phaser.Geom.Rectangle;
    aura: Phaser.GameObjects.Arc;
    ring: Phaser.GameObjects.Arc;
    label: Phaser.GameObjects.Text;
  }> = [];
  private portalUsedWave = 0;
  private portalUnavailableToastUntil = 0;
  private dropThroughUntil = 0;
  private keyDown!: Phaser.Input.Keyboard.Key;
  private keyS!: Phaser.Input.Keyboard.Key;
  private domDown = false;

  private playerSnowballs: Array<{ sprite: Phaser.Physics.Arcade.Sprite; bornAt: number; hitId: string }> = [];
  private enemyOrbs: Array<{ sprite: Phaser.Physics.Arcade.Sprite; bornAt: number; damagePct: number; slowPct?: number }> = [];
  private enemies: ActiveEnemy[] = [];

  // Dedicated Frostmaw Boss state (completely separate from enemies[] and regular wave counts)
  private frostmawController = new FrostmawController();
  private frostmawSprite: Phaser.Physics.Arcade.Sprite | null = null;
  private frostmawCoreGlow: Phaser.GameObjects.Arc | null = null;
  private frostmawGroundY = 0;
  private frostmawFlightY = 0;
  private frostmawCurrentAnim: FrostmawAnimationKey | null = null;
  private frostmawFacingDir = -1;
  private frostmawCastSeq = 0;
  private frostmawTrailAccumMs = 0;
  private frostmawDiveHitThisAttack = false;
  private frostmawProjectiles: Array<{ sprite: Phaser.Physics.Arcade.Sprite; bornAt: number; hitPlayer: boolean }> = [];
  private frostmawShockwaves: Array<{
    sprite: Phaser.GameObjects.Image;
    startX: number;
    y: number;
    dir: number;
    travelled: number;
    hitPlayer: boolean;
  }> = [];

  private hearts = SURVIVAL_MAX_HEARTS;
  private healthPct = SURVIVAL_HEALTH_PER_HEART;
  private wave = 1;
  private wavesCleared = 0;
  private waveState: SurvivalHudSnapshot['waveState'] = 'intro';
  private waveStateTimerMs = 0;
  private waveTransition = new SurvivalWaveTransitionController();
  private lastAwardedWave = 0;
  private wavePlan!: SurvivalWavePlan;
  private regularSpawnQueue: SurvivalSpawnEntry[] = [];
  private beastSpawnQueue: SurvivalSpawnEntry[] = [];
  private nextRegularSpawnAt = 0;
  private nextBeastSpawnAt = 0;

  private totalCalmed = 0;
  private beastsCalmed = 0;
  private coinsEarned = 0;
  private score = 0;
  private invulnUntil = 0;
  private playerSlowUntil = 0;
  private playerSlowPct = 0;
  private meltTickCooldown = 0;

  private abilityReadyAt: Record<SurvivalAbilityId, number> = {
    freeze: 0,
    snow_ball: 0,
    wind_blast: 0,
  };

  private isPaused = false;
  private runEnded = false;
  private startTimeMs = 0;
  private pausedAccumMs = 0;
  private pauseStartedMs = 0;

  private coyoteUntil = 0;
  private groundedGraceUntil = 0;
  private jumpBufferUntil = 0;
  private landUntil = 0;
  private hurtAnimUntil = 0;
  private castAnimUntil = 0;
  private wasGrounded = false;
  private prevVelocityY = 0;
  private currentAnimKey: LofiAnimationKey | null = null;
  private lastTouchJump = false;
  private activeHint: string | null = null;
  private hintUntil = 0;
  private lastHudPushAt = 0;
  private lastFootstepAt = 0;

  private domInput = { left: false, right: false };
  private domJustPressed = {
    jump: false,
    pause: false,
    freeze: false,
    snow_ball: false,
    wind_blast: false,
  };
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyupHandler: ((e: KeyboardEvent) => void) | null = null;
  private blurHandler: (() => void) | null = null;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;
  private keyQ!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyR!: Phaser.Input.Keyboard.Key;

  constructor() {
    super('SurvivalScene');
  }

  public init(data?: Partial<SurvivalSceneLaunchData>) {
    this.launchData = {
      battlegroundId: data?.battlegroundId || 'frostpeak_island',
      cosmetic: data?.cosmetic || COSMETIC_CATALOG[0],
      touchInput: data?.touchInput || { left: false, right: false, jump: false },
      callbacks: data?.callbacks || {
        onHudUpdate: () => {},
        onRunComplete: () => {},
        onTogglePauseRequest: () => {},
      },
    };
    this.bgDef = getSurvivalBattleground(this.launchData.battlegroundId);
    this.hearts = SURVIVAL_MAX_HEARTS;
    this.healthPct = SURVIVAL_HEALTH_PER_HEART;
    this.wave = 1;
    this.wavesCleared = 0;
    this.waveState = 'intro';
    this.waveStateTimerMs = 0;
    this.waveTransition.reset();
    this.lastAwardedWave = 0;
    this.regularSpawnQueue = [];
    this.beastSpawnQueue = [];
    this.enemies = [];
    this.playerSnowballs = [];
    this.enemyOrbs = [];
    this.frostmawController.reset();
    this.frostmawSprite = null;
    this.frostmawCoreGlow = null;
    this.frostmawCurrentAnim = null;
    this.frostmawCastSeq = 0;
    this.frostmawTrailAccumMs = 0;
    this.frostmawDiveHitThisAttack = false;
    this.frostmawProjectiles = [];
    this.frostmawShockwaves = [];
    this.meltZones = [];
    this.collapsingPlatforms = [];
    this.swingingLogs = [];
    this.stairSteps = [];
    this.hangingLogs = [];
    this.portals = [];
    this.portalUsedWave = 0;
    this.portalUnavailableToastUntil = 0;
    this.dropThroughUntil = 0;
    this.domDown = false;
    this.totalCalmed = 0;
    this.beastsCalmed = 0;
    this.coinsEarned = 0;
    this.score = 0;
    this.invulnUntil = 0;
    this.playerSlowUntil = 0;
    this.playerSlowPct = 0;
    this.meltTickCooldown = 0;
    this.abilityReadyAt = { freeze: 0, snow_ball: 0, wind_blast: 0 };
    this.isPaused = false;
    this.runEnded = false;
    this.startTimeMs = 0;
    this.pausedAccumMs = 0;
    this.pauseStartedMs = 0;
    this.coyoteUntil = 0;
    this.groundedGraceUntil = 0;
    this.jumpBufferUntil = 0;
    this.landUntil = 0;
    this.hurtAnimUntil = 0;
    this.castAnimUntil = 0;
    this.wasGrounded = false;
    this.prevVelocityY = 0;
    this.currentAnimKey = null;
    this.lastTouchJump = false;
    this.activeHint = null;
    this.hintUntil = 0;
    this.lastHudPushAt = 0;
    this.lastFootstepAt = 0;
    this.domInput = { left: false, right: false };
    this.domJustPressed = { jump: false, pause: false, freeze: false, snow_ball: false, wind_blast: false };
  }

  public preload() {
    this.load.image('bg-story', '/src/assets/images/story_day_backdrop_1796431188511.jpg');
    this.load.image('bg-rescue', '/src/assets/images/rescue_night_backdrop_1796431188976.jpg');
    if (this.bgDef.mappedArt && !this.textures.exists(this.bgDef.mappedArt.textureKey)) {
      this.load.image(this.bgDef.mappedArt.textureKey, this.bgDef.mappedArt.url);
    }
    for (const frame of LOFI_GAMEPLAY_FRAMES) {
      if (!this.textures.exists(frame.rawKey)) {
        this.load.image(frame.rawKey, frame.url);
      }
    }
    // Preload all 12 distinct transparent Frostmaw animation sheets + 2 separate VFX sprites
    for (const anim of Object.values(FROSTMAW_ANIMATIONS)) {
      if (!this.textures.exists(anim.textureKey)) {
        this.load.spritesheet(anim.textureKey, anim.url, {
          frameWidth: anim.frameWidth,
          frameHeight: anim.frameHeight,
        });
      }
    }
    if (!this.textures.exists(FROSTMAW_VFX.projectile.textureKey)) {
      this.load.image(FROSTMAW_VFX.projectile.textureKey, FROSTMAW_VFX.projectile.url);
    }
    if (!this.textures.exists(FROSTMAW_VFX.shockwave.textureKey)) {
      this.load.image(FROSTMAW_VFX.shockwave.textureKey, FROSTMAW_VFX.shockwave.url);
    }
  }

  private registerLofiAnimations() {
    if (!this.textures.exists(LOFI_SPRITESHEET_KEY)) return;
    for (const spec of LOFI_ANIMATIONS) {
      if (this.anims.exists(spec.key)) {
        this.anims.remove(spec.key);
      }
      const frames = this.anims.generateFrameNumbers(LOFI_SPRITESHEET_KEY, {
        frames: spec.frames,
      });
      if (frames.length > 0) {
        this.anims.create({
          key: spec.key,
          frames,
          frameRate: spec.frameRate,
          repeat: spec.repeat,
        });
      }
    }
  }

  private playPlayerAnim(key: LofiAnimationKey, forceRestart = false) {
    if (!this.player || !this.player.active) return;
    if (!forceRestart && this.currentAnimKey === key) return;
    this.currentAnimKey = key;
    if (this.anims.exists(key)) {
      this.player.play(key, !forceRestart);
    }
  }

  private registerFrostmawAnimations() {
    for (const spec of Object.values(FROSTMAW_ANIMATIONS)) {
      if (!this.textures.exists(spec.textureKey)) continue;
      if (this.anims.exists(spec.phaserKey)) continue;
      const frames = this.anims.generateFrameNumbers(spec.textureKey, {
        start: 0,
        end: spec.frameCount - 1,
      });
      if (frames.length > 0) {
        this.anims.create({
          key: spec.phaserKey,
          frames,
          frameRate: spec.frameRate,
          repeat: spec.repeat,
        });
      }
    }
  }

  private playFrostmawAnim(key: FrostmawAnimationKey, forceRestart = false) {
    if (!this.frostmawSprite || !this.frostmawSprite.active) return;
    if (!forceRestart && this.frostmawCurrentAnim === key) return;
    this.frostmawCurrentAnim = key;
    const spec = FROSTMAW_ANIMATIONS[key];
    if (this.anims.exists(spec.phaserKey)) {
      this.frostmawSprite.play(spec.phaserKey, !forceRestart);
    }
  }

  private isFrostmawActive(): boolean {
    return this.frostmawController.isActive();
  }

  private getFrostmawCenter(): { x: number; y: number } | null {
    if (!this.frostmawSprite || !this.frostmawSprite.active) return null;
    return {
      x: this.frostmawSprite.x,
      y: this.frostmawSprite.y - FROSTMAW_CONFIG.bodyHeight * 0.48,
    };
  }

  private spawnFrostmaw(waveNum: number) {
    if (!this.frostmawController.spawnForWave(waveNum)) return;
    if (this.frostmawSprite) {
      this.frostmawSprite.destroy();
      this.frostmawSprite = null;
    }
    if (this.frostmawCoreGlow) {
      this.frostmawCoreGlow.destroy();
      this.frostmawCoreGlow = null;
    }

    // Choose a clean wide arena landing point near the player (within world bounds)
    const groundFloorY = this.bgDef.mappedArt
      ? this.bgDef.mappedArt.collisions.find((c) => c.tier === 'lower')?.y ?? this.bgDef.worldHeight - 96
      : this.bgDef.spawnEdges[0]?.y ?? 520;
    const offset = this.player.x < this.bgDef.worldWidth * 0.5 ? 360 : -360;
    const spawnX = Phaser.Math.Clamp(this.player.x + offset, 180, this.bgDef.worldWidth - 180);

    // Match floor height beneath player if on a mapped floor/deck
    this.frostmawGroundY = Math.max(220, Math.min(groundFloorY, Math.max(this.player.y + 72, 320)));
    this.frostmawFlightY = Math.max(145, this.frostmawGroundY - FROSTMAW_CONFIG.flightAltitudeOffsetPx);
    this.frostmawFacingDir = this.player.x >= spawnX ? 1 : -1;
    this.frostmawCurrentAnim = null;
    this.frostmawDiveHitThisAttack = false;
    this.frostmawTrailAccumMs = 0;

    // Start airborne for the powerful Entrance landing sequence
    const startY = Math.max(85, this.frostmawGroundY - 220);
    const sprite = this.physics.add.sprite(spawnX, startY, FROSTMAW_ANIMATIONS.entrance.textureKey, 0);
    sprite.setOrigin(0.5, 1);
    sprite.setScale(FROSTMAW_CONFIG.spriteScale);
    sprite.setFlipX(this.frostmawFacingDir < 0);
    sprite.setDepth(12);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    body.setSize(FROSTMAW_CONFIG.bodyWidth / FROSTMAW_CONFIG.spriteScale, FROSTMAW_CONFIG.bodyHeight / FROSTMAW_CONFIG.spriteScale);
    body.setOffset(
      (FROSTMAW_ANIMATIONS.entrance.frameWidth - FROSTMAW_CONFIG.bodyWidth / FROSTMAW_CONFIG.spriteScale) / 2,
      FROSTMAW_ANIMATIONS.entrance.frameHeight - FROSTMAW_CONFIG.bodyHeight / FROSTMAW_CONFIG.spriteScale
    );
    this.frostmawSprite = sprite;

    // Separate purple chest core glow halo (reacts to charge, hits, and defeat)
    this.frostmawCoreGlow = this.add
      .circle(spawnX + this.frostmawFacingDir * 16, startY - 70, 26, 0xc026d3, 0.34)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(13);

    this.playFrostmawAnim('entrance', true);
    this.tweens.add({
      targets: sprite,
      y: this.frostmawGroundY,
      duration: 650,
      ease: 'Cubic.easeIn',
    });

    soundFx.enemy();
    soundFx.combat();
    this.pushHud(true);
  }

  private emitFrostmawIceBurst(x: number, y: number, count = 10, spread = 130) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI + (Math.PI * (i + 0.5)) / count;
      const dist = spread * (0.45 + Math.random() * 0.65);
      const shard = this.add
        .rectangle(x, y - 8, 10 + Math.random() * 8, 5 + Math.random() * 6, i % 2 === 0 ? 0x7dd3fc : 0xe0f2fe, 0.95)
        .setRotation(angle)
        .setDepth(14);
      this.tweens.add({
        targets: shard,
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.72 - 14,
        angle: shard.angle + Phaser.Math.Between(-180, 180),
        alpha: 0,
        scale: 0.3,
        duration: 460 + Math.random() * 240,
        onComplete: () => shard.destroy(),
      });
    }
  }

  private spawnFrostmawGroundSlamShockwave(originX: number, floorY: number) {
    this.cameras.main.shake(220, 0.008);
    this.emitFrostmawIceBurst(originX, floorY, 12, 165);
    soundFx.combat();

    for (const dir of [-1, 1]) {
      const img = this.add
        .image(originX + dir * 48, floorY, FROSTMAW_VFX.shockwave.textureKey)
        .setOrigin(0.5, 1)
        .setScale(0.32, 0.42)
        .setFlipX(dir < 0)
        .setDepth(14);
      this.frostmawShockwaves.push({
        sprite: img,
        startX: originX,
        y: floorY,
        dir,
        travelled: 48,
        hitPlayer: false,
      });
    }
  }

  private spawnFrostmawIceBlastProjectile() {
    const center = this.getFrostmawCenter();
    if (!center) return;
    const dir = this.player.x >= center.x ? 1 : -1;
    const startX = center.x + dir * 68;
    const startY = center.y + 4;
    const proj = this.physics.add.sprite(startX, startY, FROSTMAW_VFX.projectile.textureKey);
    proj.setScale(0.42);
    proj.setFlipX(dir < 0);
    proj.setDepth(14);
    const body = proj.body as Phaser.Physics.Arcade.Body;
    body.setAllowGravity(false);
    const dx = this.player.x - startX;
    const dy = this.player.y + 8 - startY;
    const len = Math.max(1, Math.hypot(dx, dy));
    const speed = FROSTMAW_CONFIG.speeds.projectile;
    proj.setVelocity((dx / len) * speed, Phaser.Math.Clamp((dy / len) * speed, -140, 140));
    this.frostmawProjectiles.push({ sprite: proj, bornAt: this.time.now, hitPlayer: false });
    soundFx.interact();
  }

  private clearFrostmawVfx() {
    for (const p of this.frostmawProjectiles) p.sprite.destroy();
    this.frostmawProjectiles = [];
    for (const sw of this.frostmawShockwaves) sw.sprite.destroy();
    this.frostmawShockwaves = [];
  }

  private hitFrostmaw(abilityId: SurvivalAbilityId, hitId: string): boolean {
    if (!this.frostmawSprite || !this.frostmawSprite.active) return false;
    const result = this.frostmawController.applyAbilityHit(abilityId, hitId);
    if (!result.accepted) return false;

    const center = this.getFrostmawCenter() || { x: this.frostmawSprite.x, y: this.frostmawSprite.y - 70 };
    soundFx.combat();

    // Distinct hurt feedback flash + purple core reaction
    this.frostmawSprite.setTint(0xf5d0fe);
    this.time.delayedCall(120, () => {
      if (this.frostmawSprite && this.frostmawSprite.active) {
        this.frostmawSprite.clearTint();
      }
    });

    const dmgLabel = this.add
      .text(center.x, center.y - 68, `-${result.damagePct}%`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '18px',
        fontStyle: 'bold',
        color: abilityId === 'freeze' ? '#67e8f9' : abilityId === 'wind_blast' ? '#bfdbfe' : '#f8fafc',
        stroke: '#090724',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({
      targets: dmgLabel,
      y: dmgLabel.y - 38,
      alpha: 0,
      duration: 620,
      onComplete: () => dmgLabel.destroy(),
    });

    if (result.justDefeated) {
      // Score-only configurable boss reward (NO Coins or XP per approved decision)
      this.score += FROSTMAW_CONFIG.rewards.score;
      this.clearFrostmawVfx();
      this.playFrostmawAnim('defeat', true);
      this.emitFrostmawIceBurst(center.x, this.frostmawGroundY, 18, 190);
      this.cameras.main.shake(300, 0.01);
      soundFx.victory();
      this.flashHint(`FROSTMAW DEFEATED! +${FROSTMAW_CONFIG.rewards.score} Score`, 2600);
    } else if (this.frostmawController.getState() === 'hurt') {
      this.playFrostmawAnim('hurt', true);
    }

    this.pushHud(true);
    return true;
  }

  private updateFrostmaw(time: number, delta: number) {
    if (!this.frostmawController.isActive() || !this.frostmawSprite) return;

    const sp = this.frostmawSprite;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const distX = Math.abs(this.player.x - sp.x);
    const distTotal = Phaser.Math.Distance.Between(this.player.x, this.player.y, sp.x, sp.y - 70);
    const hasAirAltitude = sp.y <= this.frostmawFlightY + 26;

    const events = this.frostmawController.tick(delta, this.isPaused, distTotal, hasAirAltitude);
    const state = this.frostmawController.getState();

    // Sync animation to current distinct boss state
    if (state !== 'inactive') {
      this.playFrostmawAnim(state, events.stateChanged && state !== 'idle' && state !== 'walk' && state !== 'run');
    }

    // Orient Frostmaw toward Lofi except during active dive plunge or defeat
    if (state !== 'dive_attack' && state !== 'defeat' && state !== 'entrance' && distX > 18) {
      this.frostmawFacingDir = this.player.x >= sp.x ? 1 : -1;
      sp.setFlipX(this.frostmawFacingDir < 0);
    }

    // Update separate movement & vertical motion per state
    const moveSpeed = this.frostmawController.getMoveSpeed();
    const dtSec = Math.min(delta, 100) / 1000;

    if (state === 'walk' || state === 'run') {
      sp.x = Phaser.Math.Clamp(sp.x + this.frostmawFacingDir * moveSpeed * dtSec, 110, this.bgDef.worldWidth - 110);
      sp.y = this.frostmawGroundY;
    } else if (state === 'takeoff') {
      sp.y = Phaser.Math.Linear(sp.y, this.frostmawFlightY, Math.min(1, dtSec * 4.5));
    } else if (state === 'flight') {
      const hoverY = this.frostmawFlightY + Math.sin(time * 0.005) * 16;
      sp.y = Phaser.Math.Linear(sp.y, hoverY, Math.min(1, dtSec * 5));
      if (distX > 140) {
        sp.x = Phaser.Math.Clamp(sp.x + this.frostmawFacingDir * moveSpeed * dtSec, 110, this.bgDef.worldWidth - 110);
      }
    } else if (state === 'dive_attack') {
      if (this.frostmawController.getSubphase() === 'active') {
        const dx = this.player.x - sp.x;
        const dy = this.frostmawGroundY - sp.y;
        const len = Math.max(1, Math.hypot(dx, dy));
        const diveStep = FROSTMAW_CONFIG.speeds.dive * dtSec;
        sp.x = Phaser.Math.Clamp(sp.x + (dx / len) * Math.min(diveStep * 0.85, Math.abs(dx)), 110, this.bgDef.worldWidth - 110);
        sp.y = Math.min(this.frostmawGroundY, sp.y + Math.max(diveStep * 0.72, dy * 0.14));

        // Distinct flight trail VFX during Dive Attack
        this.frostmawTrailAccumMs += delta;
        if (this.frostmawTrailAccumMs >= 45) {
          this.frostmawTrailAccumMs = 0;
          const trail = this.add
            .circle(sp.x, sp.y - 68, 16, 0x38bdf8, 0.42)
            .setBlendMode(Phaser.BlendModes.ADD)
            .setDepth(11);
          this.tweens.add({
            targets: trail,
            scale: 0.2,
            alpha: 0,
            duration: 280,
            onComplete: () => trail.destroy(),
          });
        }
      }
    } else if (state === 'landing') {
      sp.y = Phaser.Math.Linear(sp.y, this.frostmawGroundY, Math.min(1, dtSec * 8));
    }

    // One-shot boss combat & VFX events
    if (events.entranceLanded) {
      this.cameras.main.shake(260, 0.01);
      this.emitFrostmawIceBurst(sp.x, this.frostmawGroundY, 16, 180);
      soundFx.land();
    }
    if (events.groundSlamImpact) {
      this.spawnFrostmawGroundSlamShockwave(sp.x, this.frostmawGroundY);
    }
    if (events.iceBlastFire) {
      this.spawnFrostmawIceBlastProjectile();
    }
    if (events.diveLaunched) {
      this.frostmawDiveHitThisAttack = false;
      this.frostmawTrailAccumMs = 0;
      soundFx.jump();
    }
    if (events.diveImpact) {
      sp.y = this.frostmawGroundY;
      this.cameras.main.shake(240, 0.009);
      this.emitFrostmawIceBurst(sp.x, this.frostmawGroundY, 14, 170);
      soundFx.land();
    }

    // Continuous Frostmaw aura drain: 5% every 5s regardless of distance/attacks,
    // stopped immediately once Frostmaw enters defeat or is inactive.
    if (
      events.lifeDrainTicks > 0 &&
      this.frostmawController.isAlive() &&
      !this.isInIntermission()
    ) {
      for (let i = 0; i < events.lifeDrainTicks; i++) {
        this.applyFrostmawDrainPct(FROSTMAW_CONFIG.lifeDrainPct);
        if (this.runEnded) return;
      }
    }

    // Active Dive Attack damaging collision (15% of active heart — NEVER damages during walk/run/idle!)
    if (
      state === 'dive_attack' &&
      this.frostmawController.isAttackDamaging() &&
      !this.frostmawDiveHitThisAttack &&
      !this.isInIntermission()
    ) {
      const bossRect = new Phaser.Geom.Rectangle(
        sp.x - FROSTMAW_CONFIG.bodyWidth * 0.48,
        sp.y - FROSTMAW_CONFIG.bodyHeight * 0.9,
        FROSTMAW_CONFIG.bodyWidth * 0.96,
        FROSTMAW_CONFIG.bodyHeight * 0.92
      );
      if (Phaser.Geom.Rectangle.Overlaps(bossRect, new Phaser.Geom.Rectangle(pBody.x, pBody.y, pBody.width, pBody.height))) {
        this.frostmawDiveHitThisAttack = true;
        this.applyDamagePct(FROSTMAW_CONFIG.attackDamagePctToLofi, 'Frostmaw Dive');
      }
    }

    // Update damage-reactive purple chest core glow
    if (this.frostmawCoreGlow && this.frostmawCoreGlow.active) {
      const coreX = sp.x + this.frostmawFacingDir * 18;
      const coreY = sp.y - (state === 'defeat' ? 38 : 68);
      this.frostmawCoreGlow.setPosition(coreX, coreY);
      const hurtActive = this.frostmawController.getHudSnapshot().hurtFlash;
      if (state === 'defeat') {
        this.frostmawCoreGlow.setFillStyle(0x7e22ce, 0.14);
        this.frostmawCoreGlow.setScale(0.65);
      } else if (hurtActive) {
        this.frostmawCoreGlow.setFillStyle(0xf5d0fe, 0.72);
        this.frostmawCoreGlow.setScale(1.45);
      } else if (state === 'ice_blast' && this.frostmawController.getSubphase() === 'windup') {
        this.frostmawCoreGlow.setFillStyle(0xe879f9, 0.68);
        this.frostmawCoreGlow.setScale(1.35 + Math.sin(time * 0.03) * 0.18);
      } else {
        this.frostmawCoreGlow.setFillStyle(0xc026d3, 0.30 + Math.sin(time * 0.006) * 0.08);
        this.frostmawCoreGlow.setScale(0.95 + Math.sin(time * 0.006) * 0.1);
      }
    }

    // Update Ground Slam shockwaves (travel up to 280px each side, aligned hitbox)
    for (let i = this.frostmawShockwaves.length - 1; i >= 0; i--) {
      const sw = this.frostmawShockwaves[i];
      sw.travelled += 420 * dtSec;
      const wx = sw.startX + sw.dir * sw.travelled;
      sw.sprite.setPosition(wx, sw.y);
      const progress = Math.min(1, sw.travelled / FROSTMAW_CONFIG.groundSlamReachPx);
      sw.sprite.setAlpha(1 - progress * 0.65);
      sw.sprite.setScale(0.32 + progress * 0.22, 0.42 + (1 - progress) * 0.18);

      if (!sw.hitPlayer && !this.isInIntermission()) {
        if (Math.abs(this.player.x - wx) < 42 && Math.abs(pBody.bottom - sw.y) < 76) {
          sw.hitPlayer = true;
          this.applyDamagePct(FROSTMAW_CONFIG.attackDamagePctToLofi, 'Frostmaw Slam');
        }
      }
      if (sw.travelled >= FROSTMAW_CONFIG.groundSlamReachPx) {
        sw.sprite.destroy();
        this.frostmawShockwaves.splice(i, 1);
      }
    }

    // Update Ice Blast projectiles (380 px/s, 15% damage)
    for (let i = this.frostmawProjectiles.length - 1; i >= 0; i--) {
      const proj = this.frostmawProjectiles[i];
      if (!proj.sprite.active || time - proj.bornAt > 3600) {
        proj.sprite.destroy();
        this.frostmawProjectiles.splice(i, 1);
        continue;
      }
      if (!proj.hitPlayer && !this.isInIntermission()) {
        if (Phaser.Math.Distance.Between(proj.sprite.x, proj.sprite.y, this.player.x, this.player.y + 8) < 40) {
          proj.hitPlayer = true;
          this.applyDamagePct(FROSTMAW_CONFIG.attackDamagePctToLofi, 'Frostmaw Ice Blast');
          proj.sprite.destroy();
          this.frostmawProjectiles.splice(i, 1);
        }
      }
    }

    if (events.defeatFinished) {
      this.clearFrostmawVfx();
      this.frostmawSprite?.destroy();
      this.frostmawSprite = null;
      this.frostmawCoreGlow?.destroy();
      this.frostmawCoreGlow = null;
      this.frostmawCurrentAnim = null;
      // Release delayed milestone Beasts (e.g. Wave 35 / 70) immediately without skipping
      this.nextBeastSpawnAt = time + 900;
      this.pushHud(true);
      return;
    }

    if (events.stateChanged || events.entranceComplete) {
      this.pushHud(true);
    }
  }

  public create() {
    generateGameTextures(this, this.launchData.cosmetic);
    generateSurvivalTextures(this);
    this.registerLofiAnimations();
    this.registerFrostmawAnimations();

    const w = this.bgDef.worldWidth;
    const h = this.bgDef.worldHeight;
    this.physics.world.setBounds(0, 0, w, h + 160);
    this.cameras.main.setBounds(0, 0, w, h);

    // World backdrop or exact mapped 3-tier artwork
    this.groundGroup = this.physics.add.staticGroup();
    this.oneWayGroup = this.physics.add.staticGroup();
    this.spikesGroup = this.physics.add.staticGroup();

    const mapped = this.bgDef.mappedArt;
    if (mapped) {
      // Exact native aspect ratio (zero stretching, zero distortion, zero cropping)
      const mapImg = this.add.image(0, 0, mapped.textureKey);
      mapImg.setOrigin(0, 0);
      mapImg.setDisplaySize(
        Math.round(mapped.nativeWidth * mapped.uniformScale),
        Math.round(mapped.nativeHeight * mapped.uniformScale)
      );
      mapImg.setDepth(-15);

      // Subtle atmospheric snowfall across the viewport
      this.add
        .particles(0, 0, 'snowflake', {
          x: { min: 0, max: 1400 },
          y: -10,
          lifespan: 5200,
          speedY: { min: 38, max: 82 },
          speedX: { min: -16, max: 14 },
          scale: { start: 0.65, end: 0.28 },
          alpha: { start: 0.65, end: 0.08 },
          frequency: 140,
          blendMode: 'NORMAL',
        })
        .setScrollFactor(0)
        .setDepth(18);

      // Invisible aligned collision rects for all 3 floors, floating ledges & outer cave walls
      for (const rect of mapped.collisions) {
        const cx = rect.x + rect.width / 2;
        const cy = rect.y + rect.height / 2;
        const collider = this.add.rectangle(cx, cy, rect.width, rect.height, 0x000000, 0);
        if (rect.oneWay) {
          this.oneWayGroup.add(collider);
          const b = collider.body as Phaser.Physics.Arcade.StaticBody;
          b.updateFromGameObject();
          b.checkCollision.up = true;
          b.checkCollision.down = false;
          b.checkCollision.left = false;
          b.checkCollision.right = false;
        } else {
          this.groundGroup.add(collider);
          (collider.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
        }
      }

      // Diagonal staircase: overlapping one-way treads + smooth auto-step data
      for (const st of mapped.staircases) {
        const run = st.endX - st.startX;
        const rise = st.endY - st.startY;
        const stepW = run / st.steps;
        const stepH = rise / st.steps;
        for (let i = 0; i < st.steps; i++) {
          const sx = st.startX + i * stepW;
          const sy = st.startY + i * stepH;
          const treadW = stepW + 26;
          const treadH = 18;
          const tread = this.add.rectangle(sx + treadW / 2 - 10, sy + treadH / 2, treadW, treadH, 0x000000, 0);
          this.oneWayGroup.add(tread);
          const b = tread.body as Phaser.Physics.Arcade.StaticBody;
          b.updateFromGameObject();
          b.checkCollision.up = true;
          b.checkCollision.down = false;
          b.checkCollision.left = false;
          b.checkCollision.right = false;
          this.stairSteps.push({
            x: sx - 10,
            y: sy,
            width: treadW,
            topY: sy,
          });
        }
      }

      // Interactive Snowflake Energy Refill Portals (1 on Frostpeak, 2 shared on Frozen Tundra)
      const portalDefs = mapped.energyPortals?.length ? mapped.energyPortals : [mapped.energyPortal];
      for (const ep of portalDefs) {
        const zone = new Phaser.Geom.Rectangle(
          ep.x - ep.width / 2,
          ep.floorY - ep.height,
          ep.width,
          ep.height
        );
        const aura = this.add
          .circle(ep.x, ep.floorY - ep.height * 0.48, ep.width * 0.42, 0x38bdf8, 0.22)
          .setDepth(-2);
        const ring = this.add
          .circle(ep.x, ep.floorY - ep.height * 0.48, ep.width * 0.44, 0x7dd3fc, 0.0)
          .setStrokeStyle(3.5, 0xbae6fd, 0.92)
          .setDepth(5);
        this.tweens.add({
          targets: [aura, ring],
          scaleX: 1.14,
          scaleY: 1.14,
          duration: 950,
          yoyo: true,
          repeat: -1,
          ease: 'Sine.easeInOut',
        });
        const label = this.add
          .text(ep.x, ep.floorY - ep.height - 20, 'ENERGY REFILL • READY', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#e0f2fe',
            backgroundColor: '#0c4a6ecc',
            padding: { x: 8, y: 3 },
            stroke: '#020617',
            strokeThickness: 2,
          })
          .setOrigin(0.5)
          .setDepth(16);
        this.portals.push({ zone, aura, ring, label });
      }
      this.updatePortalVisuals();
    } else {
      // Parallax backdrop for non-mapped battlegrounds
      const bg = this.add.image(640, 360, this.bgDef.backdropKey);
      bg.setScrollFactor(0.18, 0);
      bg.setDisplaySize(1440, 810);
      bg.setTint(this.bgDef.tintHex);
      bg.setDepth(-15);

      if (this.bgDef.biome !== 'alpine_day') {
        const overlayColor = this.bgDef.biome === 'moonlit_tundra' ? 0x1e1b4b : 0x082f49;
        this.add.rectangle(640, 360, 1440, 810, overlayColor, 0.28).setScrollFactor(0).setDepth(-14);
      }

      // Snowfall particles
      this.add
        .particles(0, 0, 'snowflake', {
          x: { min: 0, max: 1400 },
          y: -10,
          lifespan: 5200,
          speedY: { min: this.bgDef.biome === 'stormy_frostfall' ? 75 : 45, max: this.bgDef.biome === 'stormy_frostfall' ? 140 : 95 },
          speedX: { min: this.bgDef.biome === 'stormy_frostfall' ? -60 : -18, max: 16 },
          scale: { start: 0.72, end: 0.32 },
          alpha: { start: 0.78, end: 0.1 },
          frequency: this.bgDef.biome === 'stormy_frostfall' ? 70 : 115,
          blendMode: 'NORMAL',
        })
        .setScrollFactor(0)
        .setDepth(18);

      // Scenic landmarks
      for (const lm of this.bgDef.landmarks) {
        const key =
          lm.kind === 'lighthouse'
            ? 'srv-prop-watchtower'
            : `srv-prop-${lm.kind}`;
        if (!this.textures.exists(key)) continue;
        const img = this.add.image(lm.x, lm.y, key);
        img.setOrigin(0.5, 1);
        img.setScale(lm.scale ?? 1);
        img.setDepth(-4);
      }

      // Fixed missing texture keys: tile-snow-day / tile-snow-night (prevents green-outlined __MISSING squares)
      const baseTileKey = this.bgDef.biome === 'alpine_day' ? 'tile-snow-day' : 'tile-snow-night';

      for (const p of this.bgDef.platforms) {
        if (p.kind === 'collapsing') {
          const tiles: Phaser.Physics.Arcade.Sprite[] = [];
          for (let i = 0; i < p.widthTiles; i++) {
            const tile = this.groundGroup.create(
              p.x + i * 64 + 32,
              p.y + 17,
              'srv-tile-collapsing'
            ) as Phaser.Physics.Arcade.Sprite;
            tile.refreshBody();
            tiles.push(tile);
          }
          this.collapsingPlatforms.push({
            tiles,
            originY: p.y + 17,
            state: 'solid',
            stateUntil: 0,
          });
          continue;
        }

        const tileKey = p.kind === 'unstable' ? 'srv-tile-unstable' : baseTileKey;
        for (let i = 0; i < p.widthTiles; i++) {
          const tile = this.groundGroup.create(
            p.x + i * 64 + 32,
            p.y + 32,
            tileKey
          ) as Phaser.Physics.Arcade.Sprite;
          if (p.kind === 'bridge') {
            tile.setDisplaySize(64, 28);
            tile.refreshBody();
          } else {
            tile.refreshBody();
          }
        }
      }
    }

    // Hazards (supports both tiled visuals and invisible aligned mapped-art hitboxes)
    for (const hz of this.bgDef.hazards) {
      if (hz.kind === 'spikes') {
        if (hz.invisible) {
          const sw = hz.width || 96;
          const inset = 12; // fair inset so near-misses don't trigger unfair hits
          const hitbox = this.add.rectangle(hz.x + sw / 2, hz.y - 10, Math.max(24, sw - inset * 2), 18, 0x000000, 0);
          hitbox.setData('damagePct', hz.damagePct);
          this.spikesGroup.add(hitbox);
          (hitbox.body as Phaser.Physics.Arcade.StaticBody).updateFromGameObject();
        } else {
          const count = Math.max(1, Math.round((hz.width || 96) / 48));
          for (let i = 0; i < count; i++) {
            const sp = this.spikesGroup.create(hz.x + i * 48 + 24, hz.y - 10, 'ice-spikes') as Phaser.Physics.Arcade.Sprite;
            sp.setData('damagePct', hz.damagePct);
            sp.refreshBody();
            const b = sp.body as Phaser.Physics.Arcade.StaticBody;
            b.setSize(40, 14);
            b.setOffset(4, 10);
          }
        }
      } else if (hz.kind === 'hanging_log') {
        this.hangingLogs.push({
          x: hz.x,
          y: hz.y,
          width: hz.width || 120,
          height: hz.height || 30,
          damagePct: hz.damagePct,
          phase: Math.random() * Math.PI * 2,
          label: 'Spiked Log',
        });
      } else if (hz.kind === 'melt_pool') {
        const mw = hz.width || 120;
        const pool = this.add.rectangle(
          hz.x + mw / 2,
          hz.y + (hz.invisible ? -2 : 2),
          mw,
          hz.invisible ? 6 : 14,
          hz.invisible ? 0x7dd3fc : 0x0ea5e9,
          hz.invisible ? 0.28 : 0.72
        );
        if (!hz.invisible) {
          pool.setStrokeStyle(2, 0xe0f2fe, 0.85);
        }
        pool.setDepth(2);
        this.meltZones.push({
          x: hz.x,
          y: hz.y - 14,
          width: mw,
          damagePct: hz.damagePct,
          slowPct: hz.slowPct || 25,
        });
      } else if (hz.kind === 'swinging_log') {
        const radius = hz.swingRadius || 150;
        const arm = this.add
          .line(0, 0, hz.x, hz.y, hz.x, hz.y + radius, hz.invisible ? 0x334155 : 0x475569, hz.invisible ? 0.55 : 0.9)
          .setLineWidth(hz.invisible ? 3 : 4)
          .setDepth(6);
        const bob = this.add
          .rectangle(hz.x, hz.y + radius, hz.invisible ? 42 : 54, hz.invisible ? 42 : 24, hz.invisible ? 0x1e293b : 0x78350f, hz.invisible ? 0.45 : 1)
          .setStrokeStyle(hz.invisible ? 2.5 : 3, hz.invisible ? 0x94a3b8 : 0x1c1917)
          .setDepth(7);
        this.swingingLogs.push({
          pivotX: hz.x,
          pivotY: hz.y,
          radius,
          damagePct: hz.damagePct,
          arm,
          bob,
          phase: 0,
        });
      }
    }

    // Lofi player — scaled to 0.78 for Survival Mode multi-floor navigation
    // Phaser multiplies unscaled body size/offset by sprite scale, keeping feet sole line exact.
    this.player = this.physics.add.sprite(
      this.bgDef.spawnPoint.x,
      this.bgDef.spawnPoint.y,
      LOFI_SPRITESHEET_KEY,
      0
    );
    this.player.setScale(LOFI_SURVIVAL_SCALE);
    this.player.setDepth(12);
    this.player.setMaxVelocity(340, 780);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(LOFI_UNSCALED_BODY_W, LOFI_UNSCALED_BODY_H, false);
    body.setOffset(LOFI_UNSCALED_OFFSET_X, LOFI_UNSCALED_OFFSET_Y);
    this.playPlayerAnim('lofi-idle', true);

    // Side world bounds
    const leftWall = this.add.rectangle(-16, h / 2, 32, h + 400, 0x000000, 0);
    const rightWall = this.add.rectangle(w + 16, h / 2, 32, h + 400, 0x000000, 0);
    this.physics.add.existing(leftWall, true);
    this.physics.add.existing(rightWall, true);

    this.physics.add.collider(this.player, this.groundGroup);
    this.physics.add.collider(
      this.player,
      this.oneWayGroup,
      undefined,
      (playerObj, platObj) => {
        if (this.time.now < this.dropThroughUntil) return false;
        const pBody = (playerObj as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body;
        const platBody = (platObj as Phaser.GameObjects.GameObject).body as Phaser.Physics.Arcade.StaticBody;
        if (pBody.velocity.y < 0) return false;
        const prevBottom = pBody.bottom - Math.max(0, pBody.deltaY());
        return prevBottom <= platBody.top + 16;
      }
    );
    this.physics.add.collider(this.player, leftWall);
    this.physics.add.collider(this.player, rightWall);
    this.physics.add.overlap(this.player, this.spikesGroup, (_p, sp) => {
      if (this.isInIntermission()) return;
      const dmg = ((sp as Phaser.Physics.Arcade.Sprite).getData('damagePct') as number) || 6;
      this.applyDamagePct(dmg, 'Ice Spikes');
    });

    this.cameras.main.startFollow(this.player, true, 0.14, 0.12);
    this.cameras.main.setZoom(mapped ? mapped.cameraZoom : 1.04);

    this.setupKeyboard();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupListeners, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupListeners, this);

    this.startTimeMs = this.time.now;
    this.prepareWave(1);
    this.pushHud(true);
  }

  public setTouchInput(key: keyof SurvivalTouchState, active: boolean) {
    this.launchData.touchInput[key] = active;
  }

  public triggerAbility(id: SurvivalAbilityId) {
    if (this.isPaused || this.runEnded) return;
    this.tryCastAbility(id, this.time.now);
  }

  public resetInputs() {
    this.launchData.touchInput.left = false;
    this.launchData.touchInput.right = false;
    this.launchData.touchInput.jump = false;
    this.lastTouchJump = false;
    this.domInput.left = false;
    this.domInput.right = false;
    this.domDown = false;
    this.domJustPressed = { jump: false, pause: false, freeze: false, snow_ball: false, wind_blast: false };
    this.input.keyboard?.resetKeys();
  }

  public setPaused(paused: boolean) {
    if (this.runEnded || this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      this.pauseStartedMs = this.time.now;
      this.physics.world.pause();
      this.anims.pauseAll();
      this.tweens.pauseAll();
      this.resetInputs();
    } else {
      this.pausedAccumMs += Math.max(0, this.time.now - this.pauseStartedMs);
      this.physics.world.resume();
      this.anims.resumeAll();
      this.tweens.resumeAll();
    }
    this.pushHud(true);
  }

  private setupKeyboard() {
    this.cleanupListeners();
    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, true);
      this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, true);
      this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, true);
      this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, true);
      this.keyP = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P, true);
      this.keyEsc = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, true);
      this.keyQ = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.Q, true);
      this.keyE = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, true);
      this.keyR = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.R, true);
      this.keyDown = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.DOWN, true);
      this.keyS = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, true);
    }

    const isEditable = (target: EventTarget | null) =>
      target instanceof HTMLElement &&
      (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT' || target.isContentEditable);

    this.keydownHandler = (e: KeyboardEvent) => {
      if (isEditable(e.target)) return;
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.domInput.left = true;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.domInput.right = true;
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.domDown = true;
      else if (!e.repeat && (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW')) this.domJustPressed.jump = true;
      else if (!e.repeat && (e.code === 'KeyQ' || e.code === 'Digit1')) this.domJustPressed.freeze = true;
      else if (!e.repeat && (e.code === 'KeyE' || e.code === 'Digit2')) this.domJustPressed.snow_ball = true;
      else if (!e.repeat && (e.code === 'KeyR' || e.code === 'Digit3')) this.domJustPressed.wind_blast = true;
      else if (!e.repeat && (e.code === 'KeyP' || e.code === 'Escape')) this.domJustPressed.pause = true;
    };

    this.keyupHandler = (e: KeyboardEvent) => {
      if (e.code === 'ArrowLeft' || e.code === 'KeyA') this.domInput.left = false;
      else if (e.code === 'ArrowRight' || e.code === 'KeyD') this.domInput.right = false;
      else if (e.code === 'ArrowDown' || e.code === 'KeyS') this.domDown = false;
    };

    this.blurHandler = () => this.resetInputs();

    window.addEventListener('keydown', this.keydownHandler);
    window.addEventListener('keyup', this.keyupHandler);
    window.addEventListener('blur', this.blurHandler);
  }

  private cleanupListeners() {
    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }
    if (this.keyupHandler) {
      window.removeEventListener('keyup', this.keyupHandler);
      this.keyupHandler = null;
    }
    if (this.blurHandler) {
      window.removeEventListener('blur', this.blurHandler);
      this.blurHandler = null;
    }
  }

  private flashHint(text: string, durationMs = 2400) {
    this.activeHint = text;
    this.hintUntil = this.time.now + durationMs;
    this.pushHud(true);
  }

  private getActiveBeastCount(): number {
    return this.enemies.filter((e) => !e.calmed && e.isBeast).length;
  }

  private getActiveRegularCount(): number {
    return this.enemies.filter((e) => !e.calmed && !e.isBeast).length;
  }

  private isInIntermission(): boolean {
    return this.waveState === 'cleared' || this.waveTransition.isActive();
  }

  private prepareWave(waveNum: number) {
    this.wave = waveNum;
    const persistentBeasts = this.getActiveBeastCount();
    this.wavePlan = buildSurvivalWavePlan(this.bgDef.id, waveNum, persistentBeasts);
    this.regularSpawnQueue = [...this.wavePlan.regularQueue];
    this.beastSpawnQueue = [...this.wavePlan.beastQueue];
    this.waveState = 'intro';
    this.waveStateTimerMs = this.time.now + SURVIVAL_WAVE_INTRO_MS;
    this.nextRegularSpawnAt = this.time.now + SURVIVAL_WAVE_INTRO_MS;
    this.nextBeastSpawnAt = this.time.now + SURVIVAL_WAVE_INTRO_MS + 2400;
    // Re-arm the Snowflake Energy Refill Portal on every new wave
    this.updatePortalVisuals();

    // Spawn Frostmaw boss on approved waves (7, 14, 21, ..., 98) as a separate entity
    if (isFrostmawWave(waveNum) && !this.frostmawController.hasDefeatedWave(waveNum)) {
      this.spawnFrostmaw(waveNum);
    } else if (this.wavePlan.isMilestoneWave && this.wavePlan.newBeastsToSpawn > 0) {
      const specialMsg =
        this.bgDef.id === 'frozen_tundra'
          ? `Wave ${waveNum}! Special Tundra Guardian approaching!`
          : `Wave ${waveNum}! ${this.wavePlan.newBeastsToSpawn} Beast${this.wavePlan.newBeastsToSpawn === 1 ? '' : 's'} incoming!`;
      this.flashHint(specialMsg, 3200);
    } else if (waveNum === 1) {
      this.flashHint('Wave 1: Use Freeze (Q), Snow Ball (E) & Wind Blast (R) to calm threats!', 3800);
    } else {
      this.flashHint(`Wave ${waveNum} / ${SURVIVAL_MAX_WAVES} incoming!`, 1800);
    }
    this.pushHud(true);
  }

  private updatePortalVisuals() {
    if (this.portals.length === 0) return;
    const available = this.portalUsedWave !== this.wave;
    for (const p of this.portals) {
      if (available) {
        p.aura.setFillStyle(0x38bdf8, 0.24);
        p.ring.setStrokeStyle(3.5, 0xbae6fd, 0.94);
        p.label.setText('ENERGY REFILL • READY');
        p.label.setColor('#e0f2fe');
        p.label.setBackgroundColor('#0c4a6ed9');
      } else {
        p.aura.setFillStyle(0x64748b, 0.12);
        p.ring.setStrokeStyle(2.5, 0x94a3b8, 0.45);
        p.label.setText('PORTAL • USED THIS WAVE');
        p.label.setColor('#cbd5e1');
        p.label.setBackgroundColor('#1e293bcc');
      }
    }
  }

  private tryActivateEnergyPortal(now: number) {
    if (this.portals.length === 0) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const playerRect = new Phaser.Geom.Rectangle(pBody.x, pBody.y, pBody.width, pBody.height);
    const activePortal = this.portals.find((p) => Phaser.Geom.Rectangle.Overlaps(p.zone, playerRect));
    if (!activePortal) return;

    if (this.portalUsedWave === this.wave) {
      if (now >= this.portalUnavailableToastUntil) {
        this.portalUnavailableToastUntil = now + 2600;
        const msg = this.add
          .text(this.player.x, pBody.y - 18, 'Refill next wave!', {
            fontFamily: 'system-ui, sans-serif',
            fontSize: '12px',
            fontStyle: 'bold',
            color: '#cbd5e1',
            stroke: '#020617',
            strokeThickness: 3,
          })
          .setOrigin(0.5)
          .setDepth(18);
        this.tweens.add({
          targets: msg,
          y: msg.y - 28,
          alpha: 0,
          duration: 950,
          onComplete: () => msg.destroy(),
        });
        this.flashHint('Snowflake Portal recharges on the next wave.', 1800);
      }
      return;
    }

    // Activate once per wave across ALL portals on this map: restore current heart bar to 100% + reset all 3 cooldowns
    this.portalUsedWave = this.wave;
    this.healthPct = SURVIVAL_HEALTH_PER_HEART;
    this.abilityReadyAt = { freeze: 0, snow_ball: 0, wind_blast: 0 };
    this.updatePortalVisuals();
    soundFx.coin();
    soundFx.interact();

    const cx = activePortal.zone.centerX;
    const cy = activePortal.zone.centerY;
    const burst = this.add
      .circle(cx, cy, 24, 0x7dd3fc, 0.52)
      .setStrokeStyle(5, 0xf0f9ff, 1)
      .setDepth(17);
    this.tweens.add({
      targets: burst,
      radius: 140,
      alpha: 0,
      duration: 520,
      onComplete: () => burst.destroy(),
    });

    for (let i = 0; i < 6; i++) {
      const star = this.add.image(cx, cy, 'srv-calm-star').setScale(0.9).setDepth(18);
      const angle = (i * Math.PI * 2) / 6;
      this.tweens.add({
        targets: star,
        x: cx + Math.cos(angle) * 76,
        y: cy + Math.sin(angle) * 62 - 18,
        alpha: 0,
        scale: 0.25,
        duration: 620,
        onComplete: () => star.destroy(),
      });
    }

    const banner = this.add
      .text(cx, activePortal.zone.y - 36, 'REFILLED! HP 100% • SKILLS READY', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '14px',
        fontStyle: 'bold',
        color: '#fef08a',
        stroke: '#020617',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(19);
    this.tweens.add({
      targets: banner,
      y: banner.y - 38,
      alpha: 0,
      duration: 1350,
      onComplete: () => banner.destroy(),
    });

    this.flashHint('Energy Refill! Heart bar restored to 100% & all abilities reset!', 2800);
    this.pushHud(true);
  }

  private spawnEnemyFromEntry(entry: SurvivalSpawnEntry) {
    const def = getSurvivalEnemyById(entry.enemyId);
    const edge = this.bgDef.spawnEdges[entry.spawnEdgeIndex % this.bgDef.spawnEdges.length];
    const spawnY = entry.airborne
      ? Phaser.Math.Between(this.bgDef.skySpawnY.min, this.bgDef.skySpawnY.max)
      : edge.y;
    const spawnX = Phaser.Math.Clamp(edge.x + Phaser.Math.Between(-36, 36), 60, this.bgDef.worldWidth - 60);

    const sprite = this.physics.add.sprite(spawnX, spawnY, getEnemyTextureKey(def.id));
    const scale = def.scale * (entry.isBeast ? 1.24 : 0.88);
    sprite.setScale(scale);
    sprite.setDepth(entry.isBeast ? 11 : 9);
    const body = sprite.body as Phaser.Physics.Arcade.Body;
    body.setSize(def.bodyWidth, def.bodyHeight);
    body.setOffset((96 - def.bodyWidth) / 2, (96 - def.bodyHeight) / 2 + 8);
    if (entry.airborne) {
      body.setAllowGravity(false);
    } else {
      this.physics.add.collider(sprite, this.groundGroup);
      this.physics.add.collider(
        sprite,
        this.oneWayGroup,
        undefined,
        (enemyObj, platObj) => {
          const eBody = (enemyObj as Phaser.Physics.Arcade.Sprite).body as Phaser.Physics.Arcade.Body;
          const platBody = (platObj as Phaser.GameObjects.GameObject).body as Phaser.Physics.Arcade.StaticBody;
          if (eBody.velocity.y < 0) return false;
          const prevBottom = eBody.bottom - Math.max(0, eBody.deltaY());
          return prevBottom <= platBody.top + 16;
        }
      );
    }

    const calmScale = entry.isBeast ? 1.85 + Math.min(0.8, this.wave * 0.015) : 1 + Math.min(0.65, (this.wave - 1) * 0.012);
    const calmMax = Math.round(def.calmThreshold * calmScale);
    const barW = entry.isBeast ? 64 : 44;

    const hpBarBg = this.add.rectangle(spawnX, spawnY - 40, barW, 6, 0x0f172a, 0.85).setStrokeStyle(1, 0x38bdf8, 0.7).setDepth(14);
    const hpBarFill = this.add.rectangle(spawnX - barW / 2, spawnY - 40, 0, 4, entry.isBeast ? 0xf59e0b : 0x38bdf8, 1).setOrigin(0, 0.5).setDepth(15);
    const badgeLabel = entry.isTundraSpecial ? 'GUARDIAN' : entry.isBeast ? 'BEAST' : '';
    const badgeText = this.add
      .text(spawnX, spawnY - 52, badgeLabel, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '10px',
        fontStyle: 'bold',
        color: entry.isTundraSpecial ? '#f0abfc' : '#fde047',
        stroke: '#020617',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(15);
    const freezeOverlay = this.add
      .rectangle(spawnX, spawnY, def.bodyWidth * scale + 10, def.bodyHeight * scale + 10, 0x67e8f9, 0.38)
      .setStrokeStyle(2.5, 0xe0f2fe, 0.9)
      .setVisible(false)
      .setDepth(13);

    this.enemies.push({
      sprite,
      def,
      isBeast: entry.isBeast,
      isTundraSpecial: Boolean(entry.isTundraSpecial),
      calmMeter: 0,
      calmMax,
      frozenUntil: 0,
      slowedUntil: 0,
      slowFactor: 1,
      nextActionAt: this.time.now + Phaser.Math.Between(1600, 3200),
      phaseOffset: Math.random() * Math.PI * 2,
      baseY: spawnY,
      hpBarBg,
      hpBarFill,
      badgeText,
      freezeOverlay,
      calmed: false,
    });
  }

  private tryCastAbility(id: SurvivalAbilityId, now: number) {
    if (now < this.abilityReadyAt[id]) return;
    const cfg = SURVIVAL_ABILITIES[id];
    this.abilityReadyAt[id] = now + cfg.cooldownMs;
    this.castAnimUntil = now + 260;
    this.playPlayerAnim('lofi-celebrate', true);

    const facingDir = this.player.flipX ? -1 : 1;

    if (id === 'freeze') {
      soundFx.interact();
      const ring = this.add.circle(this.player.x, this.player.y + 10, 24, 0x67e8f9, 0.28).setStrokeStyle(4, 0xe0f2fe, 0.95).setDepth(16);
      this.tweens.add({
        targets: ring,
        radius: cfg.rangePx,
        alpha: 0,
        duration: 380,
        onComplete: () => ring.destroy(),
      });

      for (const enemy of this.enemies) {
        if (enemy.calmed || !enemy.sprite.active) continue;
        const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, enemy.sprite.x, enemy.sprite.y);
        if (dist <= cfg.rangePx) {
          this.applyAbilityToEnemy(enemy, 'freeze', enemy.sprite.x >= this.player.x ? 1 : -1, now);
        }
      }
      // Single-hit Freeze registration against Frostmaw (-20% max HP)
      const fmFreezeCenter = this.getFrostmawCenter();
      if (fmFreezeCenter) {
        const fmDist = Phaser.Math.Distance.Between(this.player.x, this.player.y, fmFreezeCenter.x, fmFreezeCenter.y);
        if (fmDist <= cfg.rangePx + FROSTMAW_CONFIG.bodyWidth * 0.42) {
          this.hitFrostmaw('freeze', `freeze-${++this.frostmawCastSeq}`);
        }
      }
      // Also chill any incoming enemy frost orbs inside range
      for (let i = this.enemyOrbs.length - 1; i >= 0; i--) {
        const orb = this.enemyOrbs[i];
        if (Phaser.Math.Distance.Between(this.player.x, this.player.y, orb.sprite.x, orb.sprite.y) <= cfg.rangePx) {
          orb.sprite.destroy();
          this.enemyOrbs.splice(i, 1);
        }
      }
    } else if (id === 'snow_ball') {
      soundFx.jump();
      const sb = this.physics.add.sprite(this.player.x + facingDir * 28, this.player.y - 6, 'srv-snowball');
      sb.setDepth(14);
      const sbBody = sb.body as Phaser.Physics.Arcade.Body;
      sbBody.setAllowGravity(false);

      // Gentle vertical auto-assist toward nearest enemy or Frostmaw in facing direction
      let vy = 0;
      let bestDist = 520;
      for (const e of this.enemies) {
        if (e.calmed || !e.sprite.active) continue;
        const dx = (e.sprite.x - this.player.x) * facingDir;
        if (dx > 0 && dx < bestDist) {
          const dy = e.sprite.y - this.player.y;
          if (Math.abs(dy) < 260) {
            bestDist = dx;
            const timeToHit = Math.max(0.12, dx / (cfg.projectileSpeed || 640));
            vy = Phaser.Math.Clamp(dy / timeToHit, -340, 340);
          }
        }
      }
      const fmAim = this.getFrostmawCenter();
      if (fmAim && this.frostmawController.isAlive()) {
        const dx = (fmAim.x - this.player.x) * facingDir;
        if (dx > 0 && dx < bestDist) {
          const dy = fmAim.y - this.player.y;
          if (Math.abs(dy) < 280) {
            const timeToHit = Math.max(0.12, dx / (cfg.projectileSpeed || 640));
            vy = Phaser.Math.Clamp(dy / timeToHit, -340, 340);
          }
        }
      }
      sb.setVelocity(facingDir * (cfg.projectileSpeed || 640), vy);
      this.playerSnowballs.push({ sprite: sb, bornAt: now, hitId: `snow-${++this.frostmawCastSeq}` });
    } else if (id === 'wind_blast') {
      soundFx.combat();
      const coneX = this.player.x + facingDir * 60;
      const cone = this.add.ellipse(coneX, this.player.y + 8, 90, 120, 0xbae6fd, 0.35).setStrokeStyle(3, 0xe0f2fe, 0.9).setDepth(16);
      this.tweens.add({
        targets: cone,
        x: this.player.x + facingDir * cfg.rangePx,
        scaleX: 2.3,
        scaleY: 1.4,
        alpha: 0,
        duration: 340,
        onComplete: () => cone.destroy(),
      });

      for (const enemy of this.enemies) {
        if (enemy.calmed || !enemy.sprite.active) continue;
        const dx = (enemy.sprite.x - this.player.x) * facingDir;
        const dy = Math.abs(enemy.sprite.y - this.player.y);
        if (dx >= -35 && dx <= cfg.rangePx && dy <= 145) {
          this.applyAbilityToEnemy(enemy, 'wind_blast', facingDir, now);
        }
      }
      // Single-hit Wind Blast registration against Frostmaw (-10% max HP)
      const fmWindCenter = this.getFrostmawCenter();
      if (fmWindCenter) {
        const dx = (fmWindCenter.x - this.player.x) * facingDir;
        const dy = Math.abs(fmWindCenter.y - this.player.y);
        if (dx >= -45 && dx <= cfg.rangePx + FROSTMAW_CONFIG.bodyWidth * 0.4 && dy <= 175) {
          this.hitFrostmaw('wind_blast', `wind-${++this.frostmawCastSeq}`);
        }
      }
      // Deflect enemy frost orbs & Frostmaw projectiles with Wind Blast!
      for (let i = this.enemyOrbs.length - 1; i >= 0; i--) {
        const orb = this.enemyOrbs[i];
        const dx = (orb.sprite.x - this.player.x) * facingDir;
        if (dx >= -20 && dx <= cfg.rangePx && Math.abs(orb.sprite.y - this.player.y) <= 135) {
          orb.sprite.destroy();
          this.enemyOrbs.splice(i, 1);
        }
      }
      for (let i = this.frostmawProjectiles.length - 1; i >= 0; i--) {
        const fp = this.frostmawProjectiles[i];
        const dx = (fp.sprite.x - this.player.x) * facingDir;
        if (dx >= -20 && dx <= cfg.rangePx && Math.abs(fp.sprite.y - this.player.y) <= 140) {
          fp.sprite.destroy();
          this.frostmawProjectiles.splice(i, 1);
        }
      }
    }

    this.pushHud(true);
  }

  private applyAbilityToEnemy(enemy: ActiveEnemy, id: SurvivalAbilityId, pushDir: number, now: number) {
    if (enemy.calmed || !enemy.sprite.active) return;
    const cfg = SURVIVAL_ABILITIES[id];
    const isWeak = enemy.def.weakness === id;
    const mult = isWeak ? cfg.weaknessMultiplier : 1;
    const calmGain = cfg.calmPower * mult;
    enemy.calmMeter = Math.min(enemy.calmMax, enemy.calmMeter + calmGain);

    const body = enemy.sprite.body as Phaser.Physics.Arcade.Body;
    const knockResistance = enemy.isBeast ? 0.55 : 1;
    body.setVelocityX(pushDir * cfg.knockbackX * knockResistance);
    if (!enemy.def.flying) {
      body.setVelocityY(cfg.knockbackY * knockResistance);
    } else {
      body.setVelocityY(cfg.knockbackY * 0.4);
    }

    if (id === 'freeze') {
      enemy.frozenUntil = Math.max(enemy.frozenUntil, now + cfg.statusDurationMs * (isWeak ? 1.25 : 1));
    } else {
      enemy.slowedUntil = Math.max(enemy.slowedUntil, now + cfg.statusDurationMs);
      enemy.slowFactor = Math.min(enemy.slowFactor, cfg.slowFactor);
    }

    // Pop floating feedback
    const tag = this.add
      .text(enemy.sprite.x, enemy.sprite.y - 36, isWeak ? 'WEAK!' : id === 'freeze' ? 'FROZEN' : id === 'wind_blast' ? 'PUSH!' : 'CHILL', {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '11px',
        fontStyle: 'bold',
        color: isWeak ? '#fde047' : '#bae6fd',
        stroke: '#020617',
        strokeThickness: 3,
      })
      .setOrigin(0.5)
      .setDepth(17);
    this.tweens.add({
      targets: tag,
      y: tag.y - 26,
      alpha: 0,
      duration: 550,
      onComplete: () => tag.destroy(),
    });

    if (enemy.calmMeter >= enemy.calmMax) {
      this.calmEnemy(enemy);
    }
  }

  private calmEnemy(enemy: ActiveEnemy) {
    if (enemy.calmed) return;
    enemy.calmed = true;
    this.totalCalmed += 1;
    this.score += SURVIVAL_REWARDS.scorePerCalmed;
    if (enemy.isBeast) {
      this.beastsCalmed += 1;
      this.coinsEarned += SURVIVAL_REWARDS.coinsPerBeastCalmed;
      this.score += SURVIVAL_REWARDS.scorePerBeast;
      this.flashHint(`${enemy.def.name} calmed! (+${SURVIVAL_REWARDS.coinsPerBeastCalmed} Coins)`, 2200);
    }
    soundFx.coin();

    // Cheerful non-lethal sparkle retreat animation (no corpses, no gore!)
    for (let i = 0; i < 4; i++) {
      const star = this.add.image(enemy.sprite.x, enemy.sprite.y, 'srv-calm-star').setScale(0.7).setDepth(17);
      this.tweens.add({
        targets: star,
        x: enemy.sprite.x + Math.cos((i * Math.PI) / 2) * 44,
        y: enemy.sprite.y + Math.sin((i * Math.PI) / 2) * 34 - 16,
        alpha: 0,
        scale: 0.2,
        duration: 520,
        onComplete: () => star.destroy(),
      });
    }

    const body = enemy.sprite.body as Phaser.Physics.Arcade.Body;
    body.enable = false;
    enemy.hpBarBg.destroy();
    enemy.hpBarFill.destroy();
    enemy.badgeText.destroy();
    enemy.freezeOverlay.destroy();

    this.tweens.add({
      targets: enemy.sprite,
      y: enemy.sprite.y - 75,
      alpha: 0,
      scale: enemy.sprite.scale * 0.45,
      duration: 460,
      onComplete: () => enemy.sprite.destroy(),
    });
    this.pushHud(true);
  }

  private applyDamagePct(damagePct: number, sourceLabel: string, slowPct = 0, slowDurationMs = 0) {
    if (this.runEnded || this.time.now < this.invulnUntil) return;
    const safeDmg = Math.max(1, Math.round(damagePct));
    this.healthPct = Math.max(0, this.healthPct - safeDmg);
    this.hurtAnimUntil = this.time.now + 360;
    soundFx.hurt();

    if (slowPct > 0 && slowDurationMs > 0) {
      this.playerSlowPct = Math.max(this.playerSlowPct, slowPct);
      this.playerSlowUntil = Math.max(this.playerSlowUntil, this.time.now + slowDurationMs);
    }

    const knockX = this.player.flipX ? 175 : -175;
    this.player.setVelocity(knockX, -220);

    if (this.healthPct <= 0) {
      this.hearts = Math.max(0, this.hearts - 1);
      if (this.hearts <= 0) {
        this.playPlayerAnim('lofi-hurt', true);
        this.finishRun(false, `Overwhelmed by ${sourceLabel} on Wave ${this.wave}.`);
        return;
      }
      // Confirmed Q5 rule: next heart starts at full 100% health bar
      this.healthPct = SURVIVAL_NEXT_HEART_RESET_PCT;
      this.invulnUntil = this.time.now + SURVIVAL_INVULN_AFTER_HEART_LOSS_MS;
      this.flashHint(`${sourceLabel} drained a Heart! (${this.hearts}/${SURVIVAL_MAX_HEARTS} left — bar refilled)`, 2400);
    } else {
      this.invulnUntil = this.time.now + SURVIVAL_INVULN_AFTER_HIT_MS;
      this.flashHint(`${sourceLabel} -${safeDmg}%`, 900);
    }

    this.playPlayerAnim('lofi-hurt', true);
    this.pushHud(true);
  }

  /**
   * Applies Frostmaw's continuous aura life drain (5% every 5s) directly to the active heart.
   * Intentionally separate from applyDamagePct so it is never swallowed by attack i-frames,
   * never grants free i-frames, and never knocks back or interrupts Lofi's movement.
   */
  private applyFrostmawDrainPct(damagePct: number) {
    if (this.runEnded || this.isPaused || this.isInIntermission() || !this.frostmawController.isAlive()) {
      return;
    }
    const safeDmg = Math.max(1, Math.round(damagePct));
    this.healthPct = Math.max(0, this.healthPct - safeDmg);

    // Subtle floating drain indicator above Lofi without interrupting movement
    const drainText = this.add
      .text(this.player.x, this.player.y - 44, `-${safeDmg}%`, {
        fontFamily: 'system-ui, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#e879f9',
        stroke: '#160b2e',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(20);
    this.tweens.add({
      targets: drainText,
      y: drainText.y - 26,
      alpha: 0,
      duration: 680,
      onComplete: () => drainText.destroy(),
    });

    if (this.healthPct <= 0) {
      this.hearts = Math.max(0, this.hearts - 1);
      if (this.hearts <= 0) {
        this.playPlayerAnim('lofi-hurt', true);
        this.finishRun(false, `Frostmaw drained your final Heart on Wave ${this.wave}.`);
        return;
      }
      // Preserve confirmed 3-heart rule: next heart starts at full 100%
      this.healthPct = SURVIVAL_NEXT_HEART_RESET_PCT;
      this.invulnUntil = this.time.now + SURVIVAL_INVULN_AFTER_HEART_LOSS_MS;
      soundFx.hurt();
      this.flashHint(`Frostmaw drained a Heart! (${this.hearts}/${SURVIVAL_MAX_HEARTS} left — bar refilled)`, 2400);
    } else {
      this.flashHint(`Frostmaw Drain -${safeDmg}%`, 900);
    }

    this.pushHud(true);
  }

  private finishRun(won: boolean, reason?: string) {
    if (this.runEnded) return;
    this.runEnded = true;
    this.waveState = won ? 'victory' : 'defeat';
    this.player.setAlpha(1);
    this.playPlayerAnim(won ? 'lofi-celebrate' : 'lofi-hurt', true);
    this.physics.world.pause();
    this.resetInputs();

    if (won) {
      soundFx.victory();
      this.coinsEarned += SURVIVAL_REWARDS.wave100ClearBonusCoins;
      this.score += SURVIVAL_REWARDS.scorePerHeartRemaining * this.hearts;
    } else {
      soundFx.gameOver();
    }

    const durationSec = Math.max(
      1,
      Math.round((this.time.now - this.startTimeMs - this.pausedAccumMs) / 1000)
    );
    const xpEarned =
      this.wavesCleared * SURVIVAL_REWARDS.xpPerWaveCleared +
      this.beastsCalmed * SURVIVAL_REWARDS.xpPerBeastCalmed +
      (won ? SURVIVAL_REWARDS.wave100ClearBonusXp : 0);

    this.pushHud(true);
    this.launchData.callbacks.onRunComplete({
      battlegroundId: this.bgDef.id,
      battlegroundName: this.bgDef.name,
      won,
      reason,
      wavesCleared: this.wavesCleared,
      highestWave: this.wave,
      totalCalmed: this.totalCalmed,
      beastsCalmed: this.beastsCalmed,
      score: Math.round(this.score),
      coinsEarned: Math.round(this.coinsEarned),
      xpEarned: Math.round(xpEarned),
      durationSec,
      heartsRemaining: this.hearts,
      healthPctRemaining: this.healthPct,
    });
  }

  public update(time: number, delta: number) {
    const pJust = this.keyP ? Phaser.Input.Keyboard.JustDown(this.keyP) : false;
    const escJust = this.keyEsc ? Phaser.Input.Keyboard.JustDown(this.keyEsc) : false;
    const domPause = this.domJustPressed.pause;
    this.domJustPressed.pause = false;

    if (!this.runEnded && (pJust || escJust || domPause)) {
      this.domJustPressed = { jump: false, pause: false, freeze: false, snow_ball: false, wind_blast: false };
      this.launchData.callbacks.onTogglePauseRequest();
      return;
    }

    if (this.isPaused || this.runEnded) {
      this.domJustPressed = { jump: false, pause: false, freeze: false, snow_ball: false, wind_blast: false };
      return;
    }

    if (this.activeHint && time > this.hintUntil) {
      this.activeHint = null;
      this.pushHud(true);
    }

    // Consume ability keys
    if ((this.keyQ && Phaser.Input.Keyboard.JustDown(this.keyQ)) || this.domJustPressed.freeze) {
      this.domJustPressed.freeze = false;
      this.tryCastAbility('freeze', time);
    }
    if ((this.keyE && Phaser.Input.Keyboard.JustDown(this.keyE)) || this.domJustPressed.snow_ball) {
      this.domJustPressed.snow_ball = false;
      this.tryCastAbility('snow_ball', time);
    }
    if ((this.keyR && Phaser.Input.Keyboard.JustDown(this.keyR)) || this.domJustPressed.wind_blast) {
      this.domJustPressed.wind_blast = false;
      this.tryCastAbility('wind_blast', time);
    }

    // Player movement
    const leftDown = Boolean(
      this.cursors?.left?.isDown || this.keyA?.isDown || this.domInput.left || this.launchData.touchInput.left
    );
    const rightDown = Boolean(
      this.cursors?.right?.isDown || this.keyD?.isDown || this.domInput.right || this.launchData.touchInput.right
    );
    const jumpPressed = Boolean(
      (this.cursors?.up && Phaser.Input.Keyboard.JustDown(this.cursors.up)) ||
        (this.keyW && Phaser.Input.Keyboard.JustDown(this.keyW)) ||
        (this.keySpace && Phaser.Input.Keyboard.JustDown(this.keySpace)) ||
        this.domJustPressed.jump ||
        (this.launchData.touchInput.jump && !this.lastTouchJump)
    );
    this.domJustPressed.jump = false;
    this.lastTouchJump = this.launchData.touchInput.jump;

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const onGround = pBody.blocked.down || pBody.touching.down;
    if (!this.wasGrounded && onGround && this.prevVelocityY > 180) {
      this.landUntil = time + 130;
      soundFx.land();
    }
    if (onGround) {
      this.coyoteUntil = time + 115;
      this.groundedGraceUntil = time + 110;
    }
    if (jumpPressed) {
      this.jumpBufferUntil = time + 130;
    }

    const downHeld = Boolean(this.keyDown?.isDown || this.keyS?.isDown || this.domDown);
    if (downHeld && onGround && this.oneWayGroup.getLength() > 0) {
      this.dropThroughUntil = time + 260;
      this.player.setVelocityY(120);
      this.coyoteUntil = 0;
    }

    const slowActive = time < this.playerSlowUntil;
    const speedScale = slowActive ? 1 - Math.min(0.45, this.playerSlowPct / 100) : 1;
    const runSpeed = 270 * speedScale;

    if (leftDown && !rightDown) {
      this.player.setVelocityX(-runSpeed);
      this.player.setFlipX(true);
    } else if (rightDown && !leftDown) {
      this.player.setVelocityX(runSpeed);
      this.player.setFlipX(false);
    } else {
      this.player.setVelocityX(pBody.velocity.x * 0.72);
      if (Math.abs(pBody.velocity.x) < 12) this.player.setVelocityX(0);
    }

    // Smooth auto-step climbing on the Frostpeak diagonal staircase so players walk up & down effortlessly
    if (this.stairSteps.length > 0 && leftDown !== rightDown && pBody.velocity.y >= -40 && time >= this.dropThroughUntil) {
      const footX = pBody.center.x + (rightDown ? 14 : -14);
      const feetY = pBody.bottom;
      for (const step of this.stairSteps) {
        if (footX >= step.x && footX <= step.x + step.width) {
          const riseNeeded = feetY - step.topY;
          if (riseNeeded > 2 && riseNeeded <= 36) {
            this.player.y -= riseNeeded + 1;
            if (pBody.velocity.y > 0) pBody.setVelocityY(0);
            break;
          }
        }
      }
    }

    // Check lower Snowflake Energy Refill Portal overlap
    this.tryActivateEnergyPortal(time);

    if (time <= this.jumpBufferUntil && time <= this.coyoteUntil) {
      this.player.setVelocityY(-595);
      this.jumpBufferUntil = 0;
      this.coyoteUntil = 0;
      this.groundedGraceUntil = 0;
      this.playPlayerAnim('lofi-jump', true);
      soundFx.jump();
    }

    // Visual state machine
    if (time < this.invulnUntil) {
      this.player.setAlpha(Math.floor(time / 85) % 2 === 0 ? 0.55 : 1);
    } else {
      this.player.setAlpha(1);
    }
    if (slowActive) {
      this.player.setTint(0x93c5fd);
    } else {
      this.player.clearTint();
    }

    const groundedVisual = onGround || (time <= this.groundedGraceUntil && pBody.velocity.y >= -20 && pBody.velocity.y < 140);
    if (time < this.hurtAnimUntil) this.playPlayerAnim('lofi-hurt');
    else if (time < this.castAnimUntil) this.playPlayerAnim('lofi-celebrate');
    else if (!groundedVisual) this.playPlayerAnim(pBody.velocity.y < -40 ? 'lofi-jump' : 'lofi-fall');
    else if (time < this.landUntil && leftDown === rightDown) this.playPlayerAnim('lofi-land');
    else if (leftDown !== rightDown) this.playPlayerAnim('lofi-run');
    else this.playPlayerAnim('lofi-idle');

    if (onGround && leftDown !== rightDown && time - this.lastFootstepAt >= 235) {
      this.lastFootstepAt = time;
      soundFx.footstep();
    }

    this.wasGrounded = onGround;
    this.prevVelocityY = pBody.velocity.y;

    // Collapsing Frostfall platforms
    for (const cp of this.collapsingPlatforms) {
      if (cp.state === 'solid' && cp.tiles.length > 0) {
        const minX = cp.tiles[0].x - 32;
        const maxX = cp.tiles[cp.tiles.length - 1].x + 32;
        if (
          onGround &&
          this.player.x >= minX &&
          this.player.x <= maxX &&
          Math.abs(pBody.bottom - (cp.originY - 17)) < 16
        ) {
          cp.state = 'shaking';
          cp.stateUntil = time + 900;
        }
      } else if (cp.state === 'shaking') {
        const shake = Math.sin(time * 0.06) * 3;
        cp.tiles.forEach((t) => {
          t.y = cp.originY + shake;
          t.setTint(0xfca5a5);
        });
        if (time >= cp.stateUntil) {
          cp.state = 'gone';
          cp.stateUntil = time + 3600;
          cp.tiles.forEach((t) => {
            t.setVisible(false);
            (t.body as Phaser.Physics.Arcade.StaticBody).enable = false;
          });
        }
      } else if (cp.state === 'gone' && time >= cp.stateUntil) {
        cp.state = 'solid';
        cp.tiles.forEach((t) => {
          t.y = cp.originY;
          t.clearTint();
          t.setVisible(true);
          (t.body as Phaser.Physics.Arcade.StaticBody).enable = true;
          t.refreshBody();
        });
      }
    }

    const intermissionBeforeTick = this.isInIntermission();

    // Swinging log / mace pendulum hazards (Frozen Tundra)
    for (const log of this.swingingLogs) {
      log.phase += delta * 0.0021;
      const angle = Math.sin(log.phase) * 0.72;
      const bx = log.pivotX + Math.sin(angle) * log.radius;
      const by = log.pivotY + Math.cos(angle) * log.radius;
      log.arm.setTo(log.pivotX, log.pivotY, bx, by);
      log.bob.setPosition(bx, by);
      if (!intermissionBeforeTick && Phaser.Math.Distance.Between(pBody.center.x, pBody.center.y, bx, by) < 38) {
        this.applyDamagePct(log.damagePct, 'Swinging Mace');
      }
    }

    // Hanging spiked log hazards (Frozen Tundra mapped art — forgiving overlap against player body)
    for (const hl of this.hangingLogs) {
      const logRect = new Phaser.Geom.Rectangle(
        hl.x - hl.width / 2 + 12,
        hl.y - hl.height / 2 + 6,
        Math.max(24, hl.width - 24),
        Math.max(16, hl.height - 12)
      );
      if (
        !intermissionBeforeTick &&
        Phaser.Geom.Rectangle.Overlaps(logRect, new Phaser.Geom.Rectangle(pBody.x, pBody.y, pBody.width, pBody.height))
      ) {
        this.applyDamagePct(hl.damagePct, hl.label);
      }
    }

    // Melt pools (Frozen Tundra / Frostfall)
    for (const mz of this.meltZones) {
      if (!intermissionBeforeTick && this.player.x >= mz.x && this.player.x <= mz.x + mz.width && pBody.bottom >= mz.y) {
        this.playerSlowPct = Math.max(this.playerSlowPct, mz.slowPct);
        this.playerSlowUntil = Math.max(this.playerSlowUntil, time + 300);
        if (time >= this.meltTickCooldown) {
          this.meltTickCooldown = time + 1200;
          this.applyDamagePct(mz.damagePct, 'Melting Ice', mz.slowPct, 900);
        }
      }
    }

    // Wave progression & gradual spawning
    if (this.waveState === 'intro') {
      if (time >= this.waveStateTimerMs) {
        this.waveState = 'active';
      }
    } else if (this.waveState === 'active') {
      // Spawn regular enemies up to active cap
      if (
        this.regularSpawnQueue.length > 0 &&
        this.getActiveRegularCount() < this.wavePlan.activeRegularCap &&
        time >= this.nextRegularSpawnAt
      ) {
        const entry = this.regularSpawnQueue.shift()!;
        this.spawnEnemyFromEntry(entry);
        this.nextRegularSpawnAt = time + entry.delayMs;
      }

      // Spawn milestone beasts gradually — on Wave 35/70 delay Beast spawn until Frostmaw is defeated!
      if (
        !this.isFrostmawActive() &&
        this.beastSpawnQueue.length > 0 &&
        this.getActiveBeastCount() < this.wavePlan.activeBeastCap &&
        time >= this.nextBeastSpawnAt
      ) {
        const entry = this.beastSpawnQueue.shift()!;
        this.spawnEnemyFromEntry(entry);
        this.nextBeastSpawnAt = time + Math.max(4200, entry.delayMs * 0.65);
      }

      const regularLeft = this.regularSpawnQueue.length + this.getActiveRegularCount();
      // If regular enemies finished on a boss wave after Frostmaw fell, spawn any delayed milestone Beast first
      if (
        regularLeft <= 0 &&
        !this.isFrostmawActive() &&
        this.beastSpawnQueue.length > 0 &&
        this.getActiveBeastCount() < this.wavePlan.activeBeastCap
      ) {
        const entry = this.beastSpawnQueue.shift()!;
        this.spawnEnemyFromEntry(entry);
      }

      if (regularLeft <= 0 && !this.isFrostmawActive() && this.lastAwardedWave < this.wave) {
        const isFinalWave = this.wave >= SURVIVAL_MAX_WAVES;
        if (this.waveTransition.begin(this.wave, isFinalWave)) {
          this.lastAwardedWave = this.wave;
          this.wavesCleared += 1;
          this.coinsEarned += SURVIVAL_REWARDS.coinsPerWaveCleared;
          this.score += SURVIVAL_REWARDS.scorePerWave;
          this.waveState = 'cleared';
          this.activeHint = null;
          this.hintUntil = 0;

          // Clear stray in-flight enemy orbs so none can hit Lofi during intermission
          for (const orb of this.enemyOrbs) {
            orb.sprite.destroy();
          }
          this.enemyOrbs = [];

          soundFx.waveCleared();
          this.pushHud(true);
        }
      }
    } else if (this.waveState === 'cleared') {
      const wt = this.waveTransition.tick(delta, this.isPaused);
      if (wt.countdownTick !== null) {
        soundFx.countdownTick(wt.countdownTick === 1);
      }
      if (wt.phaseChanged && wt.phase === 'next_wave') {
        soundFx.waveStart();
      }
      if (wt.startNextWave && wt.targetNextWave > 0) {
        this.prepareWave(wt.targetNextWave);
      } else if (wt.finishFinalVictory) {
        this.finishRun(true, 'Conquered all 100 waves!');
        return;
      } else if (wt.phaseChanged || wt.countdownTick !== null) {
        this.pushHud(true);
      }
    }

    // Update separate Frostmaw boss entity & VFX
    this.updateFrostmaw(time, delta);

    const intermission = this.isInIntermission();

    // Update player snowballs
    for (let i = this.playerSnowballs.length - 1; i >= 0; i--) {
      const sb = this.playerSnowballs[i];
      if (!sb.sprite.active || time - sb.bornAt > 1400) {
        sb.sprite.destroy();
        this.playerSnowballs.splice(i, 1);
        continue;
      }
      let hit = false;
      for (const enemy of this.enemies) {
        if (enemy.calmed || !enemy.sprite.active) continue;
        const hitRadius = (enemy.def.bodyWidth * enemy.sprite.scale) / 2 + 16;
        if (Phaser.Math.Distance.Between(sb.sprite.x, sb.sprite.y, enemy.sprite.x, enemy.sprite.y) <= hitRadius) {
          const dir = (sb.sprite.body as Phaser.Physics.Arcade.Body).velocity.x >= 0 ? 1 : -1;
          this.applyAbilityToEnemy(enemy, 'snow_ball', dir, time);
          soundFx.combat();
          hit = true;
          break;
        }
      }
      // Single-hit Snow Ball collision against Frostmaw (-5% max HP)
      if (!hit && this.frostmawSprite && this.frostmawSprite.active && this.frostmawController.isAlive()) {
        const bossRect = new Phaser.Geom.Rectangle(
          this.frostmawSprite.x - FROSTMAW_CONFIG.bodyWidth * 0.5,
          this.frostmawSprite.y - FROSTMAW_CONFIG.bodyHeight * 0.95,
          FROSTMAW_CONFIG.bodyWidth,
          FROSTMAW_CONFIG.bodyHeight
        );
        if (Phaser.Geom.Rectangle.Contains(bossRect, sb.sprite.x, sb.sprite.y)) {
          this.hitFrostmaw('snow_ball', sb.hitId);
          hit = true;
        }
      }
      if (hit) {
        sb.sprite.destroy();
        this.playerSnowballs.splice(i, 1);
      }
    }

    // Update enemy frost orbs (disabled and cleared during intermission)
    for (let i = this.enemyOrbs.length - 1; i >= 0; i--) {
      const orb = this.enemyOrbs[i];
      if (intermission || !orb.sprite.active || time - orb.bornAt > 3400) {
        orb.sprite.destroy();
        this.enemyOrbs.splice(i, 1);
        continue;
      }
      if (Phaser.Math.Distance.Between(orb.sprite.x, orb.sprite.y, this.player.x, this.player.y + 8) < 34) {
        this.applyDamagePct(orb.damagePct, 'Frost Orb', orb.slowPct || 18, 1600);
        orb.sprite.destroy();
        this.enemyOrbs.splice(i, 1);
      }
    }

    // Update active enemies
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const enemy = this.enemies[i];
      if (enemy.calmed) {
        this.enemies.splice(i, 1);
        continue;
      }
      const sp = enemy.sprite;
      if (!sp.active) {
        enemy.hpBarBg.destroy();
        enemy.hpBarFill.destroy();
        enemy.badgeText.destroy();
        enemy.freezeOverlay.destroy();
        this.enemies.splice(i, 1);
        continue;
      }

      const body = sp.body as Phaser.Physics.Arcade.Body;
      const dx = this.player.x - sp.x;
      const dy = this.player.y - sp.y;
      const dir = dx >= 0 ? 1 : -1;
      const isFrozen = time < enemy.frozenUntil;
      const isSlowed = time < enemy.slowedUntil;
      if (!isSlowed) enemy.slowFactor = 1;

      enemy.freezeOverlay.setVisible(isFrozen);
      enemy.freezeOverlay.setPosition(sp.x, sp.y);

      if (intermission) {
        // Hold persistent roaming beasts passive during celebration / countdown
        body.setVelocityX(body.velocity.x * 0.8);
        if (enemy.def.flying) {
          const hoverY = enemy.baseY + Math.sin(time * 0.0025 + enemy.phaseOffset) * 18;
          body.setVelocityY(Phaser.Math.Clamp((hoverY - sp.y) * 1.8, -90, 90));
        }
        sp.setFlipX(dir < 0);
        if (!isFrozen) sp.clearTint();
      } else if (isFrozen) {
        body.setVelocityX(body.velocity.x * 0.8);
        if (enemy.def.flying) body.setVelocityY(0);
        sp.setTint(0x67e8f9);
      } else {
        sp.clearTint();
        const speedMult = (isSlowed ? enemy.slowFactor : 1) * (enemy.isBeast ? 0.92 : 1);
        const targetSpeed = enemy.def.moveSpeed * speedMult;

        if (enemy.def.flying) {
          const waveY = Math.sin(time * 0.003 + enemy.phaseOffset) * 28;
          const maxFlyY = this.bgDef.mappedArt ? this.bgDef.worldHeight - 160 : 340;
          const desiredY =
            Math.abs(dx) < 420 && time > enemy.nextActionAt
              ? this.player.y - 8
              : Math.max(110, Math.min(maxFlyY, enemy.baseY + waveY));
          body.setVelocityX(dir * targetSpeed);
          body.setVelocityY(Phaser.Math.Clamp((desiredY - sp.y) * 2.2, -170, 170));
          if (Math.abs(dx) < 260 && Math.abs(dy) < 200 && time > enemy.nextActionAt) {
            enemy.nextActionAt = time + 2900;
          }
        } else {
          // Ground AI roles
          if (Math.abs(dx) > 36) {
            body.setVelocityX(dir * targetSpeed);
          }

          if ((enemy.def.role === 'leaper' || enemy.def.role === 'ambusher') && time >= enemy.nextActionAt && Math.abs(dx) < 360) {
            if (body.blocked.down || body.touching.down) {
              body.setVelocityY(-440);
              body.setVelocityX(dir * targetSpeed * 1.45);
              enemy.nextActionAt = time + 3200;
            }
          } else if ((enemy.def.role === 'dasher' || enemy.def.role === 'charger') && time >= enemy.nextActionAt && Math.abs(dx) < 340) {
            body.setVelocityX(dir * targetSpeed * 1.85);
            enemy.nextActionAt = time + 3100;
          } else if ((enemy.def.role === 'caster' || enemy.def.role === 'guardian') && time >= enemy.nextActionAt && Math.abs(dx) < 520) {
            const orb = this.physics.add.sprite(sp.x + dir * 24, sp.y - 8, 'srv-frost-orb');
            orb.setDepth(13);
            (orb.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
            const angle = Math.atan2(this.player.y - sp.y, this.player.x - sp.x);
            orb.setVelocity(Math.cos(angle) * 290, Math.sin(angle) * 290);
            this.enemyOrbs.push({
              sprite: orb,
              bornAt: time,
              damagePct: enemy.isTundraSpecial ? 10 : 7,
              slowPct: enemy.def.appliesSlowPct || 18,
            });
            enemy.nextActionAt = time + (enemy.isTundraSpecial ? 2800 : 3800);
          }
        }
        sp.setFlipX(dir < 0);
      }

      // World clamp
      sp.x = Phaser.Math.Clamp(sp.x, 36, this.bgDef.worldWidth - 36);
      if (sp.y > this.bgDef.worldHeight + 40) {
        // Safely return any pushed-off enemy or calm if knocked out of bounds
        this.calmEnemy(enemy);
        continue;
      }

      // Contact damage check (suppressed during intermission so enemies never attack Lofi)
      if (!intermission && !isFrozen) {
        const hitDist = (enemy.def.bodyWidth * sp.scale) / 2 + 18;
        if (Math.abs(sp.x - this.player.x) < hitDist && Math.abs(sp.y - (this.player.y + 6)) < 46) {
          this.applyDamagePct(
            getSurvivalEnemyDamagePct(enemy.def, enemy.isBeast),
            enemy.def.name,
            enemy.def.appliesSlowPct || 0,
            enemy.def.slowDurationMs || 0
          );
        }
      }

      // Update Calm progress bar above creature
      const barW = enemy.isBeast ? 64 : 44;
      const fillRatio = Phaser.Math.Clamp(enemy.calmMeter / Math.max(1, enemy.calmMax), 0, 1);
      enemy.hpBarBg.setPosition(sp.x, sp.y - 38 * sp.scale);
      enemy.hpBarFill.setPosition(sp.x - barW / 2, sp.y - 38 * sp.scale);
      enemy.hpBarFill.width = Math.max(0, barW * fillRatio);
      enemy.badgeText.setPosition(sp.x, sp.y - 50 * sp.scale);
    }

    if (time - this.lastHudPushAt > 140) {
      this.pushHud(false);
    }
  }

  private pushHud(force: boolean) {
    if (!force && this.time.now - this.lastHudPushAt < 120) return;
    this.lastHudPushAt = this.time.now;
    const now = this.time.now;
    const elapsedSec = Math.max(0, Math.floor((now - this.startTimeMs - this.pausedAccumMs) / 1000));
    const regularRemaining = this.regularSpawnQueue.length + this.getActiveRegularCount();
    const activeBeasts = this.getActiveBeastCount();

    this.launchData.callbacks.onHudUpdate({
      battlegroundId: this.bgDef.id,
      battlegroundName: this.bgDef.name,
      hearts: this.hearts,
      maxHearts: SURVIVAL_MAX_HEARTS,
      healthPct: Math.round(this.healthPct),
      wave: this.wave,
      maxWaves: SURVIVAL_MAX_WAVES,
      waveState: this.waveState,
      regularRemaining,
      activeBeasts,
      enemiesRemainingTotal: regularRemaining + activeBeasts + this.beastSpawnQueue.length,
      totalCalmed: this.totalCalmed,
      beastsCalmed: this.beastsCalmed,
      score: Math.round(this.score),
      coinsEarned: Math.round(this.coinsEarned),
      elapsedSec,
      paused: this.isPaused,
      hintText: this.activeHint,
      playerSlowed: now < this.playerSlowUntil,
      abilityCooldownsMs: {
        freeze: Math.max(0, Math.round(this.abilityReadyAt.freeze - now)),
        snow_ball: Math.max(0, Math.round(this.abilityReadyAt.snow_ball - now)),
        wind_blast: Math.max(0, Math.round(this.abilityReadyAt.wind_blast - now)),
      },
      abilityMaxCooldownsMs: {
        freeze: SURVIVAL_ABILITIES.freeze.cooldownMs,
        snow_ball: SURVIVAL_ABILITIES.snow_ball.cooldownMs,
        wind_blast: SURVIVAL_ABILITIES.wind_blast.cooldownMs,
      },
      specialBeastActive: this.enemies.some((e) => !e.calmed && e.isTundraSpecial),
      waveTransition: this.waveTransition.getSnapshot(),
      boss: this.frostmawController.getHudSnapshot(),
    });
  }
}
