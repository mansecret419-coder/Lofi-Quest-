import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Clock, Play, Search, Star } from 'lucide-react';
import { PlayerProfile } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { LOFI_UI_ASSET_URLS, getRecoloredLofiDataUrl } from '../../utils/lofiSprites';

const NIGHT_BACKDROP = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';
const EVENT_RED_SCARF = '#dc2626';

interface ChristmasEventWelcomeScreenProps {
  profile: PlayerProfile;
  onBack: () => void;
  onStart: () => void;
}

const STARS = [
  { x: 4, y: 12, s: 2.2, o: 0.85 },
  { x: 8, y: 24, s: 1.5, o: 0.6 },
  { x: 14, y: 6, s: 2, o: 0.75 },
  { x: 22, y: 14, s: 1.6, o: 0.65 },
  { x: 27, y: 22, s: 2.5, o: 0.9 },
  { x: 32, y: 8, s: 1.8, o: 0.7 },
  { x: 39, y: 31, s: 1.5, o: 0.6 },
  { x: 48, y: 19, s: 1.6, o: 0.55 },
  { x: 56, y: 29, s: 2, o: 0.75 },
  { x: 64, y: 24, s: 1.4, o: 0.6 },
  { x: 71, y: 11, s: 2.3, o: 0.85 },
  { x: 75, y: 22, s: 1.8, o: 0.7 },
  { x: 79, y: 5, s: 1.5, o: 0.6 },
  { x: 85, y: 18, s: 2.1, o: 0.8 },
  { x: 92, y: 8, s: 1.7, o: 0.7 },
  { x: 96, y: 25, s: 2.4, o: 0.85 },
  { x: 29, y: 38, s: 1.6, o: 0.6 },
  { x: 61, y: 37, s: 1.5, o: 0.65 },
];

const SNOWFLAKES = [
  { x: 6, y: 18, s: 4, d: 0 },
  { x: 15, y: 42, s: 3, d: 1.2 },
  { x: 24, y: 12, s: 3.5, d: 2.1 },
  { x: 35, y: 52, s: 2.5, d: 0.7 },
  { x: 43, y: 26, s: 4, d: 1.8 },
  { x: 52, y: 60, s: 3, d: 2.6 },
  { x: 62, y: 15, s: 3.5, d: 0.3 },
  { x: 68, y: 46, s: 2.5, d: 1.5 },
  { x: 77, y: 30, s: 4, d: 2.2 },
  { x: 87, y: 20, s: 3, d: 0.9 },
  { x: 94, y: 48, s: 3.5, d: 1.9 },
  { x: 19, y: 68, s: 2.5, d: 0.5 },
  { x: 48, y: 74, s: 3, d: 2.9 },
];

function SnowPineTree({
  className = '',
  flip = false,
}: {
  className?: string;
  flip?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 180 340"
      className={className}
      style={flip ? { transform: 'scaleX(-1)' } : undefined}
      aria-hidden="true"
    >
      {/* Trunk */}
      <rect x="74" y="290" width="28" height="50" fill="#0d1b3f" />
      {/* Dark evergreen silhouette */}
      <path
        d="M90 12 L42 96 L64 90 L28 164 L54 156 L16 232 L46 222 L6 300 L170 300 L134 222 L162 232 L126 156 L152 164 L116 90 L138 96 Z"
        fill="#081c4c"
        stroke="#040d28"
        strokeWidth="4"
        strokeLinejoin="round"
      />
      {/* Snow-covered boughs */}
      <path
        d="M90 12 L52 78 C66 86 78 78 90 66 C104 78 116 86 128 78 Z"
        fill="#d7ebff"
      />
      <path
        d="M58 92 L32 146 C48 152 68 144 88 128 C108 144 128 152 148 146 L122 92 C108 102 98 98 90 88 C80 98 70 102 58 92 Z"
        fill="#a9d4fb"
      />
      <path
        d="M46 158 L20 214 C44 220 68 212 90 194 C112 212 138 220 160 214 L134 158 C118 168 104 166 90 152 C76 166 62 168 46 158 Z"
        fill="#7db8f2"
      />
      <path
        d="M36 226 L10 282 C36 288 64 278 90 258 C116 278 144 288 168 282 L144 226 C126 238 108 236 90 220 C72 236 54 238 36 226 Z"
        fill="#5f9ee0"
      />
      {/* Crisp white top highlights */}
      <path d="M90 16 L60 66 C74 70 84 62 90 54 C96 62 106 70 120 66 Z" fill="#f0f9ff" />
      <path d="M62 98 L40 138 C56 140 72 132 88 120 C104 132 122 140 138 138 L116 98 Z" fill="#e0f2fe" opacity="0.82" />
    </svg>
  );
}

function IceCastle({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 640 340" className={className} aria-hidden="true">
      <defs>
        <radialGradient id="castleAura" cx="50%" cy="62%" r="48%">
          <stop offset="0%" stopColor="#60d5ff" stopOpacity="0.85" />
          <stop offset="48%" stopColor="#2563eb" stopOpacity="0.42" />
          <stop offset="100%" stopColor="#091f63" stopOpacity="0" />
        </radialGradient>
        <linearGradient id="castleIce" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0f2fe" />
          <stop offset="35%" stopColor="#60a5fa" />
          <stop offset="100%" stopColor="#1e3a8a" />
        </linearGradient>
        <linearGradient id="castleDark" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3b82f6" />
          <stop offset="100%" stopColor="#0f2568" />
        </linearGradient>
        <linearGradient id="portalGlow" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0f9ff" />
          <stop offset="55%" stopColor="#38bdf8" />
          <stop offset="100%" stopColor="#93c5fd" />
        </linearGradient>
      </defs>

      {/* Luminous blue aura behind castle */}
      <ellipse cx="320" cy="195" rx="290" ry="155" fill="url(#castleAura)" />

      {/* Outer rampart towers */}
      <g fill="url(#castleDark)" stroke="#071a4d" strokeWidth="3" strokeLinejoin="round">
        {/* Far left tower */}
        <polygon points="108,162 128,108 148,162" fill="#93c5fd" />
        <rect x="108" y="162" width="40" height="106" />
        <rect x="102" y="156" width="52" height="12" fill="#e0f2fe" />
        {/* Far right tower */}
        <polygon points="492,162 512,108 532,162" fill="#93c5fd" />
        <rect x="492" y="162" width="40" height="106" />
        <rect x="486" y="156" width="52" height="12" fill="#e0f2fe" />
      </g>

      {/* Mid flanking walls & towers */}
      <g fill="url(#castleIce)" stroke="#071a4d" strokeWidth="3" strokeLinejoin="round">
        <rect x="148" y="182" width="344" height="90" fill="url(#castleDark)" />
        {/* Inner left turret */}
        <polygon points="184,126 208,60 232,126" fill="#e0f2fe" />
        <rect x="186" y="126" width="44" height="146" />
        <rect x="178" y="120" width="60" height="12" fill="#f0f9ff" />
        {/* Inner right turret */}
        <polygon points="408,126 432,60 456,126" fill="#e0f2fe" />
        <rect x="410" y="126" width="44" height="146" />
        <rect x="402" y="120" width="60" height="12" fill="#f0f9ff" />
        {/* Center grand keep */}
        <polygon points="274,104 320,16 366,104" fill="#f0f9ff" />
        <polygon points="234,158 262,92 288,158" fill="#bae6fd" />
        <polygon points="352,158 378,92 406,158" fill="#bae6fd" />
        <rect x="242" y="158" width="156" height="122" />
        <rect x="272" y="102" width="96" height="82" />
        <rect x="264" y="96" width="112" height="12" fill="#f0f9ff" />
        <rect x="234" y="150" width="172" height="12" fill="#e0f2fe" />
      </g>

      {/* Glowing windows */}
      <g fill="#e0f9ff" stroke="#0c4a6e" strokeWidth="1.5">
        <path d="M122 182 Q128 172 134 182 V198 H122 Z" />
        <path d="M506 182 Q512 172 518 182 V198 H506 Z" />
        <path d="M202 150 Q208 138 214 150 V170 H202 Z" />
        <path d="M426 150 Q432 138 438 150 V170 H426 Z" />
        <path d="M294 128 Q300 116 306 128 V146 H294 Z" />
        <path d="M334 128 Q340 116 346 128 V146 H334 Z" />
        <path d="M312 118 Q320 100 328 118 V144 H312 Z" />
      </g>

      {/* Glowing ice arched portal gate */}
      <path
        d="M276 280 V222 Q320 166 364 222 V280 Z"
        fill="#1e3a8a"
        stroke="#071a4d"
        strokeWidth="4"
      />
      <path
        d="M288 280 V228 Q320 182 352 228 V280 Z"
        fill="url(#portalGlow)"
      />
      <path
        d="M320 184 V280 M288 238 H352"
        stroke="#bae6fd"
        strokeWidth="2.5"
        opacity="0.7"
      />

      {/* Snowy ridge base & crystalline pathway */}
      <path
        d="M0 340 L64 282 L170 274 L268 278 L372 278 L470 274 L576 284 L640 340 Z"
        fill="#1e40af"
      />
      <path
        d="M40 340 Q150 264 290 274 L350 274 Q490 266 600 340 Z"
        fill="#60a5fa"
      />
      <path
        d="M270 278 L370 278 L412 340 L228 340 Z"
        fill="#bae6fd"
      />
      <path
        d="M294 278 L346 278 L376 340 L264 340 Z"
        fill="#e0f2fe"
        opacity="0.9"
      />
    </svg>
  );
}

function TitleSign() {
  return (
    <div className="relative flex flex-col items-center select-none pointer-events-none">
      {/* Small wooden top plaque: LOFI QUEST */}
      <div className="relative z-20 -mb-2.5 px-4 sm:px-5 py-0.5 rounded-lg bg-gradient-to-b from-[#6e351a] to-[#431d0b] border-[3px] border-[#1a0b04] shadow-[0_3px_0_#0f0602]">
        <span
          className="font-display font-bold text-xs sm:text-sm md:text-base tracking-wide text-white"
          style={{ textShadow: '0 2px 0 #1a0b04' }}
        >
          LOFI QUEST
        </span>
      </div>

      {/* Main rustic wooden board */}
      <div className="relative z-10 px-5 sm:px-8 md:px-10 pt-2.5 pb-3 sm:pb-3.5 rounded-2xl bg-gradient-to-b from-[#8b4520] via-[#6d3316] to-[#4d220e] border-[4px] border-[#1e0c05] shadow-[0_8px_22px_rgba(2,8,28,0.75)]">
        {/* Wood grain lines */}
        <div
          aria-hidden="true"
          className="absolute inset-x-3 top-1/2 h-[2px] bg-[#3b1908]/45 rounded-full pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-5 top-[28%] h-[2px] bg-[#a85f32]/30 rounded-full pointer-events-none"
        />
        <div
          aria-hidden="true"
          className="absolute inset-x-6 bottom-[24%] h-[2px] bg-[#3b1908]/40 rounded-full pointer-events-none"
        />

        {/* Top snow caps */}
        <div
          aria-hidden="true"
          className="absolute -top-2 left-4 w-16 sm:w-20 h-3.5 rounded-full bg-gradient-to-b from-white to-sky-100 border-2 border-[#1e293b]/70"
        />
        <div
          aria-hidden="true"
          className="absolute -top-1.5 right-10 w-10 h-3 rounded-full bg-gradient-to-b from-white to-sky-100 border-2 border-[#1e293b]/70"
        />

        {/* Holly berries & leaves on upper-left */}
        <svg
          viewBox="0 0 80 64"
          className="absolute -top-4 -left-5 w-11 h-9 sm:w-14 sm:h-11 drop-shadow-[0_2px_3px_rgba(0,0,0,0.5)]"
          aria-hidden="true"
        >
          <path
            d="M36 30 C16 8 4 18 12 34 C16 40 28 38 36 30 Z"
            fill="#15803d"
            stroke="#052e16"
            strokeWidth="3"
          />
          <path
            d="M38 34 C18 46 22 60 38 56 C46 52 46 42 38 34 Z"
            fill="#16a34a"
            stroke="#052e16"
            strokeWidth="3"
          />
          <path
            d="M42 28 C54 8 72 16 64 34 C58 42 46 38 42 28 Z"
            fill="#15803d"
            stroke="#052e16"
            strokeWidth="3"
          />
          <circle cx="34" cy="30" r="6" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" />
          <circle cx="44" cy="32" r="5.5" fill="#ef4444" stroke="#450a0a" strokeWidth="2.5" />
          <circle cx="38" cy="22" r="5.5" fill="#dc2626" stroke="#450a0a" strokeWidth="2.5" />
          <circle cx="32" cy="28" r="1.5" fill="#fecaca" />
          <circle cx="42" cy="30" r="1.5" fill="#fecaca" />
        </svg>

        {/* Santa hat draped over upper-right corner */}
        <svg
          viewBox="0 0 110 88"
          className="absolute -top-6 -right-6 sm:-top-7 sm:-right-7 w-14 h-12 sm:w-20 sm:h-16 drop-shadow-[0_3px_4px_rgba(0,0,0,0.55)]"
          aria-hidden="true"
        >
          <path
            d="M12 42 C24 8 78 6 92 48 L78 52 C68 30 48 30 44 46 Z"
            fill="#dc2626"
            stroke="#450a0a"
            strokeWidth="4"
            strokeLinejoin="round"
          />
          <path
            d="M10 42 C24 34 52 38 66 50 C52 56 26 56 10 48 Z"
            fill="#f8fafc"
            stroke="#1e293b"
            strokeWidth="3.5"
            strokeLinejoin="round"
          />
          <circle cx="90" cy="54" r="11" fill="#f8fafc" stroke="#1e293b" strokeWidth="3.5" />
        </svg>

        {/* Main Golden Title Text */}
        <div className="relative text-center leading-[0.95]">
          <h1
            className="font-display font-bold text-xl sm:text-3xl md:text-[38px] text-[#fff8dc] tracking-wide"
            style={{
              textShadow:
                '0 3px 0 #1e0c05, -2px -2px 0 #1e0c05, 2px -2px 0 #1e0c05, -2px 2px 0 #1e0c05, 2px 2px 0 #1e0c05',
            }}
          >
            The Last
          </h1>
          <div
            className="font-display font-bold text-2xl sm:text-4xl md:text-[44px] bg-gradient-to-b from-[#fef08a] via-[#fbbf24] to-[#f97316] bg-clip-text text-transparent tracking-wide"
            style={{
              WebkitTextStroke: '2.5px #1e0c05',
              filter: 'drop-shadow(0 3px 0 #1e0c05)',
            }}
          >
            Christmas Gift
          </div>
        </div>
      </div>

      {/* Red curved ribbon banner with notched swallowtail ends: Search for Santa */}
      <div className="relative z-20 -mt-2 flex items-center justify-center">
        <svg
          viewBox="0 0 36 28"
          className="-mr-2.5 w-6 h-5 sm:w-8 sm:h-6 shrink-0"
          aria-hidden="true"
        >
          <polygon
            points="36,2 2,2 10,14 2,26 36,26"
            fill="#991b1b"
            stroke="#2c0909"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
        <div className="relative z-10 px-5 sm:px-8 py-0.5 sm:py-1 rounded-md bg-gradient-to-b from-[#ef4444] via-[#dc2626] to-[#991b1b] border-[3px] border-[#2c0909] shadow-[0_4px_10px_rgba(0,0,0,0.55)]">
          <span
            className="font-display font-bold italic text-xs sm:text-sm md:text-base text-[#fff8e7] tracking-wide whitespace-nowrap"
            style={{ textShadow: '0 2px 0 #450a0a' }}
          >
            Search for Santa
          </span>
        </div>
        <svg
          viewBox="0 0 36 28"
          className="-ml-2.5 w-6 h-5 sm:w-8 sm:h-6 shrink-0"
          aria-hidden="true"
        >
          <polygon
            points="0,2 34,2 26,14 34,26 0,26"
            fill="#991b1b"
            stroke="#2c0909"
            strokeWidth="3"
            strokeLinejoin="round"
          />
        </svg>
      </div>
    </div>
  );
}

function GiftBoxIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 110 110" className={className} aria-hidden="true">
      {/* Snow mound underneath */}
      <ellipse cx="55" cy="94" rx="48" ry="11" fill="#dbeafe" stroke="#1e3a8a" strokeWidth="2.5" />
      <ellipse cx="50" cy="91" rx="34" ry="7" fill="#f8fafc" />
      {/* Box body */}
      <rect x="22" y="42" width="66" height="48" rx="4" fill="#dc2626" stroke="#3b0707" strokeWidth="4" />
      {/* Lid */}
      <rect x="16" y="30" width="78" height="16" rx="4" fill="#ef4444" stroke="#3b0707" strokeWidth="4" />
      {/* Vertical gold ribbon */}
      <rect x="47" y="30" width="16" height="60" fill="#facc15" stroke="#451a03" strokeWidth="3" />
      {/* Horizontal gold band */}
      <rect x="22" y="60" width="66" height="10" fill="#facc15" stroke="#451a03" strokeWidth="2.5" />
      {/* Bow */}
      <path
        d="M55 30 C40 6 18 14 26 28 C32 34 46 32 55 30 Z"
        fill="#fde047"
        stroke="#451a03"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <path
        d="M55 30 C70 6 92 14 84 28 C78 34 64 32 55 30 Z"
        fill="#facc15"
        stroke="#451a03"
        strokeWidth="3.5"
        strokeLinejoin="round"
      />
      <circle cx="55" cy="29" r="6" fill="#fef08a" stroke="#451a03" strokeWidth="3" />
    </svg>
  );
}

/**
 * Approved tall, slim back-facing Lofi (`/assets/lofi/back.png`, 300×380)
 * with red scarf recoloring via the existing scarf-only BFS helper and a
 * fitted leather backpack layered cleanly on his back without altering his
 * approved body proportions, head size, white fur, or blue hands/feet.
 */
function LofiBackWithBackpack({ className = '' }: { className?: string }) {
  const [src, setSrc] = useState<string>(LOFI_UI_ASSET_URLS.back);

  useEffect(() => {
    let active = true;
    getRecoloredLofiDataUrl('back', EVENT_RED_SCARF)
      .then((recolored) => {
        if (active) setSrc(recolored);
      })
      .catch(() => {
        if (active) setSrc(LOFI_UI_ASSET_URLS.back);
      });
    return () => {
      active = false;
    };
  }, []);

  return (
    <div
      className={`relative aspect-[300/380] select-none pointer-events-none ${className}`}
      aria-label="Lofi facing the glowing ice castle"
    >
      {/* Grounded contact shadow on the snowy cliff */}
      <div
        aria-hidden="true"
        className="absolute bottom-[1%] left-[12%] right-[16%] h-[6%] rounded-full bg-[#071f54]/55 blur-[3px]"
      />
      {/* Official tall, slim back-facing Lofi sprite */}
      <img
        src={src}
        alt="Lofi the Yeti Adventurer facing the Frozen Tundra castle"
        draggable={false}
        className="w-full h-full object-contain object-bottom drop-shadow-[0_10px_18px_rgba(4,14,42,0.72)]"
      />
      {/* Fitted leather explorer backpack positioned cleanly on Lofi's upper back */}
      <svg
        viewBox="0 0 120 130"
        className="absolute left-[25%] top-[28%] w-[31%] h-[28%] drop-shadow-[0_4px_6px_rgba(8,15,38,0.55)]"
        aria-hidden="true"
      >
        {/* Shoulder straps wrapping neatly over back shoulders */}
        <path
          d="M24 22 C16 14 26 4 38 14 L42 36"
          fill="none"
          stroke="#451e0b"
          strokeWidth="10"
          strokeLinecap="round"
        />
        <path
          d="M84 22 C92 14 82 4 70 14 L66 36"
          fill="none"
          stroke="#451e0b"
          strokeWidth="10"
          strokeLinecap="round"
        />
        {/* Main leather pack */}
        <rect
          x="16"
          y="24"
          width="80"
          height="92"
          rx="18"
          fill="#8c4a27"
          stroke="#261006"
          strokeWidth="6"
        />
        {/* Side shadow seam */}
        <path
          d="M78 30 C88 32 92 42 92 52 V96 C92 106 84 112 74 112"
          fill="#693317"
          opacity="0.55"
        />
        {/* Top flap */}
        <path
          d="M14 42 C14 26 28 20 56 20 C84 20 98 26 98 42 V58 C98 66 90 70 82 70 H30 C22 70 14 66 14 58 Z"
          fill="#a15830"
          stroke="#261006"
          strokeWidth="5.5"
        />
        {/* Lower front pocket */}
        <rect
          x="28"
          y="78"
          width="56"
          height="28"
          rx="7"
          fill="#743a1d"
          stroke="#261006"
          strokeWidth="4.5"
        />
        {/* Center buckle strap */}
        <rect x="49" y="42" width="14" height="36" rx="4" fill="#4f240e" stroke="#261006" strokeWidth="3.5" />
        {/* Brass buckle */}
        <rect x="46" y="60" width="20" height="14" rx="3" fill="#fbbf24" stroke="#261006" strokeWidth="3.5" />
        <rect x="52" y="64" width="8" height="6" rx="1.5" fill="#4f240e" />
      </svg>
    </div>
  );
}

export function ChristmasEventWelcomeScreen({
  profile,
  onBack,
  onStart,
}: ChristmasEventWelcomeScreenProps) {
  const startingRef = useRef(false);
  const [starting, setStarting] = useState(false);
  const reduceMotion = Boolean(profile.settings.reducedMotion);

  const handleStart = () => {
    if (startingRef.current) return;
    startingRef.current = true;
    setStarting(true);
    soundFx.click();
    onStart();
  };

  const handleBack = () => {
    if (startingRef.current) return;
    soundFx.click();
    onBack();
  };

  const starNodes = useMemo(() => STARS, []);

  return (
    <div className="relative w-full h-full overflow-hidden bg-gradient-to-b from-[#020a2c] via-[#072066] to-[#0f3d96] flex flex-col justify-between select-none">
      {/* Existing night mountain backdrop subtly tinted into the deep Christmas night */}
      <img
        src={NIGHT_BACKDROP}
        alt=""
        draggable={false}
        className="absolute inset-0 w-full h-full object-cover opacity-30 mix-blend-luminosity pointer-events-none"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-b from-[#020b2e]/85 via-[#082470]/45 to-[#08256b]/70 pointer-events-none"
      />

      {/* Stars */}
      <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
        {starNodes.map((st, idx) => (
          <span
            key={idx}
            className="absolute rounded-full bg-white"
            style={{
              left: `${st.x}%`,
              top: `${st.y}%`,
              width: `${st.s * 1.4}px`,
              height: `${st.s * 1.4}px`,
              opacity: st.o,
              boxShadow: '0 0 6px rgba(219,234,254,0.9)',
            }}
          />
        ))}
      </div>

      {/* Bright Full Moon on Upper-Left */}
      <div
        aria-hidden="true"
        className="absolute left-[9%] sm:left-[12%] top-[7%] sm:top-[10%] pointer-events-none"
      >
        <div className="relative w-20 h-20 sm:w-28 sm:h-28 md:w-36 md:h-36">
          <div className="absolute -inset-6 rounded-full bg-sky-300/20 blur-2xl" />
          <div className="absolute inset-0 rounded-full bg-gradient-to-br from-[#ffffff] via-[#e0f2fe] to-[#93c5fd] shadow-[0_0_48px_rgba(186,230,253,0.75)]" />
          {/* Soft moon craters */}
          <span className="absolute left-[22%] top-[24%] w-[22%] h-[22%] rounded-full bg-sky-200/55" />
          <span className="absolute right-[18%] top-[44%] w-[18%] h-[18%] rounded-full bg-sky-300/45" />
          <span className="absolute left-[38%] bottom-[16%] w-[20%] h-[16%] rounded-full bg-sky-200/50" />
        </div>
      </div>

      {/* Snowy Mountain Ranges behind the Ice Castle */}
      <svg
        viewBox="0 0 1440 420"
        preserveAspectRatio="none"
        className="absolute inset-x-0 bottom-[14%] w-full h-[52%] pointer-events-none"
        aria-hidden="true"
      >
        <path
          d="M0 360 L140 240 L260 310 L420 145 L570 285 L720 185 L880 280 L1020 155 L1180 290 L1320 215 L1440 295 L1440 420 L0 420 Z"
          fill="#153e8f"
          opacity="0.72"
        />
        {/* Snowy mountain caps */}
        <path
          d="M420 145 L368 202 L404 196 L422 214 L444 194 L478 206 Z"
          fill="#dbeafe"
          opacity="0.88"
        />
        <path
          d="M1020 155 L970 212 L1005 204 L1024 220 L1046 202 L1076 212 Z"
          fill="#bfdbfe"
          opacity="0.8"
        />
        <path
          d="M0 380 L190 270 L370 350 L580 240 L790 340 L1000 250 L1220 350 L1440 275 L1440 420 L0 420 Z"
          fill="#0d2b70"
        />
      </svg>

      {/* Glowing Ice Castle Centered in Background */}
      <div
        aria-hidden="true"
        className="absolute left-1/2 -translate-x-1/2 bottom-[8%] sm:bottom-[11%] w-[78vw] max-w-[680px] md:max-w-[740px] pointer-events-none"
      >
        <IceCastle className="w-full h-auto" />
      </div>

      {/* Framing Pine Trees (Left & Right) */}
      <SnowPineTree className="absolute -left-8 sm:-left-6 bottom-[12%] w-24 sm:w-32 md:w-44 h-auto pointer-events-none" />
      <SnowPineTree
        flip
        className="absolute -right-8 sm:-right-6 bottom-[18%] w-24 sm:w-32 md:w-44 h-auto pointer-events-none"
      />

      {/* Lower-left Snowy Cliff Ledge beneath Lofi */}
      <svg
        viewBox="0 0 560 220"
        preserveAspectRatio="none"
        className="absolute left-0 bottom-0 w-[44vw] max-w-[540px] min-w-[240px] h-[28%] sm:h-[32%] pointer-events-none"
        aria-hidden="true"
      >
        {/* Dark rocky cliff face */}
        <path
          d="M0 64 L320 66 L362 96 L402 150 L432 220 L0 220 Z"
          fill="#081a4a"
          stroke="#030b24"
          strokeWidth="4"
        />
        {/* Blue vertical rock highlights */}
        <path d="M40 94 L120 96 L108 220 L24 220 Z" fill="#102b6b" opacity="0.65" />
        <path d="M210 92 L292 98 L280 220 L198 220 Z" fill="#102b6b" opacity="0.6" />
        {/* Thick snowy cliff cap with icicles */}
        <path
          d="M0 44 C80 34 195 36 306 50 C340 54 366 66 372 78 L348 84 L334 108 L314 82 L286 96 L262 76 L236 106 L212 78 L184 96 L158 76 L124 94 L94 74 L62 92 L34 72 L0 82 Z"
          fill="#bfdbfe"
          stroke="#1e3a8a"
          strokeWidth="3"
          strokeLinejoin="round"
        />
        <path
          d="M0 40 C86 30 198 32 308 46 C332 49 354 57 366 66 C300 72 220 66 130 66 C78 66 34 62 0 64 Z"
          fill="#f0f9ff"
        />
      </svg>

      {/* Subtle Falling Snowflakes */}
      {!reduceMotion && (
        <div aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
          {SNOWFLAKES.map((sf, i) => (
            <span
              key={i}
              className="absolute rounded-full bg-white/85 animate-pulse"
              style={{
                left: `${sf.x}%`,
                top: `${sf.y}%`,
                width: `${sf.s * 1.4}px`,
                height: `${sf.s * 1.4}px`,
                animationDuration: `${2.8 + (sf.d % 2)}s`,
                animationDelay: `${sf.d}s`,
              }}
            />
          ))}
        </div>
      )}

      {/* Approved Tall, Slim Back-Facing Lofi on the Snowy Cliff */}
      <div className="absolute left-[6%] sm:left-[9%] md:left-[11%] bottom-[17%] sm:bottom-[19%] h-[42%] sm:h-[48%] md:h-[52%] max-h-[380px] z-10 pointer-events-none">
        <LofiBackWithBackpack className="h-full w-auto" />
      </div>

      {/* FOREGROUND UI OVERLAY */}
      <div className="relative z-20 w-full h-full flex flex-col justify-between p-2.5 sm:p-4 md:p-5">
        {/* TOP ROW: Back Button | Wooden Title Sign | Special Event Badge */}
        <header className="relative flex items-start justify-between gap-2 shrink-0">
          <button
            type="button"
            onClick={handleBack}
            disabled={starting}
            aria-label="Back to Story Mode and Event Selection"
            className="w-11 h-11 sm:w-12 sm:h-12 md:w-14 md:h-14 rounded-2xl bg-gradient-to-b from-[#1e3a8a] to-[#0f1f56] hover:from-[#2549ad] hover:to-[#162d7a] active:translate-y-0.5 border-[3px] border-[#060f2d] ring-2 ring-[#3b82f6]/55 text-white flex items-center justify-center shadow-[0_5px_0_#040a20,0_10px_18px_rgba(0,0,0,0.5)] transition-colors shrink-0"
          >
            <ArrowLeft className="w-5 h-5 sm:w-6 sm:h-6 stroke-[3]" />
          </button>

          <div className="-mt-1 sm:-mt-2 mx-auto">
            <TitleSign />
          </div>

          <div className="px-3 sm:px-4 py-1.5 sm:py-2 rounded-xl bg-gradient-to-b from-[#261a12]/95 to-[#120b07]/95 border-[3px] border-[#090503] ring-2 ring-[#d4a548]/85 shadow-[0_5px_0_#070402,0_10px_18px_rgba(0,0,0,0.55)] flex items-center gap-1.5 sm:gap-2 shrink-0">
            <Star className="w-4 h-4 sm:w-5 sm:h-5 text-[#fde047] fill-[#facc15] shrink-0" />
            <span
              className="font-display font-bold text-xs sm:text-sm md:text-base text-[#fde68a] whitespace-nowrap"
              style={{ textShadow: '0 2px 0 #1a0d05' }}
            >
              Special Event
            </span>
          </div>
        </header>

        {/* MIDDLE RIGHT: Parchment Story & Objectives Panel */}
        <div className="flex-1 min-h-0 flex items-center justify-end pr-0 sm:pr-1 md:pr-4 my-1">
          <aside className="relative w-[52%] max-w-[365px] sm:w-[328px] md:w-[372px] lg:w-[396px] rounded-2xl bg-gradient-to-b from-[#f9ebd0] via-[#f1d8ad] to-[#e2ba7f] border-[4px] border-[#2e1506] shadow-[0_14px_30px_rgba(2,8,28,0.75),inset_0_0_24px_rgba(161,98,38,0.3)] px-3.5 sm:px-5 py-2.5 sm:py-4 text-[#261105]">
            {/* Slight aged inner corner highlights */}
            <div
              aria-hidden="true"
              className="absolute inset-1 rounded-xl border border-[#8c5a2c]/35 pointer-events-none"
            />

            <h2 className="font-display font-bold text-sm sm:text-lg md:text-[21px] leading-tight text-[#1e0d04] border-b-[3px] border-[#a82424]/80 pb-1 sm:pb-1.5">
              A Christmas Without Santa...?
            </h2>

            <p className="mt-1.5 sm:mt-2 text-[10px] sm:text-xs md:text-[13px] font-bold leading-snug text-[#2f1608]">
              The villagers are worried. Santa never arrived, and the gifts are missing!
            </p>
            <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-xs md:text-[13px] font-bold leading-snug text-[#2f1608]">
              Now, Lofi must venture into the Frozen Tundra, find the clues and rescue Santa before it&rsquo;s too late...
            </p>

            {/* Event Objectives Pill */}
            <div className="mt-2 sm:mt-3 inline-flex items-center px-3 sm:px-4 py-0.5 rounded-full bg-[#241005] border border-[#5c2c10] shadow-sm">
              <span className="font-display font-bold text-[10px] sm:text-xs md:text-sm text-[#fde047] tracking-wide">
                Event Objectives
              </span>
            </div>

            <ul className="mt-1.5 sm:mt-2 flex flex-col gap-1 sm:gap-1.5 pr-12 sm:pr-16">
              {['Find the Clues', 'Follow the Trail', 'Rescue Santa'].map((obj) => (
                <li
                  key={obj}
                  className="flex items-center gap-1.5 sm:gap-2 text-[11px] sm:text-xs md:text-[14px] font-extrabold text-[#1e0d04]"
                >
                  <span className="w-4 h-4 sm:w-5 sm:h-5 rounded-full bg-sky-200 border border-[#0c4a6e] flex items-center justify-center shrink-0">
                    <Search className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-[#0369a1] stroke-[3]" />
                  </span>
                  <span>{obj}</span>
                </li>
              ))}
            </ul>

            {/* Red & Gold Gift Box overlapping lower-right of parchment */}
            <GiftBoxIcon className="absolute -right-2 -bottom-3 sm:-right-3 sm:-bottom-4 w-16 h-16 sm:w-20 sm:h-20 md:w-24 md:h-24 drop-shadow-[0_6px_10px_rgba(4,10,32,0.55)] pointer-events-none" />
          </aside>
        </div>

        {/* BOTTOM ROW: Balanced 3-column layout so Start Event stays dead-center */}
        <footer className="relative grid grid-cols-[1fr_auto_1fr] items-end gap-2 shrink-0 pt-1">
          {/* Bottom-Left: Event Duration */}
          <div className="justify-self-start px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-2xl bg-[#07133a]/94 border-[3px] border-[#030920] ring-2 ring-[#3b82f6]/55 shadow-[0_5px_0_#03081c] flex items-center gap-2 shrink-0">
            <Clock className="w-5 h-5 sm:w-6 sm:h-6 text-white shrink-0" />
            <div className="leading-tight">
              <div className="text-[9px] sm:text-[11px] font-bold text-sky-100 whitespace-nowrap">
                Event Duration:
              </div>
              <div className="font-display font-bold text-xs sm:text-sm md:text-base text-amber-300 whitespace-nowrap">
                10 – 15 mins
              </div>
            </div>
          </div>

          {/* Bottom-Center: Start Event CTA */}
          <button
            type="button"
            onClick={handleStart}
            disabled={starting}
            className="justify-self-center px-6 sm:px-10 md:px-12 py-2 sm:py-3 rounded-2xl bg-gradient-to-b from-[#fef08a] via-[#fbbf24] to-[#f59e0b] hover:from-[#fff5a8] hover:via-[#fcd34d] hover:to-[#fb923c] active:translate-y-0.5 border-[4px] border-[#451a03] shadow-[0_6px_0_#78350f,0_12px_24px_rgba(0,0,0,0.6),inset_0_2px_0_rgba(255,255,255,0.8)] flex items-center justify-center gap-2 sm:gap-2.5 transition-all disabled:opacity-70 shrink-0 min-h-[46px]"
          >
            <Play className="w-5 h-5 sm:w-6 sm:h-6 text-[#1a0b04] fill-[#1a0b04]" />
            <span className="font-display font-bold text-base sm:text-xl md:text-2xl text-[#1a0b04] tracking-wide whitespace-nowrap">
              {starting ? 'Starting...' : 'Start Event'}
            </span>
          </button>

          {/* Bottom-Right: Christmas Closing Line */}
          <div className="justify-self-end hidden sm:block text-right max-w-[235px] md:max-w-[265px] px-2.5 py-1 rounded-xl bg-[#041036]/72 border border-sky-300/25 shrink-0">
            <p
              className="font-display italic font-bold text-[11px] sm:text-xs md:text-sm text-sky-50 leading-snug"
              style={{ textShadow: '0 2px 6px rgba(2,8,28,0.9)' }}
            >
              Together... we can bring back the Christmas spirit!
            </p>
            <div
              aria-hidden="true"
              className="mt-0.5 h-[2px] w-full rounded-full bg-gradient-to-r from-transparent via-sky-200/85 to-transparent"
            />
          </div>
        </footer>
      </div>
    </div>
  );
}
