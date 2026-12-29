import React from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Award,
  Check,
  Clock,
  Gift,
  Heart,
  Home,
  Play,
  RotateCcw,
  Search,
  Shield,
  Sparkles,
  Star,
  Swords,
  Target,
  Trophy,
} from 'lucide-react';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon, HeartIcon, LofiCharacter, SuiDropletIcon } from './LofiArtwork';

export type MissionResultsOutcome = 'victory' | 'defeat';
export type MissionResultsTheme = 'story' | 'christmas' | 'survival';
export type MissionStatIconKey =
  | 'clue'
  | 'gift'
  | 'time'
  | 'guardian'
  | 'enemy'
  | 'objective'
  | 'wave'
  | 'score'
  | 'heart'
  | 'coin'
  | 'xp'
  | 'shield'
  | 'trophy'
  | 'sparkles';

export interface MissionResultStat {
  id: string;
  label: string;
  value: string;
  complete?: boolean;
  highlight?: 'gold' | 'green' | 'cyan' | 'rose' | 'default';
  icon?: MissionStatIconKey;
}

export interface MissionResultReward {
  id: string;
  label: string;
  value: string;
  kind: 'coin' | 'xp' | 'shard' | 'badge' | 'item';
}

export interface MissionResultAction {
  id: string;
  label: string;
  onClick: () => void;
  variant: 'primary' | 'blue' | 'secondary';
  icon?: 'home' | 'retry' | 'continue' | 'play' | 'map';
  disabled?: boolean;
}

export interface MissionResultsScreenProps {
  outcome: MissionResultsOutcome;
  theme: MissionResultsTheme;
  /** Subtitle inside the banner ribbon (mission / level / event name). */
  missionTitle: string;
  /** Optional short kicker above the stats or mode context label. */
  modeLabel?: string;
  /** Optional custom banner headline (defaults to "MISSION" / "COMPLETE!" or "FAILED"). */
  bannerTop?: string;
  bannerBottom?: string;
  /** Optional real achievement star rating. */
  stars?: {
    earned: number;
    total: number;
    caption?: string;
  };
  /** Optional dynamic hearts remaining indicator for modes tracking hearts. */
  hearts?: {
    remaining: number;
    max: number;
  };
  /** Dynamic mode-specific stat rows derived strictly from real run data. */
  stats: MissionResultStat[];
  /** Dynamic rewards shown on victory (or real penalties/rewards if supported). */
  rewards?: MissionResultReward[];
  /** Short golden angled stamp shown in the rewards area on victory. */
  stampLabel?: string;
  /** Exact failure reason emitted by the game, rendered only on defeat when present. */
  failureReason?: string;
  /** Optional compact note (e.g., event badge unlock notice). */
  note?: {
    title?: string;
    body: string;
    quote?: string;
    closingLine?: string;
    tone?: 'gold' | 'emerald' | 'cyan' | 'rose';
  };
  /** Optional mode-specific controls (e.g., survival pending claim CTA, sync retry). */
  extraContent?: React.ReactNode;
  /** Equipped Lofi scarf color (defaults to classic Lofi scarf). */
  scarfColor?: string;
  scarfAccent?: string;
  reducedMotion?: boolean;
  /** Up to 3 main footer action buttons. */
  actions: MissionResultAction[];
  /** Optional quiet secondary utility links tucked neatly under the main buttons. */
  secondaryLinks?: Array<{
    id: string;
    label: string;
    onClick: () => void;
    disabled?: boolean;
  }>;
  /** Optional override for background image URL. */
  backgroundUrl?: string;
}

const DEFAULT_BACKDROPS: Record<MissionResultsTheme, string> = {
  story: '/src/assets/images/rescue_night_backdrop_1796431188976.jpg',
  christmas: '/src/assets/images/rescue_night_backdrop_1796431188976.jpg',
  survival: '/src/assets/images/rescue_night_backdrop_1796431188976.jpg',
};

const SNOW_DOTS = [
  'left-[6%] top-[14%] w-1.5 h-1.5',
  'left-[14%] top-[36%] w-1 h-1',
  'left-[22%] top-[10%] w-2 h-2',
  'left-[29%] top-[44%] w-1 h-1',
  'left-[37%] top-[19%] w-1.5 h-1.5',
  'left-[46%] top-[8%] w-1 h-1',
  'left-[56%] top-[16%] w-1.5 h-1.5',
  'left-[65%] top-[28%] w-1 h-1',
  'left-[74%] top-[12%] w-2 h-2',
  'left-[82%] top-[24%] w-1.5 h-1.5',
  'left-[91%] top-[15%] w-1.5 h-1.5',
  'left-[94%] top-[46%] w-1 h-1',
  'left-[18%] top-[72%] w-1.5 h-1.5',
  'left-[48%] top-[78%] w-1 h-1',
  'left-[86%] top-[68%] w-1.5 h-1.5',
];

export function formatDurationMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function StatIcon({ icon, outcome }: { icon?: MissionStatIconKey; outcome: MissionResultsOutcome }) {
  const cls = 'w-5 h-5 shrink-0';
  switch (icon) {
    case 'clue':
      return <Search className={`${cls} text-sky-300`} strokeWidth={2.5} />;
    case 'gift':
      return <Gift className={`${cls} text-rose-400`} strokeWidth={2.5} />;
    case 'time':
      return <Clock className={`${cls} text-slate-100`} strokeWidth={2.5} />;
    case 'guardian':
      return <Shield className={`${cls} text-amber-300`} strokeWidth={2.5} />;
    case 'enemy':
      return <Swords className={`${cls} text-orange-300`} strokeWidth={2.5} />;
    case 'objective':
      return (
        <Target
          className={`${cls} ${outcome === 'victory' ? 'text-emerald-300' : 'text-sky-300'}`}
          strokeWidth={2.5}
        />
      );
    case 'wave':
      return <Shield className={`${cls} text-cyan-300`} strokeWidth={2.5} />;
    case 'score':
      return <Trophy className={`${cls} text-amber-300`} strokeWidth={2.5} />;
    case 'heart':
      return <Heart className={`${cls} text-rose-400 fill-rose-500`} />;
    case 'coin':
      return <GoldCoinIcon className="w-5 h-5 shrink-0" />;
    case 'xp':
      return <Sparkles className={`${cls} text-cyan-300`} strokeWidth={2.5} />;
    case 'trophy':
      return <Trophy className={`${cls} text-amber-300`} strokeWidth={2.5} />;
    case 'sparkles':
      return <Sparkles className={`${cls} text-amber-200`} strokeWidth={2.5} />;
    default:
      return <Target className={`${cls} text-sky-300`} strokeWidth={2.5} />;
  }
}

function RewardBadgeIcon({ kind }: { kind: MissionResultReward['kind'] }) {
  switch (kind) {
    case 'coin':
      return <GoldCoinIcon className="w-9 h-9 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]" />;
    case 'shard':
      return <SuiDropletIcon className="w-7 h-8 shrink-0 drop-shadow-[0_2px_4px_rgba(0,0,0,0.5)]" />;
    case 'xp':
      return (
        <span className="w-9 h-9 rounded-xl bg-[#0c4a6e] border-2 border-[#38bdf8] flex items-center justify-center shrink-0 shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
          <Sparkles className="w-5 h-5 text-cyan-200" strokeWidth={2.5} />
        </span>
      );
    case 'badge':
      return (
        <span className="w-9 h-9 rounded-xl bg-[#78350f] border-2 border-[#fbbf24] flex items-center justify-center shrink-0 shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
          <Award className="w-5 h-5 text-amber-300" strokeWidth={2.5} />
        </span>
      );
    case 'item':
    default:
      return (
        <span className="w-9 h-9 rounded-xl bg-[#14532d] border-2 border-[#4ade80] flex items-center justify-center shrink-0 shadow-[0_2px_4px_rgba(0,0,0,0.45)]">
          <Gift className="w-5 h-5 text-emerald-200" strokeWidth={2.5} />
        </span>
      );
  }
}

function ActionIcon({ icon }: { icon?: MissionResultAction['icon'] }) {
  switch (icon) {
    case 'home':
      return <Home className="w-5 h-5 shrink-0 stroke-[2.5]" />;
    case 'retry':
      return <RotateCcw className="w-5 h-5 shrink-0 stroke-[2.75]" />;
    case 'continue':
      return <ArrowRight className="w-5 h-5 shrink-0 stroke-[3]" />;
    case 'play':
      return <Play className="w-5 h-5 shrink-0 fill-current" />;
    case 'map':
      return <Target className="w-5 h-5 shrink-0 stroke-[2.5]" />;
    default:
      return null;
  }
}

function HollySprig({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 80 64" className={className} aria-hidden="true">
      <path d="M36 30 C16 8 4 18 12 34 C16 40 28 38 36 30 Z" fill="#15803d" stroke="#052e16" strokeWidth="3.5" />
      <path d="M38 34 C18 46 22 60 38 56 C46 52 46 42 38 34 Z" fill="#16a34a" stroke="#052e16" strokeWidth="3.5" />
      <path d="M42 28 C54 8 72 16 64 34 C58 42 46 38 42 28 Z" fill="#15803d" stroke="#052e16" strokeWidth="3.5" />
      <circle cx="34" cy="30" r="6" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" />
      <circle cx="44" cy="32" r="5.5" fill="#ef4444" stroke="#450a0a" strokeWidth="2.5" />
      <circle cx="38" cy="22" r="5.5" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" />
      <circle cx="32" cy="28" r="1.5" fill="#fecaca" />
      <circle cx="42" cy="30" r="1.5" fill="#fecaca" />
    </svg>
  );
}

function FestiveGifts({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 86" className={className} aria-hidden="true">
      <rect x="64" y="34" width="38" height="44" rx="3" fill="#15803d" stroke="#052e16" strokeWidth="3.5" />
      <rect x="61" y="26" width="44" height="11" rx="3" fill="#16a34a" stroke="#052e16" strokeWidth="3.5" />
      <rect x="79" y="26" width="8" height="52" fill="#facc15" stroke="#451a03" strokeWidth="2.5" />
      <rect x="64" y="50" width="38" height="7" fill="#facc15" stroke="#451a03" strokeWidth="2" />
      <rect x="8" y="28" width="60" height="52" rx="4" fill="#dc2626" stroke="#3b0707" strokeWidth="4" />
      <rect x="3" y="18" width="70" height="14" rx="4" fill="#ef4444" stroke="#3b0707" strokeWidth="4" />
      <rect x="31" y="18" width="14" height="62" fill="#facc15" stroke="#451a03" strokeWidth="3" />
      <rect x="8" y="47" width="60" height="9" fill="#facc15" stroke="#451a03" strokeWidth="2.5" />
      <path d="M38 18 C22 2 8 10 18 20 C24 25 32 22 38 18 Z" fill="#fde047" stroke="#451a03" strokeWidth="3" />
      <path d="M38 18 C54 2 68 10 58 20 C52 25 44 22 38 18 Z" fill="#facc15" stroke="#451a03" strokeWidth="3" />
      <circle cx="38" cy="18" r="5" fill="#fef08a" stroke="#451a03" strokeWidth="2.5" />
    </svg>
  );
}

function SnowPineSilhouette({ className = '', defeat = false }: { className?: string; defeat?: boolean }) {
  return (
    <svg viewBox="0 0 180 340" className={className} aria-hidden="true">
      <rect x="74" y="290" width="28" height="50" fill={defeat ? '#121024' : '#081a42'} />
      <path
        d="M90 12 L42 96 L64 90 L28 164 L54 156 L16 232 L46 222 L6 300 L170 300 L134 222 L162 232 L126 156 L152 164 L116 90 L138 96 Z"
        fill={defeat ? '#13132b' : '#081f52'}
        stroke={defeat ? '#070614' : '#040d28'}
        strokeWidth="4"
        strokeLinejoin="round"
      />
      <path
        d="M90 12 L52 78 C66 86 78 78 90 66 C104 78 116 86 128 78 Z"
        fill={defeat ? '#64748b' : '#dbeafe'}
      />
      <path
        d="M58 92 L32 146 C48 152 68 144 88 128 C108 144 128 152 148 146 L122 92 C108 102 98 98 90 88 C80 98 70 102 58 92 Z"
        fill={defeat ? '#475569' : '#93c5fd'}
      />
      <path
        d="M46 158 L20 214 C44 220 68 212 90 194 C112 212 138 220 160 214 L134 158 C118 168 104 166 90 152 C76 166 62 168 46 158 Z"
        fill={defeat ? '#334155' : '#60a5fa'}
      />
    </svg>
  );
}

function CastleSilhouette({ className = '', defeat = false }: { className?: string; defeat?: boolean }) {
  return (
    <svg viewBox="0 0 460 240" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="mrCastleAura" cx="50%" cy="62%" r="50%">
          <stop offset="0%" stopColor={defeat ? '#6d28d9' : '#60d5ff'} stopOpacity={defeat ? '0.28' : '0.45'} />
          <stop offset="100%" stopColor="#091f63" stopOpacity="0" />
        </radialGradient>
      </defs>
      <ellipse cx="230" cy="145" rx="200" ry="110" fill="url(#mrCastleAura)" />
      <g fill={defeat ? '#1e1b38' : '#1d4ed8'} stroke={defeat ? '#0c0918' : '#081b4d'} strokeWidth="2.5" opacity="0.88">
        <polygon points="86,126 102,86 118,126" fill={defeat ? '#312e59' : '#93c5fd'} />
        <rect x="86" y="126" width="32" height="82" />
        <polygon points="342,126 358,86 374,126" fill={defeat ? '#312e59' : '#93c5fd'} />
        <rect x="342" y="126" width="32" height="82" />
        <polygon points="146,102 164,54 182,102" fill={defeat ? '#3b3768' : '#bae6fd'} />
        <rect x="148" y="102" width="34" height="106" />
        <polygon points="278,102 296,54 314,102" fill={defeat ? '#3b3768' : '#bae6fd'} />
        <rect x="278" y="102" width="34" height="106" />
        <polygon points="196,84 230,20 264,84" fill={defeat ? '#474378' : '#e0f2fe'} />
        <rect x="192" y="84" width="76" height="124" />
      </g>
      <path
        d="M206 208 V162 Q230 128 254 162 V208 Z"
        fill={defeat ? '#581c45' : '#bae6fd'}
        opacity={defeat ? '0.6' : '0.88'}
      />
    </svg>
  );
}

export function MissionResultsScreen({
  outcome,
  theme,
  missionTitle,
  modeLabel,
  bannerTop,
  bannerBottom,
  stars,
  hearts,
  stats,
  rewards = [],
  stampLabel,
  failureReason,
  note,
  extraContent,
  scarfColor,
  reducedMotion = false,
  actions,
  secondaryLinks,
  backgroundUrl,
}: MissionResultsScreenProps) {
  const isVictory = outcome === 'victory';
  const backdrop = backgroundUrl || DEFAULT_BACKDROPS[theme];
  const topHeadline = bannerTop ?? 'MISSION';
  const bottomHeadline = bannerBottom ?? (isVictory ? 'COMPLETE!' : 'FAILED');
  const clampedStars = stars
    ? {
        total: Math.max(1, stars.total),
        earned: Math.max(0, Math.min(stars.total, stars.earned)),
        caption: stars.caption,
      }
    : null;

  const visibleActions = actions.slice(0, 3);

  const highlightClass = (hl?: MissionResultStat['highlight']) => {
    switch (hl) {
      case 'gold':
        return 'text-[#fde047]';
      case 'green':
        return 'text-[#4ade80]';
      case 'cyan':
        return 'text-[#7dd3fc]';
      case 'rose':
        return 'text-[#fda4af]';
      default:
        return 'text-white';
    }
  };

  const buttonStyle = (variant: MissionResultAction['variant']) => {
    switch (variant) {
      case 'primary':
        return 'bg-[linear-gradient(180deg,#ffe45e_0%,#facc15_55%,#f59e0b_100%)] hover:bg-[linear-gradient(180deg,#fff08a_0%,#fde047_55%,#fb923c_100%)] border-[3px] border-[#3d1a04] text-[#1a0b04] shadow-[0_5px_0_#7c3a06,0_10px_22px_rgba(0,0,0,0.6),inset_0_2px_0_rgba(255,255,255,0.75)]';
      case 'blue':
        return 'bg-[linear-gradient(180deg,#4f9cf9_0%,#2563eb_55%,#1d4ed8_100%)] hover:bg-[linear-gradient(180deg,#60a5fa_0%,#3b82f6_55%,#2563eb_100%)] border-[3px] border-[#061233] text-white shadow-[0_5px_0_#0b225e,0_10px_22px_rgba(0,0,0,0.6),inset_0_2px_0_rgba(191,219,254,0.45)]';
      case 'secondary':
      default:
        return 'bg-[linear-gradient(180deg,#2c3663_0%,#1c2345_60%,#131833_100%)] hover:bg-[linear-gradient(180deg,#394780_0%,#26305e_60%,#1a2145_100%)] border-[3px] border-[#070b1f] text-white shadow-[0_5px_0_#080c1f,0_10px_22px_rgba(0,0,0,0.6),inset_0_2px_0_rgba(148,163,184,0.28)]';
    }
  };

  return (
    <div
      className={`fixed inset-0 z-[90] overflow-y-auto overflow-x-hidden select-none ${
        isVictory ? 'bg-[#051438]' : 'bg-[#0c081a]'
      }`}
      role="dialog"
      aria-modal="true"
      aria-label={`${topHeadline} ${bottomHeadline} - ${missionTitle}`}
    >
      {/* Solid Opaque Snowy Night Background Layers */}
      <div className="fixed inset-0 pointer-events-none overflow-hidden" aria-hidden="true">
        <img
          src={backdrop}
          alt=""
          draggable={false}
          className={`absolute inset-0 w-full h-full object-cover ${
            isVictory ? 'opacity-40' : 'opacity-22 grayscale'
          }`}
        />

        {/* Deep dark-blue snowy night scrim */}
        <div
          className={`absolute inset-0 ${
            isVictory
              ? 'bg-[linear-gradient(180deg,rgba(4,16,51,0.88)_0%,rgba(10,38,107,0.70)_52%,rgba(4,15,46,0.94)_100%)]'
              : 'bg-[linear-gradient(180deg,rgba(12,8,26,0.94)_0%,rgba(27,18,54,0.88)_55%,rgba(9,6,18,0.97)_100%)]'
          }`}
        />

        {/* Golden radial sky glow behind top banner (victory only) */}
        {isVictory && (
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_55%_36%_at_50%_12%,rgba(250,204,21,0.28)_0%,rgba(250,204,21,0)_72%)]" />
        )}

        {/* Crisp Full Moon (upper-left) */}
        <div className="absolute left-[6%] sm:left-[9%] top-[5%] hidden sm:block">
          <div className={`relative w-20 h-20 md:w-28 md:h-28 ${isVictory ? 'opacity-95' : 'opacity-45'}`}>
            <div className="absolute -inset-6 rounded-full bg-sky-200/20 blur-2xl" />
            <div className="absolute inset-0 rounded-full bg-[radial-gradient(circle_at_35%_35%,#ffffff_0%,#dbeafe_55%,#93c5fd_100%)] shadow-[0_0_40px_rgba(186,230,253,0.65)]" />
            <span className="absolute left-[22%] top-[24%] w-[20%] h-[20%] rounded-full bg-sky-300/40" />
            <span className="absolute right-[20%] top-[44%] w-[16%] h-[16%] rounded-full bg-indigo-400/28" />
          </div>
        </div>

        {/* Distant Ice Castle Silhouette */}
        <div className="absolute left-[40%] -translate-x-1/2 bottom-[8%] w-[46vw] max-w-[440px] opacity-75">
          <CastleSilhouette className="w-full h-auto" defeat={!isVictory} />
        </div>

        {/* Framing Pine Silhouettes */}
        <SnowPineSilhouette
          defeat={!isVictory}
          className="absolute -left-6 sm:-left-4 bottom-[8%] w-24 sm:w-32 md:w-40 h-auto opacity-95"
        />
        <SnowPineSilhouette
          defeat={!isVictory}
          className="absolute -right-6 sm:-right-4 bottom-[10%] w-24 sm:w-32 md:w-40 h-auto -scale-x-100 opacity-90"
        />

        {/* Snowy Foreground Ridge */}
        <svg
          viewBox="0 0 1440 160"
          preserveAspectRatio="none"
          className="absolute inset-x-0 bottom-0 w-full h-[20%] min-h-[76px]"
        >
          <path
            d="M0 78 Q180 42 360 72 Q580 112 860 92 Q1160 66 1440 82 L1440 160 L0 160 Z"
            fill={isVictory ? '#163078' : '#1e1b3a'}
          />
          <path
            d="M0 72 Q180 36 370 68 Q620 108 920 88 Q1190 62 1440 76 L1440 106 Q1180 94 920 118 Q620 132 360 98 Q180 72 0 106 Z"
            fill={isVictory ? '#bfdbfe' : '#3b3763'}
            stroke={isVictory ? '#1e3a8a' : '#131026'}
            strokeWidth="3"
          />
          <path
            d="M0 68 Q180 32 360 64 Q440 76 500 84 Q340 82 180 56 Q90 48 0 78 Z"
            fill={isVictory ? '#f0f9ff' : '#64748b'}
            opacity={isVictory ? '0.92' : '0.45'}
          />
        </svg>

        {/* Snowflakes */}
        {!reducedMotion &&
          SNOW_DOTS.map((posClass, idx) => (
            <span
              key={idx}
              className={`absolute rounded-full animate-pulse ${
                isVictory ? 'bg-white/85' : 'bg-indigo-200/40'
              } ${posClass}`}
            />
          ))}
      </div>

      {/* MAIN RESPONSIVE FOREGROUND CONTAINER */}
      <div className="relative z-10 min-h-full w-full max-w-[1060px] mx-auto flex flex-col items-center justify-between gap-4 sm:gap-5 px-4 sm:px-8 py-4 sm:py-6">
        {/* 1. TOP CENTER: STARS + WOODEN BANNER + SUBTITLE RIBBON */}
        <header className="relative w-full flex flex-col items-center shrink-0">
          {/* Stars Row */}
          {isVictory && clampedStars && (
            <div
              className="relative z-20 -mb-3 flex items-end justify-center gap-2 sm:gap-3"
              aria-label={`${clampedStars.earned} of ${clampedStars.total} stars earned`}
              title={clampedStars.caption}
            >
              {Array.from({ length: clampedStars.total }).map((_, i) => {
                const earned = i < clampedStars.earned;
                const isCenter = clampedStars.total === 3 && i === 1;
                return (
                  <div
                    key={i}
                    className={`relative ${isCenter ? '-translate-y-1.5' : ''} ${
                      earned ? 'drop-shadow-[0_0_14px_rgba(250,204,21,0.9)]' : 'opacity-45'
                    }`}
                  >
                    <Star
                      className={`${
                        isCenter ? 'w-10 h-10 sm:w-12 sm:h-12' : 'w-8 h-8 sm:w-10 sm:h-10'
                      } ${
                        earned
                          ? 'text-[#fde047] fill-[#facc15] stroke-[#451a03]'
                          : 'text-slate-400 fill-slate-700 stroke-slate-950'
                      }`}
                      strokeWidth={2.5}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {/* Wooden Plaque */}
          <div className="relative flex flex-col items-center max-w-full">
            <div
              className={`relative px-8 sm:px-14 pt-4 pb-4 rounded-2xl border-[4px] ${
                isVictory
                  ? 'bg-[linear-gradient(180deg,#9b5126_0%,#6e3416_58%,#4a200d_100%)] border-[#1c0a03] shadow-[0_10px_28px_rgba(2,8,28,0.85),inset_0_2px_0_rgba(255,220,180,0.3)]'
                  : 'bg-[linear-gradient(180deg,#453e59_0%,#2c263b_58%,#1a1626_100%)] border-[#0c0914] shadow-[0_10px_28px_rgba(0,0,0,0.85),inset_0_2px_0_rgba(216,180,254,0.18)]'
              }`}
            >
              {/* Subtle wood planks */}
              <div aria-hidden="true" className="absolute inset-x-4 top-[35%] h-[2px] bg-black/25 rounded-full pointer-events-none" />
              <div aria-hidden="true" className="absolute inset-x-6 bottom-[28%] h-[2px] bg-black/30 rounded-full pointer-events-none" />

              {/* Snow Caps */}
              <div
                aria-hidden="true"
                className={`absolute -top-2.5 left-5 w-16 sm:w-22 h-3.5 rounded-full border-2 ${
                  isVictory
                    ? 'bg-[linear-gradient(180deg,#ffffff_0%,#dbeafe_100%)] border-[#1e293b]'
                    : 'bg-[linear-gradient(180deg,#cbd5e1_0%,#64748b_100%)] border-[#0f172a]'
                }`}
              />
              <div
                aria-hidden="true"
                className={`absolute -top-2 right-6 w-12 sm:w-16 h-3 rounded-full border-2 ${
                  isVictory
                    ? 'bg-[linear-gradient(180deg,#ffffff_0%,#dbeafe_100%)] border-[#1e293b]'
                    : 'bg-[linear-gradient(180deg,#94a3b8_0%,#475569_100%)] border-[#0f172a]'
                }`}
              />

              {/* Festive Holly */}
              {isVictory && (
                <>
                  <HollySprig className="absolute -top-4 -left-5 w-11 h-9 sm:w-13 sm:h-11 drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)] pointer-events-none" />
                  <HollySprig className="absolute -top-4 -right-5 w-11 h-9 sm:w-13 sm:h-11 -scale-x-100 drop-shadow-[0_2px_3px_rgba(0,0,0,0.55)] pointer-events-none" />
                </>
              )}

              <div className="relative text-center leading-[0.95]">
                <div
                  className={`font-display font-bold text-xl sm:text-3xl tracking-wider uppercase text-stroke-heavy ${
                    isVictory ? 'text-[#fff8e1]' : 'text-[#e2e8f0]'
                  }`}
                >
                  {topHeadline}
                </div>
                <h1
                  className={`font-display font-bold text-3xl sm:text-5xl tracking-wide uppercase text-stroke-heavy ${
                    isVictory ? 'text-[#facc15]' : 'text-[#f87171]'
                  }`}
                >
                  {bottomHeadline}
                </h1>
              </div>
            </div>

            {/* Subtitle Ribbon */}
            <div className="relative z-10 -mt-2.5 flex items-center justify-center max-w-full px-2">
              <svg viewBox="0 0 32 28" className="-mr-2 w-6 h-6 shrink-0" aria-hidden="true">
                <polygon
                  points="32,2 2,2 9,14 2,26 32,26"
                  fill={isVictory ? '#b4743e' : '#312c47'}
                  stroke={isVictory ? '#2b1206' : '#0f0c1c'}
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
              <div
                className={`relative z-10 px-5 sm:px-8 py-1 rounded-md border-[3px] shadow-[0_4px_12px_rgba(0,0,0,0.6)] ${
                  isVictory
                    ? 'bg-[linear-gradient(180deg,#f9dfaa_0%,#dca763_100%)] border-[#2b1206] text-[#230e04]'
                    : 'bg-[linear-gradient(180deg,#453d63_0%,#29233d_100%)] border-[#0f0c1c] text-slate-100'
                }`}
              >
                <span className="font-display font-bold text-xs sm:text-base text-center leading-tight">
                  {missionTitle}
                </span>
              </div>
              <svg viewBox="0 0 32 28" className="-ml-2 w-6 h-6 shrink-0" aria-hidden="true">
                <polygon
                  points="0,2 30,2 23,14 30,26 0,26"
                  fill={isVictory ? '#b4743e' : '#312c47'}
                  stroke={isVictory ? '#2b1206' : '#0f0c1c'}
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
          </div>
        </header>

        {/* 2. MIDDLE: CLEAN 2-COLUMN LAYOUT (YETI LEFT + SOLID DARK WOOD CARD RIGHT) */}
        <main className="w-full flex-1 grid grid-cols-1 md:grid-cols-[minmax(200px,300px)_minmax(0,540px)] items-center justify-center gap-6 md:gap-10 py-1">
          {/* Left Column: Celebrating / Hurt Yeti Mascot */}
          <div className="relative flex items-center justify-center mx-auto w-full max-w-[260px] md:max-w-[300px] min-h-[160px] sm:min-h-[210px] md:min-h-[270px]">
            {isVictory && (
              <svg
                viewBox="0 0 60 50"
                className="absolute top-2 left-4 sm:left-2 w-9 sm:w-11 pointer-events-none drop-shadow-[0_2px_4px_rgba(0,0,0,0.65)]"
                aria-hidden="true"
              >
                <path d="M8 22 L28 32" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M18 8 L32 24" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M4 38 L24 40" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
              </svg>
            )}

            {isVictory && theme === 'christmas' && (
              <FestiveGifts className="absolute left-0 sm:-left-3 bottom-1 w-16 sm:w-20 md:w-22 h-auto pointer-events-none drop-shadow-[0_6px_12px_rgba(0,0,0,0.6)]" />
            )}

            <div
              aria-hidden="true"
              className="absolute bottom-1 left-1/2 -translate-x-1/2 w-[72%] h-5 rounded-full bg-[#040a1e]/70 blur-[5px]"
            />

            <LofiCharacter
              pose={isVictory ? 'celebrate' : 'hurt'}
              scarfColor={scarfColor}
              className={`relative z-10 h-40 sm:h-52 md:h-64 w-auto object-contain ${
                isVictory
                  ? 'drop-shadow-[0_14px_24px_rgba(2,8,28,0.85)]'
                  : 'drop-shadow-[0_14px_24px_rgba(0,0,0,0.9)] brightness-95 saturate-[0.88]'
              }`}
            />
          </div>

          {/* Right Column: Single Solid High-Contrast Dark Wood/Slate Card */}
          <section
            className={`relative w-full rounded-2xl border-[4px] p-5 sm:p-6 md:p-7 flex flex-col gap-4 ${
              isVictory
                ? 'bg-[linear-gradient(180deg,#2d1f1b_0%,#1e1514_55%,#150e0f_100%)] border-[#9e5d34] shadow-[0_0_0_3px_#140905,0_20px_42px_rgba(2,6,22,0.9)]'
                : 'bg-[linear-gradient(180deg,#251f38_0%,#181426_55%,#100d1a_100%)] border-[#6a5b8d] shadow-[0_0_0_3px_#0a0712,0_20px_42px_rgba(0,0,0,0.92)]'
            }`}
          >
            {/* Sculpted Snow Cap along top edge */}
            <div
              aria-hidden="true"
              className={`absolute -top-2.5 left-5 w-20 sm:w-28 h-3.5 rounded-full border-2 ${
                isVictory
                  ? 'bg-[linear-gradient(180deg,#ffffff_0%,#dbeafe_100%)] border-[#1e293b]'
                  : 'bg-[linear-gradient(180deg,#cbd5e1_0%,#64748b_100%)] border-[#0f172a]'
              }`}
            />
            <div
              aria-hidden="true"
              className={`absolute -top-2.5 right-6 w-16 sm:w-24 h-3.5 rounded-full border-2 ${
                isVictory
                  ? 'bg-[linear-gradient(180deg,#ffffff_0%,#dbeafe_100%)] border-[#1e293b]'
                  : 'bg-[linear-gradient(180deg,#94a3b8_0%,#475569_100%)] border-[#0f172a]'
              }`}
            />

            {/* Optional mode label / hearts (only when explicitly supplied, e.g. Survival) */}
            {(modeLabel || hearts) && (
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#4a3529]">
                {modeLabel ? (
                  <span
                    className={`text-xs font-extrabold tracking-wide truncate ${
                      isVictory ? 'text-amber-200' : 'text-rose-200'
                    }`}
                  >
                    {modeLabel}
                  </span>
                ) : (
                  <span />
                )}
                {hearts && (
                  <span
                    className="flex items-center gap-1 shrink-0"
                    aria-label={`${hearts.remaining} of ${hearts.max} hearts remaining`}
                  >
                    {Array.from({ length: hearts.max }).map((_, i) => (
                      <HeartIcon key={i} filled={i < hearts.remaining} className="w-4 h-4" />
                    ))}
                  </span>
                )}
              </div>
            )}

            {/* Failure Reason Callout (Defeat only) */}
            {!isVictory && failureReason && (
              <div className="flex items-start gap-2.5 rounded-xl bg-[#3b1220] border border-rose-400/70 px-3.5 py-2.5 text-left">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <p className="text-xs sm:text-sm font-bold text-rose-100 leading-snug">
                  {failureReason}
                </p>
              </div>
            )}

            {/* Mission Stats Rows */}
            <div className="flex flex-col divide-y divide-[#3a2b25]">
              {stats.map((stat) => (
                <div
                  key={stat.id}
                  className="flex items-center justify-between gap-4 py-2.5 sm:py-3"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <StatIcon icon={stat.icon} outcome={outcome} />
                    <span className="text-sm sm:text-base font-extrabold text-[#f1f5f9] truncate">
                      {stat.label}:
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`font-mono-num font-black text-sm sm:text-lg ${highlightClass(
                        stat.highlight
                      )}`}
                    >
                      {stat.value}
                    </span>
                    {stat.complete && (
                      <span
                        className="w-5 h-5 rounded-md bg-[#14532d] border border-[#4ade80] flex items-center justify-center shrink-0"
                        aria-label="Completed"
                      >
                        <Check className="w-3.5 h-3.5 text-[#4ade80] stroke-[3.25]" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Centered Rewards Divider & Reward Items */}
            {rewards.length > 0 && (
              <div className="pt-1 flex flex-col gap-3">
                <div className="relative flex items-center justify-center">
                  <div
                    aria-hidden="true"
                    className={`w-full border-t-2 ${
                      isVictory ? 'border-[#5a3b2a]' : 'border-[#3d3457]'
                    }`}
                  />
                  <span className="absolute px-4 py-0.5 rounded-lg bg-[linear-gradient(180deg,#fde047_0%,#f59e0b_100%)] border-2 border-[#3d1a04] font-display font-bold text-xs sm:text-sm text-[#1a0b04] shadow-[0_3px_6px_rgba(0,0,0,0.45)]">
                    {isVictory ? 'Rewards:' : 'Earned:'}
                  </span>
                </div>

                <div className="pt-2 flex items-center justify-between gap-3 flex-wrap">
                  <div className="flex items-center flex-wrap gap-4 sm:gap-5">
                    {rewards.map((reward) => (
                      <div key={reward.id} className="flex items-center gap-2">
                        <RewardBadgeIcon kind={reward.kind} />
                        <div className="leading-tight">
                          <div className="font-mono-num font-black text-base sm:text-lg text-[#fde047]">
                            {reward.value}
                          </div>
                          {reward.label && reward.kind !== 'coin' && (
                            <div className="text-[11px] font-bold text-slate-300 max-w-[160px] truncate">
                              {reward.label}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {isVictory && stampLabel && (
                    <div className="-rotate-3 px-3.5 py-1 rounded-lg border-2 border-[#f59e0b] bg-[#291604] shadow-[0_4px_10px_rgba(0,0,0,0.55)] shrink-0 ml-auto">
                      <span className="font-display font-bold text-xs sm:text-sm text-[#fde047] whitespace-nowrap">
                        {stampLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Optional Note (kept cleanly styled for Event / Badge notices) */}
            {note && (
              <div
                className={`rounded-xl border px-3.5 py-2 text-left ${
                  note.tone === 'emerald'
                    ? 'bg-[#0b2e22] border-emerald-400/60 text-emerald-100'
                    : note.tone === 'cyan'
                    ? 'bg-[#0c2642] border-cyan-400/50 text-sky-100'
                    : note.tone === 'rose'
                    ? 'bg-[#361120] border-rose-400/55 text-rose-100'
                    : 'bg-[#332208] border-amber-400/55 text-amber-100'
                }`}
              >
                {note.title && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-0.5">
                    {note.title}
                  </div>
                )}
                <p className="text-xs font-semibold leading-snug">
                  {note.body}
                  {note.quote && (
                    <span className="italic text-amber-200"> &ldquo;{note.quote}&rdquo;</span>
                  )}
                </p>
                {note.closingLine && (
                  <div className="mt-0.5 font-display font-bold text-xs text-amber-300">
                    &ldquo;{note.closingLine}&rdquo;
                  </div>
                )}
              </div>
            )}

            {/* Optional Extra Controls (e.g., Survival pending-claim / sync retry) */}
            {extraContent}
          </section>
        </main>

        {/* 3. BOTTOM ACTION BAR: BALANCED SIDE-BY-SIDE BUTTONS */}
        <footer className="relative w-full flex flex-col items-center gap-2 shrink-0 pb-1">
          <div
            className={`w-full grid grid-cols-1 gap-3 sm:gap-4 ${
              visibleActions.length === 1
                ? 'max-w-[300px] sm:grid-cols-1'
                : visibleActions.length === 2
                ? 'max-w-[560px] sm:grid-cols-2'
                : 'max-w-[820px] sm:grid-cols-3'
            }`}
          >
            {visibleActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={action.disabled}
                onClick={() => {
                  soundFx.click();
                  action.onClick();
                }}
                className={`min-h-[50px] sm:min-h-[54px] px-4 py-2.5 rounded-2xl font-display font-bold text-sm sm:text-base flex items-center justify-center gap-2 transition-all active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-60 text-center leading-tight ${buttonStyle(
                  action.variant
                )}`}
              >
                <ActionIcon icon={action.icon} />
                <span>{action.label}</span>
              </button>
            ))}
          </div>

          {secondaryLinks && secondaryLinks.length > 0 && (
            <div className="flex flex-wrap items-center justify-center gap-4 text-xs font-bold text-sky-200">
              {secondaryLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  disabled={link.disabled}
                  onClick={() => {
                    soundFx.click();
                    link.onClick();
                  }}
                  className="hover:text-white underline underline-offset-2 decoration-sky-300/60 transition-colors disabled:opacity-50 whitespace-nowrap"
                >
                  {link.label}
                </button>
              ))}
            </div>
          )}
        </footer>
      </div>
    </div>
  );
}
