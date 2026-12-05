import Phaser from 'phaser';
import { getLevelById } from '../data/levels';
import { soundFx } from '../utils/audio';
import { BasePlatformScene } from './BasePlatformScene';

export class StoryScene extends BasePlatformScene {
  private crate!: Phaser.Physics.Arcade.Sprite;
  private runeSwitch!: Phaser.GameObjects.Image;
  private iceGate!: Phaser.Physics.Arcade.Sprite;
  private gateColliders: Phaser.Physics.Arcade.Collider[] = [];
  private ancientCrystal!: Phaser.Physics.Arcade.Sprite;
  private gateUnlocked = false;

  constructor() {
    super({ key: 'StoryScene' });
  }

  public preload() {
    this.preloadLofiAssets();
    if (!this.textures.exists('bg-story')) {
      this.load.image('bg-story', '/src/assets/images/story_day_backdrop_1796431188511.jpg');
    }
  }

  public create() {
    const levelCfg = getLevelById(this.launchData.levelId);
    this.worldWidth = 2800;
    this.worldHeight = 720;
    this.objectiveTotal = 1;
    this.objectiveCount = 0;
    this.objectiveLabel = levelCfg.objectiveTitle || 'Find the Ancient Crystal';
    this.lastCheckpoint = { x: 110, y: 495 };
    this.gateUnlocked = false;
    this.gateColliders = [];

    this.setupCommonWorld('bg-story', 'tile-snow-day');
    this.flashHint(
      `${levelCfg.code}: ${levelCfg.title} — Push the crate onto the blue Rune Pad (or press E / HELP near it)!`
    );
  }

  protected buildLevel(tileKey: string) {
    const levelCfg = getLevelById(this.launchData.levelId);
    const speedBonus = Math.min(45, Math.max(0, levelCfg.recommendedPower - 1) * 4);

    // 1. Starting cliff & upper ledge (120px rise, comfortably within ~154px jump)
    this.addGroundRun(tileKey, 0, 610, 8); // 0..512
    this.addGroundRun(tileKey, 256, 490, 3); // mid step
    this.add.image(155, 578, 'wood-sign').setDepth(4);
    this.spawnCoinArc(285, 440, 3, 44);

    // 2. Frost pit gap -> Plaza with slime #1 + Sui Shard bonus ledge (120px rise)
    this.addGroundRun(tileKey, 640, 610, 9); // 640..1216
    this.addGroundRun(tileKey, 820, 490, 3); // high bonus platform
    this.shardsGroup.create(915, 440, 'sui-shard');
    this.spawnSlime(920, 570, 720, 1140, 85 + speedBonus);
    this.spawnSpikes(690, 610, 1);

    // 3. Puzzle Courtyard: Crate + Rune Switch + Ice Gate Barrier
    this.addGroundRun(tileKey, 1320, 560, 12); // 1320..2088
    // Crate bumper stops on courtyard edges so crate cannot fall into abyss
    const crateLeftStopper = this.add.rectangle(1332, 535, 16, 48, 0x38bdf8, 0);
    const crateRightStopper = this.add.rectangle(2076, 535, 16, 48, 0x38bdf8, 0);
    this.physics.add.existing(crateLeftStopper, true);
    this.physics.add.existing(crateRightStopper, true);

    this.crate = this.physics.add.sprite(1510, 520, 'crate');
    this.crate.setDepth(9);
    this.crate.setDragX(520);
    this.crate.setMaxVelocity(175, 650);
    this.crate.setBounce(0.05);
    this.physics.add.collider(this.crate, this.groundGroup);
    this.physics.add.collider(this.crate, crateLeftStopper);
    this.physics.add.collider(this.crate, crateRightStopper);
    this.physics.add.collider(this.player, this.crate, () => {
      const inputDir = this.getHorizontalInputDir();
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const cBody = this.crate.body as Phaser.Physics.Arcade.Body;
      const verticalOverlap = pBody.bottom > cBody.top + 6 && pBody.top < cBody.bottom - 4;
      const pushingRight = inputDir > 0 && this.player.x < this.crate.x;
      const pushingLeft = inputDir < 0 && this.player.x > this.crate.x;
      if (verticalOverlap && (pushingRight || pushingLeft)) {
        cBody.setVelocityX(inputDir * 145);
      }
    });

    // Rune switch pad at x=1825
    this.runeSwitch = this.add.image(1825, 551, 'rune-off').setDepth(6);

    // Tall Ice Gate barrier blocking castle path at x=1980 (bottom flush at y=560)
    this.iceGate = this.physics.add.sprite(1980, 468, 'ice-gate');
    this.iceGate.setImmovable(true);
    (this.iceGate.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.iceGate.setDepth(8);
    this.gateColliders.push(
      this.physics.add.collider(this.player, this.iceGate),
      this.physics.add.collider(this.crate, this.iceGate)
    );

    this.spawnCoinArc(1610, 505, 4, 46);

    // 4. Castle Courtyard & Ancient Crystal Shrine
    this.addGroundRun(tileKey, 2140, 560, 10); // 2140..2780
    this.addGroundRun(tileKey, 2240, 445, 3);
    this.spawnSlime(2360, 515, 2220, 2540, 98 + speedBonus);
    this.spawnCoinArc(2275, 395, 3, 44);

    // Castle Portal Arch (116x168 bottom flush at y=560) + Radiant Ancient Crystal
    this.add.image(2660, 476, 'portal-arch').setDepth(4);
    this.ancientCrystal = this.physics.add.sprite(2660, 492, 'ancient-crystal');
    (this.ancientCrystal.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.ancientCrystal.setDepth(9);
    this.tweens.add({
      targets: this.ancientCrystal,
      y: 476,
      duration: 900,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.physics.add.overlap(this.player, this.ancientCrystal, () => {
      if (this.runEnded) return;
      this.objectiveCount = 1;
      this.ancientCrystal.destroy();
      this.finishRun(true);
    });
  }

  private unlockGate() {
    if (this.gateUnlocked) return;
    this.gateUnlocked = true;
    this.runeSwitch.setTexture('rune-on');
    soundFx.interact();
    this.triggerActionCelebration(380);
    this.lastCheckpoint = { x: 1860, y: 445 };
    this.flashHint('Rune Activated! The Castle Ice Barrier has opened!');
    this.gateColliders.forEach((col) => col.destroy());
    this.gateColliders = [];
    if (this.iceGate.body) {
      (this.iceGate.body as Phaser.Physics.Arcade.Body).enable = false;
    }
    this.tweens.add({
      targets: this.iceGate,
      y: 300,
      alpha: 0,
      duration: 520,
      ease: 'Power2',
      onComplete: () => {
        if (this.iceGate.active) this.iceGate.destroy();
      },
    });
  }

  protected onInteractPressed() {
    if (this.gateUnlocked) {
      soundFx.click();
      this.flashHint('Ice Gate is open! Head right to claim the Ancient Crystal!');
      return;
    }
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const dist = Phaser.Math.Distance.Between(
      this.player.x,
      pBody.bottom - 24,
      this.runeSwitch.x,
      this.runeSwitch.y
    );
    if (dist < 100) {
      this.unlockGate();
    } else {
      soundFx.click();
      this.flashHint('Push the crate onto the blue Rune Pad, or press E / HELP near it!');
    }
  }

  protected updateSceneSpecific() {
    // Checkpoint progression
    if (this.player.x > 1360 && this.lastCheckpoint.x < 1360) {
      this.lastCheckpoint = { x: 1380, y: 445 };
    }

    if (!this.gateUnlocked && this.crate && this.runeSwitch) {
      const crateDist = Phaser.Math.Distance.Between(
        this.crate.x,
        this.crate.y,
        this.runeSwitch.x,
        this.runeSwitch.y
      );
      if (crateDist < 48) {
        this.unlockGate();
      }
    }
  }
}
