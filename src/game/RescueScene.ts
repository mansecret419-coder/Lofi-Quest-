import Phaser from 'phaser';
import { getLevelById } from '../data/levels';
import { soundFx } from '../utils/audio';
import { BasePlatformScene } from './BasePlatformScene';

interface VillagerCage {
  id: number;
  x: number;
  y: number;
  cage: Phaser.GameObjects.Image;
  villager: Phaser.GameObjects.Image;
  alertTag: Phaser.GameObjects.Text;
  rescued: boolean;
  speaker: string;
  plea: string;
}

export class RescueScene extends BasePlatformScene {
  private cages: VillagerCage[] = [];
  private swayingBridge: Phaser.Physics.Arcade.Sprite[] = [];
  private exitPortal!: Phaser.Physics.Arcade.Sprite;
  private exitUnlocked = false;

  constructor() {
    super({ key: 'RescueScene' });
  }

  public preload() {
    this.preloadLofiAssets();
    if (!this.textures.exists('bg-rescue')) {
      this.load.image('bg-rescue', '/src/assets/images/rescue_night_backdrop_1796431188976.jpg');
    }
  }

  public create() {
    const levelCfg = getLevelById(this.launchData.levelId);
    this.worldWidth = 3000;
    this.worldHeight = 720;
    this.objectiveTotal = 3;
    this.objectiveCount = 0;
    this.objectiveLabel = levelCfg.objectiveTitle || 'Rescue 3 Villagers';
    this.lastCheckpoint = { x: 110, y: 495 };
    this.cages = [];
    this.swayingBridge = [];
    this.exitUnlocked = false;

    this.setupCommonWorld('bg-rescue', 'tile-snow-night');
    this.flashHint(
      `${levelCfg.code}: ${levelCfg.title} — Press E / HELP near each cage to rescue 3 Villagers!`
    );
  }

  protected buildLevel(tileKey: string) {
    // 1. Entry cliff with directional sign
    this.addGroundRun(tileKey, 0, 610, 6); // 0..384
    this.add.image(210, 578, 'wood-sign').setDepth(4);
    this.spawnCoinArc(160, 540, 3, 44);

    // 2. Swaying Rope Bridge across icy chasm (x=410..760)
    const bridgePositions = [435, 555, 675];
    bridgePositions.forEach((bx, idx) => {
      const plank = this.physics.add.sprite(bx, 608, 'tile-bridge');
      plank.setImmovable(true);
      (plank.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      plank.setData('baseY', 608);
      plank.setData('phase', idx * 1.3);
      plank.setDepth(6);
      this.physics.add.collider(this.player, plank);
      this.swayingBridge.push(plank);
    });
    this.spawnCoinArc(475, 545, 4, 52);

    const levelCfg = getLevelById(this.launchData.levelId);
    const speedBonus = Math.min(45, Math.max(0, levelCfg.recommendedPower - 5) * 4);

    // 3. First Guard Bastion + Villager #1
    this.addGroundRun(tileKey, 790, 610, 8); // 790..1302
    this.spawnSlime(950, 570, 820, 1210, 88 + speedBonus);
    this.createCage(1, 1140, 573, 'Scout Pip', 'Free them, my guy! They need your help!');

    // 4. Central Ruined Watchtower + Villager #2 (115px rise, cleanly reachable without slime bounce)
    this.addGroundRun(tileKey, 1390, 570, 9); // 1390..1966
    this.addGroundRun(tileKey, 1520, 455, 5); // elevated tower platform
    this.spawnSpikes(1430, 570, 1);
    this.spawnSlime(1740, 530, 1540, 1910, 96 + speedBonus);
    this.shardsGroup.create(1570, 405, 'sui-shard');
    this.createCage(2, 1740, 418, 'Builder Mara', 'Watch the shadow slimes below!');

    // 5. Far Cliff Prison + Villager #3
    this.addGroundRun(tileKey, 2070, 590, 13); // 2070..2902
    this.spawnSpikes(2130, 590, 1);
    this.spawnSlime(2320, 550, 2210, 2560, 102 + speedBonus);
    this.spawnCoinArc(2260, 495, 4, 46);
    this.createCage(3, 2490, 553, 'Elder Bram', 'Unlock the cage with E or HELP!');

    // 6. Moonlit Escape Portal (activates once 3/3 rescued; bottom flush at y=590)
    this.exitPortal = this.physics.add.sprite(2805, 506, 'portal-arch');
    (this.exitPortal.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    this.exitPortal.setAlpha(0.38);
    this.exitPortal.setDepth(5);

    this.physics.add.overlap(this.player, this.exitPortal, () => {
      if (this.exitUnlocked && !this.runEnded) {
        this.finishRun(true);
      }
    });
  }

  private createCage(id: number, x: number, y: number, speaker: string, plea: string) {
    const villager = this.add.image(x, y + 8, 'villager').setDepth(6);
    const cage = this.add.image(x, y, 'cage-locked').setDepth(7);
    const alertTag = this.add
      .text(x, y - 54, '!', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#091529',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(12);

    this.tweens.add({
      targets: alertTag,
      y: y - 62,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });

    this.cages.push({
      id,
      x,
      y,
      cage,
      villager,
      alertTag,
      rescued: false,
      speaker,
      plea,
    });
  }

  protected onInteractPressed() {
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const sampleY = pBody.bottom - 36;
    for (const c of this.cages) {
      if (c.rescued) continue;
      const dist = Phaser.Math.Distance.Between(this.player.x, sampleY, c.x, c.y);
      if (dist < 105) {
        c.rescued = true;
        c.cage.setTexture('cage-open');
        c.alertTag.setText('FREED!');
        c.alertTag.setColor('#6ee7b7');
        this.objectiveCount += 1;
        this.coinsCollected += 35;
        this.lastCheckpoint = { x: c.x - 40, y: c.y - 75 };
        this.triggerActionCelebration(420);
        soundFx.rescue();

        this.tweens.add({
          targets: c.villager,
          y: c.villager.y - 16,
          duration: 240,
          yoyo: true,
          repeat: 2,
        });

        this.speechBubble = {
          speaker: c.speaker,
          text:
            this.objectiveCount >= this.objectiveTotal
              ? 'All villagers are safe! Head to the Moonlit Escape Portal!'
              : 'Thank you, Lofi! Please save the rest of us!',
        };

        if (this.objectiveCount >= this.objectiveTotal) {
          this.exitUnlocked = true;
          this.exitPortal.setAlpha(1);
          this.flashHint('3/3 Villagers Rescued! Enter the glowing Moonlit Exit Portal on the right!');
        } else {
          this.flashHint(`Villager Rescued! (${this.objectiveCount}/${this.objectiveTotal}) +35 Coins`);
        }
        this.pushHud(true);
        return;
      }
    }

    soundFx.click();
    this.flashHint(
      this.objectiveCount >= this.objectiveTotal
        ? 'All 3 Villagers Rescued! Head right into the Moonlit Exit Portal!'
        : `Stand close to a locked cage, then press E / HELP! (${this.objectiveCount}/${this.objectiveTotal} freed)`
    );
  }

  protected updateSceneSpecific(time: number) {
    // Swaying bridge planks motion via Arcade velocity so rider maintains solid ground contact
    this.swayingBridge.forEach((plank) => {
      const baseY = plank.getData('baseY') as number;
      const phase = plank.getData('phase') as number;
      const targetY = baseY + Math.sin(time * 0.0028 + phase) * 9;
      const plankBody = plank.body as Phaser.Physics.Arcade.Body;
      plankBody.setVelocityY((targetY - plank.y) * 10);
    });

    // Checkpoint milestones (groundTopY - 110 for tall Lofi feet clearance)
    if (this.player.x > 820 && this.lastCheckpoint.x < 820) {
      this.lastCheckpoint = { x: 840, y: 495 };
    }
    if (this.player.x > 1420 && this.lastCheckpoint.x < 1420) {
      this.lastCheckpoint = { x: 1460, y: 455 };
    }
    if (this.player.x > 2100 && this.lastCheckpoint.x < 2100) {
      this.lastCheckpoint = { x: 2110, y: 475 };
    }

    // Proximity comic speech bubble
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const sampleY = pBody.bottom - 36;
    let activeNear: VillagerCage | null = null;
    for (const c of this.cages) {
      if (!c.rescued && Phaser.Math.Distance.Between(this.player.x, sampleY, c.x, c.y) < 180) {
        activeNear = c;
        break;
      }
    }
    if (activeNear) {
      this.speechBubble = {
        speaker: activeNear.speaker,
        text: activeNear.plea,
      };
    } else if (this.speechBubble && this.objectiveCount < this.objectiveTotal) {
      // Clear speech bubble once player walks away unless all rescued
      const nearAny = this.cages.some(
        (c) => Phaser.Math.Distance.Between(this.player.x, sampleY, c.x, c.y) < 215
      );
      if (!nearAny) {
        this.speechBubble = null;
      }
    }
  }
}
