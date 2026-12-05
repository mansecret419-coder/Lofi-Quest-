import React from 'react';

/**
 * Custom high-detail vector island artwork matching the three-island panorama:
 * 1. Frostpeak Island (snowy mountains, pines, frozen structures, waterfalls)
 * 2. Frozen Tundra (frozen ocean, icebergs, shipwreck, ice fortress)
 * 3. Frostfall (thawing rocky cliffs, moss patches, waterfalls, glowing purple/blue crystals)
 */

export function WorldMapBackdropSvg() {
  return (
    <svg
      viewBox="0 0 1600 900"
      preserveAspectRatio="xMidYMid slice"
      className="absolute inset-0 w-full h-full pointer-events-none select-none"
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="wmSkyGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#1268cf" />
          <stop offset="38%" stopColor="#329df0" />
          <stop offset="68%" stopColor="#8edbff" />
          <stop offset="100%" stopColor="#2687db" />
        </linearGradient>
        <linearGradient id="wmSeaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#35a9ec" />
          <stop offset="45%" stopColor="#1476cb" />
          <stop offset="100%" stopColor="#0a448c" />
        </linearGradient>
        <linearGradient id="wmDistantPeak" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e6f7ff" />
          <stop offset="48%" stopColor="#94d5fb" />
          <stop offset="100%" stopColor="#469ae0" />
        </linearGradient>
        <radialGradient id="wmCloudGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#ffffff" stopOpacity="0.95" />
          <stop offset="70%" stopColor="#e0f4ff" stopOpacity="0.72" />
          <stop offset="100%" stopColor="#bae6fd" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Sky */}
      <rect width="1600" height="900" fill="url(#wmSkyGrad)" />

      {/* Sunlit upper atmosphere haze */}
      <ellipse cx="800" cy="420" rx="760" ry="260" fill="#d9f4ff" opacity="0.32" />

      {/* Distant Sea Horizon */}
      <rect x="0" y="510" width="1600" height="390" fill="url(#wmSeaGrad)" opacity="0.55" />

      {/* Distant Mountain Silhouettes Left */}
      <g opacity="0.82">
        <polygon points="-20,410 75,245 155,410" fill="url(#wmDistantPeak)" />
        <polygon points="75,245 110,320 62,332 45,305" fill="#ffffff" opacity="0.85" />
        <polygon points="90,415 170,295 250,415" fill="url(#wmDistantPeak)" />
      </g>

      {/* Distant Glacier Peaks Center-Left & Center-Right */}
      <g opacity="0.86">
        <polygon points="480,385 595,185 705,385" fill="url(#wmDistantPeak)" />
        <polygon points="595,185 650,285 588,295 552,258" fill="#ffffff" opacity="0.9" />
        <polygon points="455,390 520,275 585,390" fill="#77c3f4" opacity="0.75" />

        <polygon points="935,385 1035,210 1135,385" fill="url(#wmDistantPeak)" />
        <polygon points="1035,210 1085,295 1030,305 1002,270" fill="#ffffff" opacity="0.9" />
        <polygon points="1080,395 1150,275 1215,395" fill="#77c3f4" opacity="0.72" />
      </g>

      {/* Distant Peaks Far Right */}
      <g opacity="0.8">
        <polygon points="1410,415 1495,250 1585,415" fill="url(#wmDistantPeak)" />
        <polygon points="1495,250 1538,325 1485,334 1466,305" fill="#ffffff" opacity="0.85" />
      </g>

      {/* Soft Upper Sky Clouds */}
      <g fill="#ffffff" opacity="0.85">
        <ellipse cx="420" cy="145" rx="95" ry="26" />
        <ellipse cx="465" cy="135" rx="58" ry="24" />
        <ellipse cx="1175" cy="140" rx="110" ry="28" />
        <ellipse cx="1225" cy="128" rx="64" ry="25" />
        <ellipse cx="220" cy="240" rx="80" ry="20" opacity="0.7" />
        <ellipse cx="1370" cy="235" rx="92" ry="22" opacity="0.7" />
      </g>

      {/* Floating Sea Ice Shards & Horizon Sparkles */}
      <g fill="#e0f6ff" opacity="0.65">
        <polygon points="530,680 565,672 585,686 545,695" />
        <polygon points="1025,695 1068,686 1085,702 1038,708" />
        <polygon points="780,785 835,774 860,792 795,802" />
      </g>

      {/* Fluffy Mist / Cloud Layer Beneath Floating Islands */}
      <g>
        <ellipse cx="260" cy="790" rx="280" ry="90" fill="url(#wmCloudGlow)" />
        <ellipse cx="520" cy="835" rx="250" ry="80" fill="url(#wmCloudGlow)" />
        <ellipse cx="810" cy="855" rx="290" ry="85" fill="url(#wmCloudGlow)" />
        <ellipse cx="1120" cy="835" rx="270" ry="85" fill="url(#wmCloudGlow)" />
        <ellipse cx="1380" cy="785" rx="260" ry="90" fill="url(#wmCloudGlow)" />
      </g>
    </svg>
  );
}

export function FrostpeakIslandSvg() {
  return (
    <svg viewBox="0 0 460 390" className="w-full h-full drop-shadow-[0_18px_28px_rgba(6,28,68,0.48)]" aria-hidden="true">
      <defs>
        <linearGradient id="fpIceUnder" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#3c8ed9" />
          <stop offset="55%" stopColor="#1d58a3" />
          <stop offset="100%" stopColor="#0f346b" />
        </linearGradient>
        <linearGradient id="fpSnowTop" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="65%" stopColor="#dff3ff" />
          <stop offset="100%" stopColor="#9cd8fb" />
        </linearGradient>
        <linearGradient id="fpPeakShade" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="50%" stopColor="#cbeeff" />
          <stop offset="100%" stopColor="#4f9de0" />
        </linearGradient>
        <linearGradient id="fpWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#80f1ff" />
          <stop offset="100%" stopColor="#1e8ee8" />
        </linearGradient>
      </defs>

      {/* Cloud mist cradling bottom */}
      <ellipse cx="230" cy="342" rx="185" ry="30" fill="#e6f7ff" opacity="0.68" />

      {/* Jagged Floating Icy Cliff Underside */}
      <polygon
        points="24,230 92,296 154,322 214,358 282,334 338,318 402,258 432,208 380,192 70,196"
        fill="url(#fpIceUnder)"
        stroke="#0f2c5c"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      {/* Cliff highlight facets */}
      <polygon points="48,228 118,285 156,308 136,225" fill="#5fb4ef" opacity="0.55" />
      <polygon points="222,235 214,352 280,328 292,230" fill="#2c75c4" opacity="0.65" />
      <polygon points="325,222 338,312 396,256 385,204" fill="#52a4ea" opacity="0.5" />

      {/* Tall Twin Snowy Mountains */}
      <polygon points="145,165 245,24 345,165" fill="url(#fpPeakShade)" stroke="#1a4e8c" strokeWidth="2" />
      <polygon points="245,24 275,165 345,165" fill="#4696db" opacity="0.7" />
      <polygon points="245,24 268,94 236,102 220,76" fill="#ffffff" />

      <polygon points="96,178 175,64 252,178" fill="url(#fpPeakShade)" stroke="#1a4e8c" strokeWidth="2" />
      <polygon points="175,64 202,178 252,178" fill="#4f9de0" opacity="0.68" />
      <polygon points="175,64 192,115 168,122 156,102" fill="#ffffff" />

      {/* Frozen Stone Ruins / Structure on upper-right */}
      <g transform="translate(302,102)">
        <rect x="0" y="14" width="54" height="34" rx="2" fill="#4b89c9" stroke="#183f73" strokeWidth="2" />
        <polygon points="-4,14 27,-4 58,14" fill="#e6f7ff" stroke="#183f73" strokeWidth="2" />
        <rect x="18" y="26" width="16" height="22" rx="8" fill="#0d2952" />
      </g>

      {/* Main Snowy Terrace Shelf */}
      <path
        d="M22,222 C30,192 78,176 135,172 C175,144 245,134 318,146 C375,152 426,178 434,208 C422,230 375,242 325,236 C280,256 205,264 148,252 C92,256 38,242 22,222 Z"
        fill="url(#fpSnowTop)"
        stroke="#1c5596"
        strokeWidth="2.5"
      />

      {/* Mid & Lower Ledge Steps */}
      <path
        d="M42,248 C78,236 142,240 182,256 C214,268 188,290 132,292 C78,292 38,272 42,248 Z"
        fill="#e8f7ff"
        stroke="#276cb3"
        strokeWidth="2"
      />
      <path
        d="M170,194 C215,174 295,172 342,190 C355,204 328,220 278,222 C222,224 166,212 170,194 Z"
        fill="#ffffff"
        stroke="#57a8e8"
        strokeWidth="1.6"
      />

      {/* Icy Waterfalls on Right Cliff */}
      <path d="M276,136 C288,162 292,188 292,220 L272,220 C272,188 268,162 260,136 Z" fill="url(#fpWater)" opacity="0.9" />
      <path d="M362,196 C370,224 372,254 372,286 L354,284 C354,254 352,224 346,196 Z" fill="url(#fpWater)" opacity="0.92" />
      <ellipse cx="363" cy="288" rx="18" ry="6" fill="#e0f9ff" opacity="0.8" />

      {/* Snow-Dusted Pine Trees */}
      {[
        { x: 64, y: 180, s: 1.05 },
        { x: 96, y: 154, s: 1.2 },
        { x: 128, y: 170, s: 0.95 },
        { x: 48, y: 205, s: 0.85 },
        { x: 222, y: 274, s: 1.05 },
        { x: 254, y: 262, s: 1.15 },
        { x: 288, y: 254, s: 0.95 },
        { x: 318, y: 248, s: 0.85 },
        { x: 374, y: 176, s: 0.9 },
      ].map((t, i) => (
        <g key={i} transform={`translate(${t.x}, ${t.y}) scale(${t.s})`}>
          <rect x="-3" y="4" width="6" height="10" fill="#4e2e1e" />
          <polygon points="0,-28 -16,-6 16,-6" fill="#134e5e" stroke="#0a2833" strokeWidth="1.4" />
          <polygon points="0,-38 -13,-17 13,-17" fill="#186477" stroke="#0a2833" strokeWidth="1.4" />
          <polygon points="0,-38 -8,-25 8,-25" fill="#ffffff" />
          <polygon points="-9,-17 -13,-9 -3,-11" fill="#e6f7ff" />
          <polygon points="9,-17 13,-9 3,-11" fill="#e6f7ff" />
        </g>
      ))}
    </svg>
  );
}

export function FrozenTundraSvg() {
  return (
    <svg viewBox="0 0 460 390" className="w-full h-full drop-shadow-[0_18px_28px_rgba(6,28,68,0.48)]" aria-hidden="true">
      <defs>
        <linearGradient id="ftGlacierBase" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#62c2f7" />
          <stop offset="55%" stopColor="#2673bf" />
          <stop offset="100%" stopColor="#123d7a" />
        </linearGradient>
        <linearGradient id="ftSeaPool" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5de4ff" />
          <stop offset="100%" stopColor="#106fc4" />
        </linearGradient>
        <linearGradient id="ftCastle" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#dcf4ff" />
          <stop offset="50%" stopColor="#65b8ef" />
          <stop offset="100%" stopColor="#2463ad" />
        </linearGradient>
      </defs>

      {/* Frozen Ocean & Floating Sea Ice Chunks at Base */}
      <ellipse cx="230" cy="316" rx="205" ry="52" fill="url(#ftSeaPool)" opacity="0.82" stroke="#1860a8" strokeWidth="2" />
      <polygon points="36,296 76,284 106,304 64,318" fill="#dff5ff" stroke="#2d7cc2" strokeWidth="1.8" />
      <polygon points="348,302 396,288 424,308 378,322" fill="#dff5ff" stroke="#2d7cc2" strokeWidth="1.8" />
      <polygon points="154,344 210,334 238,354 176,362" fill="#bfeaff" stroke="#2368ab" strokeWidth="1.8" />
      <polygon points="274,342 328,332 346,350 288,358" fill="#e6f7ff" stroke="#2368ab" strokeWidth="1.8" />

      {/* Main Glacier Cliff Underside */}
      <polygon
        points="44,242 98,298 175,326 244,338 326,316 392,272 418,224 374,190 78,195"
        fill="url(#ftGlacierBase)"
        stroke="#10366c"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon points="62,240 120,295 162,232" fill="#8bd8ff" opacity="0.52" />
      <polygon points="245,232 244,335 322,312 318,226" fill="#469ae0" opacity="0.62" />

      {/* Upper Tundra Ice Terrace */}
      <path
        d="M42,226 C46,184 104,154 172,146 C225,134 315,136 376,158 C416,174 424,206 404,228 C372,248 298,256 226,258 C144,260 66,248 42,226 Z"
        fill="#ebf8ff"
        stroke="#2164ab"
        strokeWidth="2.5"
      />

      {/* Stepped Mid-Glacier Platforms */}
      <path
        d="M84,264 C118,246 196,244 242,262 C258,274 230,294 166,296 C110,296 72,280 84,264 Z"
        fill="#d7f1ff"
        stroke="#2972ba"
        strokeWidth="2"
      />
      <path
        d="M214,208 C258,190 342,190 382,210 C392,226 356,242 296,244 C240,244 202,224 214,208 Z"
        fill="#ffffff"
        stroke="#4ba2e6"
        strokeWidth="1.8"
      />

      {/* Abandoned Wooden Shipwreck on Left Ridge */}
      <g transform="translate(80,104) rotate(-8)">
        <polygon points="6,46 84,42 74,70 18,72" fill="#7c4727" stroke="#2d1709" strokeWidth="2.2" />
        <line x1="14" y1="54" x2="78" y2="51" stroke="#4a2612" strokeWidth="2" />
        <line x1="20" y1="62" x2="74" y2="59" stroke="#4a2612" strokeWidth="2" />
        {/* Broken mast & yardarm */}
        <rect x="40" y="6" width="6" height="42" fill="#5e3319" stroke="#2d1709" strokeWidth="1.6" />
        <rect x="20" y="16" width="46" height="5" fill="#703e20" stroke="#2d1709" strokeWidth="1.5" transform="rotate(10 43 18)" />
        {/* Snow on ship deck */}
        <path d="M12,46 Q45,40 80,43 Q60,50 12,46 Z" fill="#e6f7ff" />
      </g>

      {/* Ice Fortress / Citadel at Summit */}
      <g transform="translate(226,48)">
        {/* Central Keep */}
        <rect x="34" y="22" width="66" height="72" rx="3" fill="url(#ftCastle)" stroke="#154480" strokeWidth="2.2" />
        {/* Left & Right Towers */}
        <rect x="10" y="38" width="28" height="58" rx="2" fill="url(#ftCastle)" stroke="#154480" strokeWidth="2" />
        <rect x="96" y="34" width="30" height="62" rx="2" fill="url(#ftCastle)" stroke="#154480" strokeWidth="2" />
        {/* Spires */}
        <polygon points="10,38 24,10 38,38" fill="#ffffff" stroke="#154480" strokeWidth="2" />
        <polygon points="48,22 67,-6 86,22" fill="#ffffff" stroke="#154480" strokeWidth="2" />
        <polygon points="96,34 111,8 126,34" fill="#ffffff" stroke="#154480" strokeWidth="2" />
        {/* Gate */}
        <path d="M55,94 V70 A12,12 0 0 1 79,70 V94 Z" fill="#0d2a56" stroke="#85d7ff" strokeWidth="1.6" />
      </g>
    </svg>
  );
}

export function FrostfallIslandSvg() {
  return (
    <svg viewBox="0 0 460 390" className="w-full h-full drop-shadow-[0_18px_28px_rgba(24,12,56,0.52)]" aria-hidden="true">
      <defs>
        <linearGradient id="ffRockUnder" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#854f38" />
          <stop offset="55%" stopColor="#593122" />
          <stop offset="100%" stopColor="#2e1812" />
        </linearGradient>
        <linearGradient id="ffGrassTop" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#5fa84c" />
          <stop offset="55%" stopColor="#3c7d36" />
          <stop offset="100%" stopColor="#255427" />
        </linearGradient>
        <linearGradient id="ffCrystal" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e0e7ff" />
          <stop offset="40%" stopColor="#7c8cff" />
          <stop offset="100%" stopColor="#6d28d9" />
        </linearGradient>
        <linearGradient id="ffWater" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#93f5ff" />
          <stop offset="100%" stopColor="#1b8ee6" />
        </linearGradient>
      </defs>

      {/* Mist beneath island */}
      <ellipse cx="230" cy="346" rx="185" ry="28" fill="#d8f2ff" opacity="0.65" />

      {/* Craggy Earth & Rock Cliff Underside */}
      <polygon
        points="28,236 86,298 148,324 218,360 286,336 352,312 414,256 436,204 388,184 74,186"
        fill="url(#ffRockUnder)"
        stroke="#27120c"
        strokeWidth="2.5"
        strokeLinejoin="round"
      />
      <polygon points="56,238 118,292 146,232" fill="#9a6046" opacity="0.55" />
      <polygon points="218,238 218,354 282,330 288,232" fill="#6b3b28" opacity="0.7" />
      <polygon points="328,220 350,308 408,254 396,198" fill="#4a281c" opacity="0.65" />

      {/* Back Jagged Slate/Earth Mountains */}
      <polygon points="104,174 176,78 248,174" fill="#515c80" stroke="#1f253d" strokeWidth="2" />
      <polygon points="176,78 205,174 248,174" fill="#353d5c" />
      <polygon points="282,174 352,72 416,174" fill="#5b668c" stroke="#1f253d" strokeWidth="2" />
      <polygon points="352,72 378,174 416,174" fill="#353d5c" />

      {/* Glowing Blue-Violet Crystal Crown at Summit */}
      <g>
        <polygon points="222,146 242,40 264,146" fill="url(#ffCrystal)" stroke="#2e1065" strokeWidth="2" />
        <polygon points="242,40 254,146 264,146" fill="#4c1d95" opacity="0.65" />

        <polygon points="196,154 214,66 234,154" fill="#60a5fa" stroke="#1e1b4b" strokeWidth="1.8" />
        <polygon points="256,152 284,54 304,152" fill="#a855f7" stroke="#2e1065" strokeWidth="1.8" />
        <polygon points="288,158 316,84 334,158" fill="#818cf8" stroke="#1e1b4b" strokeWidth="1.8" />
        <polygon points="172,160 188,96 206,160" fill="#c084fc" stroke="#2e1065" strokeWidth="1.6" />
        {/* Crystal Sparkles */}
        <circle cx="242" cy="36" r="4" fill="#ffffff" opacity="0.95" />
        <circle cx="284" cy="52" r="3.5" fill="#e9d5ff" opacity="0.9" />
      </g>

      {/* Terraced Mossy Grass & Melting Snow Top */}
      <path
        d="M26,222 C36,184 94,168 158,162 C218,136 308,136 376,160 C418,174 436,198 424,220 C392,244 334,250 266,246 C198,260 98,256 26,222 Z"
        fill="url(#ffGrassTop)"
        stroke="#1b3a1c"
        strokeWidth="2.4"
      />
      {/* Melting snow patches clinging to grass ledges */}
      <path d="M52,204 C82,190 132,192 154,206 C128,218 76,218 52,204 Z" fill="#eef9ff" opacity="0.9" />
      <path d="M188,176 C228,164 282,166 304,178 C275,188 214,188 188,176 Z" fill="#eef9ff" opacity="0.88" />
      <path d="M56,258 C92,246 154,248 182,268 C154,284 94,286 56,258 Z" fill="#6b412e" stroke="#2b160e" strokeWidth="2" />
      <path d="M62,256 C94,246 146,248 172,264 C138,270 90,268 62,256 Z" fill="#5da649" />

      {/* Twin Bright Waterfalls Cascading Down Right Cliffs */}
      <path d="M312,188 C326,216 330,248 330,282 L306,282 C306,248 302,218 294,188 Z" fill="url(#ffWater)" />
      <path d="M366,196 C380,224 384,262 384,300 L362,300 C362,262 358,226 348,196 Z" fill="url(#ffWater)" />
      <ellipse cx="318" cy="285" rx="18" ry="6" fill="#e0f9ff" opacity="0.85" />
      <ellipse cx="373" cy="303" rx="20" ry="7" fill="#e0f9ff" opacity="0.85" />

      {/* Small Alpine Pine Trees */}
      {[
        { x: 64, y: 178, s: 0.95 },
        { x: 86, y: 164, s: 1.05 },
        { x: 112, y: 174, s: 0.85 },
        { x: 256, y: 214, s: 0.9 },
        { x: 356, y: 162, s: 0.85 },
        { x: 382, y: 172, s: 0.95 },
      ].map((t, i) => (
        <g key={i} transform={`translate(${t.x}, ${t.y}) scale(${t.s})`}>
          <rect x="-2.5" y="4" width="5" height="9" fill="#4e2e1e" />
          <polygon points="0,-24 -13,-4 13,-4" fill="#175438" stroke="#0c2b1d" strokeWidth="1.2" />
          <polygon points="0,-32 -10,-14 10,-14" fill="#21724c" stroke="#0c2b1d" strokeWidth="1.2" />
        </g>
      ))}
    </svg>
  );
}
