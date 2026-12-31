import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Hand,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Settings,
} from 'lucide-react';
import { useGameConfig } from '../../services/config/GameConfigContext';
import { BasePlatformScene } from '../../game/BasePlatformScene';
import { StoryScene } from '../../game/StoryScene';
import { SceneLaunchData, TouchInputState } from '../../game/types';
import { HudSnapshot, PlayerProfile, RunResult } from '../../types/game';
import { LevelConfig } from '../../types/levels';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon, HeartIcon, LofiCharacter, SuiDropletIcon } from '../common/LofiArtwork';

interface GameScreenProps {
  profile: PlayerProfile;
  level: LevelConfig;
  liveSuiBalance: string | null;
  runAttemptKey: number;
  hasResult: boolean;
  settingsOpen: boolean;
  onRunComplete: (result: RunResult) => void;
  onRestart: () => void;
  onExitToModes: () => void;
  onOpenSettings: () => void;
}

export function GameScreen({
  profile,
  level,
  liveSuiBalance,
  runAttemptKey,
  hasResult,
  settingsOpen,
  onRunComplete,
  onRestart,
  onExitToModes,
  onOpenSettings,
}: GameScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BasePlatformScene | null>(null);
  const touchInputRef = useRef<TouchInputState>({
    left: false,
    right: false,
    jump: false,
    interact: false,
  });

  const [hud, setHud] = useState<HudSnapshot>({
    hearts: 3,
    maxHearts: 3,
    coins: 0,
    suiShards: 0,
    objectiveCount: 0,
    objectiveTotal: level.objectiveTotal,
    objectiveLabel: level.objectiveTitle,
    hintText: null,
    speechBubble: null,
    elapsedSec: 0,
    paused: false,
    runEnded: false,
  });
  const [paused, setPaused] = useState(false);
  const [introOpen, setIntroOpen] = useState(level.mode === 'story');
  const [showControlsHint, setShowControlsHint] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const controlsRemainingMsRef = useRef(4500);

  const { activeCosmetics } = useGameConfig();
  const skin =
    activeCosmetics.find((c) => c.id === profile.equippedCosmeticId) || activeCosmetics[0];

  const introOpenRef = useRef(introOpen);
  const hasResultRef = useRef(hasResult);
  const settingsOpenRef = useRef(settingsOpen);
  const initialSkinRef = useRef(skin);
  introOpenRef.current = introOpen;
  hasResultRef.current = hasResult;
  settingsOpenRef.current = settingsOpen;
  initialSkinRef.current = skin;

  const togglePause = () => {
    if (introOpenRef.current || hasResultRef.current || settingsOpenRef.current) return;
    setPaused((prev) => {
      const next = !prev;
      sceneRef.current?.setPaused(next);
      return next;
    });
  };

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    touchInputRef.current = { left: false, right: false, jump: false, interact: false };
    setPaused(false);
    const shouldShowIntro = level.mode === 'story';
    introOpenRef.current = shouldShowIntro;
    setIntroOpen(shouldShowIntro);
    controlsRemainingMsRef.current = 4500;
    setShowControlsHint(true);

    const SceneClass = StoryScene;
    setInitError(null);

    let game: Phaser.Game | null = null;
    try {
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        width: 1280,
        height: 720,
        backgroundColor: level.mode === 'story' ? '#60a5fa' : '#1e163b',
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        physics: {
          default: 'arcade',
          arcade: {
            gravity: { x: 0, y: 1150 },
            debug: false,
          },
        },
        scene: [],
      });

      const launchData: SceneLaunchData = {
        levelId: level.id,
        levelName: level.title,
        mode: level.mode,
        cosmetic: initialSkinRef.current,
        touchInput: touchInputRef.current,
        callbacks: {
          onHudUpdate: (snapshot) => setHud(snapshot),
          onRunComplete: (result) => onRunComplete(result),
          onTogglePauseRequest: () => {
            if (introOpenRef.current || hasResultRef.current || settingsOpenRef.current) return;
            setPaused((prev) => {
              const next = !prev;
              sceneRef.current?.setPaused(next);
              return next;
            });
          },
        },
      };

      const sceneKey = 'StoryScene';
      game.events.once('ready', () => {
        if (!game) return;
        const activeScene = game.scene.add(sceneKey, SceneClass, true, launchData);
        const resolved = (activeScene || game.scene.getScene(sceneKey)) as BasePlatformScene;
        sceneRef.current = resolved;
        if (level.mode === 'story' && introOpenRef.current) {
          resolved?.setPaused(true);
        }
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to start the game canvas.';
      console.error('[LOFI QUEST] Phaser initialization failed:', err);
      setInitError(msg);
    }

    return () => {
      sceneRef.current = null;
      try {
        game?.destroy(true);
      } catch {
        // Ignore cleanup errors on failed init
      }
    };
  }, [level.id, level.mode, level.title, runAttemptKey, onRunComplete]);

  // Show the bottom keyboard controls bar only for the first 4.5s of active play
  useEffect(() => {
    controlsRemainingMsRef.current = 4500;
    setShowControlsHint(true);
  }, [level.id, runAttemptKey]);

  useEffect(() => {
    if (!showControlsHint || introOpen || paused || hasResult || settingsOpen) return;
    const startedAt = Date.now();
    const waitMs = Math.max(0, controlsRemainingMsRef.current);
    const id = window.setTimeout(() => {
      controlsRemainingMsRef.current = 0;
      setShowControlsHint(false);
    }, waitMs);
    return () => {
      window.clearTimeout(id);
      controlsRemainingMsRef.current = Math.max(0, controlsRemainingMsRef.current - (Date.now() - startedAt));
    };
  }, [showControlsHint, introOpen, paused, hasResult, settingsOpen, level.id, runAttemptKey]);

  const setTouch = (key: keyof TouchInputState, active: boolean) => {
    touchInputRef.current[key] = active;
  };

  const showTouchButtons = profile.settings.showTouchControls !== 'keyboard_only';
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const activeAddress = profile.walletAddress || profile.zkLoginAddress;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#081529]">
      {/* Phaser 2D Game Canvas */}
      <div ref={hostRef} className="w-full h-full" />

      {initError && (
        <div className="absolute inset-0 z-50 bg-[#071121]/95 flex items-center justify-center p-6">
          <div className="navy-panel rounded-2xl max-w-md w-full p-6 text-center space-y-4">
            <h2 className="font-display font-bold text-2xl text-amber-300">Unable to Start Level</h2>
            <p className="text-xs text-sky-100/90 leading-relaxed">
              Your browser could not initialize the 2D graphics canvas. Try retrying or returning to Mode Select.
            </p>
            <p className="text-[11px] font-mono text-rose-200/85 bg-[#071121]/80 rounded-lg px-3 py-2 break-words">
              {initError}
            </p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRestart}
                className="gold-cta px-4 py-2 rounded-xl font-display font-bold text-sm text-[#131d33]"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={onExitToModes}
                className="px-4 py-2 rounded-xl bg-slate-800 border border-sky-400/40 font-bold text-sm text-white"
              >
                Back to Modes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP GAMEPLAY HUD */}
      {!hasResult && (
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between px-3 md:px-5 pt-2.5 pointer-events-none">
        {/* Top-Left Avatar + Level + 3 Red Hearts */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-2.5 bg-[#0a1c38]/88 border-2 border-sky-400/55 rounded-xl px-2.5 py-1.5 shadow-lg">
            <LofiCharacter
              pose={hud.hearts <= 1 ? 'avatarHurt' : 'avatar'}
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-10 h-10 shrink-0"
            />
            <div className="min-w-[130px]">
              <div className="flex items-center justify-between text-xs font-extrabold text-white">
                <span>{profile.name}</span>
                <span className="text-amber-300 font-mono-num">Lv. {profile.level}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-900 border border-sky-300/40 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-cyan-400 to-sky-300"
                  style={{ width: `${xpPct}%` }}
                />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#0a1c38]/85 border border-sky-400/40 w-fit shadow">
            {Array.from({ length: hud.maxHearts }).map((_, idx) => (
              <HeartIcon key={idx} filled={idx < hud.hearts} className="w-5 h-5" />
            ))}
          </div>
        </div>

        {/* Top-Center Quest & Objective Banner */}
        <div className="flex flex-col items-center gap-1 max-w-md mx-2">
          <div
            className={`px-4 py-1 rounded-xl border-2 shadow-lg flex items-center gap-2 ${
              level.mode === 'story'
                ? 'bg-[#0b1f3f]/92 border-amber-300/80'
                : 'bg-[#1f1745]/92 border-violet-300/80'
            }`}
          >
            <span className="w-5 h-5 rounded-full bg-amber-400 text-slate-950 font-black text-xs flex items-center justify-center shrink-0">
              !
            </span>
            <span className="font-display font-bold text-xs md:text-sm text-white tracking-wide">
              {level.mode === 'story' ? `${level.islandName} ${level.code}` : 'RESCUE MODE'} &gt;{' '}
              <span className="text-cyan-200">{level.title}</span>
            </span>
          </div>

          <div className="px-3.5 py-1 rounded-lg bg-[#091830]/85 border border-sky-300/45 text-[11px] md:text-xs font-extrabold text-amber-200 font-mono-num shadow text-center">
            {level.mode === 'story' ? 'Objective' : 'Mission Objective'}: {hud.objectiveLabel} (
            {hud.objectiveCount} / {hud.objectiveTotal})
          </div>

          {hud.bossHud && (
            <div className="w-64 sm:w-72 rounded-xl bg-[#091529]/92 border-2 border-rose-400/70 px-3 py-1.5 shadow-lg">
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-rose-200">
                <span>{hud.bossHud.name}</span>
                <span>{hud.bossHud.phaseLabel || `${hud.bossHud.hp}/${hud.bossHud.maxHp}`}</span>
              </div>
              <div className="mt-1 h-2 rounded-full bg-slate-900 border border-rose-300/35 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-200"
                  style={{
                    width: `${Math.max(0, Math.round((hud.bossHud.hp / Math.max(1, hud.bossHud.maxHp)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {/* Timed Instruction Blueboard & Speech Whiteboard — kept in top sky clear of Lofi's path */}
          {!introOpen && !hasResult && hud.hintText && (
            <div
              key={`hint-${hud.hintSeq ?? 0}-${hud.hintText}`}
              className="relative overflow-hidden px-3.5 py-1 rounded-xl bg-[#091830]/92 border border-cyan-300/60 text-[11px] md:text-xs font-bold text-cyan-100 shadow-lg text-center max-w-sm"
            >
              <span>{hud.hintText}</span>
              <div
                className="board-timer-bar absolute bottom-0 inset-x-0 h-[2.5px] bg-cyan-300/85"
                style={{
                  animationDuration: `${hud.hintDurationMs || 2800}ms`,
                  animationPlayState: paused || settingsOpen ? 'paused' : 'running',
                }}
              />
            </div>
          )}

          {!introOpen && !hasResult && hud.speechBubble && (
            <div
              key={`speech-${hud.speechSeq ?? 0}-${hud.speechBubble.speaker}-${hud.speechBubble.text}`}
              className="relative overflow-hidden max-w-sm rounded-xl bg-white/95 text-slate-950 border-2 border-[#0b1c36] px-3.5 py-1.5 shadow-xl text-center"
            >
              <div className="text-[9px] font-black uppercase tracking-wider text-sky-700 leading-tight">
                {hud.speechBubble.speaker}
              </div>
              <div className="text-[11px] md:text-xs font-extrabold leading-snug">
                &ldquo;{hud.speechBubble.text}&rdquo;
              </div>
              <div
                className="board-timer-bar absolute bottom-0 inset-x-0 h-[2.5px] bg-sky-500/85"
                style={{
                  animationDuration: `${hud.speechDurationMs || 3000}ms`,
                  animationPlayState: paused || settingsOpen ? 'paused' : 'running',
                }}
              />
            </div>
          )}
        </div>

        {/* Top-Right Currencies + Pause Button */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="hidden sm:flex items-center gap-1.5 bg-[#0a1c38]/88 border-2 border-sky-400/55 rounded-xl px-2.5 py-1 shadow">
            <SuiDropletIcon className="w-4 h-5" />
            <span className="font-mono-num font-bold text-xs text-white">
              {activeAddress ? (liveSuiBalance ?? '0') : '0'}
            </span>
          </div>

          <div className="flex items-center gap-1.5 bg-[#0a1c38]/88 border-2 border-amber-400/60 rounded-xl px-2.5 py-1 shadow">
            <GoldCoinIcon className="w-5 h-5" />
            <span className="font-mono-num font-bold text-xs md:text-sm text-white">
              {hasResult || hud.runEnded ? profile.coins : profile.coins + hud.coins}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              soundFx.click();
              togglePause();
            }}
            aria-label={paused ? 'Resume game' : 'Pause game'}
            className="w-10 h-10 rounded-xl bg-[#0a1c38]/92 border-2 border-sky-400/60 hover:border-cyan-300 text-white flex items-center justify-center shadow-lg"
          >
            {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>
        </div>
      </div>
      )}

      {/* Bottom Controls Overlay */}
      {!hasResult && showTouchButtons && (
        <div className="absolute inset-x-0 bottom-3 z-20 flex items-end justify-between px-4 md:px-6 pointer-events-none">
          {/* Bottom-Left Directional Buttons */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              aria-label="Move Left"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                setTouch('left', true);
              }}
              onPointerUp={(e) => {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {}
                setTouch('left', false);
              }}
              onPointerCancel={() => setTouch('left', false)}
              className="touch-none select-none w-13 h-13 md:w-14 md:h-14 rounded-2xl bg-[#0b1f3f]/80 active:bg-cyan-500/70 border-2 border-sky-300/70 text-white flex items-center justify-center shadow-lg backdrop-blur-sm"
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.75]" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                setTouch('right', true);
              }}
              onPointerUp={(e) => {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {}
                setTouch('right', false);
              }}
              onPointerCancel={() => setTouch('right', false)}
              className="touch-none select-none w-13 h-13 md:w-14 md:h-14 rounded-2xl bg-[#0b1f3f]/80 active:bg-cyan-500/70 border-2 border-sky-300/70 text-white flex items-center justify-center shadow-lg backdrop-blur-sm"
            >
              <ArrowRight className="w-6 h-6 stroke-[2.75]" />
            </button>
          </div>

          {showControlsHint && !introOpen && !hasResult && (
            <div className="hidden md:block relative overflow-hidden px-3 py-1 rounded-full bg-[#091830]/80 border border-sky-400/35 text-[11px] font-bold text-sky-200/90">
              <span>
                Move: A / D or &larr; / &rarr; &bull; Jump: Space / W / &uarr; &bull; Action: E / F &bull; Pause: P / Esc
              </span>
              <div
                className="board-timer-bar absolute bottom-0 inset-x-0 h-[2px] bg-sky-300/75"
                style={{
                  animationDuration: '4500ms',
                  animationPlayState: paused || settingsOpen ? 'paused' : 'running',
                }}
              />
            </div>
          )}

          {/* Bottom-Right Action (USE) + Jump Buttons */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              aria-label="Interact or Action"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                setTouch('interact', true);
              }}
              onPointerUp={(e) => {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {}
                setTouch('interact', false);
              }}
              onPointerCancel={() => setTouch('interact', false)}
              className="touch-none select-none w-13 h-13 md:w-14 md:h-14 rounded-2xl bg-amber-500/90 active:bg-amber-400 border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg"
            >
              <Hand className="w-5 h-5 stroke-[2.5]" />
              <span className="text-[9px] font-black leading-none mt-0.5">USE</span>
            </button>
            <button
              type="button"
              aria-label="Jump"
              onPointerDown={(e) => {
                e.currentTarget.blur();
                try {
                  e.currentTarget.setPointerCapture(e.pointerId);
                } catch {}
                setTouch('jump', true);
              }}
              onPointerUp={(e) => {
                try {
                  e.currentTarget.releasePointerCapture(e.pointerId);
                } catch {}
                setTouch('jump', false);
              }}
              onPointerCancel={() => setTouch('jump', false)}
              className="touch-none select-none w-14 h-14 md:w-15 md:h-15 rounded-2xl bg-cyan-400/90 active:bg-cyan-300 border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg"
            >
              <ArrowUp className="w-6 h-6 stroke-[2.75]" />
              <span className="text-[9px] font-black leading-none">JUMP</span>
            </button>
          </div>
        </div>
      )}

      {/* Story Level Introduction Briefing */}
      {!hasResult && introOpen && level.mode === 'story' && (
        <div className="fixed inset-0 z-40 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-lg w-full max-h-[90vh] overflow-y-auto p-5 sm:p-6 flex flex-col gap-3.5">
            <div>
              <div className="text-[11px] font-black uppercase tracking-wider text-cyan-300">
                {level.islandName} &bull; Level {level.code}
                {level.isBoss ? ' • Boss Encounter' : ''}
              </div>
              <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark mt-0.5">
                {level.title}
              </h2>
            </div>

            <p className="text-xs sm:text-sm text-sky-100/90 leading-relaxed font-semibold bg-[#071326] border border-sky-400/35 rounded-xl p-3.5">
              {level.storyIntro}
            </p>

            <div className="rounded-xl bg-[#071326] border border-amber-400/35 p-3.5">
              <div className="text-[10px] font-black uppercase tracking-wider text-amber-300 mb-1.5">
                Objectives
              </div>
              <ul className="space-y-1 text-xs text-sky-100 font-bold">
                {level.objectivesList.map((obj) => (
                  <li key={obj} className="flex items-start gap-2">
                    <span className="text-amber-300 mt-0.5">&bull;</span>
                    <span>{obj}</span>
                  </li>
                ))}
              </ul>
            </div>

            {level.isBoss && (
              <div className="text-[11px] font-bold text-cyan-200 bg-sky-500/15 border border-cyan-400/35 rounded-xl px-3 py-2">
                Tip: Use the elevated side platforms to leap onto {level.bossName}&rsquo;s head from above, and evade incoming ice blasts.
              </div>
            )}

            <button
              type="button"
              onClick={() => {
                soundFx.click();
                introOpenRef.current = false;
                setIntroOpen(false);
                sceneRef.current?.setPaused(false);
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              BEGIN LEVEL {level.code}
            </button>
          </div>
        </div>
      )}

      {/* Pause Modal Overlay */}
      {!hasResult && paused && !introOpen && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-sm w-full max-h-[90vh] overflow-y-auto p-6 flex flex-col gap-3 text-center">
            <h2 className="font-display font-bold text-3xl text-white text-stroke-dark">
              PAUSED
            </h2>
            <p className="text-xs text-sky-200/80 font-semibold">
              {level.islandName} &mdash; {level.title}
            </p>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.click();
                togglePause();
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2 mt-1"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume Quest
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.click();
                onRestart();
              }}
              className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border-2 border-sky-400/50 text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Level
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.click();
                onOpenSettings();
              }}
              className="py-2.5 rounded-xl bg-slate-800/80 hover:bg-slate-700 border border-sky-400/35 text-sky-100 font-bold text-sm flex items-center justify-center gap-2"
            >
              <Settings className="w-4 h-4" />
              Settings
            </button>

            <button
              type="button"
              onClick={(e) => {
                e.currentTarget.blur();
                soundFx.click();
                onExitToModes();
              }}
              className="py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 font-bold text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Return to Mode Select
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
