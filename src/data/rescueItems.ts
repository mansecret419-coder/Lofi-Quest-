import { RescueAreaId, RescueItemCategory } from '../types/rescue';

export interface RescueItemDef {
  id: string;
  name: string;
  shortLabel: string;
  category: RescueItemCategory;
  reusable: boolean;
  essential: boolean;
  stackable: boolean;
  description: string;
  inspectClue: string;
  artworkKey: string;
}

export interface RescueRecipeDef {
  id: string;
  ingredientA: string;
  ingredientB: string;
  resultItemId: string;
  journalTitle: string;
  journalBody: string;
  feedbackText: string;
}

export interface InspectableWorldObject {
  objectId: string;
  area: RescueAreaId;
  x: number;
  y: number;
  title: string;
  collectible: boolean;
  itemId?: string;
  artworkKey: string;
  categoryLabel: string;
  inspectText: string;
  clueEntry?: {
    id: string;
    title: string;
    body: string;
  };
}

export const RESCUE_ITEM_CATALOG: Record<string, RescueItemDef> = {
  sturdy_pickaxe: {
    id: 'sturdy_pickaxe',
    name: 'Sturdy Pickaxe',
    shortLabel: 'Pickaxe',
    category: 'tool',
    reusable: true,
    essential: true,
    stackable: false,
    description: 'Iron-headed expedition pickaxe tempered for splitting frozen landslide debris.',
    inspectClue: 'Reusable tool. Does not wear out after clearing packed snow or cracked ice.',
    artworkKey: 'pickaxe',
  },
  rope_coil: {
    id: 'rope_coil',
    name: 'Hemp Rope',
    shortLabel: 'Rope',
    category: 'material',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Heavy braided climbing rope stiffened by alpine frost.',
    inspectClue: 'Consumable material. Pairs cleanly with seasoned timber planking to lash crossings.',
    artworkKey: 'rope',
  },
  timber_plank: {
    id: 'timber_plank',
    name: 'Pine Plank',
    shortLabel: 'Plank',
    category: 'material',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Thick cut beam salvaged from Frostpeak lookout scaffolding.',
    inspectClue: 'Consumable material. Too unstable alone, but sturdy once bound with climbing rope.',
    artworkKey: 'plank',
  },
  bridge_kit: {
    id: 'bridge_kit',
    name: 'Lashed Bridge Span',
    shortLabel: 'Bridge Span',
    category: 'key_item',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Pine plank tightly bound with alpine rope into a load-bearing footbridge.',
    inspectClue: 'Crafted from Hemp Rope + Pine Plank. Used once when securing a broken chasm crossing.',
    artworkKey: 'bridge_kit',
  },
  empty_lantern: {
    id: 'empty_lantern',
    name: 'Empty Lantern',
    shortLabel: 'Lantern Shell',
    category: 'material',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Brass storm lantern housing with intact glass and dry wick, drained of oil.',
    inspectClue: 'Needs fuel before it can light dark passages beneath the mountain.',
    artworkKey: 'empty_lantern',
  },
  lantern_oil: {
    id: 'lantern_oil',
    name: 'Lantern Fuel Flask',
    shortLabel: 'Fuel Flask',
    category: 'supply',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Wool-wrapped flask of winter lamp oil resistant to sub-zero freezing.',
    inspectClue: 'Consumable supply. Pour into an Empty Lantern to keep a steady cavern flame.',
    artworkKey: 'lantern_oil',
  },
  lit_lantern: {
    id: 'lit_lantern',
    name: 'Lit Storm Lantern',
    shortLabel: 'Lit Lantern',
    category: 'tool',
    reusable: true,
    essential: true,
    stackable: false,
    description: 'Warm amber storm lantern steady enough to cut through subterranean ice mist.',
    inspectClue: 'Reusable tool crafted from Empty Lantern + Lantern Fuel Flask.',
    artworkKey: 'lit_lantern',
  },
  crank_handle: {
    id: 'crank_handle',
    name: 'Iron Crank Handle',
    shortLabel: 'Crank Arm',
    category: 'material',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Forged lever arm stamped with the Frostpeak Mine hoist mark.',
    inspectClue: 'Missing its drive teeth. Must be fitted onto a greased brass gear.',
    artworkKey: 'crank_handle',
  },
  gear_mechanism: {
    id: 'gear_mechanism',
    name: 'Brass Gear Mechanism',
    shortLabel: 'Brass Gear',
    category: 'material',
    reusable: false,
    essential: true,
    stackable: false,
    description: 'Precision toothed hoist gear still coated in frostproof grease.',
    inspectClue: 'Combine with an Iron Crank Handle to assemble a working winch crank.',
    artworkKey: 'gear_mechanism',
  },
  crank: {
    id: 'crank',
    name: 'Assembled Hoist Crank',
    shortLabel: 'Hoist Crank',
    category: 'tool',
    reusable: true,
    essential: true,
    stackable: false,
    description: 'Complete iron-and-brass winch crank built to raise heavy gate counterweights.',
    inspectClue: 'Reusable tool crafted from Iron Crank Handle + Brass Gear Mechanism.',
    artworkKey: 'crank',
  },
  birch_poles: {
    id: 'birch_poles',
    name: 'Twin Birch Poles',
    shortLabel: 'Birch Poles',
    category: 'material',
    reusable: false,
    essential: false,
    stackable: false,
    description: 'Two seasoned lightweight poles straight enough to frame a snow litter.',
    inspectClue: 'Optional rescue material. Pair with heavy cloth to fashion an emergency stretcher.',
    artworkKey: 'birch_poles',
  },
  wool_blanket: {
    id: 'wool_blanket',
    name: 'Warden Wool Cloth',
    shortLabel: 'Wool Cloth',
    category: 'material',
    reusable: false,
    essential: false,
    stackable: false,
    description: 'Dense thermal cloth woven by Frostpeak rescue wardens.',
    inspectClue: 'Optional survival material. Can be lashed between birch poles as a carrier.',
    artworkKey: 'wool_blanket',
  },
  field_stretcher: {
    id: 'field_stretcher',
    name: 'Emergency Stretcher',
    shortLabel: 'Stretcher',
    category: 'key_item',
    reusable: false,
    essential: false,
    stackable: false,
    description: 'Improvised alpine litter built from twin birch poles and thermal warden cloth.',
    inspectClue: 'Crafted from Twin Birch Poles + Warden Wool Cloth for safe casualty transport.',
    artworkKey: 'field_stretcher',
  },
  frost_herbs: {
    id: 'frost_herbs',
    name: 'Warmfrost Herbs',
    shortLabel: 'Frost Herbs',
    category: 'medicine',
    reusable: false,
    essential: false,
    stackable: true,
    description: 'Aromatic mountain leaves carried by Frostpeak scouts to stave off chill.',
    inspectClue: 'Consumable medical supply. Used only when an injured climber requires treatment.',
    artworkKey: 'frost_herbs',
  },
};

export const RESCUE_RECIPES: readonly RescueRecipeDef[] = [
  {
    id: 'recipe_bridge_kit',
    ingredientA: 'rope_coil',
    ingredientB: 'timber_plank',
    resultItemId: 'bridge_kit',
    journalTitle: 'Recipe: Lashed Bridge Span',
    journalBody: 'Hemp Rope + Pine Plank = Lashed Bridge Span (consumable crossing kit).',
    feedbackText: 'Crafted Lashed Bridge Span! Recipe saved to your Journal.',
  },
  {
    id: 'recipe_lit_lantern',
    ingredientA: 'empty_lantern',
    ingredientB: 'lantern_oil',
    resultItemId: 'lit_lantern',
    journalTitle: 'Recipe: Lit Storm Lantern',
    journalBody: 'Empty Lantern + Lantern Fuel Flask = Lit Storm Lantern (reusable cavern light).',
    feedbackText: 'Crafted Lit Storm Lantern! Recipe saved to your Journal.',
  },
  {
    id: 'recipe_hoist_crank',
    ingredientA: 'crank_handle',
    ingredientB: 'gear_mechanism',
    resultItemId: 'crank',
    journalTitle: 'Recipe: Assembled Hoist Crank',
    journalBody: 'Iron Crank Handle + Brass Gear Mechanism = Assembled Hoist Crank (reusable tool).',
    feedbackText: 'Crafted Assembled Hoist Crank! Recipe saved to your Journal.',
  },
  {
    id: 'recipe_field_stretcher',
    ingredientA: 'birch_poles',
    ingredientB: 'wool_blanket',
    resultItemId: 'field_stretcher',
    journalTitle: 'Recipe: Emergency Stretcher',
    journalBody: 'Twin Birch Poles + Warden Wool Cloth = Emergency Stretcher.',
    feedbackText: 'Crafted Emergency Stretcher! Recipe saved to your Journal.',
  },
] as const;

/**
 * Inspectable world objects distributed across Frostpeak Rescue areas.
 * Includes both collectible gear/materials and non-collectible environmental clues.
 */
export const INSPECTABLE_WORLD_OBJECTS: readonly InspectableWorldObject[] = [
  {
    objectId: 'obj_pass_pickaxe',
    area: 'blocked_mountain_pass',
    x: 160,
    y: 260,
    title: 'Warden Cache Pickaxe',
    collectible: true,
    itemId: 'sturdy_pickaxe',
    artworkKey: 'pickaxe',
    categoryLabel: 'Collectible · Reusable Tool',
    inspectText:
      'Half-buried beside the shattered outpost post sits an intact iron pickaxe. It looks tough enough to use repeatedly.',
  },
  {
    objectId: 'obj_pass_rope',
    area: 'blocked_mountain_pass',
    x: 290,
    y: 230,
    title: 'Coiled Climber Rope',
    collectible: true,
    itemId: 'rope_coil',
    artworkKey: 'rope',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'A dry coil of hemp rope tucked beneath an overhang. Binding it with heavy timber would hold a crossing together.',
  },
  {
    objectId: 'obj_pass_plank',
    area: 'blocked_mountain_pass',
    x: 420,
    y: 280,
    title: 'Watchtower Pine Plank',
    collectible: true,
    itemId: 'timber_plank',
    artworkKey: 'plank',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'Seasoned Frostpeak pine beam knocked loose by the avalanche. On its own it will slip off icy ledges.',
  },
  {
    objectId: 'obj_pass_lantern_shell',
    area: 'blocked_mountain_pass',
    x: 560,
    y: 245,
    title: 'Unlit Brass Lantern',
    collectible: true,
    itemId: 'empty_lantern',
    artworkKey: 'empty_lantern',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'A snow-dusted brass storm lantern housing. Its wick is intact, though the reservoir is bone dry.',
  },
  {
    objectId: 'obj_pass_lantern_oil',
    area: 'blocked_mountain_pass',
    x: 685,
    y: 265,
    title: 'Insulated Oil Flask',
    collectible: true,
    itemId: 'lantern_oil',
    artworkKey: 'lantern_oil',
    categoryLabel: 'Collectible · Supply',
    inspectText:
      'Wrapped in felt to prevent sludging in the blizzard. Combine it with an empty lantern to create reliable light.',
  },
  {
    objectId: 'obj_pass_herbs',
    area: 'blocked_mountain_pass',
    x: 780,
    y: 225,
    title: 'Warmfrost Herb Bundle',
    collectible: true,
    itemId: 'frost_herbs',
    artworkKey: 'frost_herbs',
    categoryLabel: 'Collectible · Medical Supply',
    inspectText:
      'Fresh aromatic alpine leaves sheltered under a granite ledge. Useful if a stranded villager needs warmth.',
  },
  {
    objectId: 'obj_pass_fissure_clue',
    area: 'blocked_mountain_pass',
    x: 355,
    y: 165,
    title: 'Glowing Frost Fissure',
    collectible: false,
    artworkKey: 'crystal_fissure',
    categoryLabel: 'Inspect Only · Environmental Clue',
    inspectText:
      'Faint cyan veins pulse beneath the landslide rubble, colder than natural winter snow. You cannot take it with you, so you sketch its pattern in your Journal.',
    clueEntry: {
      id: 'clue_unnatural_frost_pass',
      title: 'Unnatural Freeze Sign',
      body: 'Beneath the landslide at Blocked Mountain Pass, faint crystalline veins hum with an unnatural freeze.',
    },
  },
  {
    objectId: 'obj_pass_warden_sign',
    area: 'blocked_mountain_pass',
    x: 615,
    y: 170,
    title: 'Frozen Supply Ledger',
    collectible: false,
    artworkKey: 'warden_note',
    categoryLabel: 'Inspect Only · Field Clue',
    inspectText:
      'The ink is frozen solid onto the wooden notice board: "Lash pine planks with rope for chasm repairs; fuel storm lanterns before entering the lower caves."',
    clueEntry: {
      id: 'clue_warden_field_note',
      title: 'Warden Field Note',
      body: 'Bridge spans require Rope + Pine Plank. Cave exploration requires an Oil Flask paired with an Empty Lantern.',
    },
  },
  {
    objectId: 'obj_discovery_birch',
    area: 'first_discovery',
    x: 210,
    y: 255,
    title: 'Twin Birch Poles',
    collectible: true,
    itemId: 'birch_poles',
    artworkKey: 'birch_poles',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'Paired carrying poles left leaning near the snowy trail cairn. Light enough to lash with heavy wool cloth.',
  },
  {
    objectId: 'obj_discovery_wool',
    area: 'first_discovery',
    x: 410,
    y: 235,
    title: 'Warden Wool Blanket',
    collectible: true,
    itemId: 'wool_blanket',
    artworkKey: 'wool_blanket',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'A folded thermal blanket sealed inside an oilskin pack. Thick enough to support an injured hiker between poles.',
  },
  {
    objectId: 'obj_discovery_crank_arm',
    area: 'first_discovery',
    x: 610,
    y: 265,
    title: 'Iron Crank Handle',
    collectible: true,
    itemId: 'crank_handle',
    artworkKey: 'crank_handle',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'A detached iron winch arm resting on a frozen rail tie. Needs a matching brass gear before it can turn any hoist.',
  },
  {
    objectId: 'obj_caves_gear',
    area: 'echoing_caves',
    x: 310,
    y: 250,
    title: 'Greased Brass Gear',
    collectible: true,
    itemId: 'gear_mechanism',
    artworkKey: 'gear_mechanism',
    categoryLabel: 'Collectible · Material',
    inspectText:
      'Recovered from an overturned ore cart. The teeth match standard Frostpeak hoist handles.',
  },
  {
    objectId: 'obj_caves_resonance_pillar',
    area: 'echoing_caves',
    x: 540,
    y: 185,
    title: 'Resonant Crystal Pillar',
    collectible: false,
    artworkKey: 'crystal_fissure',
    categoryLabel: 'Inspect Only · Crystalline Clue',
    inspectText:
      'Touching the icy pillar echoes a steady chime from deep below Frostpeak—the same resonance legends link to Frostfall.',
    clueEntry: {
      id: 'clue_frostfall_resonance',
      title: 'Cavern Resonance',
      body: 'Ice formations inside Echoing Caves chime in unison toward an ancient crystalline source beneath Frostpeak.',
    },
  },
  {
    objectId: 'obj_villagers_frost_totem',
    area: 'lost_villagers',
    x: 620,
    y: 230,
    title: 'Shattered Signal Post',
    collectible: false,
    artworkKey: 'crystal_fissure',
    categoryLabel: 'Inspect Only · Storm Clue',
    inspectText:
      'Jagged violet-cyan ice encases the village signal bell. The unnatural chill surged up from the eastern mine shaft before the blizzard even started.',
    clueEntry: {
      id: 'clue_lost_villagers_surge',
      title: 'Village Outskirts Surge',
      body: 'Frost crystals froze the signal bell from below, cutting off the mountain slopes toward Echoing Caves.',
    },
  },
  {
    objectId: 'obj_villagers_backup_herbs',
    area: 'lost_villagers',
    x: 420,
    y: 250,
    title: 'Sheltered Warmfrost Cache',
    collectible: true,
    itemId: 'frost_herbs',
    artworkKey: 'frost_herbs',
    categoryLabel: 'Collectible · Medical Supply',
    inspectText:
      'A spare pouch of Warmfrost Herbs preserved inside an overturned snow sled.',
  },
  {
    objectId: 'obj_escape_crystal_core',
    area: 'final_escape',
    x: 540,
    y: 210,
    title: 'Deep Frostfall Fracture',
    collectible: false,
    artworkKey: 'crystal_fissure',
    categoryLabel: 'Inspect Only · Final Clue',
    inspectText:
      'A deep fissure pulses softly beneath the ambush ridge. You note its crystalline coordinates in your Journal—every villager must reach shelter before investigating further.',
    clueEntry: {
      id: 'clue_final_escape_core',
      title: 'Sub-Glacial Core Reading',
      body: 'The Frostpeak freeze traces back to a fractured core beneath the ambush ridge—explorable once all villagers are safe.',
    },
  },
];

export function getRescueItemDef(itemId: string): RescueItemDef | undefined {
  return RESCUE_ITEM_CATALOG[itemId];
}

export function findRescueRecipe(itemAId: string, itemBId: string): RescueRecipeDef | null {
  if (!itemAId || !itemBId || itemAId === itemBId) return null;
  for (const recipe of RESCUE_RECIPES) {
    const forward = recipe.ingredientA === itemAId && recipe.ingredientB === itemBId;
    const reverse = recipe.ingredientA === itemBId && recipe.ingredientB === itemAId;
    if (forward || reverse) {
      return recipe;
    }
  }
  return null;
}

/**
 * Returns every essential base itemId that has either been crafted into `resultItemId`
 * or exists in `itemId` itself, so anti-softlock checks recognize crafted essential items.
 */
export function getEssentialLineageTargets(baseItemId: string): string[] {
  const targets = [baseItemId];
  for (const recipe of RESCUE_RECIPES) {
    if (recipe.ingredientA === baseItemId || recipe.ingredientB === baseItemId) {
      targets.push(recipe.resultItemId);
    }
  }
  return targets;
}
