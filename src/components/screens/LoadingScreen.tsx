import React, { useEffect, useState } from 'react';
import { Lightbulb, RefreshCw } from 'lucide-react';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { LofiCharacter, LofiWordmark, SuiDropletIcon } from '../common/LofiArtwork';
import { soundFx } from '../../utils/audio';

const STORY_BG = '/src/assets/images/story_day_backdrop_1796431188511.jpg';
const RESCUE_BG = '/src/assets/images/rescue_night_backdrop_1796431188976.jpg';
const STORY_CARD = '/src/assets/images/story_card_art_1796431188940.jpg';
const RESCUE_CARD = '/src/assets/images/rescue_card_art_1796431188508.jpg';

interface LoadingScreenProps {
  onComplete: () => void;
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

      {/* Top-Right Emblem + LOFI QUEST Logo */}
      <div className="relative z-10 flex items-center justify-end gap-3.5 px-7 pt-6">
        <div className="w-16 h-16 md:w-20 md:h-20 rounded-2xl bg-[#0b1f3d]/75 border-2 border-sky-300/60 flex items-center justify-center shadow-xl backdrop-blur-sm">
          <SuiDropletIcon className="w-11 h-11 md:w-14 md:h-14" />
        </div>
        <LofiWordmark size="lg" />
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
          <div className="w-full max-w-xl flex flex-col items-center gap-2">
            <div className="w-full h-7 rounded-full bg-[#091830]/90 border-[3px] border-[#071121] p-1 shadow-[0_6px_20px_rgba(0,0,0,0.6)] relative overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#22d3ee] via-[#38bdf8] to-[#7dd3fc] transition-all duration-300 shadow-[0_0_14px_rgba(56,189,248,0.75)]"
                style={{ width: `${progress}%` }}
              />
              <span className="absolute inset-0 flex items-center justify-center font-mono-num text-xs font-black text-white text-stroke-dark">
                LOADING {progress}%
              </span>
            </div>

            <div className="flex items-center gap-2 bg-[#0b1d3a]/85 border border-sky-400/40 rounded-full px-4 py-1 text-xs md:text-sm font-bold text-sky-100 shadow">
              <Lightbulb className="w-4 h-4 text-amber-300 shrink-0" />
              <span>{tips[tipIndex % tips.length]}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
