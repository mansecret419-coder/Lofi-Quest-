import { COSMETIC_CATALOG, KIOSK_PREVIEW_ITEMS, LOADING_TIPS } from '../../data/cosmetics';
import {
  ALL_LEVELS,
  CAMPAIGN_OVERVIEW,
} from '../../data/levels';
import {
  CommunityLinkRecord,
  GameEventRecord,
  ManagedCosmetic,
  ManagedKioskItem,
  ManagedLevelConfig,
  SiteConfig,
} from './types';

export const DEFAULT_SITE_CONFIG: SiteConfig = {
  tagline: 'Your Adventure Awaits!',
  loginWelcomeTitle: 'WELCOME BACK, EXPLORER!',
  loginSubtitle: 'Sign in with zkLogin, connect a Sui wallet, or play offline as Guest',
  lobbyPlayHint: 'Choose Story or Rescue Mode',
  modeSelectSubtitle: 'Choose your journey, Explorer!',
  storyCardBadge: 'SINGLE-PLAYER • 15 LEVELS',
  storyCardDescription:
    'The Last Yeti — 3 Islands, 15 Levels & 3 Boss Encounters. Collect the Heart of Winter fragments.',
  rescueCardBadge: 'MOONLIT RUINS',
  rescueCardDescription:
    'Save the lost citizens across swaying bridges and earn rewards.',
  announcementBanner: '',
  announcementEnabled: false,
  maintenanceNotice: '',
  maintenanceEnabled: false,
  campaignTitle: CAMPAIGN_OVERVIEW.title,
  campaignSubtitle: CAMPAIGN_OVERVIEW.subtitle,
  campaignRule: CAMPAIGN_OVERVIEW.rule,
  campaignClosingLine: CAMPAIGN_OVERVIEW.closingLine,
  dailyRewards: [75, 100, 125, 150, 175, 200, 225],
  loadingTips: [...LOADING_TIPS],
  hiddenCosmeticIds: [],
  hiddenKioskIds: [],
  hiddenLevelIds: [],
  hiddenEventIds: [],
  hiddenLinkIds: [],
};

export const DEFAULT_COSMETICS: ManagedCosmetic[] = COSMETIC_CATALOG.map((skin, idx) => ({
  ...skin,
  enabled: true,
  sortOrder: (idx + 1) * 10,
}));

export const DEFAULT_KIOSK_ITEMS: ManagedKioskItem[] = KIOSK_PREVIEW_ITEMS.map((item, idx) => ({
  ...item,
  enabled: true,
  sortOrder: (idx + 1) * 10,
}));

export const DEFAULT_LEVELS: ManagedLevelConfig[] = ALL_LEVELS.map((lvl) => ({
  ...lvl,
  enabled: true,
  isCustom: false,
  templateLevelId: lvl.id,
}));

export const DEFAULT_EVENTS: GameEventRecord[] = [
  {
    id: 'event-story-campaign',
    title: 'The Last Yeti Story Campaign',
    description:
      'Journey across Frostpeak Island, Frozen Tundra, and Frostfall to collect the Heart of Winter fragments.',
    badgeText: 'ACTIVE',
    accentColor: 'cyan',
    active: true,
    sortOrder: 10,
  },
  {
    id: 'event-moonlit-rescue',
    title: 'Moonlit Guard Rescue',
    description:
      'Free all 3 stranded villagers in Moonlit Ruins without losing all 3 hearts to earn the Village Warden Seal.',
    badgeText: 'ACTIVE',
    accentColor: 'violet',
    active: true,
    sortOrder: 20,
  },
];

export const DEFAULT_COMMUNITY_LINKS: CommunityLinkRecord[] = [
  { id: 'discord', label: 'Discord Guild', handle: 'discord.gg/lofiquest', sortOrder: 10, enabled: true },
  { id: 'x-updates', label: 'X / Updates', handle: '@LofiQuestGame', sortOrder: 20, enabled: true },
  { id: 'youtube', label: 'YouTube Guides', handle: 'youtube.com/@LofiQuest', sortOrder: 30, enabled: true },
  { id: 'sui-portal', label: 'Sui Ecosystem Portal', handle: 'sui.io/ecosystem', sortOrder: 40, enabled: true },
];
