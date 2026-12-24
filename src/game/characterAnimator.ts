import Phaser from 'phaser';
import {
  CHARACTER_ASSET_REGISTRY,
  CharacterAnimState,
  CharacterAssetId,
  CharacterFrameMeta,
  resolveCharacterFrame,
} from '../utils/characterAssets';

export function getCharacterAnimKey(id: CharacterAssetId, state: CharacterAnimState): string {
  return `${CHARACTER_ASSET_REGISTRY[id].atlasKey}:${state}`;
}

/**
 * Registers Phaser 4 texture-atlas animations for a character.
 * States with `frames` (> 1 frame) play as true looping multi-frame animations;
 * single-pose special states remain static keyframes.
 */
export function registerCharacterAnimations(
  scene: Phaser.Scene,
  id: CharacterAssetId
): void {
  const spec = CHARACTER_ASSET_REGISTRY[id];
  if (!scene.textures.exists(spec.atlasKey)) return;

  for (const [state, mapping] of Object.entries(spec.states)) {
    if (!mapping) continue;
    const animKey = getCharacterAnimKey(id, state as CharacterAnimState);
    if (scene.anims.exists(animKey)) continue;

    const frameList =
      mapping.frames && mapping.frames.length > 0 ? mapping.frames : [mapping.frame];
    const isMulti = frameList.length > 1;

    scene.anims.create({
      key: animKey,
      frames: frameList.map((frame) => ({ key: spec.atlasKey, frame })),
      frameRate: mapping.frameRate ?? (isMulti ? 7 : 1),
      repeat: mapping.repeat ?? (isMulti ? -1 : 0),
    });
  }
}

export interface CharacterControllerOptions {
  initialState?: CharacterAnimState;
  facingLeft?: boolean;
  scale?: number;
  syncPhysicsBody?: boolean;
  physicsBody?: { width: number; height: number };
}

/**
 * Reusable Phaser 4 pose & ground-anchor controller for atlas-backed NPCs, companions,
 * enemies, and bosses. Plays multi-frame loops cleanly and locks torso/feet anchors per
 * frame so pose changes never cause jitter. Keeps Lofi's dedicated animation system separate.
 */
export class CharacterAnimationController {
  public readonly characterId: CharacterAssetId;
  public readonly sprite: Phaser.GameObjects.Sprite;

  private readonly baseScale: number;
  private readonly syncPhysicsBody: boolean;
  private readonly physicsBodySize: { width: number; height: number };

  private currentState: CharacterAnimState = 'idle';
  private currentFrameMeta: CharacterFrameMeta | null = null;
  private facingLeft = false;
  private lockUntil = 0;

  constructor(
    sprite: Phaser.GameObjects.Sprite,
    characterId: CharacterAssetId,
    options?: CharacterControllerOptions
  ) {
    this.sprite = sprite;
    this.characterId = characterId;
    this.facingLeft = Boolean(options?.facingLeft);

    const spec = CHARACTER_ASSET_REGISTRY[characterId];
    this.baseScale = options?.scale ?? spec.recommendedDisplayScale;
    this.syncPhysicsBody = options?.syncPhysicsBody !== false;
    this.physicsBodySize = options?.physicsBody ?? spec.physicsBody;
    this.sprite.setScale(this.baseScale);

    // Keep anchor & hitbox locked as multi-frame loops advance frames
    this.sprite.on(Phaser.Animations.Events.ANIMATION_UPDATE, this.handleAnimFrameUpdate, this);
    this.sprite.once(Phaser.GameObjects.Events.DESTROY, () => {
      this.sprite.off(Phaser.Animations.Events.ANIMATION_UPDATE, this.handleAnimFrameUpdate, this);
    });

    const startState = options?.initialState ?? 'idle';
    this.setState(startState, { force: true });
  }

  private handleAnimFrameUpdate(
    _anim: Phaser.Animations.Animation,
    frame: Phaser.Animations.AnimationFrame
  ): void {
    const spec = CHARACTER_ASSET_REGISTRY[this.characterId];
    const meta = spec.poses[String(frame.textureFrame)];
    if (!meta) return;
    this.currentFrameMeta = meta;
    this.sprite.setOrigin(meta.anchorX, meta.anchorY);
    this.syncBodyBounds();
    this.applyFlipForCurrentPose();
  }

  public getBaseScale(): number {
    return this.baseScale;
  }

  public getState(): CharacterAnimState {
    return this.currentState;
  }

  public isLocked(nowMs: number): boolean {
    return nowMs < this.lockUntil;
  }

  public setFacingLeft(facingLeft: boolean): void {
    this.facingLeft = facingLeft;
    this.applyFlipForCurrentPose();
  }

  public setState(
    state: CharacterAnimState,
    options?: {
      force?: boolean;
      nowMs?: number;
      lockDurationMs?: number;
      revertToState?: CharacterAnimState;
      scene?: Phaser.Scene;
    }
  ): boolean {
    const now = options?.nowMs ?? 0;
    if (!options?.force && now < this.lockUntil && state !== 'defeat' && state !== 'hurt') {
      return false;
    }

    const spec = CHARACTER_ASSET_REGISTRY[this.characterId];
    const mapping = spec.states[state] ?? spec.states.idle;
    const frameMeta = resolveCharacterFrame(this.characterId, state);
    if (!mapping || !frameMeta) return false;

    const isMulti = Boolean(mapping.frames && mapping.frames.length > 1);
    const animKey = getCharacterAnimKey(this.characterId, state);
    const changed = this.currentState !== state || this.currentFrameMeta?.frame !== frameMeta.frame;
    this.currentState = state;

    if (this.sprite.scene.textures.exists(spec.atlasKey)) {
      if (isMulti && this.sprite.scene.anims.exists(animKey)) {
        if (this.sprite.anims.currentAnim?.key !== animKey || !this.sprite.anims.isPlaying) {
          this.currentFrameMeta = frameMeta;
          this.sprite.setOrigin(frameMeta.anchorX, frameMeta.anchorY);
          this.sprite.play(animKey, true);
          this.syncBodyBounds();
        }
      } else if (changed || this.sprite.anims.isPlaying) {
        this.sprite.anims.stop();
        this.currentFrameMeta = frameMeta;
        this.sprite.setTexture(spec.atlasKey, frameMeta.frame);
        this.sprite.setOrigin(frameMeta.anchorX, frameMeta.anchorY);
        this.syncBodyBounds();
      }
    }

    this.applyFlipForCurrentPose();

    if (options?.lockDurationMs && options.lockDurationMs > 0) {
      this.lockUntil = now + options.lockDurationMs;
      if (options.scene && options.revertToState) {
        const nextState = options.revertToState;
        options.scene.time.delayedCall(options.lockDurationMs, () => {
          if (this.sprite.active && this.currentState !== 'defeat') {
            this.setState(nextState, { force: true });
          }
        });
      }
    } else if (options?.force) {
      this.lockUntil = 0;
    }

    return true;
  }

  private syncBodyBounds(): void {
    if (!this.syncPhysicsBody) return;
    if (!(this.sprite.body instanceof Phaser.Physics.Arcade.Body)) return;

    const body = this.sprite.body;
    body.setSize(this.physicsBodySize.width, this.physicsBodySize.height, false);
    body.setOffset(
      this.sprite.displayOriginX - this.physicsBodySize.width / 2,
      this.sprite.displayOriginY - this.physicsBodySize.height
    );
    body.updateBounds();
    body.updateFromGameObject();
  }

  private applyFlipForCurrentPose(): void {
    const poseFacing = this.currentFrameMeta?.facing ?? 'right';
    if (poseFacing === 'front') {
      this.sprite.setFlipX(false);
    } else if (poseFacing === 'left') {
      // Sheet artwork natively faces left (e.g., The Guardian's energy-slash)
      this.sprite.setFlipX(!this.facingLeft);
    } else {
      this.sprite.setFlipX(this.facingLeft);
    }
  }
}
