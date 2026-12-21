import type { SurvivalBattlegroundDef, SurvivalBattlegroundId } from '../types/survival.ts';

/**
 * Three wide horizontal Survival Mode battlegrounds.
 * Visual layouts are inspired by PDF References C, D, and E (not literal collision maps).
 * Platform elevations stay within Lofi's comfortable jump envelope (~154px max jump height).
 */
const FROSTPEAK_MAP_SCALE = 1.5;
const FP_W = Math.round(2172 * FROSTPEAK_MAP_SCALE); // 3258 (exact 3:1)
const FP_H = Math.round(724 * FROSTPEAK_MAP_SCALE);  // 1086 (exact 3:1)
const fx = (nativeX: number) => Math.round(nativeX * FROSTPEAK_MAP_SCALE);
const fy = (nativeY: number) => Math.round(nativeY * FROSTPEAK_MAP_SCALE);

export const SURVIVAL_BATTLEGROUNDS: readonly SurvivalBattlegroundDef[] = [
  {
    id: 'frostpeak_island',
    name: 'Frostpeak Island',
    subtitle: 'Three-tier alpine island, floating ice ledges, diagonal stairs, crystal caves & energy portal.',
    difficultyLabel: 'Standard',
    biome: 'alpine_day',
    backdropKey: 'bg-story',
    tintHex: 0xffffff,
    skyOverlayHex: 'rgba(14, 165, 233, 0.04)',
    worldWidth: FP_W,
    worldHeight: FP_H,
    // Spawn on middle floor beside the houses & staircase mouth so all 3 tiers are visible right away
    spawnPoint: { x: fx(900), y: fy(340) },
    spawnEdges: [
      // Floor 1 (Upper) — Left portal & right village
      { x: fx(220), y: fy(140) },
      { x: fx(1920), y: fy(175) },
      // Floor 2 (Middle) — Left & right crystal caves
      { x: fx(160), y: fy(315) },
      { x: fx(1960), y: fy(325) },
      // Floor 3 (Underground) — Left & right crystal caves
      { x: fx(220), y: fy(580) },
      { x: fx(1920), y: fy(580) },
    ],
    skySpawnY: { min: fy(80), max: fy(500) },
    // Kept empty for mapped-art Frostpeak Island so no clashing tile blocks or procedural props render
    platforms: [],
    hazards: [],
    landmarks: [],
    mappedArt: {
      textureKey: 'srv-map-frostpeak',
      url: '/assets/aistudio/IMG_2442_1c11f6cb.png',
      nativeWidth: 2172,
      nativeHeight: 724,
      uniformScale: FROSTPEAK_MAP_SCALE,
      cameraZoom: 0.88,
      upperPortal: { x: fx(221), floorY: fy(194) },
      energyPortal: {
        id: 'fp-energy-portal',
        label: 'Snowflake Portal',
        x: fx(1115),
        floorY: fy(637),
        width: fx(120),
        height: fx(105),
      },
      staircases: [
        // Visible diagonal stone/snow staircase descending left-to-right from Floor 2 to Floor 3
        {
          id: 'fp-mid-to-lower-stair',
          startX: fx(1040),
          startY: fy(442),
          endX: fx(1350),
          endY: fy(637),
          steps: 10,
        },
      ],
      collisions: [
        // ---- FLOOR 1 (UPPER SURFACE) — one-way so Lofi can jump up from Floor 2 or drop down ----
        // Small crystal chute drop gap at x: 372..418 (69px wide) lets mobile players drop straight onto the Left Ice Ledge
        { id: 'fp-f1-left-portal', x: fx(0), y: fy(194), width: fx(372), height: 22, oneWay: true, tier: 'upper' },
        { id: 'fp-f1-mid-left', x: fx(420), y: fy(233), width: fx(220), height: 22, oneWay: true, tier: 'upper' },
        { id: 'fp-f1-mid-center-left', x: fx(640), y: fy(256), width: fx(380), height: 22, oneWay: true, tier: 'upper' },
        // Small ice shaft drop gap at x: 1185..1235 right above Center Floating Ledge
        { id: 'fp-f1-center-dip-l', x: fx(1020), y: fy(288), width: fx(165), height: 22, oneWay: true, tier: 'upper' },
        { id: 'fp-f1-center-dip-r', x: fx(1235), y: fy(288), width: fx(205), height: 22, oneWay: true, tier: 'upper' },
        { id: 'fp-f1-mid-right', x: fx(1440), y: fy(262), width: fx(150), height: 22, oneWay: true, tier: 'upper' },
        { id: 'fp-f1-right-village', x: fx(1590), y: fy(229), width: fx(582), height: 22, oneWay: true, tier: 'upper' },

        // ---- FLOATING ICE LEDGES (stepping stones between Floor 1 and Floor 2; all jumps <= 141px < 154px max) ----
        { id: 'fp-float-left', x: fx(372), y: fy(278), width: fx(116), height: 18, oneWay: true, tier: 'floating' },
        { id: 'fp-float-center', x: fx(1178), y: fy(352), width: fx(132), height: 18, oneWay: true, tier: 'floating' },
        { id: 'fp-float-right', x: fx(1612), y: fy(320), width: fx(116), height: 18, oneWay: true, tier: 'floating' },

        // ---- FLOOR 2 (MIDDLE CAVERN) — one-way with stairwell opening at x: 1040..1125 ----
        { id: 'fp-f2-left-cave', x: fx(0), y: fy(372), width: fx(420), height: 22, oneWay: true, tier: 'middle' },
        { id: 'fp-f2-mid-left', x: fx(420), y: fy(405), width: fx(620), height: 22, oneWay: true, tier: 'middle' },
        // Stairwell mouth x: 1040..1125 lets Lofi walk naturally down the visible stone stairs to Floor 3
        { id: 'fp-f2-center-houses', x: fx(1125), y: fy(442), width: fx(515), height: 22, oneWay: true, tier: 'middle' },
        { id: 'fp-f2-right-step', x: fx(1640), y: fy(414), width: fx(120), height: 22, oneWay: true, tier: 'middle' },
        { id: 'fp-f2-right-cave', x: fx(1760), y: fy(382), width: fx(412), height: 22, oneWay: true, tier: 'middle' },

        // ---- FLOOR 3 (UNDERGROUND CAVERN) — solid bottom floor including Snowflake Portal & side crystal caves ----
        { id: 'fp-f3-underground', x: fx(0), y: fy(637), width: FP_W, height: FP_H - fy(637), oneWay: false, tier: 'lower' },

        // ---- SIDE CRYSTAL CAVE BOUNDARY WALLS ----
        { id: 'fp-wall-left-outer', x: -32, y: 0, width: 32, height: FP_H, oneWay: false, tier: 'wall' },
        { id: 'fp-wall-right-outer', x: FP_W, y: 0, width: 32, height: FP_H, oneWay: false, tier: 'wall' },
      ],
    },
    accentColor: '#38bdf8',
    badgeColor: '#0ea5e9',
  },
  {
    id: 'frozen_tundra',
    name: 'Frozen Tundra',
    subtitle: 'Moonlit cracked ice, melt pools, swinging logs & 2 special Guardians.',
    difficultyLabel: 'Challenging',
    biome: 'moonlit_tundra',
    backdropKey: 'bg-rescue',
    tintHex: 0xc4b5fd,
    skyOverlayHex: 'rgba(30, 27, 75, 0.25)',
    worldWidth: 2496,
    worldHeight: 760,
    spawnPoint: { x: 1248, y: 500 },
    spawnEdges: [
      { x: 130, y: 530 },
      { x: 2360, y: 530 },
      { x: 700, y: 400 },
      { x: 1800, y: 400 },
    ],
    skySpawnY: { min: 140, max: 310 },
    platforms: [
      { id: 'ft-floor', x: 0, y: 632, widthTiles: 39, kind: 'solid' },
      { id: 'ft-west-ice', x: 220, y: 508, widthTiles: 5, kind: 'unstable', prop: 'ruin' },
      { id: 'ft-mid-west', x: 640, y: 428, widthTiles: 4, kind: 'bridge' },
      { id: 'ft-center', x: 1000, y: 508, widthTiles: 7, kind: 'solid', prop: 'arch' },
      { id: 'ft-center-top', x: 1120, y: 382, widthTiles: 4, kind: 'unstable' },
      { id: 'ft-mid-east', x: 1560, y: 428, widthTiles: 4, kind: 'bridge' },
      { id: 'ft-east-ice', x: 1940, y: 508, widthTiles: 5, kind: 'unstable', prop: 'cave' },
    ],
    hazards: [
      { id: 'ft-spikes-1', kind: 'spikes', x: 540, y: 632, width: 96, damagePct: 6 },
      { id: 'ft-melt-1', kind: 'melt_pool', x: 880, y: 632, width: 120, damagePct: 4, slowPct: 26 },
      { id: 'ft-log-1', kind: 'swinging_log', x: 1248, y: 210, swingRadius: 155, damagePct: 8 },
      { id: 'ft-melt-2', kind: 'melt_pool', x: 1540, y: 632, width: 120, damagePct: 4, slowPct: 26 },
      { id: 'ft-spikes-2', kind: 'spikes', x: 1860, y: 632, width: 96, damagePct: 6 },
    ],
    landmarks: [
      { kind: 'tree', x: 160, y: 632, scale: 1 },
      { kind: 'ruin', x: 380, y: 508, scale: 1.05 },
      { kind: 'arch', x: 1248, y: 508, scale: 1.1 },
      { kind: 'tree', x: 1460, y: 632, scale: 0.9 },
      { kind: 'cave', x: 2120, y: 508, scale: 1.05 },
      { kind: 'tree', x: 2350, y: 632, scale: 1 },
    ],
    specialGuardians: ['frost_demon', 'frost_wraith'],
    accentColor: '#a78bfa',
    badgeColor: '#6366f1',
  },
  {
    id: 'frostfall',
    name: 'Frostfall',
    subtitle: 'Ruined frontier, collapsing ledges, crystal caves & aerial swarms.',
    difficultyLabel: 'Intense',
    biome: 'stormy_frostfall',
    backdropKey: 'bg-rescue',
    tintHex: 0x67e8f9,
    skyOverlayHex: 'rgba(8, 47, 73, 0.32)',
    worldWidth: 2560,
    worldHeight: 760,
    spawnPoint: { x: 1280, y: 500 },
    spawnEdges: [
      { x: 130, y: 530 },
      { x: 2430, y: 530 },
      { x: 640, y: 390 },
      { x: 1920, y: 390 },
    ],
    skySpawnY: { min: 130, max: 330 },
    platforms: [
      { id: 'ff-floor', x: 0, y: 632, widthTiles: 40, kind: 'solid' },
      { id: 'ff-west-ruin', x: 180, y: 508, widthTiles: 5, kind: 'solid', prop: 'ruin' },
      { id: 'ff-west-drop', x: 540, y: 440, widthTiles: 4, kind: 'collapsing' },
      { id: 'ff-mid-bridge', x: 840, y: 372, widthTiles: 4, kind: 'bridge' },
      { id: 'ff-center', x: 1120, y: 508, widthTiles: 5, kind: 'solid', prop: 'watchtower' },
      { id: 'ff-east-bridge', x: 1480, y: 372, widthTiles: 4, kind: 'bridge' },
      { id: 'ff-east-drop', x: 1780, y: 440, widthTiles: 4, kind: 'collapsing' },
      { id: 'ff-east-cave', x: 2080, y: 508, widthTiles: 5, kind: 'solid', prop: 'crystal' },
    ],
    hazards: [
      { id: 'ff-spikes-1', kind: 'spikes', x: 660, y: 632, width: 96, damagePct: 6 },
      { id: 'ff-spikes-2', kind: 'spikes', x: 1820, y: 632, width: 96, damagePct: 6 },
    ],
    landmarks: [
      { kind: 'ruin', x: 300, y: 508, scale: 1.1 },
      { kind: 'crystal', x: 760, y: 632, scale: 1.05 },
      { kind: 'waterfall', x: 1030, y: 632, scale: 1.1 },
      { kind: 'watchtower', x: 1280, y: 508, scale: 1.1 },
      { kind: 'crystal', x: 1620, y: 632, scale: 1.1 },
      { kind: 'cave', x: 2220, y: 508, scale: 1.1 },
      { kind: 'tree', x: 120, y: 632, scale: 0.95 },
      { kind: 'tree', x: 2440, y: 632, scale: 1 },
    ],
    accentColor: '#22d3ee',
    badgeColor: '#0891b2',
  },
];

const BATTLEGROUND_MAP = new Map<SurvivalBattlegroundId, SurvivalBattlegroundDef>(
  SURVIVAL_BATTLEGROUNDS.map((b) => [b.id, b])
);

export function getSurvivalBattleground(id: SurvivalBattlegroundId): SurvivalBattlegroundDef {
  return BATTLEGROUND_MAP.get(id) || SURVIVAL_BATTLEGROUNDS[0];
}
