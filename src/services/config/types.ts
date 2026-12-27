import { AuthProviderType, PlayerCosmetic } from '../../types/game';
import { IslandId, LevelConfig } from '../../types/levels';
import { KioskListingItem } from '../../types/sui';

export interface SiteConfig {
  tagline: string;
  loginWelcomeTitle: string;
  loginSubtitle: string;
  lobbyPlayHint: string;
  modeSelectSubtitle: string;
  storyCardBadge: string;
  storyCardDescription: string;
  rescueCardBadge: string;
  rescueCardDescription: string;
  announcementBanner: string;
  announcementEnabled: boolean;
  maintenanceNotice: string;
  maintenanceEnabled: boolean;
  campaignTitle: string;
  campaignSubtitle: string;
  campaignRule: string;
  campaignClosingLine: string;
  dailyRewards: number[];
  loadingTips: string[];
  hiddenCosmeticIds: string[];
  hiddenKioskIds: string[];
  hiddenLevelIds: string[];
  hiddenEventIds: string[];
  hiddenLinkIds: string[];
}

export interface ManagedCosmetic extends PlayerCosmetic {
  enabled: boolean;
  sortOrder: number;
  isOverride?: boolean;
  isCustom?: boolean;
}

export interface ManagedKioskItem extends KioskListingItem {
  enabled: boolean;
  sortOrder: number;
  isOverride?: boolean;
  isCustom?: boolean;
}

export interface ManagedLevelConfig extends LevelConfig {
  enabled: boolean;
  isCustom?: boolean;
  isOverride?: boolean;
  templateLevelId?: string;
}

export interface GameEventRecord {
  id: string;
  title: string;
  description: string;
  badgeText: string;
  accentColor: 'cyan' | 'violet' | 'amber' | 'emerald' | 'rose';
  active: boolean;
  sortOrder: number;
  isCustom?: boolean;
  isOverride?: boolean;
}

export interface CommunityLinkRecord {
  id: string;
  label: string;
  handle: string;
  sortOrder: number;
  enabled: boolean;
  isCustom?: boolean;
  isOverride?: boolean;
}

export interface AdminLeaderboardRecord {
  id: string;
  playerName: string;
  mode: 'story' | 'rescue';
  levelId: string;
  score: number;
  durationSec: number;
  coins: number;
  authType: AuthProviderType;
  verification: 'Offchain Submitted' | 'Offchain Verified';
  createdAtIso: string;
}

export interface HiddenScoreRecord {
  scoreId: string;
  reason: string;
  active: boolean;
}

export interface AdminUserRecord {
  email: string;
  note: string;
}

export const SAFE_ID_REGEX = /^[a-zA-Z0-9_-]{1,64}$/;
export const SAFE_SCORE_ID_REGEX = /^[a-zA-Z0-9_-]{1,80}$/;
export const SAFE_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;
export const SAFE_EMAIL_REGEX = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/;

export const ISLAND_LABELS: Record<IslandId, string> = {
  frostpeak: 'Frostpeak Island',
  tundra: 'Frozen Tundra',
  frostfall: 'Frostfall',
  moonruins: 'Moonlit Ruins',
};
