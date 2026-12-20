import Phaser from 'phaser';
import { COSMETIC_CATALOG } from '../data/cosmetics';
import { getLevelById } from '../data/levels';
import { HudSnapshot, RunResult } from '../types/game';
import { soundFx } from '../utils/audio';
import {
  LOFI_ANIMATIONS,
  LOFI_GAMEPLAY_FRAMES,
  LOFI_SPRITESHEET_KEY,
  LofiAnimationKey,
} from '../utils/lofiSprites';
import { generateGameTextures } from './textures';
import { SceneLaunchData, TouchInputState } from './types';

export abstract class BasePlatformScene extends Phaser.Scene {
  protected launchData!: SceneLaunchData;
  protected player!: Phaser.Physics.Arcade.Sprite;
  protected groundGroup!: Phaser.Physics.Arcade.StaticGroup;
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

  protected lastCheckpoint = { x: 110, y: 450 };
  protected invulnUntil = 0;
  protected isPaused = false;
  protected runEnded = false;
  protected startTimeMs = 0;
  protected pausedAccumMs = 0;
  protected pauseStartedMs = 0;

  private coyoteUntil = 0;
  private groundedGraceUntil = 0;
  private jumpBufferUntil = 0;
  private landUntil = 0;
  private hurtAnimUntil = 0;
  private actionCelebrationUntil = 0;
  private wasGrounded = false;
  private prevVelocityY = 0;
  private currentHorizontalInputDir: -1 | 0 | 1 = 0;
  private currentAnimKey: LofiAnimationKey | null = null;
  private lastTouchJump = false;
  private lastTouchInteract = false;
  private pendingTouchInteract = false;

  private domInput = {
    left: false,
    right: false,
  };
  private domJustPressed = {
    jump: false,
    interact: false,
    pause: false,
  };
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private keyupHandler: ((e: KeyboardEvent) => void) | null = null;
  private blurHandler: (() => void) | null = null;

  protected cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  protected keyA!: Phaser.Input.Keyboard.Key;
  protected keyD!: Phaser.Input.Keyboard.Key;
  protected keyW!: Phaser.Input.Keyboard.Key;
  protected keyS!: Phaser.Input.Keyboard.Key;
  protected keyE!: Phaser.Input.Keyboard.Key;
  protected keyF!: Phaser.Input.Keyboard.Key;
  protected keySpace!: Phaser.Input.Keyboard.Key;
  protected keyP!: Phaser.Input.Keyboard.Key;
  protected keyEsc!: Phaser.Input.Keyboard.Key;

  protected worldWidth = 2800;
  protected worldHeight = 760;
  private lastHudPushAt = 0;
  private lastFootstepAt = 0;
  private lastEnemySfxAt = 0;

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
    this.runEnded = false;
    this.invulnUntil = 0;
    this.startTimeMs = 0;
    this.pausedAccumMs = 0;
    this.pauseStartedMs = 0;
    this.coyoteUntil = 0;
    this.groundedGraceUntil = 0;
    this.jumpBufferUntil = 0;
    this.landUntil = 0;
    this.hurtAnimUntil = 0;
    this.actionCelebrationUntil = 0;
    this.wasGrounded = false;
    this.prevVelocityY = 0;
    this.currentHorizontalInputDir = 0;
    this.currentAnimKey = null;
    this.lastTouchJump = false;
    this.lastTouchInteract = false;
    this.pendingTouchInteract = false;
    this.lastHudPushAt = 0;
    this.lastFootstepAt = 0;
    this.lastEnemySfxAt = 0;
    this.domInput = { left: false, right: false };
    this.domJustPressed = { jump: false, interact: false, pause: false };
    this.activeHint = null;
    this.speechBubble = null;
  }

  protected preloadLofiAssets() {
    for (const frame of LOFI_GAMEPLAY_FRAMES) {
      if (!this.textures.exists(frame.rawKey)) {
        this.load.image(frame.rawKey, frame.url);
      }
    }
  }

  private registerLofiAnimations(forceRebuild = false) {
    if (!this.textures.exists(LOFI_SPRITESHEET_KEY)) return;
    for (const spec of LOFI_ANIMATIONS) {
      if (this.anims.exists(spec.key)) {
        if (!forceRebuild) continue;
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

  protected playPlayerAnim(key: LofiAnimationKey, forceRestart = false) {
    if (!this.player || !this.player.active) return;
    if (!forceRestart && this.currentAnimKey === key) return;
    this.currentAnimKey = key;
    if (this.anims.exists(key)) {
      this.player.play(key, !forceRestart);
    }
  }

  public setTouchInput(key: keyof TouchInputState, active: boolean) {
    if (!this.launchData?.touchInput) return;
    const wasActive = this.launchData.touchInput[key];
    this.launchData.touchInput[key] = active;
    if (key === 'interact' && active && !wasActive && !this.isPaused && !this.runEnded) {
      this.pendingTouchInteract = true;
    }
  }

  public triggerInteract() {
    if (this.isPaused || this.runEnded) return;
    this.pendingTouchInteract = true;
  }

  public resetInputs() {
    if (this.launchData?.touchInput) {
      this.launchData.touchInput.left = false;
      this.launchData.touchInput.right = false;
      this.launchData.touchInput.jump = false;
      this.launchData.touchInput.interact = false;
    }
    this.lastTouchJump = false;
    this.lastTouchInteract = false;
    this.pendingTouchInteract = false;
    this.domInput.left = false;
    this.domInput.right = false;
    this.domJustPressed.jump = false;
    this.domJustPressed.interact = false;
    this.domJustPressed.pause = false;
    this.input.keyboard?.resetKeys();
  }

  protected triggerActionCelebration(durationMs = 360) {
    this.actionCelebrationUntil = this.time.now + durationMs;
  }

  protected setupCommonWorld(backdropKey: string, tileKey: string) {
    this.anims.resumeAll();
    const sheetChanged = generateGameTextures(this, this.launchData?.cosmetic || COSMETIC_CATALOG[0]);
    this.registerLofiAnimations(sheetChanged);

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
    this.coinsGroup = this.physics.add.group({ allowGravity: false });
    this.shardsGroup = this.physics.add.group({ allowGravity: false });
    this.slimesGroup = this.physics.add.group();
    this.spikesGroup = this.physics.add.staticGroup();

    // Create Tall Lofi Player (200x200 frame, feet sole baseline at y=194 -> offset 52 + height 142 = 194)
    this.player = this.physics.add.sprite(
      this.lastCheckpoint.x,
      this.lastCheckpoint.y,
      LOFI_SPRITESHEET_KEY,
      0
    );
    this.player.setDepth(10);
    this.player.setCollideWorldBounds(false);
    this.player.setMaxVelocity(320, 760);
    const body = this.player.body as Phaser.Physics.Arcade.Body;
    body.setSize(52, 142, false);
    body.setOffset(74, 52);
    this.playPlayerAnim('lofi-idle', true);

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
    this.physics.add.collider(this.player, leftWall);
    this.physics.add.collider(this.player, rightWall);
    this.physics.add.collider(this.slimesGroup, this.groundGroup);
    this.physics.add.overlap(this.player, this.coinsGroup, (_p, coin) => {
      const c = coin as Phaser.Physics.Arcade.Sprite;
      this.onCoinCollected(c);
      c.destroy();
      this.coinsCollected += 15;
      soundFx.coin();
      this.pushHud(true);
    });
    this.physics.add.overlap(this.player, this.shardsGroup, (_p, shard) => {
      const s = shard as Phaser.Physics.Arcade.Sprite;
      this.onShardCollected(s);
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
      this.damagePlayer(1, 'Hit frost spikes!');
    });

    this.cameras.main.startFollow(this.player, true, 0.12, 0.12);
    this.setupKeyboard();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.cleanupInputListeners, this);
    this.events.once(Phaser.Scenes.Events.DESTROY, this.cleanupInputListeners, this);
    this.startTimeMs = this.time.now;
    this.pushHud(true);
  }

  protected getHorizontalInputDir(): -1 | 0 | 1 {
    return this.currentHorizontalInputDir;
  }

  protected onCoinCollected(_coin: Phaser.Physics.Arcade.Sprite): void {}
  protected onShardCollected(_shard: Phaser.Physics.Arcade.Sprite): void {}

  protected abstract buildLevel(tileKey: string): void;
  protected abstract onInteractPressed(time: number): void;
  protected abstract updateSceneSpecific(time: number, delta: number): void;

  protected addGroundRun(tileKey: string, startX: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const tile = this.groundGroup.create(startX + i * 64 + 32, y + 32, tileKey) as Phaser.Physics.Arcade.Sprite;
      tile.refreshBody();
    }
  }

  protected spawnCoinArc(
    startX: number,
    y: number,
    count: number,
    spacing = 46
  ): Phaser.Physics.Arcade.Sprite[] {
    const coins: Phaser.Physics.Arcade.Sprite[] = [];
    for (let i = 0; i < count; i++) {
      const coin = this.coinsGroup.create(startX + i * spacing, y, 'coin') as Phaser.Physics.Arcade.Sprite;
      coins.push(coin);
      this.tweens.add({
        targets: coin,
        y: y - 7,
        duration: 750 + (i % 3) * 90,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
    }
    return coins;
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
    this.cleanupInputListeners();

    if (this.input.keyboard) {
      this.cursors = this.input.keyboard.createCursorKeys();
      this.keyA = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.A, true);
      this.keyD = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.D, true);
      this.keyW = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.W, true);
      this.keyS = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.S, true);
      this.keyE = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E, true);
      this.keyF = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.F, true);
      this.keySpace = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.SPACE, true);
      this.keyP = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.P, true);
      this.keyEsc = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.ESC, true);
    }

    const isEditableTarget = (target: EventTarget | null): boolean => {
      if (!(target instanceof HTMLElement)) return false;
      const tag = target.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || target.isContentEditable;
    };

    // Passive DOM fallback ensures keyboard input works reliably even if focus/Phaser queue drops an event
    this.keydownHandler = (e: KeyboardEvent) => {
      if (isEditableTarget(e.target)) return;
      const code = e.code;
      const key = e.key.toLowerCase();

      if (code === 'ArrowLeft' || code === 'KeyA' || key === 'a') {
        this.domInput.left = true;
      } else if (code === 'ArrowRight' || code === 'KeyD' || key === 'd') {
        this.domInput.right = true;
      } else if (
        !e.repeat &&
        (code === 'Space' || code === 'ArrowUp' || code === 'KeyW' || key === 'w')
      ) {
        this.domJustPressed.jump = true;
      } else if (!e.repeat && (code === 'KeyE' || code === 'KeyF' || key === 'e' || key === 'f')) {
        this.domJustPressed.interact = true;
      } else if (!e.repeat && (code === 'KeyP' || code === 'Escape' || key === 'p')) {
        this.domJustPressed.pause = true;
      }
    };

    this.keyupHandler = (e: KeyboardEvent) => {
      const code = e.code;
      const key = e.key.toLowerCase();
      if (code === 'ArrowLeft' || code === 'KeyA' || key === 'a') {
        this.domInput.left = false;
      } else if (code === 'ArrowRight' || code === 'KeyD' || key === 'd') {
        this.domInput.right = false;
      }
    };

    this.blurHandler = () => {
      this.resetInputs();
    };

    window.addEventListener('keydown', this.keydownHandler);
    window.addEventListener('keyup', this.keyupHandler);
    window.addEventListener('blur', this.blurHandler);
  }

  private cleanupInputListeners() {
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

  public setPaused(paused: boolean) {
    if (this.runEnded || this.isPaused === paused) return;
    this.isPaused = paused;
    if (paused) {
      this.pauseStartedMs = this.time.now;
      this.physics.world.pause();
      this.anims.pauseAll();
      this.resetInputs();
    } else {
      this.pausedAccumMs += Math.max(0, this.time.now - this.pauseStartedMs);
      this.physics.world.resume();
      this.anims.resumeAll();
    }
    this.pushHud(true);
  }

  protected flashHint(msg: string) {
    this.activeHint = msg;
    this.pushHud(true);
    this.time.delayedCall(2600, () => {
      if (this.activeHint === msg) {
        this.activeHint = null;
        this.pushHud(true);
      }
    });
  }

  private handleSlimeCollision(slime: Phaser.Physics.Arcade.Sprite) {
    if (!slime.active || this.runEnded) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const slimeBody = slime.body as Phaser.Physics.Arcade.Body;
    // Stomp from above defeats slime cleanly based on Lofi's feet vs slime top
    if (pBody.velocity.y > 60 && pBody.bottom <= slimeBody.top + 24) {
      pBody.setVelocityY(-410);
      this.playPlayerAnim('lofi-jump', true);
      this.coinsCollected += 20;
      soundFx.combat();
      slime.destroy();
      this.pushHud(true);
      return;
    }
    this.damagePlayer(1, 'Struck by a Frost Slime!');
  }

  protected damagePlayer(amount: number, reason: string, respawnAtCheckpoint = false) {
    if (this.runEnded || this.time.now < this.invulnUntil) return;
    this.hearts = Math.max(0, this.hearts - amount);
    this.invulnUntil = this.time.now + 1150;
    this.hurtAnimUntil = this.time.now + 460;
    soundFx.hurt();

    if (this.hearts <= 0) {
      this.playPlayerAnim('lofi-hurt', true);
      this.finishRun(false, reason);
      return;
    }

    if (respawnAtCheckpoint) {
      this.player.setPosition(this.lastCheckpoint.x, this.lastCheckpoint.y);
      this.player.setVelocity(0, 0);
    } else {
      const knockDir = this.player.flipX ? 1 : -1;
      this.player.setVelocity(knockDir * 210, -290);
    }

    this.playPlayerAnim('lofi-hurt', true);
    this.flashHint(`${reason} (${this.hearts}/${this.maxHearts} hearts left)`);
    this.pushHud(true);
  }

  protected finishRun(won: boolean, reason?: string) {
    if (this.runEnded) return;
    this.runEnded = true;
    this.player.setAlpha(1);
    this.playPlayerAnim(won ? 'lofi-celebrate' : 'lofi-hurt', true);
    this.physics.world.pause();
    this.resetInputs();

    if (won) {
      soundFx.victory();
    } else {
      soundFx.gameOver();
    }

    const durationSec = Math.max(
      1,
      Math.round((this.time.now - this.startTimeMs - this.pausedAccumMs) / 1000)
    );
    const levelCfg = getLevelById(this.launchData.levelId);
    const bonusCoins = won ? levelCfg.rewardCoins : 0;
    const xpEarned = won
      ? levelCfg.rewardXp + Math.round(this.coinsCollected * 0.2)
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
    // Consume all JustDown flags eagerly so none remain buffered across frames
    const pJust = this.keyP ? Phaser.Input.Keyboard.JustDown(this.keyP) : false;
    const escJust = this.keyEsc ? Phaser.Input.Keyboard.JustDown(this.keyEsc) : false;
    const domPause = this.domJustPressed.pause;
    this.domJustPressed.pause = false;

    if (!this.runEnded && (pJust || escJust || domPause)) {
      this.domJustPressed.jump = false;
      this.domJustPressed.interact = false;
      this.pendingTouchInteract = false;
      this.launchData.callbacks.onTogglePauseRequest();
      return;
    }

    if (this.isPaused || this.runEnded) {
      this.domJustPressed.jump = false;
      this.domJustPressed.interact = false;
      this.pendingTouchInteract = false;
      return;
    }

    const upJust = this.cursors?.up ? Phaser.Input.Keyboard.JustDown(this.cursors.up) : false;
    const wJust = this.keyW ? Phaser.Input.Keyboard.JustDown(this.keyW) : false;
    const spaceJust = this.keySpace ? Phaser.Input.Keyboard.JustDown(this.keySpace) : false;
    const eJust = this.keyE ? Phaser.Input.Keyboard.JustDown(this.keyE) : false;
    const fJust = this.keyF ? Phaser.Input.Keyboard.JustDown(this.keyF) : false;

    const phaserJumpPressed = upJust || wJust || spaceJust;
    const phaserInteractPressed = eJust || fJust;
    const domJump = this.domJustPressed.jump;
    const domInteract = this.domJustPressed.interact;
    this.domJustPressed.jump = false;
    this.domJustPressed.interact = false;

    const touch: TouchInputState = this.launchData.touchInput;
    const leftDown = Boolean(
      this.cursors?.left?.isDown || this.keyA?.isDown || this.domInput.left || touch.left
    );
    const rightDown = Boolean(
      this.cursors?.right?.isDown || this.keyD?.isDown || this.domInput.right || touch.right
    );

    const jumpPressed =
      phaserJumpPressed || (!phaserJumpPressed && domJump) || (touch.jump && !this.lastTouchJump);
    this.lastTouchJump = touch.jump;

    const touchInteract =
      this.pendingTouchInteract || (touch.interact && !this.lastTouchInteract);
    this.pendingTouchInteract = false;
    this.lastTouchInteract = touch.interact;

    const interactPressed =
      phaserInteractPressed || (!phaserInteractPressed && domInteract) || touchInteract;

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const onGround = pBody.blocked.down || pBody.touching.down;

    if (!this.wasGrounded && onGround && this.prevVelocityY > 180) {
      this.landUntil = time + 140;
      soundFx.land();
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
      this.landUntil = 0;
      this.playPlayerAnim('lofi-jump', true);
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

    // Visual animation state machine powered by registered Phaser animations on 'lofi-sheet'
    if (time < this.invulnUntil) {
      this.player.setAlpha(Math.floor(time / 90) % 2 === 0 ? 0.55 : 1);
    } else {
      this.player.setAlpha(1);
    }

    const groundedVisual =
      onGround || (time <= this.groundedGraceUntil && pBody.velocity.y >= -20 && pBody.velocity.y < 140);
    const movingHorizontally = leftDown !== rightDown;

    if (time < this.hurtAnimUntil) {
      this.playPlayerAnim('lofi-hurt');
    } else if (time < this.actionCelebrationUntil) {
      this.playPlayerAnim('lofi-celebrate');
    } else if (!groundedVisual) {
      if (pBody.velocity.y < -40) {
        this.playPlayerAnim('lofi-jump');
      } else {
        this.playPlayerAnim('lofi-fall');
      }
    } else if (time < this.landUntil && !movingHorizontally && Math.abs(pBody.velocity.x) <= 95) {
      this.playPlayerAnim('lofi-land');
    } else if (Math.abs(pBody.velocity.x) > 25 || movingHorizontally) {
      this.playPlayerAnim('lofi-run');
    } else {
      this.playPlayerAnim('lofi-idle');
    }

    if (onGround && movingHorizontally && Math.abs(pBody.velocity.x) > 45 && time - this.lastFootstepAt >= 235) {
      this.lastFootstepAt = time;
      soundFx.footstep();
    }

    this.wasGrounded = onGround;
    this.prevVelocityY = pBody.velocity.y;

    // Update patrolling slimes
    for (const child of this.slimesGroup.getChildren()) {
      const slime = child as Phaser.Physics.Arcade.Sprite;
      if (!slime.active) continue;
      const minX = slime.getData('minX') as number;
      const maxX = slime.getData('maxX') as number;
      const speed = slime.getData('speed') as number;
      if (slime.x <= minX) {
        slime.setVelocityX(Math.abs(speed));
        slime.setFlipX(false);
        if (Math.abs(slime.x - this.player.x) < 420 && time - this.lastEnemySfxAt > 2000) {
          this.lastEnemySfxAt = time;
          soundFx.enemy();
        }
      } else if (slime.x >= maxX) {
        slime.setVelocityX(-Math.abs(speed));
        slime.setFlipX(true);
        if (Math.abs(slime.x - this.player.x) < 420 && time - this.lastEnemySfxAt > 2000) {
          this.lastEnemySfxAt = time;
          soundFx.enemy();
        }
      }
      const desiredTex = Math.floor(time / 240) % 2 === 0 ? 'slime-0' : 'slime-1';
      if (slime.texture.key !== desiredTex) {
        slime.setTexture(desiredTex);
      }
    }

    // Fall into abyss check
    if (this.player.y > this.worldHeight + 60) {
      this.damagePlayer(1, 'Fell into the icy abyss!', true);
    }

    this.updateSceneSpecific(time, delta);

    if (time - this.lastHudPushAt > 250) {
      this.pushHud(false);
    }
  }

  protected pushHud(force: boolean): boolean {
    if (!force && this.time.now - this.lastHudPushAt < 200) return false;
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
      speechBubble: this.speechBubble,
      elapsedSec,
      paused: this.isPaused,
    });
    return true;
  }
}

