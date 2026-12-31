import React, { useEffect, useState } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { LofiCharacter } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const RESCUE_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';
const STORY_CARD = '/src/assets/images/story_card_art_1796431188940.jpg';
const RESCUE_CARD = '/src/assets/images/rescue_card_art_1796431188508.jpg';

interface LoadingScreenProps {
  onComplete: () => void;
}

function LoadingCenterLogo() {
  return (
    <svg
      viewBox="0 0 680 330"
      className="w-full h-auto max-h-[46vh] drop-shadow-[0_12px_20px_rgba(4,12,28,0.65)] select-none"
      role="img"
      aria-label="LOFI QUEST"
    >
      <defs>
        {/* Frosty white/grey gradient for LOFI */}
        <linearGradient id="lqLofiFace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="56%" stopColor="#eef6fc" />
          <stop offset="100%" stopColor="#bdd3e6" />
        </linearGradient>

        {/* Bright icy-blue gradient for QUEST */}
        <linearGradient id="lqQuestFace" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#7ef4ff" />
          <stop offset="46%" stopColor="#1cc7ff" />
          <stop offset="100%" stopColor="#027fe6" />
        </linearGradient>

        {/* Subtle glossy highlight gradient across QUEST upper edge */}
        <linearGradient id="lqSnowShade" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="72%" stopColor="#eef7ff" />
          <stop offset="100%" stopColor="#b8d9f2" />
        </linearGradient>
      </defs>

      {/* Dark shared cartoon backing silhouette for unified 3D chunky depth */}
      <g transform="translate(0, 12)">
        {/* LOFI deep extrusion */}
        <g transform="translate(340, 134) scale(1.22, 1.04) translate(-340, -134)">
          {[22, 16, 10, 5].map((dy) => (
            <text
              key={`lofi-d-${dy}`}
              x="340"
              y={134 + dy}
              textAnchor="middle"
              fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
              fontWeight="900"
              fontSize="126"
              letterSpacing="-2"
              fill="#070f20"
              stroke="#070f20"
              strokeWidth="30"
              strokeLinejoin="round"
            >
              LOFI
            </text>
          ))}
        </g>

        {/* QUEST deep extrusion */}
        <g transform="translate(340, 260) rotate(-2.4) scale(1.06, 1.04) translate(-340, -260)">
          {[26, 20, 14, 8, 3].map((dy) => (
            <text
              key={`quest-d-${dy}`}
              x="340"
              y={260 + dy}
              textAnchor="middle"
              fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
              fontWeight="900"
              fontSize="128"
              letterSpacing="-2"
              fill="#060e1e"
              stroke="#060e1e"
              strokeWidth="32"
              strokeLinejoin="round"
            >
              QUEST
            </text>
          ))}
        </g>
      </g>

      {/* QUEST face + snow caps */}
      <g transform="translate(340, 264) rotate(-2.4) scale(1.06, 1.04) translate(-340, -264)">
        {/* Inner icy bevel outline */}
        <text
          x="340"
          y="264"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="128"
          letterSpacing="-2"
          fill="#062c66"
          stroke="#060e1e"
          strokeWidth="22"
          strokeLinejoin="round"
          paintOrder="stroke fill"
        >
          QUEST
        </text>
        {/* Main bright icy-blue fill */}
        <text
          x="340"
          y="258"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="128"
          letterSpacing="-2"
          fill="url(#lqQuestFace)"
          stroke="#071122"
          strokeWidth="12"
          strokeLinejoin="round"
          paintOrder="stroke fill"
        >
          QUEST
        </text>
      </g>

      {/* LOFI face (wide & extra bold to match QUEST width) */}
      <g transform="translate(340, 140) scale(1.22, 1.04) translate(-340, -140)">
        <text
          x="340"
          y="142"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="126"
          letterSpacing="-2"
          fill="#627b96"
          stroke="#070f20"
          strokeWidth="22"
          strokeLinejoin="round"
          paintOrder="stroke fill"
        >
          LOFI
        </text>
        <text
          x="340"
          y="135"
          textAnchor="middle"
          fontFamily="'Fredoka', 'Arial Black', 'Impact', system-ui, sans-serif"
          fontWeight="900"
          fontSize="126"
          letterSpacing="-2"
          fill="url(#lqLofiFace)"
          stroke="#070f20"
          strokeWidth="12"
          strokeLinejoin="round"
          paintOrder="stroke fill"
        >
          LOFI
        </text>
      </g>

      {/* Snow caps on LOFI top-left shoulder */}
      <path
        d="M114 82 C110 64 128 38 158 34 C174 32 186 38 202 36 C214 34 220 42 214 52 C202 58 190 54 176 60 C162 66 150 76 138 88 C128 96 116 94 114 82 Z"
        fill="url(#lqSnowShade)"
        stroke="#070f20"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      <path
        d="M128 78 C134 62 152 46 184 44"
        fill="none"
        stroke="#ffffff"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Snow caps on LOFI top-right shoulder */}
      <path
        d="M472 48 C466 36 478 28 494 30 C522 33 552 46 564 70 C570 82 560 94 548 88 C536 80 524 68 508 62 C494 56 478 58 472 48 Z"
        fill="url(#lqSnowShade)"
        stroke="#070f20"
        strokeWidth="8"
        strokeLinejoin="round"
      />
      <path
        d="M492 40 C514 42 536 52 548 68"
        fill="none"
        stroke="#ffffff"
        strokeWidth="5"
        strokeLinecap="round"
      />

      {/* Snow cap on QUEST left shoulder */}
      <path
        d="M74 196 C70 182 86 160 118 154 C138 150 156 156 166 166 C172 174 162 184 148 180 C134 176 116 180 100 192 C88 202 78 206 74 196 Z"
        fill="url(#lqSnowShade)"
        stroke="#070f20"
        strokeWidth="8"
        strokeLinejoin="round"
      />

      {/* Snow cap on QUEST right shoulder */}
      <path
        d="M522 162 C516 152 528 142 546 140 C578 138 604 146 614 164 C619 175 609 186 596 180 C582 174 566 168 548 168 C534 168 526 170 522 162 Z"
        fill="url(#lqSnowShade)"
        stroke="#070f20"
        strokeWidth="8"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function LoadingScreen({ onComplete }: LoadingScreenProps) {
  const { site } = useGameConfig();
  const tips = site.loadingTips.length > 0 ? site.loadingTips : ['Collect resources and solve puzzles to survive!'];
  const [progress, setProgress] = useState(8);
  const [tipIndex, setTipIndex] = useState(0);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const tipTimer = window.setInterval(() => {
      setTipIndex((i) => (i + 1) % tips.length);
    }, 2400);
    return () => window.clearInterval(tipTimer);
  }, [tips.length]);

  useEffect(() => {
    let cancelled = false;
    setErrorMsg(null);
    setProgress(12);

    const preloadImage = (src: string) =>
      new Promise<void>((resolve) => {
        let settled = false;
        const done = () => {
          if (settled) return;
          settled = true;
          window.clearTimeout(imgTimer);
          resolve();
        };
        const imgTimer = window.setTimeout(done, 3000);
        const img = new Image();
        img.onload = done;
        img.onerror = done; // Non-fatal so offline/slow CDN doesn't brick entry
        img.src = src;
      });

    const runWarmup = async () => {
      const timeoutId = window.setTimeout(() => {
        if (!cancelled) {
          setErrorMsg('Asset warmup took longer than expected. You can retry or enter directly.');
        }
      }, 6500);

      const assets = [
        STORY_BG,
        RESCUE_BG,
        STORY_CARD,
        RESCUE_CARD,
        '/assets/lofi/front.png',
        '/assets/lofi/side.png',
        '/assets/lofi/avatar.png',
        '/assets/lofi/idle-0.png',
      ];

      let completed = 0;
      await Promise.all(
        assets.map((src) =>
          preloadImage(src).then(() => {
            completed += 1;
            if (!cancelled) {
              setProgress(20 + Math.round((completed / assets.length) * 58));
            }
          })
        )
      );

      // Optional server status warm-up with strict timeout so static Vercel deploys never hang
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const fetchTimer = window.setTimeout(() => controller?.abort(), 2200);
      try {
        await fetch('/api/config-status', controller ? { signal: controller.signal } : undefined);
      } catch {
        // Server status optional if running standalone static preview
      } finally {
        window.clearTimeout(fetchTimer);
      }

      if (cancelled) return;
      window.clearTimeout(timeoutId);
      setProgress(90);

      window.setTimeout(() => {
        if (cancelled) return;
        setProgress(100);
        window.setTimeout(() => {
          if (!cancelled) onComplete();
        }, 200);
      }, 180);
    };

    void runWarmup();

    return () => {
      cancelled = true;
    };
  }, [attempt, onComplete]);

  return (
    <div className="relative w-full h-full overflow-hidden">
      {/* Scenic Alpine Backdrop */}
      <img
        src={STORY_BG}
        alt=""
        className="absolute inset-0 w-full h-full object-cover select-none pointer-events-none"
      />
      <div className="absolute inset-0 bg-gradient-to-b from-sky-900/15 via-transparent to-[#07152b]/70" />

      {/* Centered LOFI QUEST Title/Logo */}
      <div className="pointer-events-none absolute inset-x-0 top-[14%] sm:top-[17%] md:top-[20%] z-10 flex items-center justify-center px-4">
        <div className="w-[clamp(220px,46vw,540px)] max-w-[56vw] sm:max-w-[48vw] md:max-w-[44vw]">
          <LoadingCenterLogo />
        </div>
      </div>

      {/* Left Snowy Ledge + Lofi Pointing + Tilted Wood Sign */}
      <div className="absolute left-4 md:left-10 bottom-20 z-10 flex items-end gap-3">
        <div className="relative flex flex-col items-center mb-6">
          <div className="wood-sign px-5 py-2.5 rounded-xl -rotate-3">
            <span className="font-display font-bold text-lg md:text-xl tracking-wider text-amber-100 text-stroke-dark">
              LOADING...
            </span>
          </div>
          <div className="w-4 h-12 bg-[#6d3e1e] border-x-2 border-b-2 border-[#2b180c] -mt-1" />
        </div>

        <LofiCharacter
          pose="pointing"
          showBackpack={false}
          className="w-44 h-56 md:w-56 md:h-72 drop-shadow-[0_14px_24px_rgba(6,18,38,0.55)]"
        />
      </div>

      {/* Bottom Progress Bar & Survival Tip */}
      <div className="absolute inset-x-0 bottom-4 z-20 flex flex-col items-center px-6">
        {errorMsg ? (
          <div className="navy-panel rounded-2xl px-5 py-3 flex items-center gap-4 max-w-xl">
            <span className="text-sm font-bold text-amber-200">{errorMsg}</span>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                setAttempt((a) => a + 1);
              }}
              className="px-3.5 py-1.5 rounded-lg bg-cyan-400 text-slate-950 font-extrabold text-xs flex items-center gap-1.5 shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Retry
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onComplete();
              }}
              className="px-3.5 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-extrabold text-xs shrink-0"
            >
              Continue
            </button>
          </div>
        ) : (
          <div className="w-full max-w-md sm:max-w-lg md:max-w-xl flex flex-col items-center gap-2">
            <div className="w-full h-7 rounded-full bg-[#091830]/92 border-[3px] border-[#071121] ring-2 ring-white/80 p-1 shadow-[0_6px_20px_rgba(0,0,0,0.6)] relative overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#0284e8] via-[#22c8ff] to-[#6be5ff] transition-all duration-300 shadow-[0_0_14px_rgba(56,189,248,0.75)]"
                style={{ width: `${progress}%` }}
              />
              <span className="absolute inset-0 flex items-center justify-center font-mono-num text-xs font-black tracking-wide text-white text-stroke-dark">
                LOADING... {progress}%
              </span>
            </div>

            <div className="flex items-center gap-2 bg-[#0b1d3a]/90 border border-white/60 rounded-full px-4 py-1 text-xs md:text-sm font-bold text-white shadow-lg">
              <Lightbulb className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{tips[tipIndex % tips.length]}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
