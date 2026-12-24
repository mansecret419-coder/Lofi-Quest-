import Phaser from 'phaser';
import { COSMETIC_CATALOG } from '../data/cosmetics';
import { HudSnapshot, RunResult } from '../types/game';
import { soundFx } from '../utils/audio';
import { CharacterAssetId, getCharacterSpec } from '../utils/characterAssets';
import { LOFI_GAMEPLAY_FRAMES } from '../utils/lofiSprites';
import { CharacterAnimationController, registerCharacterAnimations } from './characterAnimator';
import { generateGameTextures } from './textures';
import { SceneLaunchData, TouchInputState } from './types';

export abstract class BasePlatformScene extends Phaser.Scene {
  protected launchData!: SceneLaunchData;
  protected player!: Phaser.Physics.Arcade.Sprite;
  protected groundGroup!: Phaser.Physics.Arcade.StaticGroup;
  protected oneWayPlatformsGroup!: Phaser.Physics.Arcade.StaticGroup;
  protected coinsGroup!: Phaser.Physics.Arcade.Group;
  protected shardsGroup!: Phaser.Physics.Arcade.Group;
  protected slimesGroup!: Phaser.Physics.Arcade.Group;
  protected spikesGroup!: Phaser.Physics.Arcade.StaticGroup;

  protected hearts = 3;
  protected readonly maxHearts = 3;
  protected coinsCollected = 0;
  protected shardsCollected = 0;
  protected objectiveCount = 0;
  protected objectiveTotal = 1;
  protected objectiveLabel = '';
  protected activeHint: string | null = null;
  protected speechBubble: { speaker: string; text: string } | null = null;
  protected bossHud: HudSnapshot['bossHud'] = null;
  private hintRemainingMs = 0;
  private hintDurationMs = 0;
  private hintSeq = 0;
  private speechRemainingMs = 0;
  private speechDurationMs = 0;
  private speechSeq = 0;
  private trackedSpeechKey: string | null = null;

  protected lastCheckpoint = { x: 110, y: 450 };
  protected invulnUntil = 0;
  protected isPaused = false;
  protected pendingPaused: boolean | null = null;
  protected worldReady = false;
  protected endingLocked = false;
  protected runEnded = false;
  protected startTimeMs = 0;
  protected pausedAccumMs = 0;
  protected pauseStartedMs = 0;

  private coyoteUntil = 0;
  private groundedGraceUntil = 0;
  private jumpBufferUntil = 0;
  private jumpStartedAt = 0;
  private landUntil = 0;
  private hurtAnimUntil = 0;
  private actionCelebrationUntil = 0;
  private wasGrounded = false;
  private prevVelocityY = 0;
  private currentHorizontalInputDir: -1 | 0 | 1 = 0;
  private animFrameTimer = 0;
  private animStep = 0;
  private idleFrameTimer = 0;
  private idleStep = 0;
  private fallFrameTimer = 0;
  private fallStep = 0;
  private lastTouchJump = false;
  private lastTouchInteract = false;

  protected cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  protected keyA!: Phaser.Input.Keyboard.Key;
  protected keyD!: Phaser.Input.Keyboard.Key;
  protected keyW!: Phaser.Input.Keyboard.Key;
  protected keyE!: Phaser.Input.Keyboard.Key;
  protected keyF!: Phaser.Input.Keyboard.Key;
  protected keySpace!: Phaser.Input.Keyboard.Key;
  protected keyP!: Phaser.Input.Keyboard.Key;
  protected keyEsc!: Phaser.Input.Keyboard.Key;

  protected worldWidth = 2800;
  protected worldHeight = 760;
  private lastHudPushAt = 0;
  private lastSafeCheckpointRecordAt = 0;

  public init(data?: Partial<SceneLaunchData>) {
    this.launchData = {
      levelId: data?.levelId || 'story-frost-peak',
      levelName: data?.levelName || 'Frost Peak Trail',
      mode: data?.mode || 'story',
      cosmetic: data?.cosmetic || COSMETIC_CATALOG[0],
      touchInput: data?.touchInput || { left: false, right: false, jump: false, interact: false },
      callbacks: data?.callbacks || {
        onHudUpdate: () => {},
        onRunComplete: () => {},
        onTogglePauseRequest: () => {},
      },
    };
    this.hearts = 3;
    this.coinsCollected = 0;
    this.shardsCollected = 0;
    this.objectiveCount = 0;
    this.isPaused = false;
    this.pendingPaused = null;
    this.worldReady = false;
    this.endingLocked = false;
    this.runEnded = false;
    this.invulnUntil = 0;
    this.startTimeMs = 0;
    this.pausedAccumMs = 0;
    this.jumpStartedAt = 0;
    this.landUntil = 0;
    this.hurtAnimUntil = 0;
    this.actionCelebrationUntil = 0;
    this.wasGrounded = false;
    this.prevVelocityY = 0;
    this.activeHint = null;
    this.speechBubble = null;
    this.bossHud = null;
    this.hintRemainingMs = 0;
    this.hintDurationMs = 0;
    this.hintSeq = 0;
    this.speechRemainingMs = 0;
    this.speechDurationMs = 0;
    this.speechSeq = 0;
    this.trackedSpeechKey = null;
  }

  protected preloadLofiAssets() {
    for (const frame of LOFI_GAMEPLAY_FRAMES) {
      if (!this.textures.exists(frame.rawKey)) {
        this.load.image(frame.rawKey, frame.url);
      }
    }
  }

  protected triggerActionCelebration(durationMs = 360) {
    this.actionCelebrationUntil = this.time.now + durationMs;
  }

  protected setupCommonWorld(backdropKey: string, tileKey: string) {
    generateGameTextures(this, this.launchData?.cosmetic || COSMETIC_CATALOG[0]);

    this.physics.world.setBounds(0, 0, this.worldWidth, this.worldHeight + 160);
    this.cameras.main.setBounds(0, 0, this.worldWidth, this.worldHeight);

    // Parallax scenic backdrop covering camera cleanly
    const bg = this.add.image(640, 360, backdropKey);
    bg.setScrollFactor(0.18, 0);
    bg.setDisplaySize(1440, 810);
    bg.setDepth(-10);

    // Gentle snow ambiance
    this.add.particles(0, 0, 'snowflake', {
      x: { min: 0, max: 1400 },
      y: -10,
      lifespan: 5500,
      speedY: { min: 45, max: 95 },
      speedX: { min: -20, max: 18 },
      scale: { start: 0.7, end: 0.35 },
      alpha: { start: 0.75, end: 0.1 },
      frequency: 110,
      blendMode: 'NORMAL',
    }).setScrollFactor(0).setDepth(5);

    this.groundGroup = this.physics.add.staticGroup();
    this.oneWayPlatformsGroup = this.physics.add.staticGroup();
    this.coinsGroup = this.physics.add.group({ allowGravity: false });
    this.shardsGroup = this.physics.add.group({ allowGravity: false });
    this.slimesGroup = this.physics.add.group();
    this.spikesGroup = this.physics.add.staticGroup();

    // Create Tall Lofi Player (200x200 frame, feet sole baseline at y=194 -> offset 66 + height 128)
    this.player = this.physics.add.sprite(this.lastCheckpoint.x, this.lastCheckpoint.y, 'lofi-idle-0');
    this.player.setDepth(10);
    this.player.setCollideWorldBounds(false);
    this.player.setMaxVelocity(320, 760);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(40, 128);
    body.setOffset(80, 66);

    // Build level layout
    this.buildLevel(tileKey);

    // Invisible horizontal world boundary walls (leaves bottom abyss pits open)
    const leftWall = this.add.rectangle(-16, this.worldHeight / 2, 32, this.worldHeight + 400, 0x000000, 0);
    const rightWall = this.add.rectangle(
      this.worldWidth + 16,
      this.worldHeight / 2,
      32,
      this.worldHeight + 400,
      0x000000,
      0
    );
    this.physics.add.existing(leftWall, true);
    this.physics.add.existing(rightWall, true);

    // Colliders & Overlaps
    this.physics.add.collider(this.player, this.groundGroup);
    this.physics.add.collider(this.player, this.oneWayPlatformsGroup);
    this.physics.add.collider(this.player, leftWall);
    this.physics.add.collider(this.player, rightWall);
    this.physics.add.collider(this.slimesGroup, this.groundGroup);
    this.physics.add.overlap(this.player, this.coinsGroup, (_p, coin) => {
      const c = coin as Phaser.Physics.Arcade.Sprite;
      c.destroy();
      this.coinsCollected += 15;
      soundFx.coin();
      this.pushHud(true);
    });
    this.physics.add.overlap(this.player, this.shardsGroup, (_p, shard) => {
      const s = shard as Phaser.Physics.Arcade.Sprite;
      s.destroy();
      this.shardsCollected += 1;
      this.coinsCollected += 25;
      soundFx.coin();
      this.flashHint('Collected a Sui Energy Shard! (+25 Coins)');
      this.pushHud(true);
    });
    this.physics.add.overlap(this.player, this.slimesGroup, (_p, enemy) => {
      this.handleSlimeCollision(enemy as Phaser.Physics.Arcade.Sprite);
    });
    this.physics.add.overlap(this.player, this.spikesGroup, () => {
      this.damagePlayer(1, 'Hit frost spikes!', true);
    });

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.setupKeyboard();
    this.startTimeMs = this.time.now;
    this.worldReady = true;

    if (this.pendingPaused !== null) {
      const applyPause = this.pendingPaused;
      this.pendingPaused = null;
      this.setPaused(applyPause);
    } else {
      this.pushHud(true);
    }
  }

  protected getHorizontalInputDir(): -1 | 0 | 1 {
    return this.currentHorizontalInputDir;
  }

  protected abstract buildLevel(tileKey: string): void;
  protected abstract onInteractPressed(time: number): void;
  protected abstract updateSceneSpecific(time: number, delta: number): void;

  protected addGroundRun(tileKey: string, startX: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const tile = this.groundGroup.create(startX + i * 64 + 32, y + 32, tileKey) as Phaser.Physics.Arcade.Sprite;
      tile.refreshBody();
    }
  }

  /**
   * Adds an elevated jump-through platform (one-way top collision only) so tall Lofi
   * can freely walk underneath and leap up from below without getting blocked or trapped.
   */
  protected addOneWayGroundRun(tileKey: string, startX: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      this.addOneWayPlatform(startX + i * 64 + 32, y + 32, tileKey);
    }
  }

  protected addOneWayPlatform(centerX: number, centerY: number, tileKey: string) {
    const tile = this.oneWayPlatformsGroup.create(centerX, centerY, tileKey) as Phaser.Physics.Arcade.Sprite;
    tile.setDepth(4);
    tile.refreshBody();
    const body = tile.body as Phaser.Physics.Arcade.StaticBody;
    body.checkCollision.down = false;
    body.checkCollision.left = false;
    body.checkCollision.right = false;
    body.checkCollision.up = true;
    return tile;
  }

  protected isSpotSafeForCheckpoint(_px: number, _footY: number): boolean {
    return true;
  }

  protected lockForEnding() {
    if (this.endingLocked || this.runEnded) return;
    this.endingLocked = true;
    this.invulnUntil = Number.POSITIVE_INFINITY;
    if (this.player) {
      this.player.setAlpha(1);
      this.player.setVelocity(0, 0);
      this.player.setTexture('lofi-celebrate');
    }
    this.physics?.world?.pause();
    this.pushHud(true);
  }

  protected spawnCoinArc(startX: number, y: number, count: number, spacing = 46) {
    for (let i = 0; i < count; i++) {
      const coin = this.coinsGroup.create(startX + i * spacing, y, 'coin') as Phaser.Physics.Arcade.Sprite;
      this.tweens.add({
        targets: coin,
        y: y - 7,
        duration: 750 + (i % 3) * 90,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
  }

  protected spawnSlime(x: number, y: number, minX: number, maxX: number, speed = 85) {
    const slime = this.slimesGroup.create(x, y, 'slime-0') as Phaser.Physics.Arcade.Sprite;
    slime.setData('minX', minX);
    slime.setData('maxX', maxX);
    slime.setData('speed', speed);
    slime.setVelocityX(speed);
    const body = slime.body as Phaser.Physics.Arcade.Body;
    body.setSize(34, 24);
    body.setOffset(5, 11);
    slime.setDepth(8);
  }

  protected spawnCharacterEnemy(
    characterId: CharacterAssetId,
    enemyLabel: string,
    x: number,
    floorY: number,
    minX: number,
    maxX: number,
    speed = 96
  ) {
    const spec = getCharacterSpec(characterId);
    if (!spec.placementApproved || !this.textures.exists(spec.atlasKey)) {
      this.spawnSlime(x, floorY - 40, minX, maxX, speed);
      return;
    }

    registerCharacterAnimations(this, characterId);
    const enemy = this.slimesGroup.create(x, floorY - 2, spec.atlasKey, 'walk') as Phaser.Physics.Arcade.Sprite;
    const ctrl = new CharacterAnimationController(enemy, characterId, {
      initialState: 'walk',
      facingLeft: speed < 0,
    });
    enemy.setData('charController', ctrl);
    enemy.setData('enemyLabel', enemyLabel);
    enemy.setData('minX', minX);
    enemy.setData('maxX', maxX);
    enemy.setData('speed', speed);
    enemy.setData('defeated', false);
    enemy.setVelocityX(speed);
    enemy.setDepth(8);
  }

  protected spawnSpikes(x: number, y: number, count = 1) {
    for (let i = 0; i < count; i++) {
      const sp = this.spikesGroup.create(x + i * 48 + 24, y - 10, 'ice-spikes') as Phaser.Physics.Arcade.Sprite;
      sp.refreshBody();
      const body = sp.body as Phaser.Physics.Arcade.StaticBody;
      body.setSize(40, 14);
      body.setOffset(4, 10);
    }
  }

  private setupKeyboard() {
    if (!this.input.keyboard) return;
    this.cursors = this.input.keyboard.createCursorKeys();
    this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A);
    this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D);
    this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W);
    this.keyE = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E);
    this.keyF = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F);
    this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE);
    this.keyP = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P);
    this.keyEsc = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC);
  }

  public setPaused(paused: boolean) {
    if (this.runEnded || this.endingLocked) return;
    if (!this.worldReady || !this.physics?.world || !this.time) {
      this.pendingPaused = paused;
      this.isPaused = paused;
      return;
    }
    if (this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      this.pauseStartedMs = this.time.now;
      this.physics.world.pause();
    } else {
      this.pausedAccumMs += Math.max(0, this.time.now - this.pauseStartedMs);
      this.physics.world.resume();
    }
    this.pushHud(true);
  }

  protected flashHint(msg: string, durationMs = 2800) {
    this.activeHint = msg;
    this.hintDurationMs = durationMs;
    this.hintRemainingMs = durationMs;
    this.hintSeq += 1;
    this.pushHud(true);
  }

  protected showSpeechBubble(speaker: string, text: string, durationMs = 3000) {
    this.speechBubble = { speaker, text };
    this.trackedSpeechKey = `${speaker}::${text}`;
    this.speechDurationMs = durationMs;
    this.speechRemainingMs = durationMs;
    this.speechSeq += 1;
    this.pushHud(true);
  }

  private syncSpeechTimer(deltaMs: number): boolean {
    let changed = false;
    if (this.speechBubble) {
      const key = `${this.speechBubble.speaker}::${this.speechBubble.text}`;
      if (this.trackedSpeechKey !== key) {
        // Subclass assigned this.speechBubble directly — start a short auto-dismiss timer
        this.trackedSpeechKey = key;
        this.speechDurationMs = 3000;
        this.speechRemainingMs = 3000;
        this.speechSeq += 1;
        changed = true;
      } else if (deltaMs > 0) {
        this.speechRemainingMs -= deltaMs;
        if (this.speechRemainingMs <= 0) {
          this.speechBubble = null;
          this.trackedSpeechKey = null;
          this.speechRemainingMs = 0;
          this.speechDurationMs = 0;
          changed = true;
        }
      }
    } else if (this.trackedSpeechKey !== null) {
      this.trackedSpeechKey = null;
      this.speechRemainingMs = 0;
      this.speechDurationMs = 0;
      changed = true;
    }
    return changed;
  }

  private tickBoardTimers(delta: number): boolean {
    const dt = Math.min(Math.max(delta, 0), 100);
    let changed = false;
    if (this.activeHint) {
      this.hintRemainingMs -= dt;
      if (this.hintRemainingMs <= 0) {
        this.activeHint = null;
        this.hintRemainingMs = 0;
        this.hintDurationMs = 0;
        changed = true;
      }
    }
    if (this.syncSpeechTimer(dt)) {
      changed = true;
    }
    return changed;
  }

  private handleSlimeCollision(slime: Phaser.Physics.Arcade.Sprite) {
    if (!slime.active || slime.getData('defeated') || this.runEnded || this.endingLocked) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const slimeBody = slime.body as Phaser.Physics.Arcade.Body;
    const ctrl = slime.getData('charController') as CharacterAnimationController | undefined;

    // Stomp from above defeats enemy cleanly based on Lofi's feet vs enemy top
    if (pBody.velocity.y > 60 && pBody.bottom <= slimeBody.top + 24) {
      pBody.setVelocityY(-410);
      this.jumpStartedAt = this.time.now;
      this.coinsCollected += 20;
      soundFx.interact();
      if (ctrl) {
        slime.setData('defeated', true);
        slime.setVelocity(0, 0);
        if (slime.body) (slime.body as Phaser.Physics.Arcade.Body).enable = false;
        ctrl.setState('hurt', { force: true, nowMs: this.time.now });
        this.time.delayedCall(120, () => {
          if (!slime.active) return;
          ctrl.setState('defeat', { force: true, nowMs: this.time.now });
          slime.setScale(ctrl.getBaseScale());
          this.tweens.add({
            targets: slime,
            alpha: 0,
            delay: 260,
            duration: 280,
            onComplete: () => {
              if (slime.active) slime.destroy();
            },
          });
        });
      } else {
        slime.destroy();
      }
      this.pushHud(true);
      return;
    }

    const label = (slime.getData('enemyLabel') as string | undefined) || 'Frost Slime';
    if (ctrl) {
      ctrl.setFacingLeft(this.player.x < slime.x);
      ctrl.setState('attack', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 360,
        revertToState: 'walk',
        scene: this,
      });
    }
    this.damagePlayer(1, `Struck by a ${label}!`);
  }

  protected damagePlayer(amount: number, reason: string, respawnAtCheckpoint = false) {
    if (this.runEnded || this.endingLocked || this.time.now < this.invulnUntil) return;
    this.hearts = Math.max(0, this.hearts - amount);
    this.invulnUntil = this.time.now + (respawnAtCheckpoint ? 1600 : 1250);
    this.hurtAnimUntil = this.time.now + 460;
    soundFx.hurt();

    if (this.hearts <= 0) {
      this.player.setTexture('lofi-hurt');
      this.finishRun(false, reason);
      return;
    }

    if (respawnAtCheckpoint) {
      const safe = this.lastCheckpoint;
      this.player.setPosition(safe.x, safe.y);
      this.player.setVelocity(0, 0);
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      pBody.reset(safe.x, safe.y);
      this.landUntil = 0;
      this.jumpBufferUntil = 0;
      this.coyoteUntil = 0;
      this.wasGrounded = false;
      this.prevVelocityY = 0;
    } else {
      const knockDir = this.player.flipX ? 1 : -1;
      this.player.setVelocity(knockDir * 210, -290);
    }

    this.flashHint(`${reason} (${this.hearts}/${this.maxHearts} hearts left)`);
    this.pushHud(true);
  }

  private maybeRecordSafeCheckpoint(time: number, onGround: boolean, pBody: Phaser.Physics.Arcade.Body) {
    if (!onGround || time < this.invulnUntil || this.runEnded) return;
    if (time - this.lastSafeCheckpointRecordAt < 120) return;
    this.lastSafeCheckpointRecordAt = time;

    const px = this.player.x;
    const footY = pBody.bottom;

    // Must be standing solidly on static ground tiles with at least 32px ledge clearance on both sides
    let hasLeft = false;
    let hasCenter = false;
    let hasRight = false;
    for (const child of this.groundGroup.getChildren()) {
      const tile = child as Phaser.Physics.Arcade.Sprite;
      if (!tile.active || !tile.body) continue;
      const tb = tile.body as Phaser.Physics.Arcade.StaticBody;
      if (Math.abs(tb.top - footY) > 10) continue;
      if (px >= tb.left && px <= tb.right) hasCenter = true;
      if (px - 32 >= tb.left && px - 32 <= tb.right) hasLeft = true;
      if (px + 32 >= tb.left && px + 32 <= tb.right) hasRight = true;
    }
    if (!hasCenter || !hasLeft || !hasRight) return;

    // Must be far from every spike
    for (const child of this.spikesGroup.getChildren()) {
      const sp = child as Phaser.Physics.Arcade.Sprite;
      if (!sp.active) continue;
      if (Math.abs(sp.x - px) < 115 && Math.abs(sp.y - footY) < 70) return;
    }

    // Must be far from every active enemy
    for (const child of this.slimesGroup.getChildren()) {
      const en = child as Phaser.Physics.Arcade.Sprite;
      if (!en.active || en.getData('defeated')) continue;
      if (Math.abs(en.x - px) < 95 && Math.abs(en.y - footY) < 85) return;
    }

    if (!this.isSpotSafeForCheckpoint(px, footY)) return;

    this.lastCheckpoint = { x: px, y: Math.max(80, footY - 110) };
  }

  protected finishRun(won: boolean, reason?: string) {
    if (this.runEnded) return;
    this.runEnded = true;
    this.player.setAlpha(1);
    this.player.setTexture(won ? 'lofi-celebrate' : 'lofi-hurt');
    this.physics.world.pause();

    if (won) {
      soundFx.victory();
    } else {
      soundFx.gameOver();
    }

    const durationSec = Math.max(
      1,
      Math.round((this.time.now - this.startTimeMs - this.pausedAccumMs) / 1000)
    );
    const bonusCoins = won ? (this.launchData.mode === 'story' ? 80 : 100) : 0;
    const xpEarned = won
      ? (this.launchData.mode === 'story' ? 85 : 105) + this.coinsCollected * 0.2
      : Math.max(15, Math.round(this.coinsCollected * 0.15));

    const result: RunResult = {
      levelId: this.launchData.levelId,
      mode: this.launchData.mode,
      levelName: this.launchData.levelName,
      won,
      reason,
      coinsEarned: this.coinsCollected + bonusCoins,
      suiShardsEarned: this.shardsCollected,
      xpEarned: Math.round(xpEarned),
      objectiveCount: this.objectiveCount,
      objectiveTotal: this.objectiveTotal,
      durationSec,
      heartsRemaining: this.hearts,
    };

    this.pushHud(true);
    this.launchData.callbacks.onRunComplete(result);
  }

  public update(time: number, delta: number) {
    if (this.input.keyboard && !this.runEnded && !this.endingLocked) {
      if (Phaser.Input.Keyboard.JustDown(this.keyP) || Phaser.Input.Keyboard.JustDown(this.keyEsc)) {
        this.launchData.callbacks.onTogglePauseRequest();
        return;
      }
    }

    if (this.isPaused || this.runEnded || this.endingLocked) return;

    const touch: TouchInputState = this.launchData.touchInput;
    const leftDown = Boolean(this.cursors?.left?.isDown || this.keyA?.isDown || touch.left);
    const rightDown = Boolean(this.cursors?.right?.isDown || this.keyD?.isDown || touch.right);
    const jumpPressed =
      Boolean(
        (this.cursors && Phaser.Input.Keyboard.JustDown(this.cursors.up)) ||
          (this.keyW && Phaser.Input.Keyboard.JustDown(this.keyW)) ||
          (this.keySpace && Phaser.Input.Keyboard.JustDown(this.keySpace))
      ) ||
      (touch.jump && !this.lastTouchJump);
    this.lastTouchJump = touch.jump;

    const interactPressed =
      Boolean(
        (this.keyE && Phaser.Input.Keyboard.JustDown(this.keyE)) ||
          (this.keyF && Phaser.Input.Keyboard.JustDown(this.keyF))
      ) ||
      (touch.interact && !this.lastTouchInteract);
    this.lastTouchInteract = touch.interact;

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const onGround = pBody.blocked.down || pBody.touching.down;

    if (!this.wasGrounded && onGround && this.prevVelocityY > 180) {
      this.landUntil = time + 145;
      if (this.prevVelocityY > 240) {
        soundFx.land();
      }
    }
    if (onGround) {
      this.coyoteUntil = time + 115;
      this.groundedGraceUntil = time + 110;
    }
    if (jumpPressed) {
      this.jumpBufferUntil = time + 130;
    }

    // Horizontal movement
    if (leftDown && !rightDown) {
      this.currentHorizontalInputDir = -1;
      this.player.setVelocityX(-265);
      this.player.setFlipX(true);
    } else if (rightDown && !leftDown) {
      this.currentHorizontalInputDir = 1;
      this.player.setVelocityX(265);
      this.player.setFlipX(false);
    } else {
      this.currentHorizontalInputDir = 0;
      this.player.setVelocityX(pBody.velocity.x * 0.72);
      if (Math.abs(pBody.velocity.x) < 12) this.player.setVelocityX(0);
    }

    // Responsive jump with coyote time + input buffer (~154px max jump height at 1150 gravity)
    if (time <= this.jumpBufferUntil && time <= this.coyoteUntil) {
      this.player.setVelocityY(-595);
      this.jumpBufferUntil = 0;
      this.coyoteUntil = 0;
      this.groundedGraceUntil = 0;
      this.jumpStartedAt = time;
      this.landUntil = 0;
      soundFx.jump();
    }

    // Clamp player horizontally inside [20, worldWidth - 20]
    if (this.player.x < 20) {
      this.player.x = 20;
      if (pBody.velocity.x < 0) this.player.setVelocityX(0);
    } else if (this.player.x > this.worldWidth - 20) {
      this.player.x = this.worldWidth - 20;
      if (pBody.velocity.x > 0) this.player.setVelocityX(0);
    }

    // Action / Interact key
    if (interactPressed) {
      this.onInteractPressed(time);
    }

    // Visual animation state machine (using 16 official Lofi frames)
    if (time < this.invulnUntil) {
      this.player.setAlpha(Math.floor(time / 90) % 2 === 0 ? 0.55 : 1);
    } else {
      this.player.setAlpha(1);
    }

    const groundedVisual = onGround || (time <= this.groundedGraceUntil && pBody.velocity.y >= -20);

    if (time < this.hurtAnimUntil) {
      this.player.setTexture('lofi-hurt');
    } else if (time < this.actionCelebrationUntil) {
      this.player.setTexture('lofi-celebrate');
    } else if (!groundedVisual) {
      if (pBody.velocity.y < -40) {
        if (time - this.jumpStartedAt < 75) {
          this.player.setTexture('lofi-jump-0');
        } else if (pBody.velocity.y < -150) {
          this.player.setTexture('lofi-jump-1');
        } else {
          this.player.setTexture('lofi-jump-2');
        }
      } else {
        this.fallFrameTimer += delta;
        if (this.fallFrameTimer > 130) {
          this.fallFrameTimer = 0;
          this.fallStep = (this.fallStep + 1) % 2;
        }
        this.player.setTexture(this.fallStep === 0 ? 'lofi-fall-0' : 'lofi-fall-1');
      }
    } else if (time < this.landUntil && Math.abs(pBody.velocity.x) <= 95) {
      this.player.setTexture('lofi-land');
    } else if (Math.abs(pBody.velocity.x) > 30) {
      this.animFrameTimer += delta;
      if (this.animFrameTimer > 95) {
        this.animFrameTimer = 0;
        this.animStep = (this.animStep + 1) % 4;
      }
      this.player.setTexture(`lofi-run-${this.animStep}`);
    } else {
      this.idleFrameTimer += delta;
      if (this.idleFrameTimer > 195) {
        this.idleFrameTimer = 0;
        this.idleStep = (this.idleStep + 1) % 4;
      }
      this.player.setTexture(`lofi-idle-${this.idleStep}`);
    }

    this.wasGrounded = onGround;
    this.prevVelocityY = pBody.velocity.y;

    // Update patrolling slimes & atlas-backed enemies
    for (const child of this.slimesGroup.getChildren()) {
      const slime = child as Phaser.Physics.Arcade.Sprite;
      if (!slime.active || slime.getData('defeated')) continue;
      const minX = slime.getData('minX') as number;
      const maxX = slime.getData('maxX') as number;
      const speed = slime.getData('speed') as number;
      const ctrl = slime.getData('charController') as CharacterAnimationController | undefined;
      if (slime.x <= minX) {
        slime.setVelocityX(Math.abs(speed));
        if (ctrl) ctrl.setFacingLeft(false);
        else slime.setFlipX(false);
      } else if (slime.x >= maxX) {
        slime.setVelocityX(-Math.abs(speed));
        if (ctrl) ctrl.setFacingLeft(true);
        else slime.setFlipX(true);
      }
      if (ctrl) {
        if (!ctrl.isLocked(time)) {
          const nearPlayer =
            Math.abs(this.player.x - slime.x) < 230 && Math.abs(this.player.y - slime.y) < 120;
          ctrl.setState(nearPlayer ? 'run' : 'walk', { nowMs: time });
        }
        const baseScale = ctrl.getBaseScale();
        const pulse = 1 + Math.sin(time * 0.012 + slime.x * 0.02) * 0.02;
        slime.setScale(baseScale * pulse, baseScale);
      } else {
        slime.setTexture(Math.floor(time / 240) % 2 === 0 ? 'slime-0' : 'slime-1');
      }
    }

    // Track verified safe static ground checkpoint well clear of spikes, enemies, and edges
    this.maybeRecordSafeCheckpoint(time, onGround, pBody);

    // Fall into abyss check
    if (this.player.y > this.worldHeight + 60) {
      this.damagePlayer(1, 'Fell into the icy abyss!', true);
    }

    this.updateSceneSpecific(time, delta);

    const boardsChanged = this.tickBoardTimers(delta);
    if (boardsChanged) {
      this.pushHud(true);
    } else if (time - this.lastHudPushAt > 250) {
      this.pushHud(false);
    }
  }

  protected pushHud(force: boolean) {
    if (!force && this.time.now - this.lastHudPushAt < 200) return;
    // Ensure any direct speechBubble assignment right before pushHud(true) starts its timer immediately
    this.syncSpeechTimer(0);
    this.lastHudPushAt = this.time.now;
    const elapsedSec = Math.max(
      0,
      Math.floor((this.time.now - this.startTimeMs - this.pausedAccumMs) / 1000)
    );
    this.launchData.callbacks.onHudUpdate({
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      coins: this.coinsCollected,
      suiShards: this.shardsCollected,
      objectiveCount: this.objectiveCount,
      objectiveTotal: this.objectiveTotal,
      objectiveLabel: this.objectiveLabel,
      hintText: this.activeHint,
      hintDurationMs: this.hintDurationMs,
      hintSeq: this.hintSeq,
      speechBubble: this.speechBubble,
      speechDurationMs: this.speechDurationMs,
      speechSeq: this.speechSeq,
      bossHud: this.bossHud,
      elapsedSec,
      paused: this.isPaused,
      runEnded: this.runEnded,
    });
  }
}
