import Phaser from 'phaser';
import {
  CHRISTMAS_EVENT_ARENA,
  CHRISTMAS_EVENT_CLUES,
  CHRISTMAS_EVENT_FLOOR_Y,
  CHRISTMAS_EVENT_GIFTS,
  CHRISTMAS_EVENT_SCENES,
  CHRISTMAS_EVENT_WORLD_HEIGHT,
  CHRISTMAS_EVENT_WORLD_WIDTH,
  ChristmasEventSceneNumber,
  getSceneForX,
} from '../data/christmasEvent';
import { PlayerCosmetic } from '../types/game';
import { soundFx } from '../utils/audio';
import { CharacterAnimState, CharacterAssetId, getCharacterSpec, preloadCharacterAtlases } from '../utils/characterAssets';
import { LOFI_GAMEPLAY_FRAMES } from '../utils/lofiSprites';
import { CharacterAnimationController, registerCharacterAnimations } from './characterAnimator';
import { buildThawFoxFramesFromSheet, generateChristmasEventTextures } from './ChristmasEventTextures';

export interface ChristmasTouchInput {
  left: boolean;
  right: boolean;
  jump: boolean;
  interact: boolean;
}

export interface ChristmasBossHud {
  name: string;
  phaseLabel: string;
  hp: number;
  maxHp: number;
  accent: 'cyan' | 'violet';
  telegraphing?: boolean;
}

export interface ChristmasEventHudSnapshot {
  sceneNumber: ChristmasEventSceneNumber;
  sceneTitle: string;
  sceneSubtitle: string;
  hearts: number;
  maxHearts: number;
  cluesFound: string[];
  cluesTotal: number;
  giftsFound: number;
  giftsTotal: number;
  sentinelDefeated: boolean;
  behemothDefeated: boolean;
  santaFreed: boolean;
  cageUnlocked: boolean;
  bannerText: string | null;
  dialogue: { speaker: string; text: string } | null;
  bossHud: ChristmasBossHud | null;
  nearPrompt: string | null;
  elapsedSec: number;
  paused: boolean;
  ended: boolean;
}

export interface ChristmasEventResult {
  won: boolean;
  reason?: string;
  durationSec: number;
  cluesFound: string[];
  giftsFound: number;
  sentinelDefeated: boolean;
  behemothDefeated: boolean;
  santaFreed: boolean;
}

export interface ChristmasEventLaunchData {
  cosmetic: PlayerCosmetic;
  initialScene: ChristmasEventSceneNumber;
  initialCluesFound?: string[];
  touchInput: ChristmasTouchInput;
  callbacks: {
    onHudUpdate: (snapshot: ChristmasEventHudSnapshot) => void;
    onSceneReached: (scene: ChristmasEventSceneNumber, cluesFound: string[]) => void;
    onRunComplete: (result: ChristmasEventResult) => void;
    onTogglePauseRequest: () => void;
    onReunionTrigger: () => void;
  };
}

interface FoxEnemy {
  sprite: Phaser.Physics.Arcade.Sprite;
  minX: number;
  maxX: number;
  speed: number;
  defeated: boolean;
  animTimer: number;
  animStep: number;
  elevated: boolean;
}

interface CollapsingPlatform {
  sprite: Phaser.Physics.Arcade.Sprite;
  baseX: number;
  baseY: number;
  state: 'solid' | 'shaking' | 'gone';
  stateUntil: number;
}

interface SwingingMace {
  pivotX: number;
  pivotY: number;
  length: number;
  ampRad: number;
  speed: number;
  phase: number;
  angle: number;
  chainLine: Phaser.GameObjects.Graphics;
  ball: Phaser.GameObjects.Image;
}

interface ActiveBoss {
  id: CharacterAssetId;
  name: string;
  phaseLabel: string;
  accent: 'cyan' | 'violet';
  sprite: Phaser.Physics.Arcade.Sprite;
  ctrl: CharacterAnimationController | null;
  hp: number;
  maxHp: number;
  minX: number;
  maxX: number;
  baseSpeed: number;
  defeated: boolean;
  sleeping: boolean;
  wakingUntil: number;
  nextActionAt: number;
  telegraphUntil: number;
  pendingAttack: 'melee' | 'slam' | 'projectile' | 'charge' | 'jump' | null;
  pendingAttackDir: -1 | 1;
  recoverUntil: number;
  attackCycle: number;
  chargingUntil: number;
  chargeDir: -1 | 1;
  lastAbilityHitIds: Set<string>;
  stompInvulnUntil: number;
  baseScale: number;
  telegraphRing: Phaser.GameObjects.Arc;
  zzzTimer: number;
  floorY: number;
}

export class ChristmasEventScene extends Phaser.Scene {
  private launchData!: ChristmasEventLaunchData;
  private player!: Phaser.Physics.Arcade.Sprite;
  private groundGroup!: Phaser.Physics.Arcade.StaticGroup;
  private iceGroundRanges: Array<{ minX: number; maxX: number; y: number }> = [];
  private oneWayGroup!: Phaser.Physics.Arcade.StaticGroup;
  private spikesGroup!: Phaser.Physics.Arcade.StaticGroup;
  private cratesGroup!: Phaser.Physics.Arcade.StaticGroup;
  private enemyProjectiles!: Phaser.Physics.Arcade.Group;

  private foxes: FoxEnemy[] = [];
  private collapsingPlatforms: CollapsingPlatform[] = [];
  private swingingMaces: SwingingMace[] = [];
  private gifts: Array<{ id: string; sprite: Phaser.Physics.Arcade.Sprite; collected: boolean }> = [];
  private clueNodes: Array<{
    id: string;
    x: number;
    y: number;
    title: string;
    speaker: string;
    dialogue: string;
    marker: Phaser.GameObjects.Text;
    scrollIcon: Phaser.GameObjects.Image;
    found: boolean;
  }> = [];

  private sentinel: ActiveBoss | null = null;
  private behemoth: ActiveBoss | null = null;
  private behemothWakeAt: number | null = null;
  private scene1GateWall: Phaser.GameObjects.Rectangle | null = null;
  private scene1GateCollider: Phaser.Physics.Arcade.Collider | null = null;
  private scene1GateBanner: Phaser.GameObjects.Text | null = null;
  private scene1GateNoticeAt = 0;
  private arenaSealed = false;
  private arenaGateWall: Phaser.GameObjects.Rectangle | null = null;
  private arenaGateCollider: Phaser.Physics.Arcade.Collider | null = null;
  private cageBlocker: Phaser.GameObjects.Rectangle | null = null;
  private cageCollider: Phaser.Physics.Arcade.Collider | null = null;
  private santaCageSprite: Phaser.GameObjects.Image | null = null;
  private santaSprite: Phaser.GameObjects.Image | null = null;
  private cageMarker: Phaser.GameObjects.Text | null = null;
  private roarCueTriggered = false;
  private scene2ExitCueTriggered = false;
  private bossEncounterStarted = false;
  private phaseBStarted = false;
  private bgNight!: Phaser.GameObjects.Image;
  private bgLair!: Phaser.GameObjects.Image;
  private lairTint!: Phaser.GameObjects.Rectangle;

  private hearts = 3;
  private readonly maxHearts = 3;
  private currentSceneNumber: ChristmasEventSceneNumber = 1;
  private highestSceneReached: ChristmasEventSceneNumber = 1;
  private cluesFound = new Set<string>();
  private giftsFound = 0;
  private sentinelDefeated = false;
  private behemothDefeated = false;
  private santaFreed = false;
  private cageUnlocked = false;
  private checkpointPos = { x: 195, y: 470 };

  private isPaused = false;
  private pendingPaused: boolean | null = null;
  private worldReady = false;
  private ended = false;
  private startTimeMs = 0;
  private pausedAccumMs = 0;
  private pauseStartedMs = 0;
  private invulnUntil = 0;
  private hurtAnimUntil = 0;
  private jumpStartedAt = 0;
  private coyoteUntil = 0;
  private jumpBufferUntil = 0;
  private landUntil = 0;
  private wasGrounded = false;
  private prevVelY = 0;
  private runStep = 0;
  private runTimer = 0;
  private idleStep = 0;
  private idleTimer = 0;
  private fallStep = 0;
  private fallTimer = 0;
  private castSeq = 0;
  private foxAnimAvailable = false;

  private bannerText: string | null = null;
  private bannerRemainingMs = 0;
  private dialogue: { speaker: string; text: string } | null = null;
  private dialogueRemainingMs = 0;
  private nearPrompt: string | null = null;

  private lastTouch = {
    jump: false,
    interact: false,
  };
  private lastHudPushAt = 0;

  private cursors!: Phaser.Types.Input.Keyboard.CursorKeys;
  private keyA!: Phaser.Input.Keyboard.Key;
  private keyD!: Phaser.Input.Keyboard.Key;
  private keyW!: Phaser.Input.Keyboard.Key;
  private keyE!: Phaser.Input.Keyboard.Key;
  private keyF!: Phaser.Input.Keyboard.Key;
  private keySpace!: Phaser.Input.Keyboard.Key;
  private keyP!: Phaser.Input.Keyboard.Key;
  private keyEsc!: Phaser.Input.Keyboard.Key;

  constructor() {
    super({ key: 'ChristmasEventScene' });
  }

  public init(data: ChristmasEventLaunchData) {
    this.launchData = data;
    this.hearts = 3;
    this.currentSceneNumber = data.initialScene || 1;
    this.highestSceneReached = data.initialScene || 1;
    this.cluesFound = new Set<string>(
      data.initialScene > 1 && Array.isArray(data.initialCluesFound) ? data.initialCluesFound : []
    );
    this.giftsFound = 0;
    this.sentinelDefeated = false;
    this.behemothDefeated = false;
    this.santaFreed = false;
    this.cageUnlocked = false;
    const initialDef = CHRISTMAS_EVENT_SCENES[this.currentSceneNumber - 1];
    this.checkpointPos = { x: initialDef.spawnX, y: initialDef.spawnY };
    this.foxes = [];
    this.collapsingPlatforms = [];
    this.swingingMaces = [];
    this.gifts = [];
    this.clueNodes = [];
    this.iceGroundRanges = [];
    this.sentinel = null;
    this.behemoth = null;
    this.behemothWakeAt = null;
    this.scene1GateWall = null;
    this.scene1GateCollider = null;
    this.scene1GateBanner = null;
    this.scene1GateNoticeAt = 0;
    this.arenaSealed = false;
    this.arenaGateWall = null;
    this.arenaGateCollider = null;
    this.cageBlocker = null;
    this.cageCollider = null;
    this.roarCueTriggered = false;
    this.scene2ExitCueTriggered = false;
    this.bossEncounterStarted = false;
    this.phaseBStarted = false;
    this.isPaused = false;
    this.pendingPaused = null;
    this.worldReady = false;
    this.ended = false;
    this.invulnUntil = 0;
    this.hurtAnimUntil = 0;
    this.pausedAccumMs = 0;
    this.bannerText = null;
    this.bannerRemainingMs = 0;
    this.dialogue = null;
    this.dialogueRemainingMs = 0;
    this.nearPrompt = null;
    this.lastTouch = { jump: false, interact: false };
    this.lastHudPushAt = 0;
  }

  public preload() {
    for (const frame of LOFI_GAMEPLAY_FRAMES) {
      if (!this.textures.exists(frame.rawKey)) {
        this.load.image(frame.rawKey, frame.url);
      }
    }
    if (!this.textures.exists('xmas-bg-night')) {
      this.load.image('xmas-bg-night', '/src/assets/images/rescue_night_backdrop_1796431188976.jpg');
    }
    if (!this.textures.exists('xmas-thaw-fox-raw')) {
      this.load.image('xmas-thaw-fox-raw', '/src/assets/images/thaw_fox_frames_1798095408491.jpg');
    }
    preloadCharacterAtlases(this, ['frostpeak-sentinel', 'tundra-behemoth']);
  }

  public create() {
    generateChristmasEventTextures(this, this.launchData.cosmetic);
    this.foxAnimAvailable = buildThawFoxFramesFromSheet(this);

    this.physics.world.setBounds(0, 0, CHRISTMAS_EVENT_WORLD_WIDTH, CHRISTMAS_EVENT_WORLD_HEIGHT + 160);
    this.cameras.main.setBounds(0, 0, CHRISTMAS_EVENT_WORLD_WIDTH, CHRISTMAS_EVENT_WORLD_HEIGHT);

    // Seamless snowy moonlit mountain backdrop + cavern tint transition for Scene 3
    this.bgNight = this.add.image(640, 360, 'xmas-bg-night').setScrollFactor(0.12, 0).setDisplaySize(1480, 820).setDepth(-15);
    this.bgNight.setTint(0x93b8ff);
    this.bgLair = this.add.image(640, 360, 'xmas-bg-night').setScrollFactor(0.06, 0).setDisplaySize(1480, 820).setDepth(-14);
    this.bgLair.setTint(0x1f2d6b).setAlpha(0);
    this.lairTint = this.add.rectangle(640, 360, 1340, 760, 0x09112b, 0).setScrollFactor(0).setDepth(-13);

    // Moon & gentle snowfall
    const moon = this.add.circle(960, 118, 42, 0xf8fafc, 0.92).setScrollFactor(0.04, 0).setDepth(-12);
    this.add.circle(960, 118, 62, 0xbae6fd, 0.16).setScrollFactor(0.04, 0).setDepth(-12);
    void moon;

    this.add.particles(0, 0, 'xmas-snow', {
      x: { min: 0, max: 1360 },
      y: -12,
      lifespan: 5800,
      speedY: { min: 45, max: 105 },
      speedX: { min: -28, max: 20 },
      scale: { start: 0.72, end: 0.3 },
      alpha: { start: 0.8, end: 0.1 },
      frequency: 95,
    }).setScrollFactor(0).setDepth(6);

    this.groundGroup = this.physics.add.staticGroup();
    this.oneWayGroup = this.physics.add.staticGroup();
    this.spikesGroup = this.physics.add.staticGroup();
    this.cratesGroup = this.physics.add.staticGroup();
    this.enemyProjectiles = this.physics.add.group({ allowGravity: false });

    // Create tall Lofi player matching existing Story/Rescue physics footprint
    this.player = this.physics.add.sprite(this.checkpointPos.x, this.checkpointPos.y, 'lofi-idle-0');
    this.player.setDepth(12);
    this.player.setMaxVelocity(360, 780);
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    pBody.setSize(40, 128);
    pBody.setOffset(80, 66);

    // Build ALL 3 CONNECTED ZONES on ONE continuous map
    this.buildScene1VillageAndClues();
    this.buildScene2DangerousTrail();
    this.buildScene3GuardianLair();
    this.spawnAllGifts();

    // World outer walls
    const leftWall = this.add.rectangle(-16, 360, 32, 960, 0x000000, 0);
    const rightWall = this.add.rectangle(CHRISTMAS_EVENT_WORLD_WIDTH + 16, 360, 32, 960, 0x000000, 0);
    this.physics.add.existing(leftWall, true);
    this.physics.add.existing(rightWall, true);

    this.physics.add.collider(this.player, this.groundGroup);
    this.physics.add.collider(this.player, this.oneWayGroup);
    this.physics.add.collider(this.player, this.cratesGroup);
    this.physics.add.collider(this.player, leftWall);
    this.physics.add.collider(this.player, rightWall);

    this.physics.add.overlap(this.player, this.spikesGroup, () => {
      this.damagePlayer(1, 'Struck icy spikes!', true);
    });
    this.physics.add.overlap(this.player, this.enemyProjectiles, (_p, proj) => {
      const sprite = proj as Phaser.Physics.Arcade.Sprite;
      sprite.destroy();
      this.damagePlayer(1, 'Hit by a guardian ice blast!');
    });

    this.cameras.main.startFollow(this.player, true, 0.14, 0.1);
    this.setupKeyboard();
    this.startTimeMs = this.time.now;
    this.worldReady = true;

    this.showBanner(CHRISTMAS_EVENT_SCENES[this.currentSceneNumber - 1].title, 3400);

    if (this.pendingPaused !== null) {
      const apply = this.pendingPaused;
      this.pendingPaused = null;
      this.setPaused(apply);
    } else {
      this.pushHud(true);
    }
  }

  /* ------------------------------------------------------------------ */
  /* SCENE 1: FIND THE CLUES (x: 0 .. 2200)                              */
  /* ------------------------------------------------------------------ */
  private buildScene1VillageAndClues() {
    const f = CHRISTMAS_EVENT_FLOOR_Y;
    // Continuous snowy village edge ground + small pit gap later
    this.addGroundRun('xmas-tile-snow', 0, f, 24); // 0..1536
    this.addGroundRun('xmas-tile-snow', 1536, f, 11); // 1536..2240 (connects directly to Scene 2!)

    // Cozy village props matching PDF Pages 3 & 4
    this.add.image(150, f - 90, 'xmas-cabin').setDepth(2);
    this.add.image(330, f - 38, 'xmas-snowman').setDepth(3);
    this.add.image(420, f - 38, 'xmas-villager').setDepth(4);
    this.add.image(510, f - 54, 'xmas-lantern').setDepth(3);
    this.add.image(610, f - 64, 'xmas-banner').setDepth(3);
    this.add.image(1180, f - 54, 'xmas-lantern').setDepth(3);
    this.add.image(1635, f - 38, 'xmas-snowman').setDepth(3);
    this.add.image(1955, f - 33, 'xmas-sign-right').setDepth(3);
    this.add.image(2145, f - 64, 'xmas-banner').setDepth(3);

    // Subtle wooden cover crates matching PDF Page 4
    this.addCrate(760, f - 24);
    this.addCrate(1490, f - 24);

    // Elevated icy platforms with clue/gift placement
    this.addOneWayRun('xmas-tile-snow', 640, f - 134, 3);
    this.addOneWayRun('xmas-tile-snow', 1100, f - 118, 3);
    this.addOneWayRun('xmas-tile-snow', 1680, f - 128, 4);
    this.addOneWayRun('xmas-tile-snow', 1960, f - 160, 2);

    // Clue 1: Damaged Abandoned Sleigh
    const sleigh = CHRISTMAS_EVENT_CLUES[0];
    this.add.image(sleigh.x, f - 40, 'xmas-sleigh').setDepth(4);
    this.addClueNode(sleigh.id, sleigh.x, f - 72, sleigh.title, sleigh.speaker, sleigh.dialogue);

    // Clue 2: Giant Boot & Claw Prints
    const prints = CHRISTMAS_EVENT_CLUES[1];
    this.add.image(prints.x, f - 8, 'xmas-footprints').setDepth(3);
    this.addClueNode(prints.id, prints.x, f - 38, prints.title, prints.speaker, prints.dialogue);

    // Clue 3: Torn Delivery Gear on raised icy platform
    const gear = CHRISTMAS_EVENT_CLUES[2];
    this.add.image(gear.x, gear.y - 14, 'xmas-gear').setDepth(4);
    this.addClueNode(gear.id, gear.x, gear.y - 38, gear.title, gear.speaker, gear.dialogue);

    // Fair intro hazards (1 spike patch + 1 light Thaw Fox scout check)
    this.addSpikes(1020, f, 2);
    this.spawnThawFox(1560, f, 1460, 1790, 92, false);

    // Transition lantern arch & soft clue gate between Scene 1 and Scene 2
    this.add.image(2195, f - 54, 'xmas-lantern').setDepth(4);
    if (this.currentSceneNumber === 1 && this.cluesFound.size < CHRISTMAS_EVENT_CLUES.length) {
      this.scene1GateWall = this.add.rectangle(2208, f - 292, 24, 584, 0x38bdf8, 0.22).setDepth(6);
      this.physics.add.existing(this.scene1GateWall, true);
      this.scene1GateCollider = this.physics.add.collider(this.player, this.scene1GateWall, () => {
        if (this.time.now < this.scene1GateNoticeAt) return;
        this.scene1GateNoticeAt = this.time.now + 2200;
        const left = CHRISTMAS_EVENT_CLUES.length - this.cluesFound.size;
        this.showBanner(`Find ${left} more clue${left === 1 ? '' : 's'} before entering the dangerous trail!`, 2600);
      });
      this.scene1GateBanner = this.add
        .text(2196, f - 178, `CLUES ${this.cluesFound.size}/${CHRISTMAS_EVENT_CLUES.length}`, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fde047',
          stroke: '#09112b',
          strokeThickness: 4,
        })
        .setOrigin(0.5)
        .setDepth(14);
    }
  }

  /* ------------------------------------------------------------------ */
  /* SCENE 2: THE DANGEROUS TRAIL (x: 2200 .. 4400)                      */
  /* ------------------------------------------------------------------ */
  private buildScene2DangerousTrail() {
    const f = CHRISTMAS_EVENT_FLOOR_Y;

    // Opening stretch of Scene 2 with signpost & banner
    this.addGroundRun('xmas-tile-snow', 2240, f, 5); // 2240..2560
    this.add.image(2285, f - 33, 'xmas-sign-right').setDepth(3);
    this.add.image(2360, f - 54, 'xmas-lantern').setDepth(3);
    this.addSpikes(2420, f, 2);

    // First gap bridged by timed collapsing ice platforms!
    this.addCollapsingPlatform(2635, f - 18);
    this.addCollapsingPlatform(2755, f - 48);

    // Slippery glazed ice island + elevated platform with staggered Thaw Fox patrols
    this.addSlipperyGroundRun(2860, f, 8); // 2860..3372
    this.addOneWayRun('xmas-tile-snow', 2890, f - 138, 3);
    this.addOneWayRun('xmas-tile-snow', 3180, f - 154, 3);
    this.addCrate(3065, f - 24);
    this.add.image(3130, f - 40, 'xmas-crystal').setDepth(3);
    this.addSpikes(2920, f, 2);

    // Swinging spiked iron mace overhanging the central dangerous trail!
    this.addSwingingMace(3095, f - 275, 190, 0.72, 2.05, 0);

    // Staggered Fox pack (ground + elevated!)
    this.spawnThawFox(3020, f, 2890, 3330, 132, false);
    this.spawnThawFox(2985, f - 138, 2905, 3075, 108, true);
    this.spawnThawFox(3270, f - 154, 3195, 3360, 114, true);

    // Gap over icy abyss with wooden bridge + second swinging mace
    this.addOneWayRun('xmas-bridge', 3430, f - 24, 2);
    this.addCollapsingPlatform(3675, f - 36);
    this.addSwingingMace(3610, f - 285, 195, 0.68, 2.3, 1.4);

    // Final guarded approach before the fortress lair (NO full boss here!)
    this.addGroundRun('xmas-tile-snow', 3770, f, 10); // 3770..4410
    this.addOneWayRun('xmas-tile-snow', 3920, f - 140, 3);
    this.addOneWayRun('xmas-tile-snow', 4150, f - 148, 3);
    this.addCrate(3870, f - 24);
    this.addSpikes(3985, f, 2);
    this.add.image(4080, f - 40, 'xmas-crystal').setDepth(3);
    this.add.image(4190, f - 64, 'xmas-banner').setDepth(3);
    this.add.image(4345, f - 54, 'xmas-lantern').setDepth(4);

    this.spawnThawFox(3920, f, 3810, 4120, 146, false);
    this.spawnThawFox(4210, f, 4110, 4345, 152, false);
    this.spawnThawFox(4015, f - 140, 3940, 4100, 115, true);
  }

  /* ------------------------------------------------------------------ */
  /* SCENE 3: THE RESCUE — GUARDIAN LAIR (x: 4400 .. 6600)               */
  /* ------------------------------------------------------------------ */
  private buildScene3GuardianLair() {
    const f = CHRISTMAS_EVENT_FLOOR_Y;
    this.addGroundRun('xmas-tile-lair', 4410, f, 35); // 4410..6650

    // Back-wall fortress stone pillars, hanging chains, torches & glowing crystals (PDF Page 6/10)
    const torchXs = [4640, 5020, 5330, 5630, 5940, 6320];
    for (const tx of torchXs) {
      this.add.image(tx, f - 190, 'xmas-torch').setDepth(2);
    }
    const chainXs = [4760, 5120, 5390, 5570, 5840, 6160];
    for (const cx of chainXs) {
      this.add.image(cx, 88, 'xmas-chain').setDepth(1);
    }
    for (const crx of [4690, 4950, 6030, 6260, 6420]) {
      this.add.image(crx, f - 40, 'xmas-crystal').setDepth(3);
    }

    // Arena crates & elevated tactical dodge/stomp platforms (no skipping over Santa's cage!)
    this.addCrate(4810, f - 24);
    this.addCrate(6110, f - 24);
    this.addOneWayRun('xmas-tile-lair', 4740, f - 146, 3);
    this.addOneWayRun('xmas-tile-lair', 6020, f - 146, 3);
    this.addOneWayRun('xmas-tile-lair', 6190, f - 210, 2);
    this.add.image(4550, f - 33, 'xmas-sign-right').setDepth(3);

    // Santa visibly imprisoned in strong metal cage at center-back of the lair!
    this.santaSprite = this.add.image(CHRISTMAS_EVENT_ARENA.cageX, f - 46, 'xmas-santa').setDepth(4);
    this.santaCageSprite = this.add
      .image(CHRISTMAS_EVENT_ARENA.cageX, f - 75, 'xmas-cage-locked')
      .setDepth(5);
    this.cageMarker = this.add
      .text(CHRISTMAS_EVENT_ARENA.cageX, f - 178, 'LOCKED', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '15px',
        fontStyle: 'bold',
        color: '#fca5a5',
        stroke: '#09112b',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(14);

    // Invisible full-height anti-skip blocker keeping players out of Santa's cage until both bosses fall
    this.cageBlocker = this.add.rectangle(CHRISTMAS_EVENT_ARENA.cageX, f - 292, 178, 584, 0x000000, 0);
    this.physics.add.existing(this.cageBlocker, true);
    this.cageCollider = this.physics.add.collider(this.player, this.cageBlocker);

    // Arena seal gate behind player (activated upon entering arena)
    this.arenaGateWall = this.add.rectangle(CHRISTMAS_EVENT_ARENA.gateX, f - 220, 32, 520, 0x38bdf8, 0);
    this.physics.add.existing(this.arenaGateWall, true);

    // Exact opening arrangement:
    // 1) Tundra Behemoth ASLEEP beside Santa's cage (untouchable until Phase A ends)
    this.behemoth = this.createBoss(
      'tundra-behemoth',
      'Tundra Behemoth',
      'Phase B: Awakened Beast',
      'violet',
      CHRISTMAS_EVENT_ARENA.behemothSleepX,
      f,
      CHRISTMAS_EVENT_ARENA.behemothMaxHp,
      true
    );

    // 2) Frostpeak Sentinel AWAKE guarding opposite side (fights first!)
    this.sentinel = this.createBoss(
      'frostpeak-sentinel',
      'Frostpeak Sentinel',
      'Phase A: First Guardian',
      'cyan',
      CHRISTMAS_EVENT_ARENA.sentinelStartX,
      f,
      CHRISTMAS_EVENT_ARENA.sentinelMaxHp,
      false
    );
  }

  private spawnAllGifts() {
    for (const g of CHRISTMAS_EVENT_GIFTS) {
      const sprite = this.physics.add.sprite(g.x, g.y, 'xmas-gift').setDepth(9);
      (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
      this.tweens.add({
        targets: sprite,
        y: g.y - 6,
        duration: 850,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.easeInOut',
      });
      const rec = { id: g.id, sprite, collected: false };
      this.gifts.push(rec);
      this.physics.add.overlap(this.player, sprite, () => {
        if (rec.collected || this.ended) return;
        rec.collected = true;
        sprite.destroy();
        this.giftsFound += 1;
        soundFx.coin();
        this.showBanner(`Optional Christmas Gift Recovered! (${this.giftsFound}/${CHRISTMAS_EVENT_GIFTS.length})`, 2200);
        this.pushHud(true);
      });
    }
  }

  /* ------------------------------------------------------------------ */
  /* WORLD BUILDERS                                                     */
  /* ------------------------------------------------------------------ */
  private addGroundRun(tileKey: string, startX: number, y: number, count: number) {
    for (let i = 0; i < count; i++) {
      const tile = this.groundGroup.create(startX + i * 64 + 32, y + 32, tileKey) as Phaser.Physics.Arcade.Sprite;
      tile.refreshBody();
      // Lower fill stones so ground looks deep and solid like PDF screenshots
      this.add.rectangle(startX + i * 64 + 32, y + 114, 64, 108, tileKey === 'xmas-tile-lair' ? 0x0b1026 : 0x102040, 1).setDepth(1);
    }
  }

  private addSlipperyGroundRun(startX: number, y: number, count: number) {
    this.addGroundRun('xmas-tile-ice', startX, y, count);
    this.iceGroundRanges.push({ minX: startX, maxX: startX + count * 64, y });
  }

  private addOneWayRun(tileKey: string, startX: number, y: number, count: number) {
    const stepW = tileKey === 'xmas-bridge' ? 96 : 64;
    for (let i = 0; i < count; i++) {
      const plat = this.oneWayGroup.create(startX + i * stepW + stepW / 2, y + 14, tileKey) as Phaser.Physics.Arcade.Sprite;
      plat.setDepth(4);
      plat.refreshBody();
      const b = plat.body as Phaser.Physics.Arcade.StaticBody;
      b.checkCollision.down = false;
      b.checkCollision.left = false;
      b.checkCollision.right = false;
      b.checkCollision.up = true;
    }
  }

  private addCollapsingPlatform(centerX: number, y: number) {
    const sprite = this.oneWayGroup.create(centerX, y + 14, 'xmas-tile-collapse') as Phaser.Physics.Arcade.Sprite;
    sprite.setDepth(5);
    sprite.refreshBody();
    const b = sprite.body as Phaser.Physics.Arcade.StaticBody;
    b.checkCollision.down = false;
    b.checkCollision.left = false;
    b.checkCollision.right = false;
    b.checkCollision.up = true;
    this.collapsingPlatforms.push({ sprite, baseX: centerX, baseY: y + 14, state: 'solid', stateUntil: 0 });
  }

  private addSwingingMace(pivotX: number, pivotY: number, length: number, ampRad: number, speed: number, phase: number) {
    // Timber anchor beam overhead
    this.add.rectangle(pivotX, pivotY - 12, 92, 16, 0x5b3216).setStrokeStyle(2, 0x1e0f06).setDepth(3);
    const chainLine = this.add.graphics().setDepth(7);
    const ball = this.add.image(pivotX, pivotY + length, 'xmas-mace').setDepth(8);
    this.swingingMaces.push({ pivotX, pivotY, length, ampRad, speed, phase, angle: 0, chainLine, ball });
  }

  private addCrate(x: number, y: number) {
    if (!this.textures.exists('xmas-crate')) {
      const tex = this.textures.createCanvas('xmas-crate', 48, 48);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#8b542f';
        ctx.strokeStyle = '#241106';
        ctx.lineWidth = 3;
        ctx.fillRect(2, 2, 44, 44);
        ctx.strokeRect(2, 2, 44, 44);
        ctx.strokeRect(9, 9, 30, 30);
        ctx.beginPath();
        ctx.moveTo(9, 9);
        ctx.lineTo(39, 39);
        ctx.moveTo(39, 9);
        ctx.lineTo(9, 39);
        ctx.stroke();
        tex.refresh();
      }
    }
    const crate = this.cratesGroup.create(x, y, 'xmas-crate') as Phaser.Physics.Arcade.Sprite;
    crate.setDepth(5);
    crate.refreshBody();
  }

  private addSpikes(startX: number, floorY: number, count: number) {
    if (!this.textures.exists('xmas-spikes')) {
      const tex = this.textures.createCanvas('xmas-spikes', 48, 28);
      if (tex) {
        const ctx = tex.getContext();
        ctx.fillStyle = '#7dd3fc';
        ctx.strokeStyle = '#082f49';
        ctx.lineWidth = 2;
        for (let x = 0; x < 48; x += 16) {
          ctx.beginPath();
          ctx.moveTo(x + 1, 27);
          ctx.lineTo(x + 8, 3);
          ctx.lineTo(x + 15, 27);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        }
        tex.refresh();
      }
    }
    for (let i = 0; i < count; i++) {
      const sp = this.spikesGroup.create(startX + i * 48 + 24, floorY - 12, 'xmas-spikes') as Phaser.Physics.Arcade.Sprite;
      sp.setDepth(5);
      sp.refreshBody();
      const b = sp.body as Phaser.Physics.Arcade.StaticBody;
      b.setSize(38, 16);
      b.setOffset(5, 10);
    }
  }

  private addClueNode(
    id: string,
    x: number,
    y: number,
    title: string,
    speaker: string,
    dialogue: string
  ) {
    const scrollIcon = this.add
      .image(x, y - 4, 'xmas-scroll')
      .setScale(0.76)
      .setAlpha(0.92)
      .setDepth(12);
    this.tweens.add({
      targets: scrollIcon,
      y: y - 10,
      duration: 750,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    const marker = this.add
      .text(x, y - 36, '!', {
        fontFamily: 'Fredoka, Nunito, sans-serif',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#fde047',
        stroke: '#091529',
        strokeThickness: 5,
      })
      .setOrigin(0.5)
      .setDepth(13);
    this.tweens.add({
      targets: marker,
      y: y - 46,
      duration: 650,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
    this.clueNodes.push({ id, x, y, title, speaker, dialogue, marker, scrollIcon, found: false });
  }

  private spawnThawFox(x: number, floorY: number, minX: number, maxX: number, speed: number, elevated: boolean) {
    const startTex = this.foxAnimAvailable ? 'xmas-fox-walk-0' : 'xmas-crystal';
    const sprite = this.physics.add.sprite(x, floorY - 34, startTex).setDepth(9);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
    (sprite.body as Phaser.Physics.Arcade.Body).setSize(60, 44);
    (sprite.body as Phaser.Physics.Arcade.Body).setOffset(18, 26);
    sprite.setVelocityX(speed);

    const fox: FoxEnemy = {
      sprite,
      minX,
      maxX,
      speed,
      defeated: false,
      animTimer: 0,
      animStep: 0,
      elevated,
    };
    this.foxes.push(fox);

    this.physics.add.overlap(this.player, sprite, () => {
      if (fox.defeated || this.ended || this.isPaused) return;
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const fBody = sprite.body as Phaser.Physics.Arcade.Body;
      const falling = pBody.velocity.y >= 0 && (pBody.velocity.y > 70 || this.prevVelY > 90);
      const fromAbove =
        pBody.bottom <= fBody.top + Math.min(28, fBody.height * 0.55) &&
        pBody.center.y < fBody.center.y - 6;
      const horizOverlap = pBody.right >= fBody.left + 4 && pBody.left <= fBody.right - 4;

      if (falling && fromAbove && horizOverlap) {
        pBody.setVelocityY(-490);
        this.jumpStartedAt = this.time.now;
        this.invulnUntil = Math.max(this.invulnUntil, this.time.now + 240);
        this.spawnStompBurst(fBody.center.x, fBody.top + 6, 0x67e8f9, 52);
        this.cameras.main.shake(95, 0.005);
        this.defeatFox(fox);
      } else {
        this.damagePlayer(1, 'Bitten by a patrolling Thaw Fox!');
      }
    });
  }

  private createBoss(
    id: CharacterAssetId,
    name: string,
    phaseLabel: string,
    accent: 'cyan' | 'violet',
    x: number,
    floorY: number,
    maxHp: number,
    sleeping: boolean
  ): ActiveBoss {
    const spec = getCharacterSpec(id);
    const hasAtlas = this.textures.exists(spec.atlasKey);
    const initialFrame = sleeping
      ? 'defeat'
      : id === 'tundra-behemoth'
        ? 'idle'
        : 'idle-0';
    const sprite = hasAtlas
      ? this.physics.add.sprite(x, floorY, spec.atlasKey, initialFrame)
      : this.physics.add.sprite(x, floorY - 64, 'xmas-crystal');
    sprite.setDepth(10);
    sprite.setImmovable(true);
    (sprite.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);

    const baseScale = hasAtlas ? (id === 'tundra-behemoth' ? 0.68 : 0.66) : 1;
    let ctrl: CharacterAnimationController | null = null;
    if (hasAtlas) {
      registerCharacterAnimations(this, id);
      ctrl = new CharacterAnimationController(sprite, id, {
        initialState: sleeping ? 'defeat' : 'idle',
        facingLeft: !sleeping,
        scale: baseScale,
      });
    }

    const telegraphRing = this.add
      .circle(x, floorY - 76, 62, accent === 'cyan' ? 0x38bdf8 : 0xa855f7, 0.25)
      .setStrokeStyle(4, accent === 'cyan' ? 0x67e8f9 : 0xe9d5ff)
      .setVisible(false)
      .setDepth(9);

    const boss: ActiveBoss = {
      id,
      name,
      phaseLabel,
      accent,
      sprite,
      ctrl,
      hp: maxHp,
      maxHp,
      minX: CHRISTMAS_EVENT_ARENA.leftBound + 90,
      maxX: CHRISTMAS_EVENT_ARENA.rightBound - 80,
      baseSpeed: id === 'tundra-behemoth' ? 168 : 122,
      defeated: false,
      sleeping,
      wakingUntil: 0,
      nextActionAt: this.time.now + 1400,
      telegraphUntil: 0,
      pendingAttack: null,
      pendingAttackDir: -1,
      recoverUntil: 0,
      attackCycle: 0,
      chargingUntil: 0,
      chargeDir: -1,
      lastAbilityHitIds: new Set<string>(),
      stompInvulnUntil: 0,
      baseScale,
      telegraphRing,
      zzzTimer: 0,
      floorY,
    };

    this.physics.add.overlap(this.player, sprite, () => {
      if (boss.defeated || boss.sleeping || this.time.now < boss.wakingUntil || this.ended || this.isPaused) return;
      const pBody = this.player.body as Phaser.Physics.Arcade.Body;
      const bBody = sprite.body as Phaser.Physics.Arcade.Body;
      const falling = pBody.velocity.y >= 0 && (pBody.velocity.y > 60 || this.prevVelY > 80);
      const fromAbove = pBody.bottom <= bBody.top + 42 && pBody.center.y < bBody.center.y - 16;
      const horizOverlap = pBody.right >= bBody.left + 8 && pBody.left <= bBody.right - 8;

      if (falling && fromAbove && horizOverlap) {
        if (this.time.now < boss.stompInvulnUntil) return;
        boss.stompInvulnUntil = this.time.now + 750;
        pBody.setVelocityY(-545);
        this.jumpStartedAt = this.time.now;
        this.invulnUntil = Math.max(this.invulnUntil, this.time.now + 300);
        this.spawnStompBurst(bBody.center.x, bBody.top + 10, accent === 'violet' ? 0xe9d5ff : 0x67e8f9, 78);
        this.cameras.main.shake(140, 0.008);
        this.damageBoss(boss, CHRISTMAS_EVENT_ARENA.stompDamagePct, `stomp-${++this.castSeq}`);
      } else {
        this.damagePlayer(1, `Struck by ${boss.name}!`);
      }
    });

    return boss;
  }

  /* ------------------------------------------------------------------ */
  /* INPUT & INTERACTIONS (Pure Stomp Combat in Christmas Event)        */
  /* ------------------------------------------------------------------ */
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
    if (this.ended) return;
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
      const pauseDelta = Math.max(0, this.time.now - this.pauseStartedMs);
      this.pausedAccumMs += pauseDelta;
      // Shift timers forward so pausing never grants free grace or instant boss hits
      this.invulnUntil += pauseDelta;
      if (this.behemothWakeAt !== null) this.behemothWakeAt += pauseDelta;
      for (const child of this.enemyProjectiles.getChildren()) {
        const exp = child.getData('expiresAt');
        if (typeof exp === 'number') child.setData('expiresAt', exp + pauseDelta);
      }
      for (const b of [this.sentinel, this.behemoth]) {
        if (!b) continue;
        b.nextActionAt += pauseDelta;
        if (b.telegraphUntil > 0) b.telegraphUntil += pauseDelta;
        if (b.recoverUntil > 0) b.recoverUntil += pauseDelta;
        if (b.wakingUntil > 0) b.wakingUntil += pauseDelta;
        if (b.chargingUntil > 0) b.chargingUntil += pauseDelta;
        if (b.stompInvulnUntil > 0) b.stompInvulnUntil += pauseDelta;
      }
      this.physics.world.resume();
    }
    this.pushHud(true);
  }

  private getActiveBoss(): ActiveBoss | null {
    if (this.sentinel && !this.sentinel.defeated && this.bossEncounterStarted) return this.sentinel;
    if (this.behemoth && !this.behemoth.defeated && this.phaseBStarted) return this.behemoth;
    return null;
  }

  private spawnStompBurst(x: number, y: number, color: number, radius: number) {
    const ring = this.add.circle(x, y, 16, color, 0.35).setStrokeStyle(4, 0xffffff).setDepth(15);
    this.tweens.add({
      targets: ring,
      radius,
      alpha: 0,
      duration: 280,
      ease: 'Quad.easeOut',
      onComplete: () => ring.destroy(),
    });
    for (let i = 0; i < 6; i++) {
      const angle = (Math.PI * 2 * i) / 6;
      const puff = this.add.circle(x, y, 5, i % 2 === 0 ? 0xffffff : color, 0.95).setDepth(15);
      this.tweens.add({
        targets: puff,
        x: x + Math.cos(angle) * (radius * 0.72),
        y: y + Math.sin(angle) * (radius * 0.45) - 10,
        scale: 0.2,
        alpha: 0,
        duration: 260,
        ease: 'Quad.easeOut',
        onComplete: () => puff.destroy(),
      });
    }
  }

  private tryInteract(): boolean {
    // 1) Check Santa's cage first when unlocked
    if (this.cageUnlocked && !this.santaFreed) {
      const dist = Phaser.Math.Distance.Between(
        this.player.x,
        this.player.y,
        CHRISTMAS_EVENT_ARENA.cageX,
        CHRISTMAS_EVENT_ARENA.cageY - 56
      );
      if (dist <= 155) {
        this.freeSanta();
        return true;
      }
    }

    // 2) Check Scene 1 clues
    for (const clue of this.clueNodes) {
      if (clue.found) continue;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, clue.x, clue.y) <= 130) {
        clue.found = true;
        clue.marker.setText('✓');
        clue.marker.setColor('#6ee7b7');
        clue.scrollIcon.setAlpha(0.28);
        this.cluesFound.add(clue.id);
        soundFx.interact();
        this.showDialogue(clue.speaker, clue.dialogue, 4200);
        if (this.scene1GateBanner) {
          this.scene1GateBanner.setText(`CLUES ${this.cluesFound.size}/${CHRISTMAS_EVENT_CLUES.length}`);
        }
        if (this.cluesFound.size >= CHRISTMAS_EVENT_CLUES.length) {
          this.unlockScene1Exit();
          this.showBanner('All clues found! The Frozen Tundra pass is now open to the right.', 3600);
        }
        this.launchData.callbacks.onSceneReached(this.currentSceneNumber, Array.from(this.cluesFound));
        this.pushHud(true);
        return true;
      }
    }
    return false;
  }

  private unlockScene1Exit() {
    if (this.scene1GateCollider) {
      this.scene1GateCollider.destroy();
      this.scene1GateCollider = null;
    }
    if (this.scene1GateWall) {
      const wall = this.scene1GateWall;
      this.scene1GateWall = null;
      this.tweens.add({
        targets: wall,
        alpha: 0,
        duration: 420,
        onComplete: () => wall.destroy(),
      });
    }
    if (this.scene1GateBanner) {
      this.scene1GateBanner.setText('TRAIL OPEN →');
      this.scene1GateBanner.setColor('#6ee7b7');
    }
  }

  private defeatFox(fox: FoxEnemy) {
    if (fox.defeated) return;
    fox.defeated = true;
    soundFx.interact();
    this.tweens.killTweensOf(fox.sprite);
    if (fox.sprite.body) (fox.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
    fox.sprite.setTint(0xffffff);
    this.tweens.add({
      targets: fox.sprite,
      scaleX: 1.32,
      scaleY: 0.35,
      alpha: 0,
      y: fox.sprite.y + 8,
      duration: 240,
      ease: 'Quad.easeOut',
      onComplete: () => fox.sprite.destroy(),
    });
  }

  private damageBoss(boss: ActiveBoss, dmgPct: number, hitId: string) {
    if (boss.defeated || boss.sleeping || boss.lastAbilityHitIds.has(hitId)) return;
    boss.lastAbilityHitIds.add(hitId);
    const dmg = Math.max(1, Math.round((boss.maxHp * dmgPct) / 100));
    boss.hp = Math.max(0, boss.hp - dmg);
    soundFx.interact();

    this.tweens.killTweensOf(boss.sprite);
    boss.sprite.setY(boss.floorY);
    boss.sprite.setAlpha(1);
    boss.sprite.setScale(boss.baseScale * 1.08, boss.baseScale * 0.92);
    this.tweens.add({
      targets: boss.sprite,
      scaleX: boss.baseScale,
      scaleY: boss.baseScale,
      duration: 200,
      ease: 'Back.easeOut',
      onUpdate: () => {
        boss.sprite.setY(boss.floorY);
      },
      onComplete: () => {
        boss.sprite.setScale(boss.baseScale);
        boss.sprite.setY(boss.floorY);
      },
    });
    this.tweens.add({
      targets: boss.sprite,
      alpha: 0.45,
      duration: 80,
      yoyo: true,
      repeat: 2,
      onComplete: () => {
        if (!boss.defeated) boss.sprite.setAlpha(1);
      },
    });

    if (boss.ctrl && boss.hp > 0) {
      boss.ctrl.setFacingLeft(this.player.x < boss.sprite.x);
      boss.ctrl.setState('hurt', {
        force: true,
        nowMs: this.time.now,
        lockDurationMs: 280,
        revertToState: 'walk',
        scene: this,
      });
      boss.sprite.setY(boss.floorY);
    }

    if (boss.hp <= 0) {
      boss.defeated = true;
      this.tweens.killTweensOf(boss.sprite);
      boss.sprite.setScale(boss.baseScale);
      boss.sprite.setY(boss.floorY);
      boss.sprite.setAlpha(1);
      boss.telegraphRing.setVisible(false);
      boss.sprite.setVelocity(0, 0);
      if (boss.sprite.body) (boss.sprite.body as Phaser.Physics.Arcade.Body).enable = false;
      boss.ctrl?.setState('defeat', { force: true, nowMs: this.time.now });
      boss.sprite.setY(boss.floorY);
      this.cameras.main.shake(420, 0.014);
      soundFx.victory();

      if (boss === this.sentinel) {
        this.sentinelDefeated = true;
        this.showBanner('Frostpeak Sentinel defeated! The Tundra Behemoth awakens...', 3600);
        this.behemothWakeAt = this.time.now + 1200;
      } else if (boss === this.behemoth) {
        this.behemothDefeated = true;
        this.unlockSantaCage();
      }
    }

    this.pushHud(true);
  }

  private wakeBehemoth() {
    if (!this.behemoth || this.ended) return;
    this.phaseBStarted = true;
    const b = this.behemoth;
    b.sleeping = false;
    b.wakingUntil = this.time.now + 1700; // Safe readable wake-up window (cannot hurt Lofi!)
    b.nextActionAt = b.wakingUntil + 800;
    this.cameras.main.shake(550, 0.016);
    soundFx.hurt();
    b.ctrl?.setFacingLeft(this.player.x < b.sprite.x);
    b.ctrl?.setState('idle', { force: true, nowMs: this.time.now });
    this.showDialogue('Tundra Behemoth', 'ROOOAAR! You dared defeat the Sentinel inside our lair!', 2800);
    this.pushHud(true);
  }

  private unlockSantaCage() {
    this.cageUnlocked = true;
    this.santaCageSprite?.setTexture('xmas-cage-open');
    this.cageMarker?.setText('FREE SANTA [E]');
    this.cageMarker?.setColor('#6ee7b7');
    if (this.cageCollider) {
      this.cageCollider.destroy();
      this.cageCollider = null;
    }
    this.cageBlocker?.destroy();
    this.cageBlocker = null;
    if (this.arenaGateCollider) {
      this.arenaGateCollider.destroy();
      this.arenaGateCollider = null;
    }
    this.showBanner('Both guardians defeated! Approach Santa’s cage and press E / USE.', 4200);
    this.pushHud(true);
  }

  private freeSanta() {
    if (this.santaFreed || this.ended) return;
    this.santaFreed = true;
    this.ended = true;
    this.player.setVelocity(0, 0);
    this.player.setTexture('lofi-celebrate');
    soundFx.rescue();
    this.physics.world.pause();
    this.cageMarker?.setText('FREED!');
    this.launchData.callbacks.onReunionTrigger();
    this.pushHud(true);
  }

  private damagePlayer(amount: number, reason: string, respawnAtCheckpoint = false) {
    if (this.ended || this.time.now < this.invulnUntil) return;
    this.hearts = Math.max(0, this.hearts - amount);
    this.invulnUntil = this.time.now + (respawnAtCheckpoint ? 1500 : 1200);
    this.hurtAnimUntil = this.time.now + 420;
    soundFx.hurt();

    if (this.hearts <= 0) {
      this.ended = true;
      this.player.setTexture('lofi-hurt');
      this.physics.world.pause();
      soundFx.gameOver();
      this.launchData.callbacks.onRunComplete({
        won: false,
        reason,
        durationSec: this.getElapsedSec(),
        cluesFound: Array.from(this.cluesFound),
        giftsFound: this.giftsFound,
        sentinelDefeated: this.sentinelDefeated,
        behemothDefeated: this.behemothDefeated,
        santaFreed: false,
      });
      this.pushHud(true);
      return;
    }

    if (respawnAtCheckpoint) {
      this.player.setPosition(this.checkpointPos.x, this.checkpointPos.y);
      this.player.setVelocity(0, 0);
      (this.player.body as Phaser.Physics.Arcade.Body).reset(this.checkpointPos.x, this.checkpointPos.y);
    } else {
      const knockDir = this.player.flipX ? 1 : -1;
      this.player.setVelocity(knockDir * 225, -300);
    }
    this.showBanner(`${reason} (${this.hearts}/${this.maxHearts} hearts)`, 2200);
    this.pushHud(true);
  }

  private getElapsedSec(): number {
    return Math.max(1, Math.floor((this.time.now - this.startTimeMs - this.pausedAccumMs) / 1000));
  }

  private showBanner(text: string, durationMs = 2800) {
    this.bannerText = text;
    this.bannerRemainingMs = durationMs;
    this.pushHud(true);
  }

  private showDialogue(speaker: string, text: string, durationMs = 3600) {
    this.dialogue = { speaker, text };
    this.dialogueRemainingMs = durationMs;
    this.pushHud(true);
  }

  /* ------------------------------------------------------------------ */
  /* MAIN LOOP                                                          */
  /* ------------------------------------------------------------------ */
  public update(time: number, delta: number) {
    if (this.input.keyboard && !this.ended) {
      if (Phaser.Input.Keyboard.JustDown(this.keyP) || Phaser.Input.Keyboard.JustDown(this.keyEsc)) {
        this.launchData.callbacks.onTogglePauseRequest();
        return;
      }
    }
    if (this.isPaused || this.ended) return;

    const dt = Math.min(Math.max(delta, 0), 64);
    const touch = this.launchData.touchInput;
    const leftDown = Boolean(this.cursors?.left?.isDown || this.keyA?.isDown || touch.left);
    const rightDown = Boolean(this.cursors?.right?.isDown || this.keyD?.isDown || touch.right);
    const jumpPressed =
      Boolean(
        (this.cursors && Phaser.Input.Keyboard.JustDown(this.cursors.up)) ||
          (this.keyW && Phaser.Input.Keyboard.JustDown(this.keyW)) ||
          (this.keySpace && Phaser.Input.Keyboard.JustDown(this.keySpace))
      ) ||
      (touch.jump && !this.lastTouch.jump);
    const interactPressed =
      Boolean(
        (this.keyE && Phaser.Input.Keyboard.JustDown(this.keyE)) ||
          (this.keyF && Phaser.Input.Keyboard.JustDown(this.keyF))
      ) ||
      (touch.interact && !this.lastTouch.interact);

    this.lastTouch = {
      jump: touch.jump,
      interact: touch.interact,
    };

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const onGround = pBody.blocked.down || pBody.touching.down;
    const onIce =
      onGround &&
      this.iceGroundRanges.some(
        (r) => this.player.x >= r.minX && this.player.x <= r.maxX && Math.abs(pBody.bottom - r.y) <= 18
      );

    if (!this.wasGrounded && onGround && this.prevVelY > 200) {
      this.landUntil = time + 140;
      soundFx.land();
    }
    if (onGround) this.coyoteUntil = time + 115;
    if (jumpPressed) this.jumpBufferUntil = time + 130;

    // Movement (with slippery ice momentum in Scene 2!)
    if (leftDown && !rightDown) {
      this.player.setVelocityX(onIce ? Math.max(-325, pBody.velocity.x - 18) : -275);
      this.player.setFlipX(true);
    } else if (rightDown && !leftDown) {
      this.player.setVelocityX(onIce ? Math.min(325, pBody.velocity.x + 18) : 275);
      this.player.setFlipX(false);
    } else {
      const friction = onIce ? 0.965 : 0.72;
      this.player.setVelocityX(pBody.velocity.x * friction);
      if (Math.abs(pBody.velocity.x) < 12) this.player.setVelocityX(0);
    }

    if (time <= this.jumpBufferUntil && time <= this.coyoteUntil) {
      this.player.setVelocityY(-610);
      this.jumpBufferUntil = 0;
      this.coyoteUntil = 0;
      this.jumpStartedAt = time;
      soundFx.jump();
    }

    if (interactPressed) {
      this.tryInteract();
    }

    this.updatePlayerVisuals(time, dt, onGround, pBody);
    if (this.player.x < 20) this.player.x = 20;
    if (this.player.x > CHRISTMAS_EVENT_WORLD_WIDTH - 20) this.player.x = CHRISTMAS_EVENT_WORLD_WIDTH - 20;
    this.updateSceneTransitions();
    this.updateCollapsingPlatforms(time);
    this.updateSwingingMaces(time);
    this.updateFoxes(dt);
    this.updateEnemyProjectiles(time);
    this.updateBosses(time, dt);
    this.updateNearPrompt();

    if (this.player.y > CHRISTMAS_EVENT_WORLD_HEIGHT + 70) {
      this.damagePlayer(1, 'Fell into the icy abyss!', true);
    }

    // Banner & dialogue timers
    if (this.bannerText) {
      this.bannerRemainingMs -= dt;
      if (this.bannerRemainingMs <= 0) {
        this.bannerText = null;
        this.pushHud(true);
      }
    }
    if (this.dialogue) {
      this.dialogueRemainingMs -= dt;
      if (this.dialogueRemainingMs <= 0) {
        this.dialogue = null;
        this.pushHud(true);
      }
    }

    if (time - this.lastHudPushAt > 180) {
      this.pushHud(false);
    }
    this.wasGrounded = onGround;
    this.prevVelY = pBody.velocity.y;
  }

  private updatePlayerVisuals(time: number, dt: number, onGround: boolean, pBody: Phaser.Physics.Arcade.Body) {
    this.player.setAlpha(time < this.invulnUntil ? (Math.floor(time / 85) % 2 === 0 ? 0.55 : 1) : 1);
    if (time < this.hurtAnimUntil) {
      this.player.setTexture('lofi-hurt');
    } else if (!onGround) {
      if (pBody.velocity.y < -40) {
        this.player.setTexture(time - this.jumpStartedAt < 75 ? 'lofi-jump-0' : pBody.velocity.y < -150 ? 'lofi-jump-1' : 'lofi-jump-2');
      } else {
        this.fallTimer += dt;
        if (this.fallTimer > 130) {
          this.fallTimer = 0;
          this.fallStep = (this.fallStep + 1) % 2;
        }
        this.player.setTexture(this.fallStep === 0 ? 'lofi-fall-0' : 'lofi-fall-1');
      }
    } else if (time < this.landUntil && Math.abs(pBody.velocity.x) <= 95) {
      this.player.setTexture('lofi-land');
    } else if (Math.abs(pBody.velocity.x) > 30) {
      this.runTimer += dt;
      if (this.runTimer > 95) {
        this.runTimer = 0;
        this.runStep = (this.runStep + 1) % 4;
      }
      this.player.setTexture(`lofi-run-${this.runStep}`);
    } else {
      this.idleTimer += dt;
      if (this.idleTimer > 195) {
        this.idleTimer = 0;
        this.idleStep = (this.idleStep + 1) % 4;
      }
      this.player.setTexture(`lofi-idle-${this.idleStep}`);
    }
  }

  private updateSceneTransitions() {
    const sc = getSceneForX(this.player.x);
    // Smooth cavern atmosphere blend when entering Scene 3
    const lairBlend = Phaser.Math.Clamp((this.player.x - 4050) / 500, 0, 1);
    this.bgLair.setAlpha(lairBlend);
    this.lairTint.setAlpha(lairBlend * 0.42);

    // Scene 2 guarded approach roar cue (suggests huge creature ahead, NO boss yet!)
    if (!this.roarCueTriggered && this.player.x >= 4120 && this.player.x < 4400) {
      this.roarCueTriggered = true;
      this.cameras.main.shake(320, 0.008);
      soundFx.hurt();
      this.showDialogue('Echo Ahead', 'A deep rumble echoes from the frozen fortress ahead... Something huge waits inside!', 3200);
    }

    if (!this.scene2ExitCueTriggered && this.player.x >= 2060 && this.player.x < 2240) {
      this.scene2ExitCueTriggered = true;
      this.showBanner('The tracks continue into a dangerous region...', 2800);
    }

    if (sc.scene !== this.currentSceneNumber) {
      this.currentSceneNumber = sc.scene;
      if (sc.scene > this.highestSceneReached) {
        this.highestSceneReached = sc.scene;
        this.checkpointPos = { x: sc.spawnX, y: sc.spawnY };
        this.launchData.callbacks.onSceneReached(sc.scene, Array.from(this.cluesFound));
      }
      this.showBanner(sc.title, 3000);
    }

    // Seal Scene 3 arena once player steps inside & start Phase A!
    if (!this.arenaSealed && this.player.x >= CHRISTMAS_EVENT_ARENA.gateX + 100 && !this.santaFreed) {
      this.arenaSealed = true;
      this.bossEncounterStarted = true;
      this.checkpointPos = { x: CHRISTMAS_EVENT_ARENA.leftBound + 90, y: 470 };
      if (this.arenaGateWall) {
        this.arenaGateWall.setFillStyle(0x38bdf8, 0.25);
        this.arenaGateCollider = this.physics.add.collider(this.player, this.arenaGateWall);
      }
      this.showDialogue('Frostpeak Sentinel', 'Halt, Yeti! None shall reach the caged gift-bearer!', 2800);
      this.pushHud(true);
    }
  }

  private updateCollapsingPlatforms(time: number) {
    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    for (const cp of this.collapsingPlatforms) {
      const b = cp.sprite.body as Phaser.Physics.Arcade.StaticBody;
      if (cp.state === 'solid') {
        const standingOn =
          pBody.bottom >= b.top - 4 &&
          pBody.bottom <= b.top + 12 &&
          this.player.x >= b.left - 8 &&
          this.player.x <= b.right + 8 &&
          pBody.velocity.y >= 0;
        if (standingOn) {
          cp.state = 'shaking';
          cp.stateUntil = time + 580; // Clear shake telegraph before collapsing
        }
      } else if (cp.state === 'shaking') {
        cp.sprite.setX(cp.baseX + Math.sin(time * 0.08) * 3.5);
        if (time >= cp.stateUntil) {
          cp.state = 'gone';
          cp.stateUntil = time + 2600; // Fair recovery respawn
          cp.sprite.setAlpha(0.16);
          b.enable = false;
        }
      } else if (time >= cp.stateUntil) {
        cp.state = 'solid';
        cp.sprite.setPosition(cp.baseX, cp.baseY);
        cp.sprite.setAlpha(1);
        b.enable = true;
      }
    }
  }

  private updateSwingingMaces(time: number) {
    for (const m of this.swingingMaces) {
      m.angle = Math.sin(time * 0.001 * m.speed + m.phase) * m.ampRad;
      const bx = m.pivotX + Math.sin(m.angle) * m.length;
      const by = m.pivotY + Math.cos(m.angle) * m.length;
      m.ball.setPosition(bx, by);
      m.ball.setRotation(-m.angle);
      m.chainLine.clear();
      m.chainLine.lineStyle(4, 0x94a3b8, 0.9);
      m.chainLine.lineBetween(m.pivotX, m.pivotY, bx, by);

      const d = Phaser.Math.Distance.Between(this.player.x, this.player.y + 18, bx, by);
      if (d < 40) {
        this.damagePlayer(1, 'Struck by the swinging ice mace!');
      }
    }
  }

  private updateFoxes(dt: number) {
    for (const fox of this.foxes) {
      if (fox.defeated) continue;
      const curSpeed = fox.speed;
      if (fox.sprite.x <= fox.minX) {
        fox.sprite.setVelocityX(Math.abs(curSpeed));
        fox.sprite.setFlipX(false);
      } else if (fox.sprite.x >= fox.maxX) {
        fox.sprite.setVelocityX(-Math.abs(curSpeed));
        fox.sprite.setFlipX(true);
      } else {
        fox.sprite.setVelocityX((fox.sprite.flipX ? -1 : 1) * Math.abs(curSpeed));
      }
      if (this.foxAnimAvailable) {
        fox.animTimer += dt;
        const near = Math.abs(this.player.x - fox.sprite.x) < 230 && !fox.elevated;
        if (fox.animTimer > (near ? 85 : 120)) {
          fox.animTimer = 0;
          fox.animStep = (fox.animStep + 1) % 4;
        }
        fox.sprite.setTexture(`xmas-fox-${near ? 'run' : 'walk'}-${fox.animStep}`);
      }
    }
  }

  private updateEnemyProjectiles(time: number) {
    for (const child of [...this.enemyProjectiles.getChildren()]) {
      const p = child as Phaser.Physics.Arcade.Sprite;
      const exp = p.getData('expiresAt');
      if (typeof exp === 'number' && time >= exp) {
        p.destroy();
      }
    }
  }

  private updateBosses(time: number, dt: number) {
    if (this.behemothWakeAt !== null && time >= this.behemothWakeAt) {
      this.behemothWakeAt = null;
      this.wakeBehemoth();
    }

    // Sleeping Zzz visual particles over Tundra Behemoth while asleep in Phase A
    if (this.behemoth && this.behemoth.sleeping && !this.behemoth.defeated) {
      this.behemoth.zzzTimer += dt;
      if (this.behemoth.zzzTimer > 900) {
        this.behemoth.zzzTimer = 0;
        const z = this.add.text(this.behemoth.sprite.x + 28, this.behemoth.floorY - 88, 'Z', {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#93c5fd',
        }).setDepth(13);
        this.tweens.add({
          targets: z,
          y: z.y - 46,
          x: z.x + 18,
          alpha: 0,
          duration: 1400,
          onComplete: () => z.destroy(),
        });
      }
    }

    const active = this.getActiveBoss();
    if (!active || active.defeated || active.sleeping || time < active.wakingUntil) return;

    // Keep boss strictly planted on the lair floor across every pose and animation
    active.sprite.setY(active.floorY);
    const dir: -1 | 1 = this.player.x < active.sprite.x ? -1 : 1;
    const distX = Math.abs(this.player.x - active.sprite.x);
    active.telegraphRing.setPosition(active.sprite.x, active.floorY - 78);

    // Handle active charge lunge
    if (time < active.chargingUntil) {
      active.sprite.setVelocityX(active.chargeDir * (active.baseSpeed * 2.55));
      if (active.sprite.x < active.minX) active.sprite.x = active.minX;
      if (active.sprite.x > active.maxX) active.sprite.x = active.maxX;
      return;
    }

    // Handle wind-up telegraph -> execute attack!
    if (active.pendingAttack) {
      active.sprite.setVelocityX(0);
      if (time >= active.telegraphUntil) {
        this.executeBossAttack(active, time);
      }
      return;
    }

    if (time < active.recoverUntil) {
      active.sprite.setVelocityX(0);
      return;
    }

    // Patrol/approach player
    active.sprite.setVelocityX(dir * active.baseSpeed);
    active.sprite.x = Phaser.Math.Clamp(active.sprite.x, active.minX, active.maxX);
    if (active.ctrl && !active.ctrl.isLocked(time)) {
      active.ctrl.setFacingLeft(dir < 0);
      active.ctrl.setState(distX < 280 ? 'run' : 'walk', { nowMs: time });
    }

    if (time >= active.nextActionAt) {
      const step = active.attackCycle++;
      const attack: ActiveBoss['pendingAttack'] =
        distX < 190
          ? step % 2 === 0
            ? 'melee'
            : 'slam'
          : step % 4 === 0
            ? 'projectile'
            : step % 4 === 1
              ? 'charge'
              : step % 4 === 2
                ? 'jump'
                : 'slam';

      active.pendingAttack = attack;
      active.pendingAttackDir = dir;
      active.telegraphUntil = time + (active.id === 'tundra-behemoth' ? 560 : 720);
      active.telegraphRing.setVisible(true);
      active.ctrl?.setFacingLeft(dir < 0);
      const windupState: CharacterAnimState =
        attack === 'charge'
          ? 'idle'
          : attack === 'slam'
            ? 'slam'
            : attack === 'jump'
              ? 'jump-attack'
              : attack === 'melee'
                ? 'attack'
                : 'projectile';
      active.ctrl?.setState(windupState, { force: true, nowMs: time });
      soundFx.click();
    }
  }

  private executeBossAttack(boss: ActiveBoss, time: number) {
    const attack = boss.pendingAttack;
    const dir = boss.pendingAttackDir;
    boss.pendingAttack = null;
    boss.telegraphRing.setVisible(false);

    if (attack === 'projectile') {
      const angles = boss.id === 'tundra-behemoth' ? [-14, 0, 14] : [0];
      for (const deg of angles) {
        const rad = Phaser.Math.DegToRad(deg);
        const speed = boss.id === 'tundra-behemoth' ? 360 : 320;
        const p = this.enemyProjectiles.create(boss.sprite.x + dir * 48, boss.floorY - 68, 'xmas-ice-blast') as Phaser.Physics.Arcade.Sprite;
        p.setDepth(11);
        p.setData('expiresAt', time + 2600);
        (p.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
        p.setVelocity(dir * Math.cos(rad) * speed, Math.sin(rad) * speed);
      }
      boss.ctrl?.setState('projectile', { force: true, nowMs: time, lockDurationMs: 420, revertToState: 'walk', scene: this });
    } else if (attack === 'slam' || attack === 'jump') {
      if (attack === 'jump') {
        const leapX = Phaser.Math.Clamp(boss.sprite.x + dir * 135, boss.minX, boss.maxX);
        this.tweens.add({
          targets: boss.sprite,
          x: leapX,
          duration: 300,
          ease: 'Quad.easeOut',
        });
      }
      this.cameras.main.shake(220, 0.01);
      for (const sd of [-1, 1]) {
        const sw = this.enemyProjectiles.create(boss.sprite.x + sd * 34, boss.floorY - 14, 'xmas-shockwave') as Phaser.Physics.Arcade.Sprite;
        sw.setDepth(11);
        sw.setData('expiresAt', time + 1500);
        (sw.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
        sw.setVelocity(sd * 290, 0);
      }
      boss.ctrl?.setState(attack === 'jump' ? 'jump-attack' : 'slam', { force: true, nowMs: time, lockDurationMs: 480, revertToState: 'walk', scene: this });
    } else if (attack === 'charge') {
      boss.chargeDir = dir;
      boss.chargingUntil = time + 680;
      boss.ctrl?.setState('charge', { force: true, nowMs: time, lockDurationMs: 680, revertToState: 'walk', scene: this });
    } else {
      boss.ctrl?.setState('attack', { force: true, nowMs: time, lockDurationMs: 420, revertToState: 'walk', scene: this });
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, boss.sprite.x, boss.floorY - 64) < 145) {
        this.damagePlayer(1, `Struck by ${boss.name}!`);
      }
    }

    boss.recoverUntil = time + (boss.id === 'tundra-behemoth' ? 620 : 820);
    boss.nextActionAt = time + (boss.id === 'tundra-behemoth' ? 1950 : 2500);
  }

  private updateNearPrompt() {
    if (this.cageUnlocked && !this.santaFreed) {
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, CHRISTMAS_EVENT_ARENA.cageX, CHRISTMAS_EVENT_ARENA.cageY - 56) <= 155) {
        this.nearPrompt = 'Press E / USE to Free Santa!';
        return;
      }
    }
    for (const clue of this.clueNodes) {
      if (clue.found) continue;
      if (Phaser.Math.Distance.Between(this.player.x, this.player.y, clue.x, clue.y) <= 130) {
        this.nearPrompt = `Press E / USE to Inspect ${clue.title}`;
        return;
      }
    }
    this.nearPrompt = null;
  }

  private pushHud(force: boolean) {
    if (!force && this.time.now - this.lastHudPushAt < 160) return;
    this.lastHudPushAt = this.time.now;
    const scDef = CHRISTMAS_EVENT_SCENES[this.currentSceneNumber - 1];
    const active = this.getActiveBoss();

    this.launchData.callbacks.onHudUpdate({
      sceneNumber: this.currentSceneNumber,
      sceneTitle: scDef.title,
      sceneSubtitle: scDef.subtitle,
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      cluesFound: Array.from(this.cluesFound),
      cluesTotal: CHRISTMAS_EVENT_CLUES.length,
      giftsFound: this.giftsFound,
      giftsTotal: CHRISTMAS_EVENT_GIFTS.length,
      sentinelDefeated: this.sentinelDefeated,
      behemothDefeated: this.behemothDefeated,
      santaFreed: this.santaFreed,
      cageUnlocked: this.cageUnlocked,
      bannerText: this.bannerText,
      dialogue: this.dialogue,
      bossHud: active
        ? {
            name: active.name,
            phaseLabel: active.phaseLabel,
            hp: active.hp,
            maxHp: active.maxHp,
            accent: active.accent,
            telegraphing: Boolean(active.pendingAttack),
          }
        : null,
      nearPrompt: this.nearPrompt,
      elapsedSec: this.getElapsedSec(),
      paused: this.isPaused,
      ended: this.ended,
    });
  }
}
