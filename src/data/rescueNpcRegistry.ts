import { RescueAreaId, RescueNpcId } from '../types/rescue';

export interface RescueNpcRegistryEntry {
  id: RescueNpcId;
  displayName: string;
  roleTitle: string;
  roleKind: 'briefing_guide' | 'captive_villager' | 'shelter_coordinator';
  firstSeenArea: RescueAreaId;
  shelterLocation: string;
  expectedFilename: string;
  expectedPublicPath: string;
  monogram: string;
  /** Strictly pending until the Founder uploads the 5 original separate PNG files. */
  assetStatus: 'pending_founder_png';
  assetPolicyNote: string;
}

/**
 * Decoupled registry for the 5 Founder-approved Frostpeak Rescue Mode NPCs.
 * Per Founder Decision #9: Never crop, redraw, or generate replacement character artwork.
 * When the original PNG files are placed in `public/assets/rescue-npcs/`, the UI loads
 * them directly from `expectedPublicPath` without changing gameplay or component code.
 */
export const FROSTPEAK_NPC_REGISTRY: readonly RescueNpcRegistryEntry[] = [
  {
    id: 'village_elder',
    displayName: 'The Village Elder',
    roleTitle: 'Frostpeak Lookout Guide',
    roleKind: 'briefing_guide',
    firstSeenArea: 'blocked_mountain_pass',
    shelterLocation: 'Blocked Mountain Pass Lookout',
    expectedFilename: 'village-elder.png',
    expectedPublicPath: '/assets/rescue-npcs/village-elder.png',
    monogram: 'VE',
    assetStatus: 'pending_founder_png',
    assetPolicyNote: 'Awaiting original Village Elder PNG from Founder',
  },
  {
    id: 'village_miner',
    displayName: 'The Village Miner',
    roleTitle: 'Echoing Caves Survivor',
    roleKind: 'captive_villager',
    firstSeenArea: 'echoing_caves',
    shelterLocation: 'Protected Mining Station',
    expectedFilename: 'village-miner.png',
    expectedPublicPath: '/assets/rescue-npcs/village-miner.png',
    monogram: 'VM',
    assetStatus: 'pending_founder_png',
    assetPolicyNote: 'Awaiting original Village Miner PNG from Founder',
  },
  {
    id: 'the_family',
    displayName: 'The Family',
    roleTitle: 'Stranded Ridge Villagers',
    roleKind: 'captive_villager',
    firstSeenArea: 'first_discovery',
    shelterLocation: 'Heated Village Shelter',
    expectedFilename: 'the-family.png',
    expectedPublicPath: '/assets/rescue-npcs/the-family.png',
    monogram: 'TF',
    assetStatus: 'pending_founder_png',
    assetPolicyNote: 'Awaiting original Family PNG from Founder',
  },
  {
    id: 'mountain_explorer',
    displayName: 'The Mountain Explorer',
    roleTitle: 'Lost Slopes Scout',
    roleKind: 'captive_villager',
    firstSeenArea: 'lost_villagers',
    shelterLocation: 'Emergency Mountain Cave',
    expectedFilename: 'mountain-explorer.png',
    expectedPublicPath: '/assets/rescue-npcs/mountain-explorer.png',
    monogram: 'ME',
    assetStatus: 'pending_founder_png',
    assetPolicyNote: 'Awaiting original Mountain Explorer PNG from Founder',
  },
  {
    id: 'rescue_leader',
    displayName: 'The Rescue Leader',
    roleTitle: 'Final Escape Coordinator',
    roleKind: 'shelter_coordinator',
    firstSeenArea: 'final_escape',
    shelterLocation: 'Heated Village Shelter Basecamp',
    expectedFilename: 'rescue-leader.png',
    expectedPublicPath: '/assets/rescue-npcs/rescue-leader.png',
    monogram: 'RL',
    assetStatus: 'pending_founder_png',
    assetPolicyNote: 'Awaiting original Rescue Leader PNG from Founder',
  },
] as const;

export function getRescueNpcEntry(npcId: RescueNpcId): RescueNpcRegistryEntry {
  return (
    FROSTPEAK_NPC_REGISTRY.find((entry) => entry.id === npcId) || FROSTPEAK_NPC_REGISTRY[0]
  );
}

export interface FrostpeakAreaOverview {
  id: RescueAreaId;
  stepNumber: string;
  title: string;
  subtitle: string;
  summary: string;
}

export const FROSTPEAK_RESCUE_AREAS: readonly FrostpeakAreaOverview[] = [
  {
    id: 'blocked_mountain_pass',
    stepNumber: '01',
    title: 'Blocked Mountain Pass',
    subtitle: 'Village Outskirts & Landslide',
    summary: 'Meet the Village Elder, inspect the frozen landslide, and clear the mountain entrance.',
  },
  {
    id: 'first_discovery',
    stepNumber: '02',
    title: 'First Discovery',
    subtitle: 'Outer Trail & Broken Crossing',
    summary: 'Bridge the shattered ridge and guide the first stranded villagers toward safe shelter.',
  },
  {
    id: 'lost_villagers',
    stepNumber: '03',
    title: 'Lost Villagers',
    subtitle: 'Frozen Slopes & Frost Beasts',
    summary: 'Navigate patrolling hazards and track clues behind the sudden unnatural freeze.',
  },
  {
    id: 'echoing_caves',
    stepNumber: '04',
    title: 'Echoing Caves',
    subtitle: 'Subterranean Ice Chambers',
    summary: 'Light the cavern tunnels, rescue the trapped crew, and uncover deeper crystal tremors.',
  },
  {
    id: 'final_escape',
    stepNumber: '05',
    title: 'Final Escape',
    subtitle: 'Ambush Chamber & Shelter Return',
    summary: 'Break the final snare, confirm every survivor at shelter, and complete the operation.',
  },
] as const;

export interface ElderBriefingSlide {
  id: string;
  speaker: string;
  heading: string;
  body: string;
  detailNote: string;
}

export const ELDER_BRIEFING_SLIDES: readonly ElderBriefingSlide[] = [
  {
    id: 'elder-1-landslide',
    speaker: 'The Village Elder',
    heading: 'A Sudden Chill Beneath the Mountain',
    body: 'Thank goodness you made it up the trail, Lofi! Before dawn, an unnatural frost swept through Frostpeak and brought the mountain pass crashing down.',
    detailNote:
      'Villagers, miners, and scouts were cut off across the upper slopes and caves before anyone could sound the retreat.',
  },
  {
    id: 'elder-2-mystery',
    speaker: 'The Village Elder',
    heading: 'Follow the Signs, Rescue Everyone First',
    body: 'None of us know what awakened beneath the ice—only strange crystalline hums echoing from deep below the pass. Keep notes in your Journal as you go, but put our people first.',
    detailNote:
      'Your Journal stores clues and discovered crafting recipes separately so they never crowd your Backpack.',
  },
  {
    id: 'elder-3-supplies',
    speaker: 'The Village Elder',
    heading: 'Pack Light and Watch Your Step',
    body: 'Your insulated Backpack carries up to 5 rescue tools or materials at a time. Inspect crates before taking what you need, and never worry—dropped gear stays right where you left it.',
    detailNote:
      'If an obstacle stops you, look closely at your surroundings or combine supplies cleanly.',
  },
  {
    id: 'elder-4-briefing',
    speaker: 'Mission Briefing',
    heading: 'Operation Rules: 3 Hearts & Safe Shelters',
    body: 'Lofi enters each mission with 3 Hearts. Only losing all 3 Hearts consumes 1 Rescue Attempt—technical disconnects, puzzle mistakes, and hints never cost attempts. Freed villagers head straight to shelter and count once safely inside.',
    detailNote:
      'Area 1 starts at Blocked Mountain Pass and connects continuously through First Discovery, Lost Villagers, Echoing Caves, and Final Escape.',
  },
] as const;
