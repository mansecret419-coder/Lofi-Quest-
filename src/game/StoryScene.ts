import Phaser from 'phaser';
import { getLevelById } from '../data/levels';
import { soundFx } from '../utils/audio';
import {
  CharacterAnimState,
  CharacterAssetId,
  getCharacterSpec,
  preloadCharacterAtlases,
} from '../utils/characterAssets';
import { BasePlatformScene } from './BasePlatformScene';
import { CharacterAnimationController, registerCharacterAnimations } from './characterAnimator';

interface CollectibleNode {
  id: string;
  sprite: Phaser.Physics.Arcade.Sprite;
  tag: string;
  collected: boolean;
}

interface InteractNode {
  id: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  marker: Phaser.GameObjects.Text;
  done: boolean;
  label: string;
  onTrigger: () => boolean;
}

interface MovingPlatform {
  sprite: Phaser.Physics.Arcade.Sprite;
  baseX: number;
  baseY: number;
  ampX: number;
  ampY: number;
  speed: number;
  phase: number;
}

interface BossState {
  sprite: Phaser.Physics.Arcade.Sprite;
  characterId?: CharacterAssetId;
  controller?: CharacterAnimationController;
  attackCycle: number;
  name: string;
  hp: number;
  maxHp: number;
  phase: number;
  minX: number;
  maxX: number;
  speed: number;
  invulnUntil: number;
  nextAttackAt: number;
  defeated: boolean;
  floorY: number;
  pauseMoveUntil: number;
}

export class StoryScene extends BasePlatformScene {
  private collectibles: CollectibleNode[] = [];
  private interactables: InteractNode[] = [];
  private movingPlatforms: MovingPlatform[] = [];
  private projectilesGroup!: Phaser.Physics.Arcade.Group;

  private crate: Phaser.Physics.Arcade.Sprite | null = null;
  private runeSwitch: Phaser.GameObjects.Image | null = null;
  private iceGate: Phaser.Physics.Arcade.Sprite | null = null;
  private gateColliders: Phaser.Physics.Arcade.Collider[] = [];
  private gateUnlocked = false;

  private thawFox: Phaser.GameObjects.Sprite | null = null;
  private thawFoxCtrl: CharacterAnimationController | null = null;
  private thawFoxBaseY = 610;
  private thawFoxActive = false;
  private frostSpirit: Phaser.GameObjects.Sprite | null = null;
  private frostSpiritCtrl: CharacterAnimationController | null = null;
  private frostSpiritTimers: Phaser.Time.TimerEvent[] = [];
  private gateCeilingBlocker: Phaser.GameObjects.Rectangle | null = null;
  private lastCratePushSfxAt = 0;

  private boss: BossState | null = null;
  private phase2Platforms: Phaser.Physics.Arcade.Sprite[] = [];
  private bgImage!: Phaser.GameObjects.Image;
  private snowEmitter!: Phaser.GameObjects.Particles.ParticleEmitter;

  // Per-level state flags
  private counts: Record<string, number> = {};
  private flags: Record<string, boolean> = {};
  private finishReady = false;
  private goalPortal: Phaser.Physics.Arcade.Sprite | null = null;

  constructor() {
    super({ key: 'StoryScene' });
  }

  public preload() {
    this.preloadLofiAssets();
    const levelChars = this.getCharacterIdsForLevel(this.launchData.levelId);
    if (levelChars.length > 0) {
      preloadCharacterAtlases(this, levelChars);
    }
    if (!this.textures.exists('bg-story')) {
      this.load.image('bg-story', '/src/assets/images/story_day_backdrop_1796431188511.jpg');
    }
    if (!this.textures.exists('bg-rescue')) {
      this.load.image('bg-rescue', '/src/assets/images/rescue_night_backdrop_1796431188976.jpg');
    }
  }

  private getCharacterIdsForLevel(levelId: string): CharacterAssetId[] {
    if (levelId === 'frostpeak-5') return ['frostpeak-sentinel'];
    if (levelId === 'tundra-5') return ['tundra-behemoth'];
    if (levelId === 'frostfall-1' || levelId === 'frostfall-3') return ['thaw-fox'];
    if (levelId === 'frostfall-2' || levelId === 'frostfall-4') {
      return ['thaw-fox', 'frost-spirit'];
    }
    if (levelId === 'frostfall-5') return ['thaw-fox', 'the-guardian'];
    return [];
  }

  public create() {
    const levelCfg = getLevelById(this.launchData.levelId);
    this.worldWidth = levelCfg.isBoss ? 2200 : 2900;
    this.worldHeight = 720;
    this.objectiveTotal = levelCfg.objectiveTotal;
    this.objectiveCount = 0;
    this.objectiveLabel = levelCfg.objectiveTitle;
    this.lastCheckpoint = { x: 110, y: 490 };

    this.collectibles = [];
    this.interactables = [];
    this.movingPlatforms = [];
    this.crate = null;
    this.runeSwitch = null;
    this.iceGate = null;
    this.gateColliders = [];
    this.gateUnlocked = false;
    this.thawFox = null;
    this.thawFoxCtrl = null;
    this.thawFoxBaseY = 610;
    this.thawFoxActive = false;
    this.frostSpirit = null;
    this.frostSpiritCtrl = null;
    this.frostSpiritTimers = [];
    this.gateCeilingBlocker = null;
    this.lastCratePushSfxAt = 0;
    this.boss = null;
    this.phase2Platforms = [];
    this.counts = {};
    this.flags = {};
    this.finishReady = false;
    this.goalPortal = null;

    const isTundra = levelCfg.islandId === 'tundra';
    const isFrostfall = levelCfg.islandId === 'frostfall';
    const bgKey =
      isTundra || levelCfg.id === 'frostfall-4' || levelCfg.id === 'frostfall-5'
        ? 'bg-rescue'
        : 'bg-story';
    const tileKey = isTundra
      ? 'tile-tundra'
      : isFrostfall
      ? levelCfg.id === 'frostfall-4' || levelCfg.id === 'frostfall-5'
        ? 'tile-frostfall-crystal'
        : 'tile-frostfall-grass'
      : 'tile-snow-day';

    this.setupCommonWorld(bgKey, tileKey);

    // Find the background image & snow emitter created by setupCommonWorld so we can tint/clear in Frostfall
    for (const child of this.children.list) {
      if (child instanceof Phaser.GameObjects.Image && child.depth === -10) {
        this.bgImage = child;
      }
      if (child instanceof Phaser.GameObjects.Particles.ParticleEmitter && child.depth === 5) {
        this.snowEmitter = child;
      }
    }

    if (isTundra && this.bgImage) {
      this.bgImage.setTint(0x8bb8e8);
    } else if (levelCfg.id === 'frostfall-1' || levelCfg.id === 'frostfall-2') {
      this.bgImage?.setTint(0xd8b4fe);
    } else if (levelCfg.id === 'frostfall-3') {
      this.bgImage?.setTint(0xa78bfa);
    } else if (levelCfg.id === 'frostfall-4' || levelCfg.id === 'frostfall-5') {
      this.bgImage?.setTint(0xc084fc);
    }

    this.projectilesGroup = this.physics.add.group({ allowGravity: false });
    this.physics.add.overlap(this.player, this.projectilesGroup, (_p, proj) => {
      (proj as Phaser.Physics.Arcade.Sprite).destroy();
      this.damagePlayer(1, 'Hit by an ice blast!');
    });

    this.flashHint(`${levelCfg.code} ${levelCfg.title}: ${levelCfg.objectivesList[0] || levelCfg.objectiveTitle}`, 4500);
  }

  protected buildLevel(tileKey: string) {
    const id = this.launchData.levelId;

    switch (id) {
      case 'frostpeak-1':
        this.buildFrostpeak1(tileKey);
        break;
      case 'frostpeak-2':
        this.buildFrostpeak2(tileKey);
        break;
      case 'frostpeak-3':
        this.buildFrostpeak3(tileKey);
        break;
      case 'frostpeak-4':
        this.buildFrostpeak4(tileKey);
        break;
      case 'frostpeak-5':
        this.buildFrostpeak5(tileKey);
        break;
      case 'tundra-1':
        this.buildTundra1(tileKey);
        break;
      case 'tundra-2':
        this.buildTundra2(tileKey);
        break;
      case 'tundra-3':
        this.buildTundra3(tileKey);
        break;
      case 'tundra-4':
        this.buildTundra4(tileKey);
        break;
      case 'tundra-5':
        this.buildTundra5(tileKey);
        break;
      case 'frostfall-1':
        this.buildFrostfall1(tileKey);
        break;
      case 'frostfall-2':
        this.buildFrostfall2(tileKey);
        break;
      case 'frostfall-3':
        this.buildFrostfall3(tileKey);
        break;
      case 'frostfall-4':
        this.buildFrostfall4(tileKey);
        break;
      case 'frostfall-5':
        this.buildFrostfall5(tileKey);
        break;
      default:
        this.buildFrostpeak1(tileKey);
        break;
    }
  }

  /* ------------------------------------------------------------------ */
  /* HELPER BUILDERS                                                    */
  /* ------------------------------------------------------------------ */
  private addCollectible(id: string, x: number, y: number, texture: string, tag: string) {
    const sprite = this.physics.add.sprite(x, y, texture);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    sprite.setDepth(8);
    this.tweens.add({
      targets: sprite,
      y: y - 6,
      duration: 850,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    const node: CollectibleNode = { id, sprite, tag, collected: false };
    this.collectibles.push(node);

    this.physics.add.overlap(this.player, sprite, () => {
      if (node.collected || this.runEnded) return;
      node.collected = true;
      sprite.destroy();
      soundFx.coin();
      this.coinsCollected += 20;
      this.triggerActionCelebration(240);
      this.onItemCollected(node);
      this.pushHud(true);
    });
  }

  private addInteractable(
    id: string,
    x: number,
    y: number,
    texture: string,
    label: string,
    onTrigger: () => boolean,
    options?: { hideSprite?: boolean }
  ) {
    const sprite = this.add.image(x, y, texture).setDepth(7);
    if (options?.hideSprite) {
      sprite.setVisible(false);
    }
    const marker = this.add
      .text(x, y - 48, '!', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#091529',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(12);

    this.tweens.add({
      targets: marker,
      y: y - 56,
      duration: 680,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.interactables.push({ id, x, y, sprite, marker, done: false, label, onTrigger });
  }

  private markInteractDone(node: InteractNode, badgeText = 'DONE') {
    node.done = true;
    node.marker.setText(badgeText);
    node.marker.setColor('#6ee7b7');
    soundFx.interact();
    this.triggerActionCelebration(340);
  }

  private addMovingPlatform(
    x: number,
    y: number,
    texture: string,
    ampX: number,
    ampY: number,
    speed: number,
    phase = 0
  ) {
    const plat = this.physics.add.sprite(x, y, texture);
    plat.setImmovable(true);
    (plat.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    plat.setDepth(6);
    this.physics.add.collider(this.player, plat);
    this.movingPlatforms.push({ sprite: plat, baseX: x, baseY: y, ampX, ampY, speed, phase });
    return plat;
  }

  private addCratePuzzle(
    tileKey: string,
    startX: number,
    floorY: number,
    crateX: number,
    runeX: number,
    gateX: number,
    onOpen: () => void
  ) {
    const leftStopper = this.add.rectangle(startX + 12, floorY - 25, 16, 48, 0x38bdf8, 0);
    const rightStopper = this.add.rectangle(gateX - 36, floorY - 25, 16, 48, 0x38bdf8, 0);
    this.physics.add.existing(leftStopper, true);
    this.physics.add.existing(rightStopper, true);

    this.crate = this.physics.add.sprite(crateX, floorY - 32, 'crate');
    this.crate.setDepth(9);
    this.crate.setDragX(520);
    this.crate.setMaxVelocity(175, 650);
    this.crate.setBounce(0.05);
    this.physics.add.collider(this.crate, this.groundGroup);
    this.physics.add.collider(this.crate, leftStopper);
    this.physics.add.collider(this.crate, rightStopper);
    this.physics.add.collider(this.player, this.crate, () => {
      if (!this.crate) return;
      const inputDir = this.getHorizontalInputDir();
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const cBody = this.crate.body as Phaser.Physics.Arcade.Body;
      const verticalOverlap = pBody.bottom > cBody.top + 6 && pBody.top < cBody.bottom - 4;
      const pushingRight = inputDir > 0 && this.player.x < this.crate.x;
      const pushingLeft = inputDir < 0 && this.player.x > this.crate.x;
      if (verticalOverlap && (pushingRight || pushingLeft)) {
        cBody.setVelocityX(inputDir * 145);
        if (this.time.now - this.lastCratePushSfxAt > 260) {
          this.lastCratePushSfxAt = this.time.now;
          soundFx.pushCrate();
        }
      }
    });

    this.runeSwitch = this.add.image(runeX, floorY - 9, 'rune-off').setDepth(6);
    this.iceGate = this.physics.add.sprite(gateX, floorY - 92, 'ice-gate');
    this.iceGate.setImmovable(true);
    (this.iceGate.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.iceGate.setDepth(8);

    // Tall invisible blocker above the locked ice gate so Lofi cannot jump over it using the crate
    this.gateCeilingBlocker = this.add.rectangle(gateX, floorY - 360, 42, 380, 0x000000, 0);
    this.physics.add.existing(this.gateCeilingBlocker, true);

    this.gateColliders.push(
      this.physics.add.collider(this.player, this.iceGate),
      this.physics.add.collider(this.crate, this.iceGate),
      this.physics.add.collider(this.player, this.gateCeilingBlocker)
    );

    this.setInteractHandlerForRune(() => {
      if (this.gateUnlocked) return;
      this.gateUnlocked = true;
      this.runeSwitch?.setTexture('rune-on');
      soundFx.interact();
      this.triggerActionCelebration(380);
      this.gateColliders.forEach((c) => c.destroy());
      this.gateColliders = [];
      if (this.iceGate?.body) {
        (this.iceGate.body as Phaser.Physics.Arcade.Body).enable = false;
      }
      if (this.gateCeilingBlocker) {
        this.gateCeilingBlocker.destroy();
        this.gateCeilingBlocker = null;
      }
      if (this.iceGate) {
        this.tweens.add({
          targets: this.iceGate,
          y: floorY - 260,
          alpha: 0,
          duration: 500,
          onComplete: () => {
            if (this.iceGate?.active) this.iceGate.destroy();
          },
        });
      }
      onOpen();
    });
    void tileKey;
  }

  private runeCallback: (() => void) | null = null;
  private setInteractHandlerForRune(cb: () => void) {
    this.runeCallback = cb;
  }

  private portalCheck: (() => boolean) | null = null;

  private addExitPortal(
    x: number,
    floorY: number,
    initiallyUnlocked = false,
    canFinish?: () => boolean
  ) {
    this.finishReady = initiallyUnlocked;
    this.portalCheck = canFinish || null;
    this.goalPortal = this.physics.add.sprite(x, floorY - 84, 'portal-arch');
    (this.goalPortal.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.goalPortal.setDepth(5);
    this.goalPortal.setAlpha(initiallyUnlocked ? 1 : 0.35);

    this.physics.add.overlap(this.player, this.goalPortal, () => {
      if (this.finishReady && !this.runEnded && !this.endingLocked) {
        if (this.portalCheck && !this.portalCheck()) {
          return;
        }
        this.finishRun(true);
      }
    });
  }

  private unlockExitPortal(hint: string) {
    this.finishReady = true;
    if (this.goalPortal) {
      this.goalPortal.setAlpha(1);
    }
    this.flashHint(hint);
  }

  private spawnThawFox(x: number, y: number, activeFollow: boolean) {
    const spec = getCharacterSpec('thaw-fox');
    this.thawFoxBaseY = y;
    if (this.textures.exists(spec.atlasKey)) {
      registerCharacterAnimations(this, 'thaw-fox');
      this.thawFox = this.add.sprite(x, y, spec.atlasKey, 'sit-0').setDepth(9);
      this.thawFoxCtrl = new CharacterAnimationController(this.thawFox, 'thaw-fox', {
        initialState: 'sit',
        syncPhysicsBody: false,
      });
    } else {
      this.thawFox = this.add.sprite(x, y, 'thaw-fox').setDepth(9);
      this.thawFoxCtrl = null;
    }
    this.thawFoxActive = activeFollow;
  }

  private spawnFrostSpirit(x: number, y: number) {
    const spec = getCharacterSpec('frost-spirit');
    if (this.textures.exists(spec.atlasKey)) {
      registerCharacterAnimations(this, 'frost-spirit');
      this.frostSpirit = this.add.sprite(x, y, spec.atlasKey, 'idle-float-0').setDepth(8);
      this.frostSpiritCtrl = new CharacterAnimationController(this.frostSpirit, 'frost-spirit', {
        initialState: 'float',
        syncPhysicsBody: false,
      });
    } else {
      this.frostSpirit = this.add.sprite(x, y, 'frost-spirit').setDepth(8);
      this.frostSpiritCtrl = null;
    }
    this.startFrostSpiritFloatTween(y);
  }

  private startFrostSpiritFloatTween(baseY: number) {
    if (!this.frostSpirit) return;
    this.tweens.killTweensOf(this.frostSpirit);
    this.frostSpirit.setY(baseY);
    this.tweens.add({
      targets: this.frostSpirit,
      y: baseY - 13,
      duration: 1100,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  private clearFrostSpiritTimers() {
    for (const t of this.frostSpiritTimers) {
      t.remove(false);
    }
    this.frostSpiritTimers = [];
  }

  private moveFrostSpiritWithTeleport(
    x: number,
    y: number,
    afterState: 'heal' | 'cast' | 'float',
    disappearAfter = false
  ) {
    if (!this.frostSpirit) return;
    this.clearFrostSpiritTimers();
    this.tweens.killTweensOf(this.frostSpirit);
    this.frostSpirit.setAlpha(1);
    this.frostSpiritCtrl?.setFacingLeft(x < this.frostSpirit.x);
    this.frostSpirit.setPosition(x, y);
    soundFx.teleport();

    if (this.frostSpiritCtrl) {
      this.frostSpiritCtrl.setState('teleport', { force: true, nowMs: this.time.now });
      const t1 = this.time.delayedCall(400, () => {
        if (!this.frostSpirit?.active || !this.frostSpiritCtrl) return;
        this.frostSpiritCtrl.setFacingLeft(this.player.x < this.frostSpirit.x);
        this.frostSpiritCtrl.setState(afterState, { force: true, nowMs: this.time.now });
        this.startFrostSpiritFloatTween(y);

        if (disappearAfter) {
          const t2 = this.time.delayedCall(650, () => {
            if (!this.frostSpirit?.active || !this.frostSpiritCtrl) return;
            this.frostSpiritCtrl.setState('disappear', { force: true, nowMs: this.time.now });
            this.tweens.add({
              targets: this.frostSpirit,
              alpha: 0,
              duration: 650,
            });
          });
          this.frostSpiritTimers.push(t2);
        }
      });
      this.frostSpiritTimers.push(t1);
    } else {
      this.startFrostSpiritFloatTween(y);
    }
  }

  private spawnBoss(
    texture: string,
    name: string,
    hp: number,
    x: number,
    floorY: number,
    minX: number,
    maxX: number,
    speed: number,
    phaseLabel?: string,
    characterId?: CharacterAssetId
  ) {
    const spec = characterId ? getCharacterSpec(characterId) : null;
    const useAtlas = Boolean(spec && spec.placementApproved && this.textures.exists(spec.atlasKey));

    const sprite =
      useAtlas && spec
        ? this.physics.add.sprite(x, floorY, spec.atlasKey, 'idle-0')
        : this.physics.add.sprite(x, floorY - 64, texture);
    sprite.setDepth(9);
    sprite.setImmovable(true);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);

    let controller: CharacterAnimationController | undefined;
    if (useAtlas && characterId) {
      registerCharacterAnimations(this, characterId);
      controller = new CharacterAnimationController(sprite, characterId, {
        initialState: 'walk',
        facingLeft: speed < 0,
      });
    } else {
      const body = sprite.body as Phaser.Physics.Arcade.Body;
      body.setSize(sprite.width * 0.72, sprite.height * 0.84);
      body.setOffset(sprite.width * 0.14, sprite.height * 0.12);
    }
    sprite.setVelocityX(speed);

    this.boss = {
      sprite,
      characterId: useAtlas ? characterId : undefined,
      controller,
      attackCycle: 0,
      name,
      hp,
      maxHp: hp,
      phase: 1,
      minX,
      maxX,
      speed,
      invulnUntil: 0,
      nextAttackAt: this.time.now + 1800,
      defeated: false,
      floorY,
      pauseMoveUntil: 0,
    };

    this.bossHud = {
      name,
      hp,
      maxHp: hp,
      phaseLabel,
    };

    this.physics.add.overlap(this.player, sprite, () => {
      if (!this.boss || this.boss.defeated || this.runEnded) return;
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const bBody = sprite.body as Phaser.Physics.Arcade.Body;
      // Stomp on boss head/core from above
      if (pBody.velocity.y > 35 && pBody.bottom <= bBody.top + 42) {
        pBody.setVelocityY(-490);
        this.damageBoss();
      } else {
        this.damagePlayer(1, `Struck by ${this.boss.name}!`);
      }
    });
  }

  private pickBossAttackState(boss: BossState): CharacterAnimState {
    const distX = Math.abs(this.player.x - boss.sprite.x);
    const step = boss.attackCycle++;

    if (boss.characterId === 'frostpeak-sentinel' || boss.characterId === 'tundra-behemoth') {
      if (distX < 230) {
        return step % 2 === 0 ? 'attack' : 'slam';
      }
      const rangedCycle: CharacterAnimState[] = ['projectile', 'slam', 'charge', 'jump-attack'];
      return rangedCycle[step % rangedCycle.length];
    }

    if (boss.characterId === 'the-guardian') {
      if (boss.phase === 1) {
        const p1Cycle: CharacterAnimState[] =
          distX < 230 ? ['attack', 'slam', 'projectile'] : ['projectile', 'slam', 'attack'];
        return p1Cycle[step % p1Cycle.length];
      }
      if (boss.phase === 2) {
        const p2Cycle: CharacterAnimState[] = ['charge', 'attack', 'jump', 'slam'];
        return p2Cycle[step % p2Cycle.length];
      }
      const p3Cycle: CharacterAnimState[] = ['charge', 'projectile', 'barrier', 'attack'];
      return p3Cycle[step % p3Cycle.length];
    }

    return 'attack';
  }

  private damageBoss() {
    if (!this.boss || this.boss.defeated || this.time.now < this.boss.invulnUntil) return;
    this.boss.hp = Math.max(0, this.boss.hp - 1);
    this.boss.invulnUntil = this.time.now + 750;
    this.coinsCollected += 35;
    soundFx.interact();
    this.triggerActionCelebration(280);

    // Flash boss
    this.tweens.add({
      targets: this.boss.sprite,
      alpha: 0.35,
      duration: 90,
      yoyo: true,
      repeat: 3,
    });

    this.boss.pauseMoveUntil = Math.max(this.boss.pauseMoveUntil, this.time.now + 460);
    if (this.boss.controller && this.boss.hp > 0) {
      this.boss.controller.setFacingLeft(this.player.x < this.boss.sprite.x);
      this.boss.controller.setState('hurt', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 480,
        revertToState: this.boss.speed >= 155 ? 'run' : 'walk',
        scene: this,
      });
    }

    if (this.launchData.levelId === 'frostfall-5') {
      this.handleGuardianPhaseTransition();
    }

    if (this.boss.hp <= 0) {
      this.onBossDefeated();
    } else {
      this.bossHud = {
        ...this.bossHud!,
        hp: this.boss.hp,
      };
      this.flashHint(`${this.boss.name} staggered! (${this.boss.hp}/${this.boss.maxHp} HP left)`);
    }
    this.pushHud(true);
  }

  /* ------------------------------------------------------------------ */
  /* MAP 1: FROSTPEAK ISLAND (1-1 to 1-5)                               */
  /* ------------------------------------------------------------------ */
  private buildFrostpeak1(tileKey: string) {
    // 1-1 — The Awakening
    this.counts = { food: 0, wood: 0 };
    this.addGroundRun(tileKey, 0, 610, 10);
    this.add.image(150, 578, 'wood-sign').setDepth(4);
    this.add.image(420, 548, 'pine-tree').setDepth(3);
    this.addCollectible('berry-1', 310, 588, 'berry-bush', 'food');
    this.addCollectible('wood-1', 490, 594, 'wood-branch', 'wood');

    // Ridge & snow valley
    this.addGroundRun(tileKey, 720, 560, 10);
    this.addOneWayGroundRun(tileKey, 920, 445, 4);
    this.addCollectible('berry-2', 820, 538, 'berry-bush', 'food');
    this.addCollectible('wood-2', 1020, 428, 'wood-branch', 'wood');
    this.spawnSlime(1080, 520, 860, 1280, 75);
    this.spawnCoinArc(960, 395, 3, 44);

    // Far shelter cliff
    this.addGroundRun(tileKey, 1460, 580, 10);
    this.add.image(1620, 518, 'pine-tree').setDepth(3);
    this.addCollectible('berry-3', 1560, 558, 'berry-bush', 'food');
    this.addCollectible('wood-3', 1730, 564, 'wood-branch', 'wood');

    this.addGroundRun(tileKey, 2180, 560, 10);
    this.shardsGroup.create(2280, 510, 'sui-shard');

    // Shelter site at x=2540 (reuses single node cleanly for build -> survive night)
    this.addInteractable('shelter', 2540, 522, 'shelter-unbuilt', 'Build Basic Shelter', () => {
      const node = this.interactables.find((i) => i.id === 'shelter')!;
      if (!this.flags.shelterBuilt) {
        if ((this.counts.food || 0) < 3 || (this.counts.wood || 0) < 3) {
          this.flashHint(
            `Collect 3 berries (${this.counts.food}/3) and 3 branches (${this.counts.wood}/3) first!`
          );
          return false;
        }
        this.flags.shelterBuilt = true;
        node.sprite.setTexture('shelter-built');
        node.marker.setText('!');
        node.marker.setColor('#fde047');
        node.label = 'Survive First Night';
        soundFx.interact();
        this.triggerActionCelebration(340);
        this.objectiveCount = 3;
        this.flashHint('Shelter built! Press E / USE again at the shelter to survive the first night.');
        return false; // keep node active for surviving the night
      }

      this.markInteractDone(node, 'DAWN');
      this.objectiveCount = 4;
      this.bgImage?.setTint(0x93c5fd);
      this.speechBubble = {
        speaker: 'Frostpeak Horizon',
        text: 'Dawn breaks... A strange blue light shines from a distant mountain.',
      };
      this.lockForEnding();
      this.time.delayedCall(1200, () => this.finishRun(true));
      return true;
    });
  }

  private buildFrostpeak2(tileKey: string) {
    // 1-2 — The Frozen Forest
    this.counts = { mat: 0 };
    this.addGroundRun(tileKey, 0, 610, 9);
    this.add.image(280, 548, 'pine-tree').setDepth(3);
    this.add.image(440, 548, 'pine-tree').setDepth(3);

    this.addInteractable('footprints', 360, 578, 'wood-sign', 'Inspect Footprints', () => {
      this.flags.footprints = true;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.speechBubble = { speaker: 'Lofi', text: 'Strange footprints lead deeper into the frozen trees...' };
      return true;
    });

    this.addGroundRun(tileKey, 660, 560, 10);
    this.addCollectible('mat-1', 760, 544, 'wood-branch', 'mat');
    this.addCollectible('mat-2', 1100, 544, 'wood-branch', 'mat');
    this.spawnSlime(950, 520, 740, 1220, 86);
    this.spawnSpikes(830, 560, 1);

    this.addGroundRun(tileKey, 1380, 520, 9);
    this.add.image(1500, 458, 'pine-tree').setDepth(3);
    this.addCollectible('mat-3', 1580, 504, 'wood-branch', 'mat');
    this.shardsGroup.create(1720, 470, 'sui-shard');

    // Broken fireplace & Yeti symbol
    this.addGroundRun(tileKey, 2040, 560, 12);
    this.addInteractable('fireplace', 2260, 533, 'fireplace-broken', 'Restore Fireplace', () => {
      if ((this.counts.mat || 0) < 3) {
        this.flashHint(`Gather 3 forest materials (${this.counts.mat}/3) to craft gear & restore the fireplace!`);
        return false;
      }
      const node = this.interactables.find((i) => i.id === 'fireplace')!;
      node.sprite.setTexture('fireplace-lit');
      this.flags.fireplace = true;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.flashHint('Equipment crafted & fireplace restored! Examine the carved stone symbol ahead.');
      return true;
    });

    this.addInteractable('yeti-symbol', 2560, 528, 'yeti-symbol', 'Examine Stone Symbol', () => {
      if (!this.flags.fireplace) {
        this.flashHint('Restore the broken fireplace first!');
        return false;
      }
      this.objectiveCount = 4;
      this.speechBubble = { speaker: 'Stone Carving', text: 'The symbol carved into stone resembles a Yeti.' };
      this.lockForEnding();
      this.time.delayedCall(1200, () => this.finishRun(true));
      return true;
    });
  }

  private buildFrostpeak3(tileKey: string) {
    // 1-3 — The Abandoned Settlement
    this.counts = { page: 0 };
    this.addGroundRun(tileKey, 0, 610, 9);
    this.addCollectible('page-1', 420, 575, 'journal-page', 'page');

    // Broken bridge gap from x=580..880
    this.addGroundRun(tileKey, 920, 590, 9);
    this.spawnSlime(1120, 550, 960, 1420, 88);
    this.addCollectible('page-2', 1320, 555, 'journal-page', 'page');

    this.addInteractable('repair-bridge', 510, 578, 'wood-sign', 'Repair Bridge', () => {
      this.flags.bridgeRepaired = true;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      // Spawn repaired bridge planks across chasm
      for (const bx of [625, 735, 845]) {
        const plank = this.groundGroup.create(bx, 608, 'tile-bridge') as Phaser.Physics.Arcade.Sprite;
        plank.refreshBody();
      }
      this.flashHint('Bridge repaired! Cross into the settlement and unlock the central building.');
      return true;
    });

    // Central Building Puzzle Courtyard
    this.addGroundRun(tileKey, 1580, 560, 17);
    this.spawnSpikes(1640, 560, 1);
    this.shardsGroup.create(1720, 460, 'sui-shard');
    this.addCratePuzzle(tileKey, 1580, 560, 1780, 2060, 2240, () => {
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.unlockExitPortal('Central building unlocked! Enter the building to read the Yeti journal.');
    });

    this.addExitPortal(2480, 560, false, () => {
      if ((this.counts.page || 0) < 2) {
        this.flashHint(`Collect both missing journal pages (${this.counts.page || 0}/2) first!`);
        return false;
      }
      return true;
    });
  }

  private buildFrostpeak4(tileKey: string) {
    // 1-4 — The Mountain Passage
    this.addGroundRun(tileKey, 0, 610, 7);
    this.addGroundRun(tileKey, 480, 515, 5);
    this.spawnSlime(580, 475, 500, 760, 86);
    this.addGroundRun(tileKey, 860, 415, 5);
    this.spawnCoinArc(910, 365, 4, 44);
    this.shardsGroup.create(1080, 365, 'sui-shard');

    // High mountain cave puzzle
    this.addGroundRun(tileKey, 1280, 540, 15);
    this.spawnSpikes(1340, 540, 1);
    this.addCratePuzzle(tileKey, 1280, 540, 1460, 1780, 1960, () => {
      this.objectiveCount = Math.min(3, this.objectiveCount + 2);
      this.flashHint('Ancient cave puzzle solved! Retrieve the glowing Heart fragment inside.');
    });

    // Vault chamber with First Heart Fragment
    this.addGroundRun(tileKey, 2280, 540, 8);
    this.addInteractable('fragment-1', 2520, 492, 'heart-fragment', 'Retrieve Fragment', () => {
      this.objectiveCount = 3;
      this.speechBubble = {
        speaker: 'Vision',
        text: 'A huge figure stands beside a frozen structure... The figure turns towards Lofi.',
      };
      this.lockForEnding();
      this.time.delayedCall(1400, () => this.finishRun(true));
      return true;
    });
  }

  private buildFrostpeak5(tileKey: string) {
    // 1-5 — The Frostpeak Sentinel (Boss Encounter)
    this.addGroundRun(tileKey, 0, 610, 9);
    this.add.image(220, 578, 'wood-sign').setDepth(4);
    this.spawnCoinArc(280, 540, 4, 46);

    // Monument Arena
    this.addGroundRun(tileKey, 660, 590, 22); // 660..2068
    this.addOneWayGroundRun(tileKey, 820, 480, 4); // left stomp platform
    this.addOneWayGroundRun(tileKey, 1480, 480, 4); // right stomp platform
    this.spawnCoinArc(860, 430, 3, 44);
    this.spawnCoinArc(1520, 430, 3, 44);

    this.spawnBoss(
      'boss-sentinel',
      'Frostpeak Sentinel',
      3,
      1280,
      590,
      860,
      1740,
      115,
      'Boss Encounter',
      'frostpeak-sentinel'
    );
  }

  /* ------------------------------------------------------------------ */
  /* MAP 2: FROZEN TUNDRA (2-1 to 2-5)                                  */
  /* ------------------------------------------------------------------ */
  private buildTundra1(tileKey: string) {
    // 2-1 — Across the Frozen Sea
    this.counts = { repair: 0 };
    this.addGroundRun(tileKey, 0, 610, 6);
    this.addCollectible('repair-1', 310, 590, 'wood-branch', 'repair');

    // Floating ice platforms over frozen sea
    this.addMovingPlatform(520, 590, 'tile-bridge', 0, 14, 0.003, 0);
    this.addMovingPlatform(740, 560, 'tile-bridge', 35, 0, 0.0022, 1.2);
    this.addGroundRun(tileKey, 940, 560, 6);
    this.addCollectible('repair-2', 1060, 540, 'wood-branch', 'repair');
    this.spawnSlime(1140, 520, 960, 1290, 94);

    this.addMovingPlatform(1440, 545, 'tile-bridge', 0, 18, 0.0032, 0.7);
    this.addMovingPlatform(1670, 520, 'tile-bridge', 40, 0, 0.0025, 2.1);
    this.addGroundRun(tileKey, 1880, 560, 6);
    this.spawnSpikes(1960, 560, 1);
    this.addCollectible('repair-3', 2140, 540, 'wood-branch', 'repair');
    this.shardsGroup.create(2050, 485, 'sui-shard');

    // Tundra shore & Shipwreck discovery
    this.addGroundRun(tileKey, 2360, 580, 8);
    this.addInteractable('wreck-reach', 2660, 534, 'ancient-vessel', 'Inspect Shipwreck', () => {
      if ((this.counts.repair || 0) < 3) {
        this.flashHint(`Collect all 3 repair materials (${this.counts.repair}/3) across the frozen sea!`);
        return false;
      }
      this.objectiveCount = 4;
      this.speechBubble = {
        speaker: 'Frozen Tundra Shore',
        text: 'Lofi washes ashore and discovers a large shipwreck.',
      };
      this.lockForEnding();
      this.time.delayedCall(1200, () => this.finishRun(true));
      return true;
    });
  }

  private buildTundra2(tileKey: string) {
    // 2-2 — The Lost Expedition
    this.counts = { mech: 0 };
    this.addGroundRun(tileKey, 0, 610, 10);
    this.addCollectible('cap-journal', 460, 575, 'journal-page', 'journal');

    this.addGroundRun(tileKey, 720, 560, 10);
    this.addOneWayGroundRun(tileKey, 920, 450, 4);
    this.spawnSlime(980, 520, 760, 1280, 96);
    this.addInteractable('mech-1', 1020, 418, 'ship-wheel', 'Restore Ship Mechanism', () => {
      this.counts.mech = (this.counts.mech || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      return true;
    });

    this.addGroundRun(tileKey, 1460, 560, 10);
    this.spawnSpikes(1540, 560, 1);
    this.shardsGroup.create(1760, 505, 'sui-shard');
    this.addInteractable('mech-2', 1920, 528, 'ship-wheel', 'Restore Rudder Mechanism', () => {
      this.counts.mech = (this.counts.mech || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      return true;
    });

    this.addGroundRun(tileKey, 2220, 540, 9);
    this.addInteractable('nav-device', 2560, 508, 'nav-device', 'Recover Navigation Device', () => {
      if (!this.flags.journal || (this.counts.mech || 0) < 2) {
        this.flashHint('Find the captain’s journal and restore both ship mechanisms first!');
        return false;
      }
      this.objectiveCount = 4;
      this.speechBubble = {
        speaker: "Captain's Records",
        text: "The records point towards the Guardian's distant fortress.",
      };
      this.lockForEnding();
      this.time.delayedCall(1250, () => this.finishRun(true));
      return true;
    });
  }

  private buildTundra3(tileKey: string) {
    // 2-3 — The Ice Caverns
    this.counts = { crystal: 0 };
    this.addGroundRun(tileKey, 0, 610, 8);
    this.add.image(280, 578, 'yeti-symbol').setDepth(4);

    this.addGroundRun(tileKey, 600, 560, 8);
    this.spawnSlime(780, 520, 630, 1060, 98);
    this.addInteractable('crys-1', 960, 514, 'purple-crystal', 'Align Cavern Crystal', () => {
      this.counts.crystal = (this.counts.crystal || 0) + 1;
      this.objectiveCount = Math.min(3, this.objectiveCount + 1);
      return true;
    });

    // Unstable cavern passages
    this.addMovingPlatform(1220, 545, 'tile-bridge', 0, 22, 0.0036, 0);
    this.addMovingPlatform(1450, 505, 'tile-bridge', 0, 22, 0.0036, 1.5);
    this.addGroundRun(tileKey, 1660, 520, 8);
    this.shardsGroup.create(1820, 470, 'sui-shard');
    this.addInteractable('crys-2', 2020, 474, 'purple-crystal', 'Align Resonance Crystal', () => {
      this.counts.crystal = (this.counts.crystal || 0) + 1;
      this.objectiveCount = Math.min(3, this.objectiveCount + 1);
      return true;
    });

    this.addGroundRun(tileKey, 2300, 540, 8);
    this.addInteractable('fragment-2', 2560, 492, 'heart-fragment', 'Retrieve Second Fragment', () => {
      if ((this.counts.crystal || 0) < 2) {
        this.flashHint(`Solve both cavern crystal puzzles (${this.counts.crystal}/2) first!`);
        return false;
      }
      this.objectiveCount = 3;
      this.speechBubble = {
        speaker: 'Voice Beneath the Ice',
        text: 'You are searching for something that must remain forgotten.',
      };
      this.lockForEnding();
      this.time.delayedCall(1500, () => this.finishRun(true));
      return true;
    });
  }

  private buildTundra4(tileKey: string) {
    // 2-4 — The Frozen Fortress
    this.counts = { record: 0 };
    this.addGroundRun(tileKey, 0, 610, 8);
    this.addCollectible('record-1', 360, 575, 'journal-page', 'record');

    this.addGroundRun(tileKey, 620, 550, 10);
    this.addOneWayGroundRun(tileKey, 820, 440, 4);
    this.spawnSlime(920, 510, 650, 1210, 102);
    this.addCollectible('record-2', 940, 405, 'journal-page', 'record');
    this.shardsGroup.create(1140, 500, 'sui-shard');

    // Fortress mechanism + central chamber gate
    this.addGroundRun(tileKey, 1380, 550, 17);
    this.spawnSpikes(1460, 550, 1);
    this.addCratePuzzle(tileKey, 1380, 550, 1580, 1880, 2060, () => {
      this.objectiveCount = Math.min(4, this.objectiveCount + 2);
      this.unlockExitPortal('Central chamber unlocked! Enter to receive the Yeti elder vision.');
    });

    this.addExitPortal(2320, 550, false, () => {
      if ((this.counts.record || 0) < 2) {
        this.flashHint(`Recover both hidden Yeti elder records (${this.counts.record || 0}/2) first!`);
        return false;
      }
      return true;
    });
  }

  private buildTundra5(tileKey: string) {
    // 2-5 — The Tundra Behemoth (Boss Encounter)
    this.addGroundRun(tileKey, 0, 610, 8);
    this.spawnCoinArc(200, 545, 4, 44);

    // Frozen Lake Arena
    this.addGroundRun(tileKey, 600, 590, 24);
    this.addOneWayGroundRun(tileKey, 760, 480, 4);
    this.addOneWayGroundRun(tileKey, 1440, 480, 4);

    this.spawnBoss(
      'boss-behemoth',
      'Tundra Behemoth',
      4,
      1240,
      590,
      820,
      1720,
      135,
      'Boss Encounter',
      'tundra-behemoth'
    );
  }

  /* ------------------------------------------------------------------ */
  /* MAP 3: FROSTFALL (3-1 to 3-5)                                      */
  /* ------------------------------------------------------------------ */
  private buildFrostfall1(tileKey: string) {
    // 3-1 — The Island That Lost Its Winter
    this.counts = { crystal: 0 };
    this.addGroundRun(tileKey, 0, 610, 9);
    this.add.image(280, 520, 'waterfall-prop').setDepth(2);
    this.addInteractable('p-crys-1', 420, 565, 'purple-crystal', 'Investigate Purple Crystal', () => {
      this.counts.crystal = (this.counts.crystal || 0) + 1;
      this.objectiveCount = Math.min(3, this.objectiveCount + 1);
      return true;
    });

    this.addGroundRun('tile-frostfall-crystal', 680, 565, 9);
    this.spawnSlime(920, 525, 720, 1200, 96);
    this.addInteractable('p-crys-2', 1120, 520, 'purple-crystal', 'Investigate Crystal Cluster', () => {
      this.counts.crystal = (this.counts.crystal || 0) + 1;
      this.objectiveCount = Math.min(3, this.objectiveCount + 1);
      return true;
    });

    // Weakened Thaw Fox trapped near strange crystals
    this.addGroundRun(tileKey, 1400, 565, 11);
    this.add.image(1620, 475, 'waterfall-prop').setDepth(2);
    this.shardsGroup.create(1540, 510, 'sui-shard');
    this.addInteractable('rescue-fox', 1940, 542, 'thaw-fox', 'Rescue Thaw Fox', () => {
      if ((this.counts.crystal || 0) < 2) {
        this.flashHint(`Investigate both purple crystal clusters (${this.counts.crystal || 0}/2) first!`);
        return false;
      }
      const node = this.interactables.find((i) => i.id === 'rescue-fox')!;
      node.sprite.setVisible(false);
      soundFx.rescue();
      this.spawnThawFox(1940, 565, true);
      this.thawFoxCtrl?.setState('jump', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 420,
        revertToState: 'walk',
        scene: this,
      });
      this.objectiveCount = 3;
      this.speechBubble = {
        speaker: 'Thaw Fox',
        text: 'The weakened Thaw Fox recovers and leads Lofi towards an ancient mountain shrine.',
      };
      this.unlockExitPortal('Follow the Thaw Fox to the mountain shrine ahead!');
      return true;
    });
    const rescueFoxNode = this.interactables.find((i) => i.id === 'rescue-fox');
    const foxSpec = getCharacterSpec('thaw-fox');
    if (rescueFoxNode && this.textures.exists(foxSpec.atlasKey)) {
      const sleepFrame = foxSpec.poses.sleep;
      rescueFoxNode.sprite
        .setTexture(foxSpec.atlasKey, 'sleep')
        .setOrigin(sleepFrame.anchorX, sleepFrame.anchorY)
        .setScale(foxSpec.recommendedDisplayScale)
        .setPosition(1940, 565);
    }

    this.addGroundRun(tileKey, 2240, 565, 8);
    this.addExitPortal(2580, 565, false);
  }

  private buildFrostfall2(tileKey: string) {
    // 3-2 — The Frost Spirit
    this.counts = { trial: 0 };
    this.addGroundRun(tileKey, 0, 610, 8);
    this.spawnThawFox(70, 610, true);

    this.addGroundRun(tileKey, 620, 555, 9);
    this.spawnFrostSpirit(820, 535);

    this.addInteractable(
      'speak-spirit',
      820,
      515,
      'wood-sign',
      'Speak with Frost Spirit',
      () => {
        this.flags.spokeSpirit = true;
        this.objectiveCount = Math.min(4, this.objectiveCount + 1);
        if (this.frostSpirit && this.frostSpiritCtrl) {
          this.frostSpiritCtrl.setFacingLeft(this.player.x < this.frostSpirit.x);
          this.frostSpiritCtrl.setState('cast', {
            force: true,
            nowMs: this.time.now,
            lockDurationMs: 1300,
            revertToState: 'float',
            scene: this,
          });
        }
        this.speechBubble = {
          speaker: 'Frost Spirit',
          text: 'The Guardian is drawing energy from the Heart, disrupting Frostfall’s natural balance.',
        };
        return true;
      },
      { hideSprite: true }
    );

    // Shrine Trials
    this.addGroundRun('tile-frostfall-crystal', 1320, 520, 9);
    this.spawnSlime(1520, 480, 1360, 1840, 102);
    this.addInteractable('shrine-1', 1760, 464, 'crystal-tower-off', 'Restore Shrine Conduit', () => {
      const node = this.interactables.find((i) => i.id === 'shrine-1')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.trial = (this.counts.trial || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.moveFrostSpiritWithTeleport(1690, 502, 'heal', false);
      return true;
    });

    this.addGroundRun('tile-frostfall-crystal', 2040, 485, 10);
    this.shardsGroup.create(2160, 435, 'sui-shard');
    this.addInteractable('shrine-2', 2380, 429, 'crystal-tower-off', 'Complete Spirit Trial', () => {
      if (!this.flags.spokeSpirit || (this.counts.trial || 0) < 1) {
        this.flashHint('Speak with the Frost Spirit and restore the first shrine conduit first!');
        return false;
      }
      const node = this.interactables.find((i) => i.id === 'shrine-2')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.trial = (this.counts.trial || 0) + 1;
      this.objectiveCount = 4;
      this.moveFrostSpiritWithTeleport(2490, 468, 'cast', true);
      this.unlockExitPortal('The Frost Spirit opens a path to the Crystal Peaks!');
      return true;
    });

    this.addExitPortal(2580, 485, false);
  }

  private buildFrostfall3(tileKey: string) {
    // 3-3 — The Returning Cold
    this.counts = { tower: 0 };
    this.addGroundRun(tileKey, 0, 610, 9);
    this.spawnThawFox(75, 610, true);
    this.add.image(280, 520, 'waterfall-prop').setDepth(2);

    this.addGroundRun('tile-frostfall-crystal', 680, 565, 10);
    this.spawnSlime(880, 525, 720, 1200, 106);
    this.addInteractable('tower-1', 1140, 509, 'crystal-tower-off', 'Activate Crystal Tower', () => {
      const node = this.interactables.find((i) => i.id === 'tower-1')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.tower = (this.counts.tower || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      return true;
    });

    this.addMovingPlatform(1440, 540, 'tile-bridge', 0, 20, 0.0034, 0.5);
    this.addGroundRun('tile-frostfall-crystal', 1640, 520, 9);
    this.spawnSlime(1860, 480, 1680, 2140, 110);
    this.shardsGroup.create(1760, 465, 'sui-shard');
    this.addInteractable('tower-2', 2080, 464, 'crystal-tower-off', 'Activate Second Tower', () => {
      const node = this.interactables.find((i) => i.id === 'tower-2')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.tower = (this.counts.tower || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 2);
      this.flashHint('Frost halted! Claim the final Heart fragment inside the giant purple crystal.');
      return true;
    });

    this.addGroundRun('tile-frostfall-crystal', 2340, 520, 8);
    this.addInteractable('fragment-3', 2600, 472, 'heart-fragment', 'Claim Final Fragment', () => {
      if ((this.counts.tower || 0) < 2) {
        this.flashHint(`Activate both Crystal Towers (${this.counts.tower}/2) to stop the spreading frost!`);
        return false;
      }
      this.objectiveCount = 4;
      this.speechBubble = {
        speaker: 'Crystal Peaks',
        text: 'Lofi finds the final fragment inside a giant purple crystal.',
      };
      this.lockForEnding();
      this.time.delayedCall(1250, () => this.finishRun(true));
      return true;
    });
  }

  private buildFrostfall4(tileKey: string) {
    // 3-4 — The Guardian's Domain
    this.counts = { seal: 0 };
    this.addGroundRun(tileKey, 0, 610, 8);
    this.spawnThawFox(75, 610, true);
    this.spawnFrostSpirit(250, 588);
    this.speechBubble = {
      speaker: 'Frost Spirit',
      text: 'The last Yeti elders hid you in a protective chamber, hoping you would restore the Heart.',
    };

    this.addInteractable('seal-1', 380, 565, 'crystal-tower-off', 'Activate Fragment I', () => {
      const node = this.interactables.find((i) => i.id === 'seal-1')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.seal = (this.counts.seal || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      if (this.frostSpirit && this.frostSpiritCtrl) {
        this.frostSpiritCtrl.setFacingLeft(false);
        this.frostSpiritCtrl.setState('heal', {
          force: true,
          nowMs: this.time.now,
          lockDurationMs: 1100,
          revertToState: 'float',
          scene: this,
        });
      }
      return true;
    });

    this.addGroundRun(tileKey, 640, 560, 10);
    this.spawnSlime(900, 520, 680, 1220, 112);
    this.addInteractable('seal-2', 1160, 514, 'crystal-tower-off', 'Activate Fragment II', () => {
      const node = this.interactables.find((i) => i.id === 'seal-2')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.seal = (this.counts.seal || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      return true;
    });

    this.addGroundRun(tileKey, 1400, 530, 11);
    this.spawnSpikes(1480, 530, 1);
    this.shardsGroup.create(1700, 475, 'sui-shard');
    this.addInteractable('seal-3', 1940, 484, 'crystal-tower-off', 'Activate Fragment III', () => {
      const node = this.interactables.find((i) => i.id === 'seal-3')!;
      node.sprite.setTexture('crystal-tower-on');
      this.counts.seal = (this.counts.seal || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.moveFrostSpiritWithTeleport(2470, 520, 'cast', false);
      return true;
    });

    // Fortress Entrance Gate
    this.addGroundRun(tileKey, 2240, 540, 9);
    this.addInteractable('unlock-fortress', 2580, 456, 'portal-arch', 'Unlock Fortress', () => {
      if ((this.counts.seal || 0) < 3) {
        this.flashHint(`Activate all 3 Fragment seals (${this.counts.seal}/3) first!`);
        return false;
      }
      this.objectiveCount = 4;
      if (this.frostSpirit && this.frostSpiritCtrl) {
        this.frostSpiritCtrl.setState('disappear', { force: true, nowMs: this.time.now });
        this.tweens.add({
          targets: this.frostSpirit,
          alpha: 0,
          duration: 600,
        });
      }
      this.speechBubble = {
        speaker: 'The Guardian',
        text: 'You have travelled far, little Yeti. But this is where your journey ends.',
      };
      this.lockForEnding();
      this.time.delayedCall(1600, () => this.finishRun(true));
      return true;
    });
  }

  private buildFrostfall5(tileKey: string) {
    // 3-5 — The Last Guardian (3-Phase Final Boss)
    this.addGroundRun(tileKey, 0, 610, 7);
    this.spawnThawFox(75, 610, true);

    // Fortress Heart of Winter Arena
    this.addGroundRun(tileKey, 560, 590, 24); // 560..2096
    this.addOneWayGroundRun(tileKey, 740, 475, 4); // left arena perch
    this.addOneWayGroundRun(tileKey, 1540, 475, 4); // right arena perch

    // Heart of Winter suspended above ancient structure
    const heartOrb = this.add.image(1260, 320, 'heart-of-winter').setDepth(7);
    this.tweens.add({
      targets: heartOrb,
      y: 306,
      duration: 1200,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.spawnBoss(
      'boss-guardian',
      'The Guardian',
      6,
      1260,
      590,
      780,
      1780,
      125,
      'Phase 1: The Frozen Protector',
      'the-guardian'
    );
  }

  private handleGuardianPhaseTransition() {
    if (!this.boss) return;
    if (this.boss.hp === 4 && this.boss.phase === 1) {
      this.boss.phase = 2;
      this.boss.speed = 165;
      this.objectiveCount = 1;
      this.bossHud = {
        name: 'The Guardian',
        hp: this.boss.hp,
        maxHp: this.boss.maxHp,
        phaseLabel: 'Phase 2: The Ancient Power',
      };
      this.speechBubble = {
        speaker: 'Phase 2 — The Ancient Power',
        text: 'The arena shifts as the Guardian reveals its ancient strength!',
      };
      this.boss.controller?.setState('roar', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 800,
        revertToState: 'run',
        scene: this,
      });
      // Arena changes: spawn central crystal platforms (one-way so Lofi can pass underneath)
      const p1 = this.addOneWayPlatform(1120, 455, 'tile-frostfall-crystal');
      const p2 = this.addOneWayPlatform(1400, 455, 'tile-frostfall-crystal');
      this.phase2Platforms.push(p1, p2);
    } else if (this.boss.hp === 2 && this.boss.phase === 2) {
      this.boss.phase = 3;
      this.boss.speed = 195;
      this.objectiveCount = 2;
      this.bossHud = {
        name: 'The Guardian',
        hp: this.boss.hp,
        maxHp: this.boss.maxHp,
        phaseLabel: "Phase 3: The Heart's Last Light",
      };
      this.speechBubble = {
        speaker: 'Frost Spirit',
        text: "The fragments weaken the Guardian's connection to the Heart! Strike now!",
      };
      this.boss.sprite.setTint(0x67e8f9);
      this.boss.controller?.setState('barrier', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 800,
        revertToState: 'run',
        scene: this,
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* COLLECTIBLE & BOSS COMPLETION HANDLERS                             */
  /* ------------------------------------------------------------------ */
  private onItemCollected(node: CollectibleNode) {
    const id = this.launchData.levelId;
    if (id === 'frostpeak-1') {
      this.counts[node.tag] = (this.counts[node.tag] || 0) + 1;
      const gotFood = Math.min(3, this.counts.food || 0);
      const gotWood = Math.min(3, this.counts.wood || 0);
      if (gotFood === 3 && gotWood === 3) {
        this.objectiveCount = Math.max(this.objectiveCount, 2);
        this.flashHint('Food & wood gathered! Head right to build your basic shelter.');
      } else {
        this.objectiveCount = Math.max(this.objectiveCount, gotFood + gotWood >= 3 ? 1 : 0);
        this.flashHint(`Berries: ${gotFood}/3 • Wood: ${gotWood}/3`);
      }
    } else if (id === 'frostpeak-2') {
      this.counts.mat = (this.counts.mat || 0) + 1;
      if (this.counts.mat >= 3) {
        this.objectiveCount = Math.min(4, this.objectiveCount + 1);
        this.flashHint('Materials gathered! Restore the broken fireplace ahead.');
      } else {
        this.flashHint(`Forest materials: ${this.counts.mat}/3`);
      }
    } else if (id === 'frostpeak-3') {
      this.counts.page = (this.counts.page || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      if (this.counts.page >= 2) {
        this.flashHint('All missing journal pages found!');
      } else {
        this.flashHint(`Journal pages: ${this.counts.page}/2`);
      }
    } else if (id === 'tundra-1') {
      this.counts.repair = (this.counts.repair || 0) + 1;
      this.objectiveCount = Math.min(3, this.counts.repair);
      this.flashHint(`Raft repair materials: ${this.counts.repair}/3`);
    } else if (id === 'tundra-2') {
      this.flags.journal = true;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      this.flashHint("Found the captain's journal! Restore the ship mechanisms.");
    } else if (id === 'tundra-4') {
      this.counts.record = (this.counts.record || 0) + 1;
      this.objectiveCount = Math.min(4, this.objectiveCount + 1);
      if (this.counts.record >= 2) {
        this.flashHint('Yeti elder records recovered! Unlock the central chamber.');
      } else {
        this.flashHint(`Hidden records: ${this.counts.record}/2`);
      }
    }
  }

  private onBossDefeated() {
    if (!this.boss) return;
    this.boss.defeated = true;
    const bx = this.boss.sprite.x;
    const fy = this.boss.floorY;
    this.boss.sprite.setVelocity(0, 0);
    if (this.boss.sprite.body) {
      (this.boss.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    }
    if (this.boss.controller) {
      this.boss.controller.setState('defeat', { force: true });
      this.boss.sprite.setScale(this.boss.controller.getBaseScale());
      this.tweens.add({
        targets: this.boss.sprite,
        alpha: 0,
        delay: 750,
        duration: 500,
        onComplete: () => {
          if (this.boss?.sprite.active) this.boss.sprite.destroy();
        },
      });
    } else {
      this.tweens.add({
        targets: this.boss.sprite,
        alpha: 0,
        scale: 0.6,
        duration: 600,
        onComplete: () => {
          if (this.boss?.sprite.active) this.boss.sprite.destroy();
        },
      });
    }
    this.bossHud = null;
    this.projectilesGroup.clear(true, true);

    const id = this.launchData.levelId;
    if (id === 'frostpeak-5') {
      this.objectiveCount = 1;
      this.flashHint('Frostpeak Sentinel defeated! Collect the Ancient Map!');
      this.addInteractable('ancient-map', bx, fy - 24, 'ancient-map', 'Claim Ancient Map', () => {
        this.objectiveCount = 2;
        this.speechBubble = {
          speaker: 'Ending Cinematic',
          text: 'An ancient map reveals Frozen Tundra... A mysterious ship is visible in the distance.',
        };
        this.lockForEnding();
        this.time.delayedCall(1400, () => this.finishRun(true));
        return true;
      });
    } else if (id === 'tundra-5') {
      this.objectiveCount = 1;
      this.flashHint('Tundra Behemoth overcome! Reach the Ancient Vessel on the right!');
      this.addInteractable('ancient-vessel', 1940, fy - 46, 'ancient-vessel', 'Repair & Set Sail', () => {
        this.objectiveCount = 2;
        this.speechBubble = {
          speaker: 'Ending Cinematic',
          text: 'Frostfall appears beyond the storm, with green land, waterfalls and purple crystals.',
        };
        this.lockForEnding();
        this.time.delayedCall(1500, () => this.finishRun(true));
        return true;
      });
    } else if (id === 'frostfall-5') {
      this.objectiveCount = 3;
      this.flashHint('The Guardian is defeated! Restore the Heart of Winter!');
      this.addInteractable('restore-heart', 1260, fy - 38, 'heart-of-winter', 'Restore Heart of Winter', () => {
        this.objectiveCount = 4;
        // Closing cinematic transformation in-scene!
        if (this.snowEmitter) this.snowEmitter.stop();
        this.bgImage?.setTexture('bg-story');
        this.bgImage?.clearTint();
        for (const fx of [1020, 1120, 1200, 1340, 1440]) {
          this.add.image(fx, fy - 16, 'flower-bloom').setDepth(8);
        }
        this.speechBubble = {
          speaker: 'The Last Yeti',
          text: 'The world is no longer frozen. But the journey is not over.',
        };
        this.lockForEnding();
        this.time.delayedCall(1800, () => this.finishRun(true));
        return true;
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* INTERACT & UPDATE LOOP                                             */
  /* ------------------------------------------------------------------ */
  protected isSpotSafeForCheckpoint(px: number, footY: number): boolean {
    if (!this.projectilesGroup) return true;
    for (const child of this.projectilesGroup.getChildren()) {
      const proj = child as Phaser.Physics.Arcade.Sprite;
      if (!proj.active) continue;
      if (Math.abs(proj.x - px) < 110 && Math.abs(proj.y - footY) < 95) {
        return false;
      }
    }
    return true;
  }

  protected onInteractPressed() {
    if (this.runEnded || this.endingLocked) return;
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const sampleY = pBody.bottom - 36;

    // 1. Check nearby interactables
    for (const node of this.interactables) {
      if (node.done) continue;
      const dist = Phaser.Math.Distance.Between(this.player.x, sampleY, node.x, node.y);
      if (dist < 110) {
        const succeeded = node.onTrigger();
        if (succeeded && !node.done) {
          this.markInteractDone(node);
          this.pushHud(true);
        } else if (succeeded) {
          this.pushHud(true);
        }
        return;
      }
    }

    // 2. Hint player to push the wooden crate onto the glowing rune (no E/USE bypass)
    if (!this.gateUnlocked && this.runeSwitch && this.runeCallback) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        pBody.bottom - 24,
        this.runeSwitch.x,
        this.runeSwitch.y
      );
      if (dist < 105) {
        this.flashHint('Push the wooden crate onto the glowing rune to unlock the gate!');
      }
    }
  }

  protected updateSceneSpecific(time: number) {
    // Safe ground checkpoints are tracked dynamically in BasePlatformScene (never landing on spikes, abyss, or active projectiles).

    // Crate on rune pad auto-trigger
    if (!this.gateUnlocked && this.crate && this.runeSwitch && this.runeCallback) {
      const d = Phaser.Math.Distance.Between(
        this.crate.x,
        this.crate.y,
        this.runeSwitch.x,
        this.runeSwitch.y
      );
      if (d < 56) {
        this.runeCallback();
        this.pushHud(true);
      }
    }

    // Moving platforms
    for (const mp of this.movingPlatforms) {
      const targetX = mp.baseX + Math.sin(time * mp.speed + mp.phase) * mp.ampX;
      const targetY = mp.baseY + Math.sin(time * mp.speed + mp.phase) * mp.ampY;
      const body = mp.sprite.body as Phaser.Physics.Arcade.Body;
      body.setVelocity((targetX - mp.sprite.x) * 8, (targetY - mp.sprite.y) * 8);
    }

    // AI Story Companion: Thaw Fox gently follows Lofi
    if (this.thawFox && this.thawFoxActive) {
      const targetX = this.player.x + (this.player.flipX ? 62 : -62);
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const targetY = pBody.bottom;
      const dx = targetX - this.thawFox.x;
      const dy = targetY - this.thawFoxBaseY;
      this.thawFox.x += dx * 0.08;
      this.thawFoxBaseY += dy * 0.12;

      if (this.thawFoxCtrl) {
        const moveDist = Math.abs(dx);
        const airDist = Math.abs(dy);
        const onGround = pBody.blocked.down || pBody.touching.down;
        if (!this.thawFoxCtrl.isLocked(time)) {
          if (moveDist > 6) {
            this.thawFoxCtrl.setFacingLeft(dx < 0);
          } else {
            this.thawFoxCtrl.setFacingLeft(this.player.flipX);
          }

          if (!onGround && airDist > 24) {
            this.thawFoxCtrl.setState('jump', { nowMs: time });
          } else if (moveDist > 85) {
            this.thawFoxCtrl.setState('run', { nowMs: time });
          } else if (moveDist > 14) {
            this.thawFoxCtrl.setState('walk', { nowMs: time });
          } else {
            this.thawFoxCtrl.setState('sit', { nowMs: time });
          }
        }
        // Real multi-frame walk/run/sit loops already contain natural stride bob & tail sway
        this.thawFox.y = this.thawFoxBaseY;
      } else {
        this.thawFox.y = this.thawFoxBaseY - 18 + Math.sin(time * 0.01) * 0.35;
        this.thawFox.setFlipX(this.player.x < this.thawFox.x);
      }
    }

    // Boss AI & projectiles
    if (this.boss && !this.boss.defeated) {
      const b = this.boss;
      const bBody = b.sprite.body as Phaser.Physics.Arcade.Body;
      const movePaused = time < b.pauseMoveUntil;

      if (movePaused) {
        b.sprite.setVelocityX(0);
      } else if (b.sprite.x <= b.minX) {
        b.sprite.setVelocityX(Math.abs(b.speed));
        if (!b.controller) b.sprite.setFlipX(false);
      } else if (b.sprite.x >= b.maxX) {
        b.sprite.setVelocityX(-Math.abs(b.speed));
        if (!b.controller) b.sprite.setFlipX(true);
      } else if (Math.abs(bBody.velocity.x) < 10) {
        const resumeDir = this.player.x < b.sprite.x ? -1 : 1;
        b.sprite.setVelocityX(resumeDir * Math.abs(b.speed));
        if (!b.controller) b.sprite.setFlipX(resumeDir < 0);
      }

      if (b.controller) {
        if (!b.controller.isLocked(time)) {
          if (movePaused) {
            b.controller.setFacingLeft(this.player.x < b.sprite.x);
            b.controller.setState('idle', { nowMs: time });
          } else {
            b.controller.setFacingLeft(bBody.velocity.x < 0);
            b.controller.setState(b.speed >= 155 ? 'run' : 'walk', { nowMs: time });
          }
        }
        b.sprite.setScale(b.controller.getBaseScale());
      }

      if (time >= b.nextAttackAt) {
        const cooldown = b.phase === 3 ? 1650 : b.phase === 2 ? 2000 : 2500;
        b.nextAttackAt = time + cooldown;
        b.pauseMoveUntil = Math.max(b.pauseMoveUntil, time + 360);
        b.sprite.setVelocityX(0);
        const dir = this.player.x < b.sprite.x ? -1 : 1;
        if (b.controller) {
          b.controller.setFacingLeft(dir < 0);
          b.controller.setState(this.pickBossAttackState(b), {
            force: true,
            nowMs: time,
            lockDurationMs: 520,
            revertToState: b.speed >= 155 ? 'run' : 'walk',
            scene: this,
          });
        }
        soundFx.bossCast();
        const proj = this.projectilesGroup.create(
          b.sprite.x + dir * 40,
          b.floorY - 46,
          'ice-projectile'
        ) as Phaser.Physics.Arcade.Sprite;
        proj.setDepth(9);
        proj.setVelocityX(dir * (b.phase >= 2 ? 310 : 245));
        this.time.delayedCall(3400, () => {
          if (!this.runEnded && proj.active) proj.destroy();
        });
      }
    }

    // Clean up any projectiles leaving the world bounds
    for (const child of this.projectilesGroup.getChildren()) {
      const proj = child as Phaser.Physics.Arcade.Sprite;
      if (proj.active && (proj.x < -80 || proj.x > this.worldWidth + 80)) {
        proj.destroy();
      }
    }
  }
}
