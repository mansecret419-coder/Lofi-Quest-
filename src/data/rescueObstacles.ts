import { RescueAreaId } from '../types/rescue';

export type LofiInteractionAnimationType =
  | 'examine'
  | 'use_tool'
  | 'push_move'
  | 'repair_mechanism'
  | 'build_assemble'
  | 'assist';

export interface RescueObstacleHintTier {
  tier: 1 | 2 | 3;
  label: 'Observation' | 'Direction' | 'Strong Clue';
  /** Base template text when prerequisite objects are already discovered or held. */
  discoveredText: string;
  /** Safe guidance text when the needed object/ingredients have not yet been discovered. */
  undiscoveredText: string;
  /** Optional prerequisite world object IDs or item IDs that count as discovered context. */
  relevantObjectIds?: string[];
  relevantItemIds?: string[];
}

export interface RescueObstacleDef {
  id: string;
  area: RescueAreaId;
  x: number;
  y: number;
  title: string;
  artworkKey:
    | 'landslide'
    | 'jammed_crate'
    | 'broken_chasm'
    | 'climber_beacon'
    | 'dark_cavern'
    | 'hoist_gate';
  acceptedItemIds: string[];
  /** True only for non-reusable items when the action succeeds; tools remain false. */
  consumesItem: boolean;
  animationType: LofiInteractionAnimationType;
  animationDurationMs: number;
  animationLabel: string;
  environmentalChange: string;
  blockedDescription: string;
  resolvedDescription: string;
  hints: [RescueObstacleHintTier, RescueObstacleHintTier, RescueObstacleHintTier];
}

export const RESCUE_OBSTACLES: readonly RescueObstacleDef[] = [
  {
    id: 'obs_pass_landslide',
    area: 'blocked_mountain_pass',
    x: 470,
    y: 148,
    title: 'Frozen Landslide Blockage',
    artworkKey: 'landslide',
    acceptedItemIds: ['sturdy_pickaxe'],
    consumesItem: false,
    animationType: 'use_tool',
    animationDurationMs: 950,
    animationLabel: 'Lofi swings the Sturdy Pickaxe to split the frozen rubble!',
    environmentalChange: 'landslide_cleared',
    blockedDescription:
      'Packed snow and jagged frost boulders seal the upper pass ridge.',
    resolvedDescription:
      'Fractured ice boulders have been split aside, opening a clean trail forward.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'Thin fracture lines run straight through the packed ice—hard steel could break them apart without wasting supplies.',
        undiscoveredText:
          'Thin fracture lines run straight through the packed ice—something sturdy and iron-headed could split them apart.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_pass_pickaxe'],
        relevantItemIds: ['sturdy_pickaxe'],
        discoveredText:
          'Your Sturdy Pickaxe is a reusable tool suited for hard ice blockages. Select it or drag it onto the landslide.',
        undiscoveredText:
          'Look closely around Blocked Mountain Pass for an intact warden tool half-buried near the outpost entrance.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_pass_pickaxe'],
        relevantItemIds: ['sturdy_pickaxe'],
        discoveredText:
          'Select Sturdy Pickaxe in your Backpack and tap Frozen Landslide Blockage (or drag the Pickaxe onto it). The tool stays reusable.',
        undiscoveredText:
          'Inspect the snowbank near the left side of Blocked Mountain Pass to collect the Sturdy Pickaxe, then use it directly on this rubble.',
      },
    ],
  },
  {
    id: 'obs_pass_jammed_crate',
    area: 'blocked_mountain_pass',
    x: 745,
    y: 162,
    title: 'Wedged Supply Crate',
    artworkKey: 'jammed_crate',
    acceptedItemIds: ['sturdy_pickaxe'],
    consumesItem: false,
    animationType: 'push_move',
    animationDurationMs: 1000,
    animationLabel: 'Lofi pries and pushes the wedged crate clear of the trail!',
    environmentalChange: 'crate_shifted',
    blockedDescription:
      'A heavy frozen cargo crate sits jammed between two granite boulders.',
    resolvedDescription:
      'The cargo crate has been pried and pushed flush against the rock wall.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'Frost locks the base of the heavy crate to the granite rim—bare hands alone cannot budge it safely.',
        undiscoveredText:
          'Frost locks the base of the heavy crate to the granite rim—bare hands alone cannot budge it safely.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_pass_pickaxe'],
        relevantItemIds: ['sturdy_pickaxe'],
        discoveredText:
          'A solid iron tool like your Sturdy Pickaxe can break the ice seal and lever the crate forward without being consumed.',
        undiscoveredText:
          'Search Blocked Mountain Pass for a sturdy iron tool strong enough to chip ice seals and lever heavy timber.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_pass_pickaxe'],
        relevantItemIds: ['sturdy_pickaxe'],
        discoveredText:
          'Use your reusable Sturdy Pickaxe on the Wedged Supply Crate via Select & Interact or Drag & Drop.',
        undiscoveredText:
          'Inspect and collect the Sturdy Pickaxe in Blocked Mountain Pass first, then apply it to pry this crate loose.',
      },
    ],
  },
  {
    id: 'obs_discovery_chasm',
    area: 'first_discovery',
    x: 385,
    y: 148,
    title: 'Broken Mountain Crossing',
    artworkKey: 'broken_chasm',
    acceptedItemIds: ['bridge_kit'],
    consumesItem: true,
    animationType: 'build_assemble',
    animationDurationMs: 1100,
    animationLabel: 'Lofi anchors and builds the Lashed Bridge Span across the gap!',
    environmentalChange: 'bridge_deployed',
    blockedDescription:
      'The old trail bridge collapsed into the ravine, leaving an uncrossable drop.',
    resolvedDescription:
      'A tight Lashed Bridge Span spans the ravine securely for safe footing.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'Anchor posts on both sides of the chasm remain intact, but loose planks or rope alone cannot hold weight.',
        undiscoveredText:
          'Anchor posts on both sides of the chasm remain intact—crossing requires bound timber sturdy enough to bear weight.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_pass_rope', 'obj_pass_plank', 'obj_pass_warden_sign'],
        relevantItemIds: ['rope_coil', 'timber_plank', 'bridge_kit'],
        discoveredText:
          'Open Combine in your Backpack to lash Hemp Rope + Pine Plank together before building across the gap.',
        undiscoveredText:
          'Check Blocked Mountain Pass for salvageable wood planking, climbing cordage, and field notes explaining bridge assembly.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_pass_rope', 'obj_pass_plank'],
        relevantItemIds: ['rope_coil', 'timber_plank', 'bridge_kit'],
        discoveredText:
          'Craft Lashed Bridge Span (Hemp Rope + Pine Plank) via Combine, then apply it directly to Broken Mountain Crossing.',
        undiscoveredText:
          'Collect Hemp Rope and Pine Plank in Blocked Mountain Pass, combine them in your Backpack, and place the bridge span here.',
      },
    ],
  },
  {
    id: 'obs_discovery_climber_aid',
    area: 'first_discovery',
    x: 735,
    y: 175,
    title: 'Chilled Climber Emergency Post',
    artworkKey: 'climber_beacon',
    acceptedItemIds: ['frost_herbs', 'field_stretcher'],
    consumesItem: true,
    animationType: 'assist',
    animationDurationMs: 1050,
    animationLabel: 'Lofi stabilizes the chilled climber with emergency rescue aid!',
    environmentalChange: 'climber_assisted',
    blockedDescription:
      'A stranded trail spotter huddles by an iced emergency beacon, shivering from the sudden freeze.',
    resolvedDescription:
      'Emergency supplies warmed and stabilized the trail spotter until full rescue support arrives.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'Biting wind has drained the spotter’s warmth—soothing alpine medicine or a padded carrier would help stabilize them.',
        undiscoveredText:
          'Biting wind has drained the spotter’s warmth—medical leaves or padded transport gear could help them recover.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_pass_herbs', 'obj_discovery_birch', 'obj_discovery_wool'],
        relevantItemIds: ['frost_herbs', 'birch_poles', 'wool_blanket', 'field_stretcher'],
        discoveredText:
          'Use Warmfrost Herbs directly, or combine Twin Birch Poles + Warden Wool Cloth into an Emergency Stretcher.',
        undiscoveredText:
          'Inspect sheltered ledges in Blocked Mountain Pass for warming alpine herbs, or search First Discovery for poles and wool cloth.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_pass_herbs', 'obj_discovery_birch', 'obj_discovery_wool'],
        relevantItemIds: ['frost_herbs', 'field_stretcher'],
        discoveredText:
          'Select or drag Warmfrost Herbs (or your crafted Emergency Stretcher) onto the Chilled Climber Emergency Post.',
        undiscoveredText:
          'Pick up the Warmfrost Herb Bundle in Blocked Mountain Pass (or craft Emergency Stretcher here) and apply it to this post.',
      },
    ],
  },
  {
    id: 'obs_caves_dark_tunnel',
    area: 'echoing_caves',
    x: 245,
    y: 150,
    title: 'Unlit Ice Cavern Mouth',
    artworkKey: 'dark_cavern',
    acceptedItemIds: ['lit_lantern'],
    consumesItem: false,
    animationType: 'examine',
    animationDurationMs: 850,
    animationLabel: 'Lofi raises the Lit Storm Lantern and examines the cavern depths!',
    environmentalChange: 'tunnel_illuminated',
    blockedDescription:
      'Freezing blackness swallows the tunnel ahead—stepping inside blind risks hidden drops.',
    resolvedDescription:
      'Amber lantern glow reveals safe crystal ledges stretching toward the hoist chamber.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'The cavern floor is slick with dark ice—only steady flame light will reveal safe footing inside.',
        undiscoveredText:
          'The cavern floor is slick with dark ice—you need a fueled windproof light source before advancing.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_pass_lantern_shell', 'obj_pass_lantern_oil'],
        relevantItemIds: ['empty_lantern', 'lantern_oil', 'lit_lantern'],
        discoveredText:
          'Pair your Empty Lantern with the Lantern Fuel Flask in Combine so the flame stays lit inside drafts.',
        undiscoveredText:
          'Search Blocked Mountain Pass for an empty brass lantern casing and a winter oil flask.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_pass_lantern_shell', 'obj_pass_lantern_oil'],
        relevantItemIds: ['lit_lantern'],
        discoveredText:
          'Select or drag Lit Storm Lantern onto Unlit Ice Cavern Mouth. As a reusable tool, it remains in your Backpack.',
        undiscoveredText:
          'Combine Empty Lantern + Lantern Fuel Flask in your Backpack to craft Lit Storm Lantern, then hold it to this tunnel.',
      },
    ],
  },
  {
    id: 'obs_caves_hoist_gate',
    area: 'echoing_caves',
    x: 695,
    y: 158,
    title: 'Locked Mine Hoist Gate',
    artworkKey: 'hoist_gate',
    acceptedItemIds: ['crank'],
    consumesItem: false,
    animationType: 'repair_mechanism',
    animationDurationMs: 1100,
    animationLabel: 'Lofi fits the Assembled Hoist Crank and turns the frozen winch!',
    environmentalChange: 'gate_raised',
    blockedDescription:
      'Heavy iron portcullis bars block the inner shaft, its winch hub stripped bare.',
    resolvedDescription:
      'The repaired hoist mechanism lifted the counterweight gate clear off the tracks.',
    hints: [
      {
        tier: 1,
        label: 'Observation',
        discoveredText:
          'An empty square socket beside the iron gate is waiting for a complete toothed winch mechanism.',
        undiscoveredText:
          'An empty square socket beside the iron gate needs both a handle arm and a drive gear to lift the gate.',
      },
      {
        tier: 2,
        label: 'Direction',
        relevantObjectIds: ['obj_discovery_crank_arm', 'obj_caves_gear'],
        relevantItemIds: ['crank_handle', 'gear_mechanism', 'crank'],
        discoveredText:
          'Use Combine on your Iron Crank Handle + Brass Gear Mechanism to assemble a working Hoist Crank.',
        undiscoveredText:
          'Look along the rails of First Discovery for a crank handle, and check Echoing Caves for a greased brass gear.',
      },
      {
        tier: 3,
        label: 'Strong Clue',
        relevantObjectIds: ['obj_discovery_crank_arm', 'obj_caves_gear'],
        relevantItemIds: ['crank'],
        discoveredText:
          'Select or drag your Assembled Hoist Crank onto Locked Mine Hoist Gate to repair and raise the gate.',
        undiscoveredText:
          'Collect Iron Crank Handle (First Discovery) and Brass Gear Mechanism (Echoing Caves), combine them, then use the Hoist Crank here.',
      },
    ],
  },
];

export function getRescueObstacleById(obstacleId: string): RescueObstacleDef | undefined {
  return RESCUE_OBSTACLES.find((o) => o.id === obstacleId);
}
