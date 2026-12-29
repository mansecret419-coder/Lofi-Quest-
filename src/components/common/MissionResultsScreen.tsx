import React, { useMemo } from 'react';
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
  /** Optional short kicker above the stats or mode context label (e.g., island/level code). */
  modeLabel?: string;
  /** Optional custom banner headline (defaults to "MISSION COMPLETE!" / "MISSION FAILED"). */
  bannerTop?: string;
  bannerBottom?: string;
  /** Optional real achievement star rating. Only pass when backed by real game state. */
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
  /** Short golden angled stamp shown in the rewards area on victory when earned. */
  stampLabel?: string;
  /** Exact failure reason emitted by the game, rendered only on defeat when present. */
  failureReason?: string;
  /** Optional compact note (e.g., story ending text or badge unlock notice). */
  note?: {
    title?: string;
    body: string;
    quote?: string;
    closingLine?: string;
    tone?: 'gold' | 'emerald' | 'cyan' | 'rose';
  };
  /** Optional mode-specific controls (e.g., leaderboard submit, pending claim CTA, sync retry). */
  extraContent?: React.ReactNode;
  /** Equipped Lofi scarf color (defaults to classic Lofi scarf). */
  scarfColor?: string;
  scarfAccent?: string;
  reducedMotion?: boolean;
  /** Up to 3 main footer action buttons. Only pass actions with real handlers. */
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
  story: '/src/assets/images/story_day_backdrop_1796431188511.jpg',
  christmas: '/src/assets/images/rescue_night_backdrop_1796431188976.jpg',
  survival: '/src/assets/images/rescue_night_backdrop_1796431188976.jpg',
};

const SNOW_PARTICLES = [
  { x: 5, y: 12, s: 3, d: 0.2 },
  { x: 11, y: 38, s: 2.5, d: 1.4 },
  { x: 18, y: 16, s: 3.5, d: 2.1 },
  { x: 26, y: 52, s: 2.2, d: 0.8 },
  { x: 34, y: 24, s: 3, d: 1.9 },
  { x: 43, y: 10, s: 2.5, d: 2.8 },
  { x: 58, y: 18, s: 3, d: 0.5 },
  { x: 67, y: 34, s: 2.5, d: 1.6 },
  { x: 74, y: 11, s: 3.5, d: 2.5 },
  { x: 83, y: 29, s: 2.8, d: 1.1 },
  { x: 91, y: 16, s: 3, d: 0.4 },
  { x: 95, y: 48, s: 2.4, d: 2.2 },
  { x: 15, y: 69, s: 2.5, d: 1.7 },
  { x: 49, y: 74, s: 2.5, d: 0.9 },
  { x: 88, y: 66, s: 3, d: 2.6 },
];

const SPARKLES = [
  { x: 24, y: 14, s: 18, d: 0 },
  { x: 30, y: 24, s: 12, d: 0.6 },
  { x: 69, y: 13, s: 16, d: 0.3 },
  { x: 75, y: 25, s: 13, d: 1.1 },
  { x: 16, y: 40, s: 11, d: 1.5 },
  { x: 60, y: 72, s: 12, d: 0.9 },
];

export function formatDurationMmSs(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function StatIcon({ icon, outcome }: { icon?: MissionStatIconKey; outcome: MissionResultsOutcome }) {
  const cls = 'w-4 h-4 shrink-0';
  switch (icon) {
    case 'clue':
      return <Search className={`${cls} text-sky-300`} />;
    case 'gift':
      return <Gift className={`${cls} text-rose-400`} />;
    case 'time':
      return <Clock className={`${cls} text-sky-200`} />;
    case 'guardian':
      return <Shield className={`${cls} text-amber-300`} />;
    case 'enemy':
      return <Swords className={`${cls} text-orange-300`} />;
    case 'objective':
      return <Target className={`${cls} ${outcome === 'victory' ? 'text-emerald-300' : 'text-sky-300'}`} />;
    case 'wave':
      return <Shield className={`${cls} text-cyan-300`} />;
    case 'score':
      return <Trophy className={`${cls} text-amber-300`} />;
    case 'heart':
      return <Heart className={`${cls} text-rose-400 fill-rose-500/80`} />;
    case 'coin':
      return <GoldCoinIcon className={cls} />;
    case 'xp':
      return <Sparkles className={`${cls} text-cyan-300`} />;
    case 'trophy':
      return <Trophy className={`${cls} text-amber-300`} />;
    case 'sparkles':
      return <Sparkles className={`${cls} text-amber-200`} />;
    default:
      return <Target className={`${cls} text-sky-300`} />;
  }
}

function RewardBadgeIcon({ kind }: { kind: MissionResultReward['kind'] }) {
  switch (kind) {
    case 'coin':
      return <GoldCoinIcon className="w-6 h-6 shrink-0" />;
    case 'shard':
      return <SuiDropletIcon className="w-5 h-6 shrink-0" />;
    case 'xp':
      return (
        <span className="w-6 h-6 rounded-lg bg-cyan-500/25 border border-cyan-300/60 flex items-center justify-center shrink-0">
          <Sparkles className="w-3.5 h-3.5 text-cyan-200" />
        </span>
      );
    case 'badge':
      return (
        <span className="w-6 h-6 rounded-lg bg-amber-400/25 border border-amber-300/70 flex items-center justify-center shrink-0">
          <Award className="w-4 h-4 text-amber-300" />
        </span>
      );
    case 'item':
    default:
      return (
        <span className="w-6 h-6 rounded-lg bg-emerald-500/25 border border-emerald-300/60 flex items-center justify-center shrink-0">
          <Gift className="w-3.5 h-3.5 text-emerald-200" />
        </span>
      );
  }
}

function ActionIcon({ icon }: { icon?: MissionResultAction['icon'] }) {
  switch (icon) {
    case 'home':
      return <Home className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />;
    case 'retry':
      return <RotateCcw className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.75]" />;
    case 'continue':
      return <ArrowRight className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 stroke-[2.75]" />;
    case 'play':
      return <Play className="w-4 h-4 sm:w-5 sm:h-5 shrink-0 fill-current" />;
    case 'map':
      return <Target className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />;
    default:
      return null;
  }
}

function HollySprig({ className = '', flip = false }: { className?: string; flip?: boolean }) {
  return (
    <svg
      viewBox="0 0 80 64"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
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
      {/* Smaller green back-right gift */}
      <rect x="64" y="34" width="38" height="44" rx="3" fill="#15803d" stroke="#052e16" strokeWidth="3.5" />
      <rect x="61" y="26" width="44" height="11" rx="3" fill="#16a34a" stroke="#052e16" strokeWidth="3.5" />
      <rect x="79" y="26" width="8" height="52" fill="#facc15" stroke="#451a03" strokeWidth="2.5" />
      <rect x="64" y="50" width="38" height="7" fill="#facc15" stroke="#451a03" strokeWidth="2" />
      {/* Front-left red gift */}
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

function SnowPineSilhouette({ className = '', flip = false, defeat = false }: { className?: string; flip?: boolean; defeat?: boolean }) {
  return (
    <svg
      viewBox="0 0 180 340"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      <rect x="74" y="290" width="28" height="50" fill={defeat ? '#121024' : '#0b1c40'} />
      <path
        d="M90 12 L42 96 L64 90 L28 164 L54 156 L16 232 L46 222 L6 300 L170 300 L134 222 L162 232 L126 156 L152 164 L116 90 L138 96 Z"
        fill={defeat ? '#13132b' : '#081c4c'}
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
          <stop offset="0%" stopColor={defeat ? '#6d28d9' : '#60d5ff'} stopOpacity={defeat ? '0.28' : '0.52'} />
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
        opacity={defeat ? '0.6' : '0.9'}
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
  const topHeadline = bannerTop ?? (isVictory ? 'MISSION' : 'MISSION');
  const bottomHeadline = bannerBottom ?? (isVictory ? 'COMPLETE!' : 'FAILED');
  const clampedStars = stars
    ? {
        total: Math.max(1, stars.total),
        earned: Math.max(0, Math.min(stars.total, stars.earned)),
        caption: stars.caption,
      }
    : null;

  const snowNodes = useMemo(() => SNOW_PARTICLES, []);
  const sparkleNodes = useMemo(() => SPARKLES, []);
  const visibleActions = actions.slice(0, 3);

  const highlightClass = (hl?: MissionResultStat['highlight']) => {
    switch (hl) {
      case 'gold':
        return 'text-amber-300';
      case 'green':
        return 'text-emerald-300';
      case 'cyan':
        return 'text-cyan-200';
      case 'rose':
        return 'text-rose-300';
      default:
        return 'text-white';
    }
  };

  const buttonStyle = (variant: MissionResultAction['variant']) => {
    switch (variant) {
      case 'primary':
        return 'bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f59e0b] hover:from-[#fff6a8] hover:via-[#fde047] hover:to-[#fb923c] border-[3.5px] border-[#3d1a04] text-[#1a0b04] shadow-[0_5px_0_#7c3a06,0_10px_20px_rgba(0,0,0,0.55),inset_0_2px_0_rgba(255,255,255,0.8)]';
      case 'blue':
        return 'bg-gradient-to-b from-[#4f8df7] via-[#2563eb] to-[#1d4ed8] hover:from-[#60a5fa] hover:via-[#3b82f6] hover:to-[#2563eb] border-[3.5px] border-[#061233] text-white shadow-[0_5px_0_#0b225e,0_10px_20px_rgba(0,0,0,0.55),inset_0_2px_0_rgba(191,219,254,0.45)]';
      case 'secondary':
      default:
        return 'bg-gradient-to-b from-[#2b365a] via-[#1c2544] to-[#121830] hover:from-[#374570] hover:via-[#263259] hover:to-[#1a2242] border-[3.5px] border-[#060a1c] text-sky-100 shadow-[0_5px_0_#090e24,0_10px_20px_rgba(0,0,0,0.55),inset_0_2px_0_rgba(148,163,184,0.28)]';
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-hidden select-none"
      role="dialog"
      aria-modal="true"
      aria-label={`${topHeadline} ${bottomHeadline} - ${missionTitle}`}
    >
      {/* Mode-matched Background Art */}
      <img
        src={backdrop}
        alt=""
        draggable={false}
        className={`absolute inset-0 w-full h-full object-cover pointer-events-none ${
          isVictory
            ? theme === 'story'
              ? 'opacity-80'
              : 'opacity-45'
            : 'opacity-30 grayscale-[35%]'
        }`}
      />

      {/* Atmospheric Color Grading Overlay */}
      <div
        aria-hidden="true"
        className={`absolute inset-0 pointer-events-none ${
          isVictory
            ? theme === 'story'
              ? 'bg-gradient-to-b from-[#0b2a66]/55 via-[#09245e]/45 to-[#06163b]/82'
              : 'bg-gradient-to-b from-[#020a2c]/78 via-[#09266e]/52 to-[#061844]/85'
            : 'bg-gradient-to-b from-[#0c081a]/90 via-[#1b1236]/82 to-[#090612]/94'
        }`}
      />

      {/* Subtle Red Warning Vignette on Defeat / Golden Sky Glow on Victory */}
      <div
        aria-hidden="true"
        className="absolute inset-0 pointer-events-none"
        style={{
          background: isVictory
            ? 'radial-gradient(ellipse 60% 42% at 50% 18%, rgba(250,204,21,0.26) 0%, rgba(250,204,21,0) 70%)'
            : 'radial-gradient(ellipse 75% 65% at 50% 50%, rgba(0,0,0,0) 40%, rgba(127,29,29,0.28) 100%)',
        }}
      />

      {/* Luminous Moon (upper-left) for crisp adventure depth */}
      <div
        aria-hidden="true"
        className="absolute left-[8%] top-[5%] pointer-events-none hidden sm:block"
      >
        <div className={`relative ${isVictory ? 'w-20 h-20 md:w-28 md:h-28' : 'w-16 h-16 md:w-22 md:h-22 opacity-55'}`}>
          <div
            className={`absolute -inset-6 rounded-full blur-2xl ${
              isVictory ? 'bg-sky-200/25' : 'bg-indigo-300/15'
            }`}
          />
          <div
            className={`absolute inset-0 rounded-full ${
              isVictory
                ? 'bg-gradient-to-br from-white via-[#e0f2fe] to-[#93c5fd] shadow-[0_0_38px_rgba(186,230,253,0.7)]'
                : 'bg-gradient-to-br from-[#e2e8f0] via-[#a5b4fc] to-[#6366f1]'
            }`}
          />
          <span className="absolute left-[22%] top-[24%] w-[20%] h-[20%] rounded-full bg-sky-300/40" />
          <span className="absolute right-[20%] top-[44%] w-[16%] h-[16%] rounded-full bg-indigo-400/30" />
        </div>
      </div>

      {/* Distant Ice Castle Silhouette for Christmas / Survival Night */}
      {(theme === 'christmas' || theme === 'survival') && (
        <div
          aria-hidden="true"
          className="absolute left-[38%] -translate-x-1/2 bottom-[10%] w-[44vw] max-w-[440px] pointer-events-none opacity-80"
        >
          <CastleSilhouette className="w-full h-auto" defeat={!isVictory} />
        </div>
      )}

      {/* Framing Pine Silhouettes */}
      <SnowPineSilhouette
        defeat={!isVictory}
        className="absolute -left-8 bottom-[10%] w-24 sm:w-32 md:w-40 h-auto pointer-events-none opacity-90"
      />
      <SnowPineSilhouette
        flip
        defeat={!isVictory}
        className="absolute -right-8 bottom-[12%] w-24 sm:w-32 md:w-40 h-auto pointer-events-none opacity-85"
      />

      {/* Snowy Foreground Ridge supporting Lofi */}
      <svg
        viewBox="0 0 1440 160"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-0 w-full h-[22%] min-h-[82px] pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M0 78 Q180 42 360 72 Q580 112 860 92 Q1160 66 1440 82 L1440 160 L0 160 Z"
          fill={isVictory ? '#1e3a8a' : '#1e1b3a'}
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

      {/* Atmospheric Snowflakes */}
      {!reducedMotion && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
          {snowNodes.map((sf, idx) => (
            <span
              key={idx}
              className={`absolute rounded-full animate-pulse ${
                isVictory ? 'bg-white/85' : 'bg-indigo-200/45'
              }`}
              style={{
                left: `${sf.x}%`,
                top: `${sf.y}%`,
                width: `${sf.s * 1.4}px`,
                height: `${sf.s * 1.4}px`,
                animationDuration: `${isVictory ? 2.4 + (sf.d % 1.8) : 3.8 + (sf.d % 2.2)}s`,
                animationDelay: `${sf.d}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Subtle Golden Sparkles — Victory Only */}
      {isVictory && !reducedMotion && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
          {sparkleNodes.map((sp, idx) => (
            <svg
              key={idx}
              viewBox="0 0 24 24"
              className="absolute animate-pulse"
              style={{
                left: `${sp.x}%`,
                top: `${sp.y}%`,
                width: `${sp.s}px`,
                height: `${sp.s}px`,
                animationDuration: `${1.8 + (sp.d % 1.4)}s`,
                animationDelay: `${sp.d}s`,
              }}
            >
              <path
                d="M12 0 L14.8 9.2 L24 12 L14.8 14.8 L12 24 L9.2 14.8 L0 12 L9.2 9.2 Z"
                fill="#fef08a"
                stroke="#b45309"
                strokeWidth="0.6"
              />
            </svg>
          ))}
        </div>
      )}

      {/* MAIN FOREGROUND STAGE */}
      <div
        className="relative z-10 w-full h-full flex flex-col justify-between px-3 sm:px-6 md:px-10 py-2 sm:py-3.5 md:py-5 overflow-y-auto"
        style={{
          paddingLeft: 'max(0.75rem, env(safe-area-inset-left))',
          paddingRight: 'max(0.75rem, env(safe-area-inset-right))',
          paddingBottom: 'max(0.65rem, env(safe-area-inset-bottom))',
          paddingTop: 'max(0.5rem, env(safe-area-inset-top))',
        }}
      >
        {/* TOP: WOODEN / STONE BANNER */}
        <header className="relative flex flex-col items-center shrink-0 pt-0.5 sm:pt-1">
          {/* Dynamic Stars Row — Victory Only when backed by real game state */}
          {isVictory && clampedStars && (
            <div
              className="relative z-30 -mb-2.5 sm:-mb-3.5 flex items-end gap-1.5 sm:gap-2"
              aria-label={`${clampedStars.earned} of ${clampedStars.total} stars earned`}
              title={clampedStars.caption}
            >
              {Array.from({ length: clampedStars.total }).map((_, i) => {
                const earned = i < clampedStars.earned;
                const isCenter = clampedStars.total === 3 && i === 1;
                return (
                  <div
                    key={i}
                    className={`relative ${isCenter ? '-translate-y-1.5 scale-115' : ''} ${
                      earned ? 'drop-shadow-[0_0_12px_rgba(250,204,21,0.85)]' : 'opacity-45'
                    }`}
                  >
                    <Star
                      className={`${
                        isCenter ? 'w-8 h-8 sm:w-10 sm:h-10 md:w-12 md:h-12' : 'w-6 h-6 sm:w-8 sm:h-8 md:w-9 md:h-9'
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

          {/* Main Wooden / Stone Sign Plaque */}
          <div className="relative flex flex-col items-center">
            <div
              className={`relative px-6 sm:px-10 md:px-12 pt-2.5 sm:pt-3 pb-2.5 sm:pb-3.5 rounded-2xl border-[4px] ${
                isVictory
                  ? 'bg-gradient-to-b from-[#944d24] via-[#6e3416] to-[#4a200d] border-[#1c0a03] shadow-[0_8px_24px_rgba(2,8,28,0.75),inset_0_2px_0_rgba(255,220,180,0.3)]'
                  : 'bg-gradient-to-b from-[#453e59] via-[#2c263b] to-[#1a1626] border-[#0c0914] shadow-[0_8px_24px_rgba(0,0,0,0.82),inset_0_2px_0_rgba(216,180,254,0.18)]'
              }`}
            >
              {/* Wood / Stone grain lines */}
              <div aria-hidden="true" className="absolute inset-x-4 top-[34%] h-[2px] bg-black/25 rounded-full pointer-events-none" />
              <div aria-hidden="true" className="absolute inset-x-6 bottom-[28%] h-[2px] bg-black/30 rounded-full pointer-events-none" />

              {/* Snow / Frost caps along top edge */}
              <div
                aria-hidden="true"
                className={`absolute -top-2 left-4 w-14 sm:w-20 h-3 rounded-full border-2 ${
                  isVictory
                    ? 'bg-gradient-to-b from-white to-sky-100 border-[#1e293b]/70'
                    : 'bg-gradient-to-b from-[#cbd5e1] to-[#64748b] border-[#0f172a]/80'
                }`}
              />
              <div
                aria-hidden="true"
                className={`absolute -top-1.5 right-6 w-10 sm:w-14 h-2.5 rounded-full border-2 ${
                  isVictory
                    ? 'bg-gradient-to-b from-white to-sky-100 border-[#1e293b]/70'
                    : 'bg-gradient-to-b from-[#94a3b8] to-[#475569] border-[#0f172a]/80'
                }`}
              />

              {/* Subtle warning accent line on defeat */}
              {!isVictory && (
                <div
                  aria-hidden="true"
                  className="absolute inset-x-5 bottom-0 h-[3px] rounded-full bg-gradient-to-r from-transparent via-rose-500/80 to-transparent"
                />
              )}

              {/* Festive Holly ONLY on Christmas victory */}
              {isVictory && theme === 'christmas' && (
                <>
                  <HollySprig className="absolute -top-4 -left-5 w-10 h-8 sm:w-13 sm:h-10 drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)] pointer-events-none" />
                  <HollySprig flip className="absolute -top-4 -right-5 w-10 h-8 sm:w-13 sm:h-10 drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)] pointer-events-none" />
                </>
              )}

              <div className="relative text-center leading-[0.94]">
                <div
                  className={`font-display font-bold text-lg sm:text-2xl md:text-[30px] tracking-wider uppercase ${
                    isVictory ? 'text-[#fff8e1]' : 'text-[#e2e8f0]'
                  }`}
                  style={{
                    textShadow:
                      '0 3px 0 #140804, -2px -1.5px 0 #140804, 2px -1.5px 0 #140804, -2px 2px 0 #140804, 2px 2px 0 #140804',
                  }}
                >
                  {topHeadline}
                </div>
                <h1
                  className={`font-display font-bold text-2xl sm:text-4xl md:text-[46px] tracking-wide uppercase ${
                    isVictory
                      ? 'bg-gradient-to-b from-[#fef08a] via-[#facc15] to-[#f97316] bg-clip-text text-transparent'
                      : 'bg-gradient-to-b from-[#fecaca] via-[#f87171] to-[#dc2626] bg-clip-text text-transparent'
                  }`}
                  style={{
                    WebkitTextStroke: isVictory ? '2.5px #1c0a03' : '2.5px #16060b',
                    filter: `drop-shadow(0 3px 0 ${isVictory ? '#1c0a03' : '#16060b'})`,
                  }}
                >
                  {bottomHeadline}
                </h1>
              </div>
            </div>

            {/* Notched Subtitle Ribbon showing actual mission/level name */}
            <div className="relative z-20 -mt-2 flex items-center justify-center max-w-[90vw]">
              <svg viewBox="0 0 32 28" className="-mr-2.5 w-5 h-5 sm:w-7 sm:h-6 shrink-0" aria-hidden="true">
                <polygon
                  points="32,2 2,2 9,14 2,26 32,26"
                  fill={isVictory ? '#b4743e' : '#312c47'}
                  stroke={isVictory ? '#2b1206' : '#0f0c1c'}
                  strokeWidth="3"
                  strokeLinejoin="round"
                />
              </svg>
              <div
                className={`relative z-10 px-4 sm:px-7 py-0.5 sm:py-1 rounded-md border-[3px] shadow-[0_4px_10px_rgba(0,0,0,0.55)] ${
                  isVictory
                    ? 'bg-gradient-to-b from-[#f7d89c] to-[#dca763] border-[#2b1206] text-[#230e04]'
                    : 'bg-gradient-to-b from-[#453d63] to-[#29233d] border-[#0f0c1c] text-slate-100'
                }`}
              >
                <span className="font-display font-bold text-xs sm:text-sm md:text-base whitespace-nowrap">
                  {missionTitle}
                </span>
              </div>
              <svg viewBox="0 0 32 28" className="-ml-2.5 w-5 h-5 sm:w-7 sm:h-6 shrink-0" aria-hidden="true">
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

        {/* MIDDLE: APPROVED LOFI (LEFT) + DARK WOODEN RESULTS PANEL (RIGHT) */}
        <main className="relative flex-1 min-h-0 flex items-center justify-center gap-3 sm:gap-6 md:gap-10 py-1.5 sm:py-2 max-w-5xl w-full mx-auto">
          {/* Left Stage: Approved Lofi Character (Celebrate / Hurt) */}
          <div className="relative flex flex-col items-center justify-end self-end shrink-0 w-[30%] sm:w-[33%] md:w-[36%] max-w-[290px] h-full max-h-[300px] pb-1 sm:pb-3">
            {/* Festive Gift Boxes beside Lofi ONLY on Christmas Victory */}
            {isVictory && theme === 'christmas' && (
              <FestiveGifts className="absolute -left-2 sm:-left-6 bottom-1 w-14 sm:w-20 md:w-24 h-auto drop-shadow-[0_6px_10px_rgba(0,0,0,0.55)] pointer-events-none" />
            )}

            {/* Joyful cheer rays beside Lofi on Victory */}
            {isVictory && (
              <svg
                viewBox="0 0 60 50"
                className="absolute top-[10%] left-[8%] w-7 sm:w-9 md:w-11 text-amber-300 drop-shadow-[0_2px_4px_rgba(0,0,0,0.6)] pointer-events-none"
                aria-hidden="true"
              >
                <path d="M8 22 L28 32" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M18 8 L32 24" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
                <path d="M4 38 L24 40" stroke="#fde047" strokeWidth="5.5" strokeLinecap="round" />
              </svg>
            )}

            {/* Grounded Contact Shadow */}
            <div
              aria-hidden="true"
              className="absolute bottom-[2%] left-[18%] right-[18%] h-4 rounded-full bg-[#040a1e]/60 blur-[4px]"
            />

            <LofiCharacter
              pose={isVictory ? 'celebrate' : 'hurt'}
              scarfColor={scarfColor}
              className={`relative z-10 h-[86%] sm:h-[94%] max-h-[250px] w-auto transition-transform ${
                isVictory
                  ? 'drop-shadow-[0_12px_20px_rgba(3,10,30,0.72)]'
                  : 'drop-shadow-[0_12px_22px_rgba(0,0,0,0.85)] brightness-95 saturate-[0.88]'
              }`}
            />
          </div>

          {/* Right Stage: Dark Wooden / Stone Results Panel */}
          <section
            className={`relative flex-1 min-w-0 max-w-[540px] rounded-2xl border-[4px] px-3.5 sm:px-5 md:px-6 py-2.5 sm:py-3.5 md:py-4 flex flex-col gap-2 sm:gap-2.5 ${
              isVictory
                ? 'bg-gradient-to-b from-[#2a1914]/96 via-[#1e120f]/97 to-[#140b09]/98 border-[#9e5d34] ring-[3px] ring-[#140905] shadow-[0_16px_36px_rgba(2,6,22,0.8),inset_0_0_24px_rgba(0,0,0,0.55)]'
                : 'bg-gradient-to-b from-[#211c33]/96 via-[#171324]/97 to-[#0f0c18]/98 border-[#5c4f7a] ring-[3px] ring-[#0a0712] shadow-[0_16px_36px_rgba(0,0,0,0.85),inset_0_0_24px_rgba(0,0,0,0.6)]'
            }`}
          >
            {/* Snow / Frost Caps on Panel Top Corners */}
            <div
              aria-hidden="true"
              className={`absolute -top-2 left-4 w-12 sm:w-20 h-3 rounded-full border-2 ${
                isVictory
                  ? 'bg-gradient-to-b from-white to-sky-100 border-[#1e293b]/70'
                  : 'bg-gradient-to-b from-[#cbd5e1] to-[#64748b] border-[#0f172a]/85'
              }`}
            />
            <div
              aria-hidden="true"
              className={`absolute -top-2 right-6 w-16 sm:w-24 h-3 rounded-full border-2 ${
                isVictory
                  ? 'bg-gradient-to-b from-white to-sky-100 border-[#1e293b]/70'
                  : 'bg-gradient-to-b from-[#94a3b8] to-[#475569] border-[#0f172a]/85'
              }`}
            />

            {/* Mode label + optional real hearts indicator */}
            {(modeLabel || hearts) && (
              <div className="flex items-center justify-between gap-2 pb-1 border-b border-white/10">
                {modeLabel ? (
                  <span
                    className={`text-[10px] sm:text-xs font-extrabold tracking-wide truncate ${
                      isVictory ? 'text-amber-200/90' : 'text-rose-200/90'
                    }`}
                  >
                    {modeLabel}
                  </span>
                ) : (
                  <span />
                )}
                {hearts && (
                  <span
                    className="flex items-center gap-0.5 shrink-0"
                    aria-label={`${hearts.remaining} of ${hearts.max} hearts remaining`}
                  >
                    {Array.from({ length: hearts.max }).map((_, i) => (
                      <HeartIcon key={i} filled={i < hearts.remaining} className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
                    ))}
                  </span>
                )}
              </div>
            )}

            {/* Failure Reason Callout (Defeat only, only when actually emitted by game) */}
            {!isVictory && failureReason && (
              <div className="flex items-start gap-2 rounded-xl bg-rose-950/65 border border-rose-400/50 px-2.5 sm:px-3 py-1.5 sm:py-2 text-left">
                <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0 mt-0.5" />
                <p className="text-[11px] sm:text-xs font-bold text-rose-100 leading-snug">
                  {failureReason}
                </p>
              </div>
            )}

            {/* Dynamic Stat Rows */}
            <div className="flex flex-col divide-y divide-white/8">
              {stats.map((stat) => (
                <div
                  key={stat.id}
                  className="flex items-center justify-between gap-3 py-1 sm:py-1.5"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <StatIcon icon={stat.icon} outcome={outcome} />
                    <span className="text-xs sm:text-sm md:text-[15px] font-bold text-slate-200 truncate">
                      {stat.label}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span
                      className={`font-mono-num font-black text-xs sm:text-sm md:text-base ${highlightClass(
                        stat.highlight
                      )}`}
                    >
                      {stat.value}
                    </span>
                    {stat.complete && (
                      <span
                        className="w-4 h-4 sm:w-5 sm:h-5 rounded-md bg-emerald-500/25 border border-emerald-400/80 flex items-center justify-center"
                        aria-label="Completed"
                      >
                        <Check className="w-3 h-3 text-emerald-300 stroke-[3]" />
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>

            {/* Dynamic Rewards Section (only when actual rewards exist) */}
            {rewards.length > 0 && (
              <div className="relative pt-2 sm:pt-2.5 border-t border-amber-400/35">
                <div className="flex justify-center -mt-4 sm:-mt-5 mb-1.5">
                  <span className="px-3 sm:px-4 py-0.5 rounded-md bg-gradient-to-b from-[#facc15] to-[#d97706] border-2 border-[#3d1a04] font-display font-bold text-[11px] sm:text-xs text-[#1c0a02] shadow-sm">
                    {isVictory ? 'Rewards' : 'Earned This Run'}
                  </span>
                </div>

                <div className="flex items-center justify-between gap-2 sm:gap-3 flex-wrap">
                  <div className="flex items-center flex-wrap gap-2.5 sm:gap-3.5">
                    {rewards.map((reward) => (
                      <div key={reward.id} className="flex items-center gap-1.5">
                        <RewardBadgeIcon kind={reward.kind} />
                        <div className="leading-tight">
                          <div className="font-mono-num font-black text-sm sm:text-base text-amber-300">
                            {reward.value}
                          </div>
                          {reward.label && (
                            <div className="text-[10px] font-bold text-slate-300 max-w-[160px] truncate">
                              {reward.label}
                            </div>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  {isVictory && stampLabel && (
                    <div className="-rotate-6 px-2.5 sm:px-3 py-0.5 sm:py-1 rounded-md border-2 border-[#f59e0b] bg-[#2a1704]/90 shadow-[0_2px_8px_rgba(0,0,0,0.5)] shrink-0">
                      <span className="font-display font-bold text-[11px] sm:text-xs md:text-sm text-[#fde047] whitespace-nowrap">
                        {stampLabel}
                      </span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Mode-Specific Contextual Note (Story ending or Event badge notice) */}
            {note && (
              <div
                className={`rounded-xl border px-2.5 sm:px-3 py-1.5 sm:py-2 text-left ${
                  note.tone === 'emerald'
                    ? 'bg-emerald-950/55 border-emerald-400/45 text-emerald-100'
                    : note.tone === 'cyan'
                    ? 'bg-sky-950/55 border-cyan-400/40 text-sky-100'
                    : note.tone === 'rose'
                    ? 'bg-rose-950/55 border-rose-400/45 text-rose-100'
                    : 'bg-amber-950/45 border-amber-400/45 text-amber-100'
                }`}
              >
                {note.title && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-0.5">
                    {note.title}
                  </div>
                )}
                <p className="text-[10px] sm:text-[11px] font-semibold leading-snug line-clamp-2 sm:line-clamp-3">
                  {note.body}
                  {note.quote && (
                    <span className="italic text-amber-200"> &ldquo;{note.quote}&rdquo;</span>
                  )}
                </p>
                {note.closingLine && (
                  <div className="mt-0.5 font-display font-bold text-[11px] text-amber-300">
                    &ldquo;{note.closingLine}&rdquo;
                  </div>
                )}
              </div>
            )}

            {/* Optional Extra Mode Controls (Leaderboard post, Pending claim, Retry sync) */}
            {extraContent}
          </section>
        </main>

        {/* BOTTOM: CONSISTENT 3D GAME ACTION BUTTONS */}
        <footer className="relative flex flex-col items-center gap-1.5 shrink-0 pt-1">
          <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-3.5 md:gap-5 w-full max-w-4xl">
            {visibleActions.map((action) => (
              <button
                key={action.id}
                type="button"
                disabled={action.disabled}
                onClick={() => {
                  soundFx.click();
                  action.onClick();
                }}
                className={`min-h-[44px] sm:min-h-[48px] px-4 sm:px-7 md:px-9 py-2 sm:py-2.5 rounded-2xl font-display font-bold text-xs sm:text-sm md:text-base flex items-center justify-center gap-2 transition-all active:translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 disabled:opacity-60 whitespace-nowrap ${buttonStyle(
                  action.variant
                )}`}
              >
                <ActionIcon icon={action.icon} />
                <span>{action.label}</span>
              </button>
            ))}
          </div>

          {secondaryLinks && secondaryLinks.length > 0 && (
            <div className="flex items-center justify-center gap-4 text-[11px] font-bold text-sky-200/85">
              {secondaryLinks.map((link) => (
                <button
                  key={link.id}
                  type="button"
                  disabled={link.disabled}
                  onClick={() => {
                    soundFx.click();
                    link.onClick();
                  }}
                  className="hover:text-white underline underline-offset-2 decoration-sky-300/50 transition-colors disabled:opacity-50 whitespace-nowrap"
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
