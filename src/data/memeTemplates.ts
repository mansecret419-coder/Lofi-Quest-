import { LofiPoseKey } from '../utils/lofiSprites';

export type MemeCategory =
  | 'Lofi Reactions'
  | 'Gaming Memes'
  | 'Crypto Memes'
  | 'Yeti Memes'
  | 'Community Memes';

export type MemeTextPlacement = 'top_bottom' | 'center_stack' | 'bottom_caption' | 'comic_banner';
export type MemeFontSize = 'sm' | 'md' | 'lg';
export type MemeTextAlign = 'left' | 'center' | 'right';

export interface MemeTemplate {
  id: string;
  title: string;
  category: MemeCategory;
  description: string;
  backdropUrl: string;
  backdropTint: string;
  lofiPose: LofiPoseKey;
  lofiScale: number;
  lofiOffsetX: number; // -0.35..0.35 relative to canvas width
  lofiOffsetY: number; // -0.25..0.25 relative to canvas height
  props: Array<'spikes' | 'slime' | 'coins' | 'sui' | 'sign' | 'snow' | 'portal'>;
  defaultTopText: string;
  defaultBottomText: string;
}

export interface MemeEditorState {
  id?: string;
  templateId: string;
  topText: string;
  bottomText: string;
  placement: MemeTextPlacement;
  fontSize: MemeFontSize;
  textColor: string;
  textAlign: MemeTextAlign;
  uppercase: boolean;
  strokeEnabled: boolean;
}

export interface SavedMemeRecord extends MemeEditorState {
  id: string;
  createdAt: string;
  updatedAt: string;
  previewDataUrl: string;
}

/**
 * Clean extension hook for connecting an external AI image generator in the future
 * without altering the Meme Studio editor or export pipeline.
 */
export interface MemeImageProvider {
  readonly mode: 'local-template-canvas';
  readonly aiConnected: boolean;
  generateCustomBackground?: (prompt: string) => Promise<string>;
}

export const ACTIVE_MEME_IMAGE_PROVIDER: MemeImageProvider = {
  mode: 'local-template-canvas',
  aiConnected: false,
};

export const MEME_CATEGORIES: readonly MemeCategory[] = [
  'Lofi Reactions',
  'Gaming Memes',
  'Crypto Memes',
  'Yeti Memes',
  'Community Memes',
];

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const RESCUE_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';
const STORY_CARD = '/src/assets/images/story_card_art_1796431188940.jpg';
const RESCUE_CARD = '/src/assets/images/rescue_card_art_1796431188508.jpg';

export const MEME_TEMPLATES: readonly MemeTemplate[] = [
  {
    id: 'lofi-gm-sunrise',
    title: 'Frostpeak GM Energy',
    category: 'Lofi Reactions',
    description: 'Sunny Frostpeak morning with Lofi ready to conquer the trail.',
    backdropUrl: STORY_BG,
    backdropTint: 'rgba(12, 74, 110, 0.25)',
    lofiPose: 'front',
    lofiScale: 0.66,
    lofiOffsetX: 0,
    lofiOffsetY: 0.08,
    props: ['sui', 'coins', 'snow'],
    defaultTopText: 'GM FROSTPEAK FRENS',
    defaultBottomText: 'HYDRATED AND READY TO CLIMB',
  },
  {
    id: 'lofi-thin-ice',
    title: 'Everything Is Fine on Thin Ice',
    category: 'Lofi Reactions',
    description: 'Lofi surrounded by danger-red spikes in a sudden blizzard.',
    backdropUrl: RESCUE_BG,
    backdropTint: 'rgba(69, 10, 10, 0.3)',
    lofiPose: 'hurt',
    lofiScale: 0.62,
    lofiOffsetX: 0,
    lofiOffsetY: 0.04,
    props: ['spikes', 'snow'],
    defaultTopText: 'ONLY 1 HEART LEFT',
    defaultBottomText: 'STILL TELLING MYSELF THIS IS FINE',
  },
  {
    id: 'lofi-max-celebrate',
    title: 'Maximum Yeti Celebration',
    category: 'Lofi Reactions',
    description: 'Pure celebratory chaos with showers of gameplay coins.',
    backdropUrl: STORY_CARD,
    backdropTint: 'rgba(14, 116, 144, 0.25)',
    lofiPose: 'celebrate',
    lofiScale: 0.68,
    lofiOffsetX: 0,
    lofiOffsetY: 0.07,
    props: ['coins', 'sui'],
    defaultTopText: 'CLEARED THE ICE GATE',
    defaultBottomText: 'ON THE VERY FIRST TRY',
  },
  {
    id: 'gaming-missed-by-1px',
    title: 'Missed the Jump by 1 Pixel',
    category: 'Gaming Memes',
    description: 'Classic mid-air regret right over a Frostpeak chasm.',
    backdropUrl: RESCUE_BG,
    backdropTint: 'rgba(15, 23, 42, 0.35)',
    lofiPose: 'hurt',
    lofiScale: 0.58,
    lofiOffsetX: -0.05,
    lofiOffsetY: -0.04,
    props: ['spikes', 'snow'],
    defaultTopText: 'MY BRAIN: EASY JUMP',
    defaultBottomText: 'MY THUMB: PRESSES SPACE 1 FRAME LATE',
  },
  {
    id: 'gaming-vs-slime',
    title: 'Me vs The Frost Slime',
    category: 'Gaming Memes',
    description: 'Tactical standoff with a suspiciously bouncy purple slime.',
    backdropUrl: STORY_BG,
    backdropTint: 'rgba(30, 41, 59, 0.28)',
    lofiPose: 'side',
    lofiScale: 0.62,
    lofiOffsetX: -0.2,
    lofiOffsetY: 0.08,
    props: ['slime', 'sign'],
    defaultTopText: 'NOBODY:',
    defaultBottomText: 'THIS FROST SLIME GUARDING 15 COINS:',
  },
  {
    id: 'gaming-clutch-portal',
    title: 'Clutch Portal Escape',
    category: 'Gaming Memes',
    description: 'Leaping toward safety after rescuing every Frostpeak villager.',
    backdropUrl: RESCUE_CARD,
    backdropTint: 'rgba(17, 24, 39, 0.26)',
    lofiPose: 'celebrate',
    lofiScale: 0.62,
    lofiOffsetX: -0.14,
    lofiOffsetY: 0.08,
    props: ['portal', 'coins'],
    defaultTopText: '3/3 VILLAGERS RESCUED',
    defaultBottomText: 'SPEEDRUNNING TO THE PORTAL LIKE',
  },
  {
    id: 'crypto-3am-charts',
    title: 'Checking Charts at 3 AM',
    category: 'Crypto Memes',
    description: 'Wide-eyed moonlit stare after refreshing Crypto Twitter.',
    backdropUrl: RESCUE_BG,
    backdropTint: 'rgba(8, 20, 46, 0.48)',
    lofiPose: 'avatarHurt',
    lofiScale: 0.56,
    lofiOffsetX: 0,
    lofiOffsetY: 0.05,
    props: ['sui', 'snow'],
    defaultTopText: 'SAID I WOULD SLEEP AT 10 PM',
    defaultBottomText: 'ME READING CT ALPHA AT 3:14 AM',
  },
  {
    id: 'crypto-sui-gas',
    title: 'Sui Speed & Tiny Gas',
    category: 'Crypto Memes',
    description: 'Lofi floating happily in a storm of crisp Sui droplets.',
    backdropUrl: STORY_BG,
    backdropTint: 'rgba(6, 95, 148, 0.28)',
    lofiPose: 'celebrate',
    lofiScale: 0.64,
    lofiOffsetX: 0,
    lofiOffsetY: 0.07,
    props: ['sui', 'snow'],
    defaultTopText: 'SUI GAS FEES BE LIKE',
    defaultBottomText: 'FASTER THAN A SNOWBALL ROLLING DOWNHILL',
  },
  {
    id: 'crypto-no-dyor',
    title: 'Aped Without DYOR',
    category: 'Crypto Memes',
    description: 'Warning sign ignored, frost spikes immediately discovered.',
    backdropUrl: RESCUE_CARD,
    backdropTint: 'rgba(49, 16, 48, 0.34)',
    lofiPose: 'hurt',
    lofiScale: 0.6,
    lofiOffsetX: 0.14,
    lofiOffsetY: 0.06,
    props: ['sign', 'spikes'],
    defaultTopText: 'SKIPPED DYOR BECAUSE OF FOMO',
    defaultBottomText: 'FOUND EVERY RED SPIKE IN THE LEVEL',
  },
  {
    id: 'yeti-unbothered',
    title: 'Unbothered in Ice Forest',
    category: 'Yeti Memes',
    description: 'Cool, calm, arms folded, untouched by market FUD.',
    backdropUrl: STORY_CARD,
    backdropTint: 'rgba(10, 36, 72, 0.24)',
    lofiPose: 'side',
    lofiScale: 0.66,
    lofiOffsetX: 0.14,
    lofiOffsetY: 0.08,
    props: ['snow', 'sign'],
    defaultTopText: 'TIMELINE PANICKING ABOUT A 2% DIP',
    defaultBottomText: 'YETIS JUST VIBING IN THE ICE FOREST',
  },
  {
    id: 'yeti-clay-hackathon',
    title: 'Yeti Clay Hackathon Sprint',
    category: 'Yeti Memes',
    description: 'Builders shipping features nonstop for the Yeti Clay Hackathon.',
    backdropUrl: STORY_BG,
    backdropTint: 'rgba(15, 52, 96, 0.28)',
    lofiPose: 'front',
    lofiScale: 0.64,
    lofiOffsetX: -0.14,
    lofiOffsetY: 0.08,
    props: ['sui', 'coins'],
    defaultTopText: 'YETI CLAY HACKATHON DEVS:',
    defaultBottomText: 'LET THEM COOK IN MOVE ALL NIGHT',
  },
  {
    id: 'community-wagmi-frens',
    title: 'GM Frens, WAGMI',
    category: 'Community Memes',
    description: 'Smiling Yeti cheering on the whole Sui & Lofi community.',
    backdropUrl: STORY_CARD,
    backdropTint: 'rgba(8, 56, 99, 0.22)',
    lofiPose: 'avatarHappy',
    lofiScale: 0.58,
    lofiOffsetX: 0,
    lofiOffsetY: 0.05,
    props: ['sui', 'coins', 'snow'],
    defaultTopText: 'WHEN EVERYONE HELPS NEWBIES ON CT',
    defaultBottomText: 'CERTIFIED WAGMI FREN MOMENT',
  },
];

export interface RandomMemeIdea {
  templateId: string;
  topText: string;
  bottomText: string;
  reaction: string;
}

export const RANDOM_MEME_IDEAS: readonly RandomMemeIdea[] = [
  {
    templateId: 'lofi-gm-sunrise',
    topText: 'ME SAYING GM AT 2 PM',
    bottomText: 'TIME ZONES DO NOT EXIST ON SUI',
    reaction: 'Lofi approves! Morning starts whenever the coffee hits the snow.',
  },
  {
    templateId: 'lofi-thin-ice',
    topText: 'DID NOT CHECK THE SPIKES FIRST',
    bottomText: 'NOW LEARNING FLOOR PATTERNS THE HARD WAY',
    reaction: 'Ouch! Those danger-red spikes are spicy today.',
  },
  {
    templateId: 'gaming-vs-slime',
    topText: 'ME TRYING TO DO A PEACEFUL SPEEDRUN',
    bottomText: 'RANDOM PURPLE SLIME AT THE EDGE:',
    reaction: 'Just bounce right on top of its head! +20 Coins!',
  },
  {
    templateId: 'crypto-sui-gas',
    topText: 'COLLECTING SUI DROPLETS LIKE',
    bottomText: 'ZERO STRESS, SUB-SECOND FINALITY',
    reaction: 'Now THAT is smooth Frostpeak energy!',
  },
  {
    templateId: 'yeti-unbothered',
    topText: 'TIMELINE FULL OF NOISE AND FUD',
    bottomText: 'DIAMOND HANDS STAY COZY IN FROSTPEAK',
    reaction: 'Cold weather, warmer community. Unbothered Yeti mode unlocked.',
  },
  {
    templateId: 'crypto-no-dyor',
    topText: 'FRIEND: TRUST ME BRO NO NEED TO DYOR',
    bottomText: 'ME TWO MINUTES LATER IN THE ICE ABYSS:',
    reaction: 'Rule #1 of Frostpeak: read the wooden signs AND DYOR!',
  },
  {
    templateId: 'yeti-clay-hackathon',
    topText: 'BUILDING FOR THE YETI CLAY HACKATHON',
    bottomText: 'SLEPT 3 HOURS, SHIPPED 100% ALPHA',
    reaction: 'Builders are cooking! Someone bring Lofi an espresso.',
  },
  {
    templateId: 'community-wagmi-frens',
    topText: 'EXPLAINED GM AND WAGMI TO MY FREN',
    bottomText: 'NOW THEY ARE DIAMOND HANDING YETI ART',
    reaction: 'Teaching newcomers is peak fren behavior. WAGMI!',
  },
  {
    templateId: 'lofi-max-celebrate',
    topText: 'FINALLY CLEARED RESCUE MODE',
    bottomText: 'ALL VILLAGERS SAFE, VIBES IMMACULATE',
    reaction: 'Elder Bram says this belongs on the lodge wall!',
  },
  {
    templateId: 'gaming-missed-by-1px',
    topText: 'WATCH THIS PRO GAMER MOVE',
    bottomText: 'IMMEDIATELY FALLS INTO FROST CHASM',
    reaction: 'Happens to the best Yetis. Keep jumping!',
  },
];

export const YETI_JOKES: readonly string[] = [
  'Why did the Yeti bring a ladder to Frostpeak? Because the alpha was way too high!',
  'What is a Yeti’s favorite investment strategy? Cold storage and diamond paws!',
  'Why don’t Frost Slimes ever win arguments? They always crack under pressure when you stomp them!',
  'What does Lofi say before every tricky chasm jump? "L-F-G... and please hold Space!"',
  'Why did the paper-hands explorer leave Frozen Tundra? One snowball spooked them!',
  'How does a Sui Yeti pay for warm cocoa? With a few droplets of MIST!',
];

export const MEME_LOADING_QUIPS: readonly string[] = [
  'Carving fresh snow typography...',
  'Asking Elder Bram for meme approval...',
  'Sprinkling pure Frostpeak alpha...',
  'Polishing ice blocks for crisp pixels...',
];

const MEME_GALLERY_STORAGE_KEY = 'lofi_quest_memes_v1';

export function loadSavedMemes(): SavedMemeRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(MEME_GALLERY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 24) : [];
  } catch {
    return [];
  }
}

export function saveMemesList(list: SavedMemeRecord[]): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(MEME_GALLERY_STORAGE_KEY, JSON.stringify(list.slice(0, 24)));
  } catch {
    // Ignore localStorage quota failures gracefully
  }
}
