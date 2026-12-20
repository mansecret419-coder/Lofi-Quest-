import Phaser from 'phaser';
import { COSMETIC_CATALOG } from '../data/cosmetics';
import { EXPEDITION_AREAS, ExpeditionAreaConfig } from '../data/frostpeakExpedition';
import {
  getRescueItemDef,
  INSPECTABLE_WORLD_OBJECTS,
  InspectableWorldObject,
} from '../data/rescueItems';
import { getRescueNpcEntry } from '../data/rescueNpcRegistry';
import { getRescueObstacleById } from '../data/rescueObstacles';
import {
  getNpcRescueStatus,
  isSnareResolved,
  readExpeditionMeta,
} from '../services/rescue/frostpeakExpeditionEngine';
import { readFieldKitMeta } from '../services/rescue/rescueBackpackEngine';
import {
  isItemCompatibleWithObstacle,
  isObstacleResolved,
} from '../services/rescue/rescueObstacleEngine';
import {
  RescueAreaId,
  RescueDroppedItem,
  RescueExpeditionState,
  RescueNpcId,
} from '../types/rescue';
import { soundFx } from '../utils/audio';
import { BasePlatformScene } from './BasePlatformScene';
import { generateFrostpeakExpeditionTextures } from './frostpeakTextures';
import { SceneLaunchData } from './types';

export interface FrostpeakSceneCallbacks {
  onAreaHudUpdate: (info: {
    hearts: number;
    maxHearts: number;
    coins: number;
    hintText: string | null;
    speechBubble: { speaker: string; text: string } | null;
    paused: boolean;
    playerPos: { area: RescueAreaId; x: number; y: number };
    nearbyPrompt: string | null;
  }) => void;
  onHeartDamaged: (fromHearts: number, toHearts: number) => void;
  onAllHeartsLost: (reason: string) => void;
  onInspectWorldObject: (obj: InspectableWorldObject) => void;
  onInspectDroppedItem: (drop: RescueDroppedItem) => void;
  onObstacleAttempt: (obstacleId: string, method: 'select_interact' | 'drag_drop') => void;
  onSnareAttempt: (snareId: string) => void;
  onNpcInteract: (npcId: RescueNpcId) => void;
  onNpcArrivedShelter: (npcId: RescueNpcId) => void;
  onTransitionArea: (targetArea: RescueAreaId) => void;
  onFinalEscapeTrigger: () => void;
  onPickupCoinOrShard: (pickupId: string) => void;
}

export interface FrostpeakSceneLaunchData extends SceneLaunchData {
  areaId: RescueAreaId;
  spawnSide: 'left' | 'right';
  initialHearts: number;
  rescueState: RescueExpeditionState;
  highlightedItemId: string | null;
  expeditionCallbacks: FrostpeakSceneCallbacks;
}

interface ObstacleNode {
  obstacleId: string;
  x: number;
  y: number;
  sprite: Phaser.GameObjects.Image;
  blocker?: Phaser.GameObjects.Rectangle;
  bridgeTiles: Phaser.Physics.Arcade.Sprite[];
  badge: Phaser.GameObjects.Text;
  highlightRing: Phaser.GameObjects.Rectangle;
}

interface NpcNode {
  npcId: RescueNpcId;
  sprite: Phaser.GameObjects.Image;
  cage?: Phaser.GameObjects.Image;
  label: Phaser.GameObjects.Text;
  x: number;
  y: number;
  shelterX: number;
  shelterY: number;
  evacuating: boolean;
  arrivedReported: boolean;
  arrivalRetryAfter: number;
}

export class FrostpeakRescueScene extends BasePlatformScene {
  private areaConfig!: ExpeditionAreaConfig;
  private rescueState!: RescueExpeditionState;
  private highlightedItemId: string | null = null;
  private expCallbacks!: FrostpeakSceneCallbacks;
  private spawnSide: 'left' | 'right' = 'left';

  private darknessOverlay?: Phaser.GameObjects.Rectangle;
  private obstacleNodes: ObstacleNode[] = [];
  private snareNode: {
    snareId: string;
    x: number;
    y: number;
    sprite: Phaser.GameObjects.Image;
    blocker: Phaser.GameObjects.Rectangle;
    badge: Phaser.GameObjects.Text;
  } | null = null;
  private objectNodes: Array<{
    obj: InspectableWorldObject;
    sprite: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
  }> = [];
  private dropNodes: Array<{
    drop: RescueDroppedItem;
    sprite: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
  }> = [];
  private npcNodes: NpcNode[] = [];
  private shelterSprite?: Phaser.GameObjects.Image;
  private leftArch?: { sprite: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text; targetArea: RescueAreaId };
  private rightArch?: {
    sprite: Phaser.GameObjects.Image;
    label: Phaser.GameObjects.Text;
    targetArea?: RescueAreaId;
    isFinalEscape?: boolean;
  };
  private transitionCooldownUntil = 0;
  private modalLock = false;
  private nearbyPrompt: string | null = null;
  private resolvedObstacleSet = new Set<string>();
  private resolvedSnareSet = new Set<string>();
  private collectedPickupIds = new Set<string>();

  constructor() {
    super({ key: 'FrostpeakRescueScene' });
  }

  private rebuildResolvedCaches() {
    this.resolvedObstacleSet.clear();
    this.resolvedSnareSet.clear();
    if (!this.rescueState || !this.areaConfig) return;
    for (const obs of this.areaConfig.obstacles) {
      if (isObstacleResolved(this.rescueState, obs.obstacleId)) {
        this.resolvedObstacleSet.add(obs.obstacleId);
      }
    }
    const expMeta = readExpeditionMeta(this.rescueState);
    for (const snareId of expMeta.resolvedSnares) {
      this.resolvedSnareSet.add(snareId);
    }
    for (const pickupId of expMeta.collectedPickups) {
      this.collectedPickupIds.add(pickupId);
    }
  }

  public init(data?: Partial<FrostpeakSceneLaunchData>) {
    super.init(data);
    const areaId = data?.areaId || data?.rescueState?.currentArea || 'blocked_mountain_pass';
    this.areaConfig = EXPEDITION_AREAS[areaId] || EXPEDITION_AREAS.blocked_mountain_pass;
    this.rescueState = data?.rescueState as RescueExpeditionState;
    this.highlightedItemId = data?.highlightedItemId || null;
    this.expCallbacks = data?.expeditionCallbacks as FrostpeakSceneCallbacks;
    this.spawnSide = data?.spawnSide || 'left';
    this.hearts = Math.max(1, Math.min(3, data?.initialHearts ?? 3));
    this.lastCheckpoint =
      this.spawnSide === 'right'
        ? { ...this.areaConfig.spawnRight }
        : { ...this.areaConfig.spawnLeft };
    this.obstacleNodes = [];
    this.snareNode = null;
    this.objectNodes = [];
    this.dropNodes = [];
    this.npcNodes = [];
    this.transitionCooldownUntil = 0;
    this.modalLock = false;
    this.nearbyPrompt = null;
    this.collectedPickupIds = new Set<string>();
    this.rebuildResolvedCaches();
  }

  public preload() {
    this.preloadLofiAssets();
    if (!this.textures.exists('bg-story')) {
      this.load.image('bg-story', '/src/assets/images/story_day_backdrop_1796431188511.jpg');
    }
    if (!this.textures.exists('bg-rescue')) {
      this.load.image('bg-rescue', '/src/assets/images/rescue_night_backdrop_1796431188976.jpg');
    }
  }

  public create() {
    this.worldWidth = this.areaConfig.worldWidth;
    this.worldHeight = this.areaConfig.worldHeight;
    this.objectiveTotal = 1;
    this.objectiveCount = this.rescueState.completedAreas.includes(this.areaConfig.id) ? 1 : 0;
    this.objectiveLabel = `Area ${this.areaConfig.stepNumber}: ${this.areaConfig.title}`;

    const bgKey = this.areaConfig.id === 'blocked_mountain_pass' ? 'bg-story' : 'bg-rescue';
    this.setupCommonWorld(bgKey, this.areaConfig.tileKey);
    generateFrostpeakExpeditionTextures(this);

    this.buildExpeditionEntities();
    this.syncWithRescueState(this.rescueState);

    this.transitionCooldownUntil = this.time.now + 900;
    this.flashHint(`Area ${this.areaConfig.stepNumber}/5: ${this.areaConfig.title} — ${this.areaConfig.subtitle}`);
  }

  public setModalLocked(locked: boolean) {
    this.modalLock = locked;
    this.setPaused(locked);
  }

  public setHighlightedItemId(itemId: string | null) {
    this.highlightedItemId = itemId;
    this.refreshHighlightsAndVisuals();
  }

  public syncWithRescueState(nextState: RescueExpeditionState) {
    this.rescueState = nextState;
    this.rebuildResolvedCaches();
    this.refreshHighlightsAndVisuals();
  }

  public syncHearts(hearts: number) {
    if (this.runEnded) return;
    const clamped = Math.max(1, Math.min(3, Math.floor(hearts)));
    if (this.hearts !== clamped) {
      this.hearts = clamped;
      this.pushHud(true);
    }
  }

  /**
   * Used by Drag & Drop from RescueBackpackBar to map a client (pointerup) coordinate
   * directly onto any Phaser obstacle (or snare) on the game canvas.
   */
  public getObstacleAtClientPoint(clientX: number, clientY: number): {
    kind: 'obstacle' | 'snare';
    id: string;
  } | null {
    const canvas = this.game.canvas;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (
      clientX < rect.left ||
      clientX > rect.right ||
      clientY < rect.top ||
      clientY > rect.bottom
    ) {
      return null;
    }

    const scaleX = (this.scale.width || 1280) / Math.max(1, rect.width);
    const scaleY = (this.scale.height || 720) / Math.max(1, rect.height);
    const camX = (clientX - rect.left) * scaleX;
    const camY = (clientY - rect.top) * scaleY;
    const worldPt = this.cameras.main.getWorldPoint(camX, camY);

    for (const node of this.obstacleNodes) {
      if (Phaser.Math.Distance.Between(worldPt.x, worldPt.y, node.x, node.y) <= 90) {
        return { kind: 'obstacle', id: node.obstacleId };
      }
    }
    if (
      this.snareNode &&
      Phaser.Math.Distance.Between(worldPt.x, worldPt.y, this.snareNode.x, this.snareNode.y) <= 95
    ) {
      return { kind: 'snare', id: this.snareNode.snareId };
    }
    return null;
  }

  protected onCoinCollected(coin: Phaser.Physics.Arcade.Sprite) {
    const pickupId = coin.getData('pickupId') as string | undefined;
    if (pickupId && !this.collectedPickupIds.has(pickupId)) {
      this.collectedPickupIds.add(pickupId);
      this.expCallbacks?.onPickupCoinOrShard(pickupId);
    }
  }

  protected onShardCollected(shard: Phaser.Physics.Arcade.Sprite) {
    const pickupId = shard.getData('pickupId') as string | undefined;
    if (pickupId && !this.collectedPickupIds.has(pickupId)) {
      this.collectedPickupIds.add(pickupId);
      this.expCallbacks?.onPickupCoinOrShard(pickupId);
    }
  }

  protected buildLevel(tileKey: string) {
    const expMeta = readExpeditionMeta(this.rescueState);

    for (const run of this.areaConfig.platforms) {
      this.addGroundRun(tileKey, run.startX, run.y, run.count);
    }

    this.areaConfig.coins.forEach((arc, idx) => {
      const pickupId = `${this.areaConfig.id}_coin_${idx}`;
      if (!expMeta.collectedPickups.includes(pickupId)) {
        const coins = this.spawnCoinArc(arc.x, arc.y, arc.count, 44);
        for (const coin of coins) {
          coin.setData('pickupId', pickupId);
        }
      }
    });

    this.areaConfig.shards.forEach((sh, idx) => {
      const pickupId = `${this.areaConfig.id}_shard_${idx}`;
      if (!expMeta.collectedPickups.includes(pickupId)) {
        const shard = this.shardsGroup.create(sh.x, sh.y, 'sui-shard') as Phaser.Physics.Arcade.Sprite;
        shard.setData('pickupId', pickupId);
      }
    });

    for (const slime of this.areaConfig.slimes) {
      this.spawnSlime(slime.x, slime.y, slime.minX, slime.maxX, slime.speed);
    }

    for (const sp of this.areaConfig.spikes) {
      this.spawnSpikes(sp.x, sp.y, sp.count);
    }
  }

  private buildExpeditionEntities() {
    // 1. Ambient darkness overlay (brightens when obs_caves_dark_tunnel resolves in Area 4)
    if (this.areaConfig.ambientDarkness > 0) {
      this.darknessOverlay = this.add
        .rectangle(
          this.worldWidth / 2,
          this.worldHeight / 2,
          this.worldWidth,
          this.worldHeight,
          0x020617,
          this.areaConfig.ambientDarkness
        )
        .setDepth(25);
    }

    // 2. Phase 5 Obstacles placed in the live Phaser world
    for (const placement of this.areaConfig.obstacles) {
      const def = getRescueObstacleById(placement.obstacleId);
      if (!def) continue;

      const resolved = isObstacleResolved(this.rescueState, placement.obstacleId);
      const texKey = this.getObstacleTextureKey(placement.obstacleId, resolved);

      const highlightRing = this.add
        .rectangle(placement.x, placement.y, 118, 148, 0x38bdf8, 0)
        .setStrokeStyle(4, 0xfbbf24, 0)
        .setDepth(6);

      const sprite = this.add
        .image(placement.x, placement.y, texKey)
        .setDepth(7)
        .setInteractive({ useHandCursor: true });

      sprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        this.expCallbacks.onObstacleAttempt(placement.obstacleId, 'select_interact');
      });

      const badge = this.add
        .text(placement.x, placement.y - 84, def.title, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '15px',
          fontStyle: 'bold',
          color: resolved ? '#6ee7b7' : '#fde047',
          backgroundColor: '#071326',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(28);

      let blocker: Phaser.GameObjects.Rectangle | undefined;
      if (placement.blocksPath) {
        blocker = this.add.rectangle(placement.x, placement.y - 20, 68, 220, 0x000000, 0);
        this.physics.add.existing(blocker, true);
        const blockerBody = blocker.body as Phaser.Physics.Arcade.StaticBody;
        if (resolved) {
          blockerBody.enable = false;
        }
        this.physics.add.collider(this.player, blocker);
      }

      const bridgeTiles: Phaser.Physics.Arcade.Sprite[] = [];
      if (placement.spawnsBridge) {
        for (let i = 0; i < placement.spawnsBridge.count; i++) {
          const tile = this.physics.add.sprite(
            placement.spawnsBridge.startX + i * 74 + 32,
            placement.spawnsBridge.y + 12,
            'tile-bridge'
          );
          tile.setImmovable(true);
          (tile.body as Phaser.Physics.Arcade.Body).setAllowGravity(false);
          tile.setDepth(6);
          if (!resolved) {
            tile.setVisible(false);
            (tile.body as Phaser.Physics.Arcade.Body).enable = false;
          }
          this.physics.add.collider(this.player, tile);
          bridgeTiles.push(tile);
        }
      }

      this.obstacleNodes.push({
        obstacleId: placement.obstacleId,
        x: placement.x,
        y: placement.y,
        sprite,
        blocker,
        bridgeTiles,
        badge,
        highlightRing,
      });
    }

    // 3. Area 3 / Area 5 Environmental Snare (tool-based rescue trigger)
    if (this.areaConfig.snare) {
      const snare = this.areaConfig.snare;
      const resolved = isSnareResolved(this.rescueState, snare.snareId);
      const sprite = this.add
        .image(snare.x, snare.y, resolved ? 'fp-snare-open' : 'fp-snare-locked')
        .setDepth(8)
        .setInteractive({ useHandCursor: true });

      sprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        this.expCallbacks.onSnareAttempt(snare.snareId);
      });

      const blocker = this.add.rectangle(snare.x, snare.y - 20, 58, 170, 0x000000, 0);
      this.physics.add.existing(blocker, true);
      if (resolved) {
        (blocker.body as Phaser.Physics.Arcade.StaticBody).enable = false;
      }
      this.physics.add.collider(this.player, blocker);

      const badge = this.add
        .text(snare.x, snare.y - 66, resolved ? `${snare.title} (Cleared)` : snare.title, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: resolved ? '#6ee7b7' : '#67e8f9',
          backgroundColor: '#071326',
          padding: { x: 7, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(28);

      this.snareNode = {
        snareId: snare.snareId,
        x: snare.x,
        y: snare.y,
        sprite,
        blocker,
        badge,
      };
    }

    // 4. Inspectable World Objects (Collectibles & Journal Clues)
    for (const placement of this.areaConfig.worldObjects) {
      const obj = INSPECTABLE_WORLD_OBJECTS.find((o) => o.objectId === placement.objectId);
      if (!obj) continue;
      const texKey = obj.collectible ? 'fp-object-supply' : 'fp-object-clue';
      const sprite = this.add
        .image(placement.x, placement.y, texKey)
        .setDepth(7)
        .setInteractive({ useHandCursor: true });

      sprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        this.expCallbacks.onInspectWorldObject(obj);
      });

      const label = this.add
        .text(placement.x, placement.y - 38, obj.title, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '12px',
          fontStyle: 'bold',
          color: obj.collectible ? '#bae6fd' : '#fde68a',
          backgroundColor: '#071326',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(27);

      this.objectNodes.push({ obj, sprite, label });
    }

    // 5. Safe Shelter Beacon & Zone
    if (this.areaConfig.shelterZone) {
      const sz = this.areaConfig.shelterZone;
      this.shelterSprite = this.add
        .image(sz.x, sz.y, 'fp-shelter-tent')
        .setDepth(6)
        .setInteractive({ useHandCursor: true });
      this.shelterSprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        this.handleShelterInteraction(sz.npcId);
      });
      this.add
        .text(sz.x, sz.y - 68, `SAFE SHELTER: ${sz.label}`, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fde047',
          backgroundColor: '#071326',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(28);
    }

    // 6. Approved NPCs (Trapped / Evacuating / Confirmed in Shelter)
    for (const npcCfg of this.areaConfig.npcs) {
      const entry = getRescueNpcEntry(npcCfg.npcId);
      const status = getNpcRescueStatus(this.rescueState, npcCfg.npcId);
      const startX = status === 'sheltered' ? npcCfg.shelterX : npcCfg.x;
      const startY = status === 'sheltered' ? npcCfg.shelterY : npcCfg.y;

      const sprite = this.add
        .image(startX, startY, 'villager')
        .setDepth(9)
        .setScale(1.15)
        .setInteractive({ useHandCursor: true });

      sprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        this.expCallbacks.onNpcInteract(npcCfg.npcId);
      });

      const label = this.add
        .text(startX, startY - 46, entry.displayName, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: status === 'sheltered' ? '#6ee7b7' : '#ffffff',
          backgroundColor: '#071326',
          padding: { x: 6, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(28);

      this.npcNodes.push({
        npcId: npcCfg.npcId,
        sprite,
        label,
        x: startX,
        y: startY,
        shelterX: npcCfg.shelterX,
        shelterY: npcCfg.shelterY,
        evacuating: status === 'awaiting_shelter',
        arrivedReported: status === 'sheltered',
        arrivalRetryAfter: 0,
      });
    }

    // 7. Connected Left Return & Right Forward Transition Arches
    if (this.areaConfig.leftReturnArch) {
      const la = this.areaConfig.leftReturnArch;
      const sprite = this.add
        .image(la.x, la.y, 'portal-arch')
        .setDepth(5)
        .setScale(0.85)
        .setTint(0x93c5fd)
        .setInteractive({ useHandCursor: true });
      sprite.on('pointerdown', () => {
        if (!this.modalLock && !this.runEnded) {
          this.expCallbacks.onTransitionArea(la.targetArea);
        }
      });
      const label = this.add
        .text(la.x, la.y - 84, la.label, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#bae6fd',
          backgroundColor: '#071326',
          padding: { x: 6, y: 3 },
        })
        .setOrigin(0.5)
        .setDepth(28);
      this.leftArch = { sprite, label, targetArea: la.targetArea };
    }

    if (this.areaConfig.rightNextArch) {
      const ra = this.areaConfig.rightNextArch;
      const sprite = this.add
        .image(ra.x, ra.y, 'portal-arch')
        .setDepth(5)
        .setInteractive({ useHandCursor: true });
      sprite.on('pointerdown', () => {
        if (this.modalLock || this.runEnded) return;
        if (ra.isFinalEscape) {
          this.expCallbacks.onFinalEscapeTrigger();
        } else if (ra.targetArea) {
          this.expCallbacks.onTransitionArea(ra.targetArea);
        }
      });
      const label = this.add
        .text(ra.x, ra.y - 96, ra.label, {
          fontFamily: 'Fredoka, Nunito, sans-serif',
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fde047',
          backgroundColor: '#071326',
          padding: { x: 8, y: 4 },
        })
        .setOrigin(0.5)
        .setDepth(28);
      this.rightArch = {
        sprite,
        label,
        targetArea: ra.targetArea,
        isFinalEscape: ra.isFinalEscape,
      };
    }

    this.rebuildDropNodes();
  }

  private getObstacleTextureKey(obstacleId: string, resolved: boolean): string {
    switch (obstacleId) {
      case 'obs_pass_landslide':
        return resolved ? 'fp-landslide-cleared' : 'fp-landslide-blocked';
      case 'obs_pass_jammed_crate':
        return 'crate';
      case 'obs_discovery_chasm':
        return resolved ? 'tile-bridge' : 'wood-sign';
      case 'obs_discovery_climber_aid':
        return 'fp-climber-post';
      case 'obs_caves_dark_tunnel':
        return resolved ? 'fp-tunnel-lit' : 'fp-tunnel-dark';
      case 'obs_caves_hoist_gate':
        return resolved ? 'fp-hoist-open' : 'fp-hoist-locked';
      default:
        return 'crate';
    }
  }

  private snapDropToSafePlatform(wx: number, wy: number): { x: number; y: number } {
    const surfaces: Array<{ startX: number; endX: number; y: number }> = this.areaConfig.platforms.map((p) => ({
      startX: p.startX,
      endX: p.startX + p.count * 64,
      y: p.y,
    }));

    for (const obs of this.areaConfig.obstacles) {
      if (obs.spawnsBridge && isObstacleResolved(this.rescueState, obs.obstacleId)) {
        surfaces.push({
          startX: obs.spawnsBridge.startX,
          endX: obs.spawnsBridge.startX + obs.spawnsBridge.count * 74 + 22,
          y: obs.spawnsBridge.y,
        });
      }
    }

    if (surfaces.length === 0) {
      return { x: wx, y: wy };
    }

    const candidates = surfaces.filter((s) => wx >= s.startX + 24 && wx <= s.endX - 24);
    let chosen = candidates[0];
    if (candidates.length > 1) {
      chosen = candidates.reduce((best, s) =>
        Math.abs(wy - (s.y - 26)) < Math.abs(wy - (best.y - 26)) ? s : best
      );
    }

    let safeX = wx;
    if (!chosen) {
      chosen = surfaces.reduce((best, s) => {
        const clampedS = Math.max(s.startX + 36, Math.min(s.endX - 36, wx));
        const clampedBest = Math.max(best.startX + 36, Math.min(best.endX - 36, wx));
        return Math.abs(wx - clampedS) < Math.abs(wx - clampedBest) ? s : best;
      });
      safeX = Math.max(chosen.startX + 36, Math.min(chosen.endX - 36, wx));
    }

    const safeY = chosen.y - 26;
    for (const sp of this.areaConfig.spikes) {
      if (Math.abs(sp.y - chosen.y) <= 24) {
        const spStart = sp.x;
        const spEnd = sp.x + sp.count * 48;
        if (safeX >= spStart - 28 && safeX <= spEnd + 28) {
          const leftAlt = spStart - 34;
          const rightAlt = spEnd + 34;
          if (leftAlt >= chosen.startX + 28) {
            safeX = leftAlt;
          } else if (rightAlt <= chosen.endX - 28) {
            safeX = rightAlt;
          }
        }
      }
    }

    return { x: Math.round(safeX), y: Math.round(safeY) };
  }

  private rebuildDropNodes() {
    const areaDrops = this.rescueState.droppedItems.filter(
      (d) => d.area === this.areaConfig.id
    );
    const nextById = new Map<string, RescueDroppedItem>();
    for (const d of areaDrops) {
      nextById.set(d.dropId, d);
    }

    const keptNodes: Array<{
      drop: RescueDroppedItem;
      sprite: Phaser.GameObjects.Image;
      label: Phaser.GameObjects.Text;
    }> = [];
    const existingIds = new Set<string>();

    for (const node of this.dropNodes) {
      const next = nextById.get(node.drop.dropId);
      const unchanged =
        next &&
        next.itemId === node.drop.itemId &&
        next.x === node.drop.x &&
        next.y === node.drop.y &&
        next.name === node.drop.name;
      if (unchanged) {
        node.drop = next;
        keptNodes.push(node);
        existingIds.add(next.dropId);
      } else {
        node.sprite.destroy();
        node.label.destroy();
      }
    }

    for (const drop of areaDrops) {
      if (existingIds.has(drop.dropId)) continue;
      // Map normalized 0..900 x into area's world width and snap safely onto solid terrain
      const rawWx = Math.round((drop.x / 900) * (this.worldWidth - 220)) + 110;
      const rawWy = Math.min(556, Math.max(360, Math.round((drop.y / 380) * 320) + 230));
      const { x: wx, y: wy } = this.snapDropToSafePlatform(rawWx, rawWy);
      const sprite = this.add
        .image(wx, wy, 'fp-dropped-pack')
        .setDepth(26)
        .setInteractive({ useHandCursor: true });

      const def = getRescueItemDef(drop.itemId);
      const label = this.add
        .text(wx, wy - 28, `Dropped: ${def?.shortLabel || drop.name}`, {
          fontFamily: 'Nunito, sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#6ee7b7',
          backgroundColor: '#064e3b',
          padding: { x: 5, y: 2 },
        })
        .setOrigin(0.5)
        .setDepth(27);

      const entry = { drop, sprite, label };
      sprite.on('pointerdown', () => {
        if (!this.modalLock && !this.runEnded) {
          this.expCallbacks.onInspectDroppedItem(entry.drop);
        }
      });

      keptNodes.push(entry);
    }

    this.dropNodes = keptNodes;
  }

  private refreshHighlightsAndVisuals() {
    const fieldMeta = readFieldKitMeta(this.rescueState);
    const collected = new Set(fieldMeta.collectedWorldObjectIds);

    // World collectibles vanish once collected (reappear if essential anti-softlock restores them)
    for (const node of this.objectNodes) {
      const hidden = node.obj.collectible && collected.has(node.obj.objectId);
      node.sprite.setVisible(!hidden);
      node.label.setVisible(!hidden);
    }

    // Obstacles update visually & unlock blockers / bridges / cave light
    for (const node of this.obstacleNodes) {
      const resolved = isObstacleResolved(this.rescueState, node.obstacleId);
      const compatible = isItemCompatibleWithObstacle(
        this.rescueState,
        node.obstacleId,
        this.highlightedItemId
      );
      node.sprite.setTexture(this.getObstacleTextureKey(node.obstacleId, resolved));
      if (node.obstacleId === 'obs_pass_jammed_crate' && resolved) {
        node.sprite.setY(node.y - 95);
        node.sprite.setAlpha(0.75);
      }

      if (node.blocker) {
        (node.blocker.body as Phaser.Physics.Arcade.StaticBody).enable = !resolved;
      }

      for (const tile of node.bridgeTiles) {
        tile.setVisible(resolved);
        (tile.body as Phaser.Physics.Arcade.Body).enable = resolved;
      }

      if (compatible && !resolved) {
        node.highlightRing.setFillStyle(0x38bdf8, 0.22);
        node.highlightRing.setStrokeStyle(4, 0xfbbf24, 1);
      } else {
        node.highlightRing.setFillStyle(0x38bdf8, 0);
        node.highlightRing.setStrokeStyle(0, 0xfbbf24, 0);
      }

      const def = getRescueObstacleById(node.obstacleId);
      if (def) {
        node.badge.setText(
          resolved
            ? `${def.title} (Cleared)`
            : compatible
            ? `USE ITEM: ${def.title}`
            : def.title
        );
        node.badge.setColor(resolved ? '#6ee7b7' : compatible ? '#fde047' : '#fda4af');
      }
    }

    // Area 4 darkness lifts when obs_caves_dark_tunnel is resolved
    if (this.darknessOverlay && this.areaConfig.id === 'echoing_caves') {
      const lit = isObstacleResolved(this.rescueState, 'obs_caves_dark_tunnel');
      this.darknessOverlay.setAlpha(lit ? 0.08 : this.areaConfig.ambientDarkness);
    }

    // Snare visual & physical barrier sync
    if (this.snareNode) {
      const resolved = isSnareResolved(this.rescueState, this.snareNode.snareId);
      this.snareNode.sprite.setTexture(resolved ? 'fp-snare-open' : 'fp-snare-locked');
      (this.snareNode.blocker.body as Phaser.Physics.Arcade.StaticBody).enable = !resolved;
      const snare = this.areaConfig.snare!;
      this.snareNode.badge.setText(resolved ? `${snare.title} (Cleared)` : snare.title);
      this.snareNode.badge.setColor(resolved ? '#6ee7b7' : '#67e8f9');
    }

    // NPC positions / evacuation triggers
    for (const npc of this.npcNodes) {
      const status = getNpcRescueStatus(this.rescueState, npc.npcId);
      if (status === 'awaiting_shelter') {
        npc.evacuating = true;
        npc.arrivedReported = false;
      } else if (status === 'sheltered') {
        npc.evacuating = false;
        npc.arrivedReported = true;
        npc.sprite.setPosition(npc.shelterX, npc.shelterY);
        npc.label.setPosition(npc.shelterX, npc.shelterY - 46);
        npc.label.setColor('#6ee7b7');
      } else {
        npc.evacuating = false;
        npc.arrivedReported = false;
      }
    }

    this.rebuildDropNodes();
  }

  private handleShelterInteraction(npcId: RescueNpcId) {
    const status = getNpcRescueStatus(this.rescueState, npcId);
    if (status === 'awaiting_shelter') {
      this.expCallbacks.onNpcArrivedShelter(npcId);
    } else {
      this.expCallbacks.onNpcInteract(npcId);
    }
  }

  protected onInteractPressed() {
    if (this.modalLock || this.runEnded) return;
    const px = this.player.x;
    const py = this.player.y;

    // 1. Nearby dropped item
    for (const dn of this.dropNodes) {
      if (Phaser.Math.Distance.Between(px, py, dn.sprite.x, dn.sprite.y) < 110) {
        this.expCallbacks.onInspectDroppedItem(dn.drop);
        return;
      }
    }

    // 2. Nearby inspectable world object
    for (const objNode of this.objectNodes) {
      if (!objNode.sprite.visible) continue;
      if (Phaser.Math.Distance.Between(px, py, objNode.sprite.x, objNode.sprite.y) < 115) {
        this.expCallbacks.onInspectWorldObject(objNode.obj);
        return;
      }
    }

    // 3. Nearby Phase 5 obstacle
    for (const obs of this.obstacleNodes) {
      if (Phaser.Math.Distance.Between(px, py, obs.x, obs.y) < 145) {
        this.expCallbacks.onObstacleAttempt(obs.obstacleId, 'select_interact');
        return;
      }
    }

    // 4. Nearby Area 3/5 snare
    if (
      this.snareNode &&
      Phaser.Math.Distance.Between(px, py, this.snareNode.x, this.snareNode.y) < 145
    ) {
      this.expCallbacks.onSnareAttempt(this.snareNode.snareId);
      return;
    }

    // 5. Nearby shelter zone
    if (
      this.areaConfig.shelterZone &&
      Phaser.Math.Distance.Between(px, py, this.areaConfig.shelterZone.x, this.areaConfig.shelterZone.y) < 140
    ) {
      this.handleShelterInteraction(this.areaConfig.shelterZone.npcId);
      return;
    }

    // 6. Nearby NPC
    for (const npc of this.npcNodes) {
      if (Phaser.Math.Distance.Between(px, py, npc.sprite.x, npc.sprite.y) < 140) {
        this.expCallbacks.onNpcInteract(npc.npcId);
        return;
      }
    }

    // 7. Nearby Left/Right Transition Arches
    if (
      this.leftArch &&
      Phaser.Math.Distance.Between(px, py, this.leftArch.sprite.x, this.leftArch.sprite.y) < 120
    ) {
      this.expCallbacks.onTransitionArea(this.leftArch.targetArea);
      return;
    }
    if (
      this.rightArch &&
      Phaser.Math.Distance.Between(px, py, this.rightArch.sprite.x, this.rightArch.sprite.y) < 120
    ) {
      if (this.rightArch.isFinalEscape) {
        this.expCallbacks.onFinalEscapeTrigger();
      } else if (this.rightArch.targetArea) {
        this.expCallbacks.onTransitionArea(this.rightArch.targetArea);
      }
      return;
    }

    soundFx.click();
    this.flashHint('Walk near an object, obstacle, villager, shelter, or trail arch and press E / ACT.');
  }

  protected damagePlayer(amount: number, reason: string, respawnAtCheckpoint = false) {
    if (this.runEnded || this.time.now < this.invulnUntil) return;
    const prevHearts = this.hearts;
    const nextHearts = Math.max(0, prevHearts - amount);

    this.hearts = nextHearts;
    this.invulnUntil = this.time.now + 1200;
    soundFx.hurt();

    if (nextHearts <= 0) {
      this.runEnded = true;
      this.playPlayerAnim('lofi-hurt', true);
      this.physics.world.pause();
      this.resetInputs();
      soundFx.gameOver();
      this.expCallbacks.onAllHeartsLost(reason);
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
    this.flashHint(`${reason} (${nextHearts}/3 Hearts remaining)`);
    this.expCallbacks.onHeartDamaged(prevHearts, nextHearts);
  }

  protected updateSceneSpecific(time: number, delta: number) {
    if (this.modalLock || this.runEnded) return;

    // 1. Update evacuating NPCs moving visibly toward their Safe Shelter Beacon
    for (const npc of this.npcNodes) {
      if (npc.evacuating && !npc.arrivedReported) {
        const dx = npc.shelterX - npc.sprite.x;
        const step = (155 * delta) / 1000;
        if (Math.abs(dx) <= step + 8) {
          npc.sprite.setPosition(npc.shelterX, npc.shelterY);
          npc.label.setPosition(npc.shelterX, npc.shelterY - 46);
          npc.evacuating = false;
          npc.arrivedReported = true;
          npc.arrivalRetryAfter = time + 3500;
          this.expCallbacks.onNpcArrivedShelter(npc.npcId);
        } else {
          const nextX = npc.sprite.x + Math.sign(dx) * step;
          const hop = Math.abs(Math.sin(time * 0.008)) * 8;
          npc.sprite.setPosition(nextX, npc.shelterY - hop);
          npc.label.setPosition(nextX, npc.shelterY - 46 - hop);
        }
      } else if (
        npc.arrivedReported &&
        time > npc.arrivalRetryAfter &&
        getNpcRescueStatus(this.rescueState, npc.npcId) === 'awaiting_shelter'
      ) {
        // Retry confirmation cleanly if an earlier server arrival request failed transiently
        npc.arrivalRetryAfter = time + 4000;
        this.expCallbacks.onNpcArrivedShelter(npc.npcId);
      }
    }

    // 2. Ground-verified checkpoints so mid-air jumps over abysses NEVER trap Lofi in a death loop
    const px = this.player.x;
    const py = this.player.y;
    const withinRadius = (x: number, y: number, r: number) => {
      const dx = px - x;
      const dy = py - y;
      return dx * dx + dy * dy < r * r;
    };

    const pBody = this.player.body as Phaser.Physics.Arcade.Body;
    const isGroundedSafe = Boolean(pBody && (pBody.blocked.down || pBody.touching.down));
    if (isGroundedSafe) {
      const nearSpikes = this.spikesGroup
        .getChildren()
        .some((child) => {
          const sp = child as Phaser.Physics.Arcade.Sprite;
          return withinRadius(sp.x, sp.y, 62);
        });
      if (!nearSpikes && Math.abs(px - this.lastCheckpoint.x) >= 180 && px > 160) {
        this.lastCheckpoint = { x: Math.round(px), y: Math.round(py - 12) };
      }
    }

    // 3. Auto-trigger transition when walking directly into Left/Right Trail Arches (after short spawn cooldown)
    if (time > this.transitionCooldownUntil) {
      if (this.leftArch && withinRadius(this.leftArch.sprite.x, this.leftArch.sprite.y, 52)) {
        this.transitionCooldownUntil = time + 1400;
        this.expCallbacks.onTransitionArea(this.leftArch.targetArea);
        return;
      }

      if (this.rightArch && withinRadius(this.rightArch.sprite.x, this.rightArch.sprite.y, 52)) {
        this.transitionCooldownUntil = time + 1400;
        if (this.rightArch.isFinalEscape) {
          this.expCallbacks.onFinalEscapeTrigger();
        } else if (this.rightArch.targetArea) {
          this.expCallbacks.onTransitionArea(this.rightArch.targetArea);
        }
        return;
      }
    }

    // 4. Contextual nearby prompt for touch/keyboard clarity (zero per-frame Set/sqrt allocations)
    let prompt: string | null = null;

    for (const obs of this.obstacleNodes) {
      if (!this.resolvedObstacleSet.has(obs.obstacleId) && withinRadius(obs.x, obs.y, 145)) {
        const def = getRescueObstacleById(obs.obstacleId);
        prompt = `Near ${def?.title || 'Obstacle'} — Select or Drag item, or press E / ACT`;
        break;
      }
    }
    if (
      !prompt &&
      this.snareNode &&
      !this.resolvedSnareSet.has(this.snareNode.snareId) &&
      withinRadius(this.snareNode.x, this.snareNode.y, 145)
    ) {
      prompt = `Near ${this.areaConfig.snare?.title} — Select Pickaxe/Crank & press E / ACT`;
    }
    if (!prompt) {
      for (const objNode of this.objectNodes) {
        if (objNode.sprite.visible && withinRadius(objNode.sprite.x, objNode.sprite.y, 115)) {
          prompt = `Inspect ${objNode.obj.title} (Press E / ACT or Tap)`;
          break;
        }
      }
    }
    if (!prompt) {
      for (const npc of this.npcNodes) {
        if (withinRadius(npc.sprite.x, npc.sprite.y, 130)) {
          const entry = getRescueNpcEntry(npc.npcId);
          prompt = `Talk to ${entry.displayName} (Press E / ACT or Tap)`;
          break;
        }
      }
    }
    this.nearbyPrompt = prompt;
  }

  protected pushHud(force: boolean): boolean {
    const pushed = super.pushHud(force);
    if (!pushed || !this.expCallbacks) return false;
    const normX = Math.max(48, Math.min(860, Math.round((this.player.x / this.worldWidth) * 900)));
    const normY = Math.max(88, Math.min(340, Math.round((this.player.y / this.worldHeight) * 380)));
    this.expCallbacks.onAreaHudUpdate({
      hearts: this.hearts,
      maxHearts: this.maxHearts,
      coins: this.coinsCollected,
      hintText: this.activeHint,
      speechBubble: this.speechBubble,
      paused: this.isPaused,
      playerPos: {
        area: this.areaConfig.id,
        x: normX,
        y: normY,
      },
      nearbyPrompt: this.nearbyPrompt,
    });
    return true;
  }
}

export function getCosmeticForScene(equippedId: string) {
  return COSMETIC_CATALOG.find((c) => c.id === equippedId) || COSMETIC_CATALOG[0];
}
