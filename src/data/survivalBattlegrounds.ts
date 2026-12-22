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
    subtitle: 'Moonlit ruins, wooden bridges, hanging traps, spikes, caves & twin snowflake portals.',
    difficultyLabel: 'Challenging',
    biome: 'moonlit_tundra',
    backdropKey: 'bg-rescue',
    tintHex: 0xffffff,
    skyOverlayHex: 'rgba(30, 27, 75, 0.08)',
    worldWidth: Math.round(2048 * 1.35), // 2765 (exact 8:3)
    worldHeight: Math.round(768 * 1.35), // 1037 (exact 8:3)
    // Spawn safely on the upper-left portal plateau beside the first Snowflake Portal
    spawnPoint: { x: Math.round(240 * 1.35), y: Math.round(150 * 1.35) },
    spawnEdges: [
      // Upper-center ruin & upper-right watchtower
      { x: Math.round(720 * 1.35), y: Math.round(188 * 1.35) },
      { x: Math.round(1580 * 1.35), y: Math.round(188 * 1.35) },
      // Middle-left cave & middle-right cave
      { x: Math.round(140 * 1.35), y: Math.round(355 * 1.35) },
      { x: Math.round(1880 * 1.35), y: Math.round(355 * 1.35) },
      // Lower-left floor & lower-right cave
      { x: Math.round(260 * 1.35), y: Math.round(628 * 1.35) },
      { x: Math.round(1900 * 1.35), y: Math.round(568 * 1.35) },
    ],
    skySpawnY: { min: Math.round(85 * 1.35), max: Math.round(520 * 1.35) },
    // Kept empty so no generic tiles or procedural props cover the approved artwork
    platforms: [],
    landmarks: [],
    hazards: [
      // Ground & elevated spike traps (reuses existing 6% Survival Mode spike damage)
      {
        id: 'ft-spikes-upper-right',
        kind: 'spikes',
        x: Math.round(1207 * 1.35),
        y: Math.round(312 * 1.35),
        width: Math.round(132 * 1.35),
        damagePct: 6,
        invisible: true,
      },
      {
        id: 'ft-spikes-mid-left',
        kind: 'spikes',
        x: Math.round(565 * 1.35),
        y: Math.round(524 * 1.35),
        width: Math.round(150 * 1.35),
        damagePct: 6,
        invisible: true,
      },
      {
        id: 'ft-spikes-bottom-center',
        kind: 'spikes',
        x: Math.round(925 * 1.35),
        y: Math.round(726 * 1.35),
        width: Math.round(90 * 1.35),
        damagePct: 6,
        invisible: true,
      },
      // Two suspended spiked log traps matching the artwork (reuses existing 8% log damage)
      {
        id: 'ft-hanging-log-mid',
        kind: 'hanging_log',
        x: Math.round(968 * 1.35),
        y: Math.round(632 * 1.35),
        width: Math.round(108 * 1.35),
        height: Math.round(28 * 1.35),
        damagePct: 8,
        invisible: true,
      },
      {
        id: 'ft-hanging-log-right',
        kind: 'hanging_log',
        x: Math.round(1390 * 1.35),
        y: Math.round(492 * 1.35),
        width: Math.round(112 * 1.35),
        height: Math.round(28 * 1.35),
        damagePct: 8,
        invisible: true,
      },
      // Lower-right swinging spiked mace flail anchored to the timber gantry beam (8% damage)
      {
        id: 'ft-swinging-mace-right',
        kind: 'swinging_log',
        x: Math.round(1620 * 1.35),
        y: Math.round(438 * 1.35),
        swingRadius: Math.round(115 * 1.35),
        damagePct: 8,
        invisible: true,
      },
    ],
    mappedArt: {
      textureKey: 'srv-map-frozen-tundra',
      url: '/assets/aistudio/IMG_2443_00b1993a.png',
      nativeWidth: 2048,
      nativeHeight: 768,
      uniformScale: 1.35,
      cameraZoom: 0.9,
      // Keep energyPortal pointing at lower portal for backward compatibility
      energyPortal: {
        id: 'ft-portal-lower',
        label: 'Lower Snowflake Portal',
        x: Math.round(1374 * 1.35),
        floorY: Math.round(678 * 1.35),
        width: Math.round(105 * 1.35),
        height: Math.round(98 * 1.35),
      },
      // BOTH portals share the SAME single once-per-wave refill opportunity
      energyPortals: [
        {
          id: 'ft-portal-upper-left',
          label: 'Upper Snowflake Portal',
          x: Math.round(173 * 1.35),
          floorY: Math.round(212 * 1.35),
          width: Math.round(100 * 1.35),
          height: Math.round(96 * 1.35),
        },
        {
          id: 'ft-portal-lower',
          label: 'Lower Snowflake Portal',
          x: Math.round(1374 * 1.35),
          floorY: Math.round(678 * 1.35),
          width: Math.round(105 * 1.35),
          height: Math.round(98 * 1.35),
        },
      ],
      staircases: [
        // Stepped stone passage connecting Middle-Center Pillar down-right to the Lower Portal deck
        {
          id: 'ft-mid-to-lower-steps',
          startX: Math.round(1020 * 1.35),
          startY: Math.round(466 * 1.35),
          endX: Math.round(1200 * 1.35),
          endY: Math.round(678 * 1.35),
          steps: 10,
        },
      ],
      collisions: [
        // ---- UPPER TIER (one-way platforms; real drop gap between x=1055..1200) ----
        { id: 'ft-f1-left-portal', x: 0, y: Math.round(212 * 1.35), width: Math.round(380 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ft-f1-upper-bridge', x: Math.round(380 * 1.35), y: Math.round(247 * 1.35), width: Math.round(225 * 1.35), height: 18, oneWay: true, tier: 'upper' },
        { id: 'ft-f1-center-ruin', x: Math.round(605 * 1.35), y: Math.round(247 * 1.35), width: Math.round(215 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ft-f1-center-step', x: Math.round(820 * 1.35), y: Math.round(292 * 1.35), width: Math.round(235 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        // Real gap x=1055..1200 (196px world width) leading down toward center ledges & lower portal
        { id: 'ft-f1-right-spikes', x: Math.round(1200 * 1.35), y: Math.round(312 * 1.35), width: Math.round(240 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ft-f1-watchtower', x: Math.round(1440 * 1.35), y: Math.round(244 * 1.35), width: Math.round(270 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ft-f1-far-right', x: Math.round(1710 * 1.35), y: Math.round(215 * 1.35), width: Math.round(338 * 1.35), height: 20, oneWay: true, tier: 'upper' },

        // ---- TRAVERSAL STEPPING LEDGES (matching visible center stone slab & wooden tower/gantry crossbeams) ----
        // Every vertical climb step is <= 143px (< Lofi's ~153.9px max jump height)
        { id: 'ft-float-left-upper-beam', x: Math.round(310 * 1.35), y: Math.round(312 * 1.35), width: Math.round(110 * 1.35), height: 16, oneWay: true, tier: 'floating' },
        { id: 'ft-float-left-lower-beam', x: Math.round(310 * 1.35), y: Math.round(590 * 1.35), width: Math.round(110 * 1.35), height: 16, oneWay: true, tier: 'floating' },
        { id: 'ft-float-center-stone', x: Math.round(1090 * 1.35), y: Math.round(384 * 1.35), width: Math.round(155 * 1.35), height: 18, oneWay: true, tier: 'floating' },
        { id: 'ft-float-right-gantry-beam', x: Math.round(1660 * 1.35), y: Math.round(520 * 1.35), width: Math.round(105 * 1.35), height: 16, oneWay: true, tier: 'floating' },

        // ---- MIDDLE TIER (wooden bridges, caves & rocky spike sections; real drop gaps preserved) ----
        { id: 'ft-f2-left-cave', x: 0, y: Math.round(412 * 1.35), width: Math.round(275 * 1.35), height: 20, oneWay: true, tier: 'middle' },
        // Real chasm x=275..365 (122px world width) between left cave & wooden bridge
        { id: 'ft-f2-mid-bridge', x: Math.round(365 * 1.35), y: Math.round(496 * 1.35), width: Math.round(200 * 1.35), height: 18, oneWay: true, tier: 'middle' },
        { id: 'ft-f2-mid-spikes', x: Math.round(565 * 1.35), y: Math.round(524 * 1.35), width: Math.round(195 * 1.35), height: 20, oneWay: true, tier: 'middle' },
        // Real drop shaft x=760..825 (88px world width) above bottom spikes & hanging log
        { id: 'ft-f2-center-pillar', x: Math.round(825 * 1.35), y: Math.round(466 * 1.35), width: Math.round(235 * 1.35), height: 20, oneWay: true, tier: 'middle' },
        // Real central opening x=1060..1495 (stairwell & hanging spiked log zone above lower Snowflake Portal)
        { id: 'ft-f2-right-gantry', x: Math.round(1495 * 1.35), y: Math.round(414 * 1.35), width: Math.round(215 * 1.35), height: 18, oneWay: true, tier: 'middle' },
        { id: 'ft-f2-right-cave', x: Math.round(1710 * 1.35), y: Math.round(412 * 1.35), width: Math.round(338 * 1.35), height: 20, oneWay: true, tier: 'middle' },

        // ---- LOWER TIER (solid terrain preventing fall-out-of-world; follows visible elevation steps) ----
        { id: 'ft-f3-lower-left', x: 0, y: Math.round(688 * 1.35), width: Math.round(468 * 1.35), height: Math.round(80 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ft-f3-lower-center', x: Math.round(468 * 1.35), y: Math.round(726 * 1.35), width: Math.round(612 * 1.35), height: Math.round(42 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ft-f3-lower-portal-deck', x: Math.round(1080 * 1.35), y: Math.round(678 * 1.35), width: Math.round(630 * 1.35), height: Math.round(90 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ft-f3-lower-right-cave', x: Math.round(1710 * 1.35), y: Math.round(625 * 1.35), width: Math.round(338 * 1.35), height: Math.round(143 * 1.35), oneWay: false, tier: 'lower' },

        // ---- OUTER BOUNDARY WALLS ----
        { id: 'ft-wall-left-outer', x: -32, y: 0, width: 32, height: Math.round(768 * 1.35), oneWay: false, tier: 'wall' },
        { id: 'ft-wall-right-outer', x: Math.round(2048 * 1.35), y: 0, width: 32, height: Math.round(768 * 1.35), oneWay: false, tier: 'wall' },
      ],
    },
    specialGuardians: ['frost_demon', 'frost_wraith'],
    accentColor: '#a78bfa',
    badgeColor: '#6366f1',
  },
  {
    id: 'frostfall',
    name: 'Frostfall',
    subtitle: 'Sunlit thawing ruins, waterfalls, suspension bridges, flooded paths, spikes & twin portals.',
    difficultyLabel: 'Intense',
    biome: 'stormy_frostfall',
    backdropKey: 'bg-rescue',
    tintHex: 0xffffff,
    skyOverlayHex: 'rgba(14, 116, 144, 0.04)',
    worldWidth: Math.round(2066 * 1.35), // 2789 (exact 2.7148:1)
    worldHeight: Math.round(761 * 1.35), // 1027 (exact 2.7148:1)
    // Safe spawn on upper-left abandoned building plateau beside the Upper-Left Snowflake Portal
    spawnPoint: { x: Math.round(295 * 1.35), y: Math.round(165 * 1.35) },
    spawnEdges: [
      // Upper tier — broken stone arch & watchtower
      { x: Math.round(720 * 1.35), y: Math.round(200 * 1.35) },
      { x: Math.round(1840 * 1.35), y: Math.round(190 * 1.35) },
      // Middle tier — central bridge & right cave
      { x: Math.round(900 * 1.35), y: Math.round(405 * 1.35) },
      { x: Math.round(1780 * 1.35), y: Math.round(445 * 1.35) },
      // Lower tier — left cave & lower wooden bridge
      { x: Math.round(170 * 1.35), y: Math.round(618 * 1.35) },
      { x: Math.round(780 * 1.35), y: Math.round(598 * 1.35) },
    ],
    skySpawnY: { min: Math.round(80 * 1.35), max: Math.round(520 * 1.35) },
    // Kept empty so no generic tiles or procedural props cover the approved Frostfall artwork
    platforms: [],
    landmarks: [],
    hazards: [
      // Central elevated spike section (reuses existing 6% Survival Mode spike damage)
      {
        id: 'ff-spikes-center',
        kind: 'spikes',
        x: Math.round(1095 * 1.35),
        y: Math.round(444 * 1.35),
        width: Math.round(165 * 1.35),
        damagePct: 6,
        invisible: true,
      },
      // Flooded lower melt-water channels (reuses existing melt_pool rules: 4% tick damage / 26% chill slow)
      // Subtle translucent shimmer leaves the painted blue water fully visible
      {
        id: 'ff-water-lower-left',
        kind: 'melt_pool',
        x: Math.round(380 * 1.35),
        y: Math.round(718 * 1.35),
        width: Math.round(195 * 1.35),
        damagePct: 4,
        slowPct: 26,
        invisible: true,
      },
      {
        id: 'ff-water-lower-center',
        kind: 'melt_pool',
        x: Math.round(1005 * 1.35),
        y: Math.round(718 * 1.35),
        width: Math.round(115 * 1.35),
        damagePct: 4,
        slowPct: 26,
        invisible: true,
      },
      {
        id: 'ff-water-lower-right',
        kind: 'melt_pool',
        x: Math.round(1530 * 1.35),
        y: Math.round(708 * 1.35),
        width: Math.round(536 * 1.35),
        damagePct: 4,
        slowPct: 26,
        invisible: true,
      },
    ],
    mappedArt: {
      textureKey: 'srv-map-frostfall',
      url: '/assets/aistudio/IMG_2444_186389ba.png',
      nativeWidth: 2066,
      nativeHeight: 761,
      uniformScale: 1.35,
      cameraZoom: 0.9,
      // Backward-compatible primary portal reference
      energyPortal: {
        id: 'ff-portal-lower',
        label: 'Lower Snowflake Portal',
        x: Math.round(1232 * 1.35),
        floorY: Math.round(668 * 1.35),
        width: Math.round(102 * 1.35),
        height: Math.round(98 * 1.35),
      },
      // BOTH Frostfall Snowflake Portals share ONE single once-per-wave refill opportunity
      energyPortals: [
        {
          id: 'ff-portal-upper-left',
          label: 'Upper Snowflake Portal',
          x: Math.round(228 * 1.35),
          floorY: Math.round(230 * 1.35),
          width: Math.round(98 * 1.35),
          height: Math.round(96 * 1.35),
        },
        {
          id: 'ff-portal-lower',
          label: 'Lower Snowflake Portal',
          x: Math.round(1232 * 1.35),
          floorY: Math.round(668 * 1.35),
          width: Math.round(102 * 1.35),
          height: Math.round(98 * 1.35),
        },
      ],
      staircases: [],
      collisions: [
        // ---- UPPER TIER (one-way platforms preserving bridges, ruins & watchtower) ----
        { id: 'ff-f1-left-building', x: 0, y: Math.round(230 * 1.35), width: Math.round(375 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ff-f1-left-bridge', x: Math.round(375 * 1.35), y: Math.round(248 * 1.35), width: Math.round(215 * 1.35), height: 18, oneWay: true, tier: 'upper' },
        { id: 'ff-f1-left-arch', x: Math.round(590 * 1.35), y: Math.round(256 * 1.35), width: Math.round(265 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ff-f1-center-bridge', x: Math.round(855 * 1.35), y: Math.round(292 * 1.35), width: Math.round(460 * 1.35), height: 18, oneWay: true, tier: 'upper' },
        { id: 'ff-f1-right-arch', x: Math.round(1315 * 1.35), y: Math.round(270 * 1.35), width: Math.round(355 * 1.35), height: 20, oneWay: true, tier: 'upper' },
        { id: 'ff-f1-watchtower', x: Math.round(1670 * 1.35), y: Math.round(250 * 1.35), width: Math.round(396 * 1.35), height: 20, oneWay: true, tier: 'upper' },

        // ---- STEPPING LEDGES (connecting lower/middle/upper tiers cleanly within 153.9px jump height) ----
        { id: 'ff-float-waterfall-top-step', x: Math.round(420 * 1.35), y: Math.round(300 * 1.35), width: Math.round(140 * 1.35), height: 16, oneWay: true, tier: 'floating' },
        { id: 'ff-float-waterfall-low-step', x: Math.round(560 * 1.35), y: Math.round(452 * 1.35), width: Math.round(135 * 1.35), height: 16, oneWay: true, tier: 'floating' },
        { id: 'ff-float-melting-ice', x: Math.round(370 * 1.35), y: Math.round(506 * 1.35), width: Math.round(155 * 1.35), height: 18, oneWay: true, tier: 'floating' },
        { id: 'ff-float-lower-mid-step', x: Math.round(1310 * 1.35), y: Math.round(590 * 1.35), width: Math.round(150 * 1.35), height: 18, oneWay: true, tier: 'floating' },
        { id: 'ff-float-right-mid-step', x: Math.round(1560 * 1.35), y: Math.round(582 * 1.35), width: Math.round(150 * 1.35), height: 18, oneWay: true, tier: 'floating' },
        { id: 'ff-float-right-arch-step', x: Math.round(1470 * 1.35), y: Math.round(465 * 1.35), width: Math.round(150 * 1.35), height: 18, oneWay: true, tier: 'floating' },
        { id: 'ff-float-right-arch-top', x: Math.round(1410 * 1.35), y: Math.round(380 * 1.35), width: Math.round(125 * 1.35), height: 16, oneWay: true, tier: 'floating' },

        // ---- MIDDLE TIER (waterfall terrace, central bridge, spike platform & right cave) ----
        // Real drop opening x=0..375 beside left waterfall & lower-left cave
        { id: 'ff-f2-waterfall-ledge', x: Math.round(375 * 1.35), y: Math.round(382 * 1.35), width: Math.round(340 * 1.35), height: 20, oneWay: true, tier: 'middle' },
        { id: 'ff-f2-center-bridge', x: Math.round(715 * 1.35), y: Math.round(465 * 1.35), width: Math.round(345 * 1.35), height: 18, oneWay: true, tier: 'middle' },
        { id: 'ff-f2-center-spikes', x: Math.round(1060 * 1.35), y: Math.round(444 * 1.35), width: Math.round(255 * 1.35), height: 20, oneWay: true, tier: 'middle' },
        // Real drop gap x=1315..1345 leading down toward lower portal deck
        { id: 'ff-f2-right-cave', x: Math.round(1345 * 1.35), y: Math.round(506 * 1.35), width: Math.round(721 * 1.35), height: 20, oneWay: true, tier: 'middle' },

        // ---- LOWER TIER (solid foundation: left cave, flooded channels, dry bridge & portal deck) ----
        { id: 'ff-f3-left-cave', x: 0, y: Math.round(676 * 1.35), width: Math.round(380 * 1.35), height: Math.round(85 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ff-f3-flood-left', x: Math.round(380 * 1.35), y: Math.round(718 * 1.35), width: Math.round(195 * 1.35), height: Math.round(43 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ff-f3-lower-bridge', x: Math.round(575 * 1.35), y: Math.round(656 * 1.35), width: Math.round(430 * 1.35), height: 20, oneWay: true, tier: 'lower' },
        // Flooded channel directly beneath lower wooden bridge & center gap
        { id: 'ff-f3-flood-center', x: Math.round(575 * 1.35), y: Math.round(718 * 1.35), width: Math.round(545 * 1.35), height: Math.round(43 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ff-f3-portal-deck', x: Math.round(1120 * 1.35), y: Math.round(668 * 1.35), width: Math.round(410 * 1.35), height: Math.round(93 * 1.35), oneWay: false, tier: 'lower' },
        { id: 'ff-f3-flood-right', x: Math.round(1530 * 1.35), y: Math.round(708 * 1.35), width: Math.round(536 * 1.35), height: Math.round(53 * 1.35), oneWay: false, tier: 'lower' },

        // ---- OUTER BOUNDARY WALLS ----
        { id: 'ff-wall-left-outer', x: -32, y: 0, width: 32, height: Math.round(761 * 1.35), oneWay: false, tier: 'wall' },
        { id: 'ff-wall-right-outer', x: Math.round(2066 * 1.35), y: 0, width: 32, height: Math.round(761 * 1.35), oneWay: false, tier: 'wall' },
      ],
    },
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
