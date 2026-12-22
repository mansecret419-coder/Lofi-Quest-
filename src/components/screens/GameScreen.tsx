import React, { useCallback, useEffect, useRef, useState } from 'react';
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
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { BasePlatformScene } from '../../game/BasePlatformScene';
import { RescueScene } from '../../game/RescueScene';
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
  onRunComplete: (result: RunResult) => void;
  onRestart: () => void;
  onExitToModes: () => void;
  onOpenSettings: () => void;
}

const EMPTY_TOUCH_STATE: TouchInputState = {
  left: false,
  right: false,
  jump: false,
  interact: false,
};

export function GameScreen({
  profile,
  level,
  liveSuiBalance,
  runAttemptKey,
  onRunComplete,
  onRestart,
  onExitToModes,
  onOpenSettings,
}: GameScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<BasePlatformScene | null>(null);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;

  const touchInputRef = useRef<TouchInputState>({ ...EMPTY_TOUCH_STATE });
  const activePointersRef = useRef<Record<keyof TouchInputState, Set<number>>>({
    left: new Set(),
    right: new Set(),
    jump: new Set(),
    interact: new Set(),
  });
  const activeTouchesRef = useRef<Record<keyof TouchInputState, Set<number>>>({
    left: new Set(),
    right: new Set(),
    jump: new Set(),
    interact: new Set(),
  });

  const helpTriggeredByTouchRef = useRef(false);
  const helpTouchResetTimerRef = useRef<number | null>(null);

  const [pressedControls, setPressedControls] = useState<TouchInputState>({ ...EMPTY_TOUCH_STATE });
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
  });
  const [paused, setPaused] = useState(false);

  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const clearHelpTouchResetTimer = useCallback(() => {
    if (helpTouchResetTimerRef.current !== null) {
      window.clearTimeout(helpTouchResetTimerRef.current);
      helpTouchResetTimerRef.current = null;
    }
  }, []);

  const scheduleHelpTouchReset = useCallback(() => {
    clearHelpTouchResetTimer();
    helpTouchResetTimerRef.current = window.setTimeout(() => {
      helpTriggeredByTouchRef.current = false;
      helpTouchResetTimerRef.current = null;
    }, 450);
  }, [clearHelpTouchResetTimer]);

  const setHelpPressed = useCallback((active: boolean) => {
    setPressedControls((prevState) =>
      prevState.interact === active ? prevState : { ...prevState, interact: active }
    );
  }, []);

  const triggerHelpAction = useCallback(() => {
    sceneRef.current?.triggerInteract();
  }, []);

  const syncControlState = useCallback((key: keyof TouchInputState) => {
    const active =
      activePointersRef.current[key].size > 0 || activeTouchesRef.current[key].size > 0;
    const prev = touchInputRef.current[key];
    if (prev !== active) {
      touchInputRef.current[key] = active;
      sceneRef.current?.setTouchInput(key, active);
      setPressedControls((prevState) =>
        prevState[key] === active ? prevState : { ...prevState, [key]: active }
      );
    }
  }, []);

  const resetAllTouchInputs = useCallback(() => {
    clearHelpTouchResetTimer();
    helpTriggeredByTouchRef.current = false;
    (Object.keys(EMPTY_TOUCH_STATE) as (keyof TouchInputState)[]).forEach((key) => {
      activePointersRef.current[key].clear();
      activeTouchesRef.current[key].clear();
      touchInputRef.current[key] = false;
    });
    sceneRef.current?.resetInputs();
    setPressedControls({ ...EMPTY_TOUCH_STATE });
  }, [clearHelpTouchResetTimer]);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (next) {
        resetAllTouchInputs();
      }
      sceneRef.current?.setPaused(next);
      return next;
    });
  }, [resetAllTouchInputs]);

  const gameRef = useRef<Phaser.Game | null>(null);
  const gameReadyRef = useRef(false);
  const skinRef = useRef(skin);
  skinRef.current = skin;
  const resetAllTouchInputsRef = useRef(resetAllTouchInputs);
  resetAllTouchInputsRef.current = resetAllTouchInputs;
  const togglePauseRef = useRef(togglePause);
  togglePauseRef.current = togglePause;

  // Mount a single persistent Phaser.Game instance for the lifetime of GameScreen
  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: 1280,
      height: 720,
      backgroundColor: '#1e163b',
      audio: { noAudio: true },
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

    gameRef.current = game;
    gameReadyRef.current = Boolean(game.scene?.isBooted);
    if (!gameReadyRef.current) {
      game.events.once(Phaser.Core.Events.READY, () => {
        gameReadyRef.current = true;
      });
    }

    return () => {
      resetAllTouchInputsRef.current();
      sceneRef.current = null;
      gameReadyRef.current = false;
      gameRef.current = null;
      game.destroy(true);
    };
  }, []);

  // Switch or restart the active scene inside the persistent Phaser.Game on level, retry, or skin change
  useEffect(() => {
    const game = gameRef.current;
    if (!game) return;

    let cancelled = false;
    resetAllTouchInputsRef.current();
    setPaused(false);

    const SceneClass = level.mode === 'story' ? StoryScene : RescueScene;
    const sceneKey = level.mode === 'story' ? 'StoryScene' : 'RescueScene';
    const otherKey = level.mode === 'story' ? 'RescueScene' : 'StoryScene';

    const launchData: SceneLaunchData = {
      levelId: level.id,
      levelName: level.title,
      mode: level.mode,
      cosmetic: skinRef.current,
      touchInput: touchInputRef.current,
      callbacks: {
        onHudUpdate: (snapshot) => {
          if (!cancelled) setHud(snapshot);
        },
        onRunComplete: (result) => {
          if (!cancelled) {
            resetAllTouchInputsRef.current();
            onRunCompleteRef.current(result);
          }
        },
        onTogglePauseRequest: () => {
          if (!cancelled) {
            togglePauseRef.current();
          }
        },
      },
    };

    const startOrRestartScene = () => {
      if (cancelled || gameRef.current !== game) return;
      if (game.scene.getScene(otherKey)) {
        game.scene.stop(otherKey);
      }
      const existing = game.scene.getScene(sceneKey) as BasePlatformScene | null;
      if (existing) {
        game.scene.start(sceneKey, launchData);
        sceneRef.current = existing;
      } else {
        const added = game.scene.add(sceneKey, SceneClass, true, launchData) as BasePlatformScene | null;
        sceneRef.current = added || (game.scene.getScene(sceneKey) as BasePlatformScene | null);
      }
    };

    if (gameReadyRef.current || game.scene?.isBooted) {
      startOrRestartScene();
    } else {
      game.events.once(Phaser.Core.Events.READY, startOrRestartScene);
    }

    return () => {
      cancelled = true;
      game.events.off(Phaser.Core.Events.READY, startOrRestartScene);
    };
  }, [level.id, level.mode, level.title, runAttemptKey, skin.id]);

  // Global pointer/touch release & blur safeguard so held buttons never get stuck
  useEffect(() => {
    const releasePointerEverywhere = (e: PointerEvent) => {
      (Object.keys(EMPTY_TOUCH_STATE) as (keyof TouchInputState)[]).forEach((key) => {
        if (activePointersRef.current[key].delete(e.pointerId)) {
          syncControlState(key);
        }
      });
    };

    const releaseTouchEverywhere = (e: TouchEvent) => {
      (Object.keys(EMPTY_TOUCH_STATE) as (keyof TouchInputState)[]).forEach((key) => {
        let changed = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (activeTouchesRef.current[key].delete(e.changedTouches[i].identifier)) {
            changed = true;
          }
        }
        if (changed) {
          syncControlState(key);
        }
      });
    };

    const handleVisibilityOrBlur = () => {
      if (document.hidden || !document.hasFocus()) {
        resetAllTouchInputs();
      }
    };

    window.addEventListener('pointerup', releasePointerEverywhere);
    window.addEventListener('pointercancel', releasePointerEverywhere);
    window.addEventListener('touchend', releaseTouchEverywhere);
    window.addEventListener('touchcancel', releaseTouchEverywhere);
    window.addEventListener('blur', resetAllTouchInputs);
    document.addEventListener('visibilitychange', handleVisibilityOrBlur);

    return () => {
      window.removeEventListener('pointerup', releasePointerEverywhere);
      window.removeEventListener('pointercancel', releasePointerEverywhere);
      window.removeEventListener('touchend', releaseTouchEverywhere);
      window.removeEventListener('touchcancel', releaseTouchEverywhere);
      window.removeEventListener('blur', resetAllTouchInputs);
      document.removeEventListener('visibilitychange', handleVisibilityOrBlur);
    };
  }, [resetAllTouchInputs, syncControlState]);

  const bindControlHandlers = (key: keyof TouchInputState) => ({
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => {
      e.preventDefault();
    },
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.blur();
      activePointersRef.current[key].add(e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if pointer capture is unsupported for synthetic events
      }
      syncControlState(key);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current[key].delete(e.pointerId);
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }
      syncControlState(key);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      syncControlState(key);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      syncControlState(key);
    },
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current[key].add(e.changedTouches[i].identifier);
      }
      syncControlState(key);
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current[key].delete(e.changedTouches[i].identifier);
      }
      syncControlState(key);
    },
    onTouchCancel: (e: React.TouchEvent<HTMLButtonElement>) => {
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current[key].delete(e.changedTouches[i].identifier);
      }
      syncControlState(key);
    },
  });

  const showTouchButtons = profile.settings.showTouchControls !== 'keyboard_only';
  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const activeAddress = profile.walletAddress || profile.zkLoginAddress;

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#081529] select-none">
      {/* Phaser 2D Game Canvas */}
      <div ref={hostRef} tabIndex={-1} className="w-full h-full outline-none" />

      {/* TOP GAMEPLAY HUD */}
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
              {level.mode === 'story' ? 'STORY MODE' : 'RESCUE MODE'} &gt;{' '}
              <span className="text-cyan-200">{level.title}</span>
            </span>
          </div>

          <div className="px-3.5 py-1 rounded-lg bg-[#091830]/85 border border-sky-300/45 text-[11px] md:text-xs font-extrabold text-amber-200 font-mono-num shadow">
            {level.mode === 'story' ? 'Main Quest' : 'Mission Objective'}: {hud.objectiveLabel} (
            {hud.objectiveCount} / {hud.objectiveTotal})
          </div>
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
              {profile.coins + hud.coins}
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

      {/* Rescue Mode Speech Bubble / Gameplay Hint */}
      <div className="absolute inset-x-0 bottom-20 z-20 flex flex-col items-center gap-2 px-4 pointer-events-none">
        {hud.speechBubble && (
          <div className="max-w-sm rounded-2xl bg-white text-slate-950 border-[3px] border-[#0b1c36] px-4 py-2 shadow-xl">
            <div className="text-[10px] font-black uppercase tracking-wider text-sky-700">
              {hud.speechBubble.speaker}
            </div>
            <div className="text-xs md:text-sm font-extrabold leading-snug">
              &ldquo;{hud.speechBubble.text}&rdquo;
            </div>
          </div>
        )}

        {hud.hintText && (
          <div className="px-4 py-1.5 rounded-full bg-[#091830]/90 border border-cyan-300/55 text-xs font-bold text-cyan-100 shadow-lg text-center">
            {hud.hintText}
          </div>
        )}
      </div>

      {/* Bottom Controls Overlay */}
      {showTouchButtons && (
        <div className="absolute inset-x-0 bottom-3 z-30 flex items-end justify-between px-4 md:px-6 pointer-events-none">
          {/* Bottom-Left Directional Buttons */}
          <div className="flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              aria-label="Move Left"
              aria-pressed={pressedControls.left}
              {...bindControlHandlers('left')}
              className={`w-13 h-13 md:w-14 md:h-14 rounded-2xl border-2 text-white flex items-center justify-center shadow-lg backdrop-blur-sm touch-none select-none transition-transform ${
                pressedControls.left
                  ? 'bg-cyan-500/80 border-cyan-200 scale-95'
                  : 'bg-[#0b1f3f]/80 border-sky-300/70'
              }`}
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.75]" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              aria-pressed={pressedControls.right}
              {...bindControlHandlers('right')}
              className={`w-13 h-13 md:w-14 md:h-14 rounded-2xl border-2 text-white flex items-center justify-center shadow-lg backdrop-blur-sm touch-none select-none transition-transform ${
                pressedControls.right
                  ? 'bg-cyan-500/80 border-cyan-200 scale-95'
                  : 'bg-[#0b1f3f]/80 border-sky-300/70'
              }`}
            >
              <ArrowRight className="w-6 h-6 stroke-[2.75]" />
            </button>
          </div>

          <div className="hidden md:block px-3 py-1 rounded-full bg-[#091830]/75 border border-sky-400/30 text-[11px] font-bold text-sky-200/85 pointer-events-none">
            Move: A / D or Arrows &bull; Jump: Space / W &bull; Action: E / HELP &bull; Pause: P
          </div>

          {/* Bottom-Right Action (HELP) + Jump Buttons */}
          <div className="relative z-10 flex items-center gap-3 pointer-events-auto">
            <button
              type="button"
              aria-label="Help or Interact"
              aria-pressed={pressedControls.interact}
              onContextMenu={(e) => e.preventDefault()}
              onTouchStart={(e) => {
                e.stopPropagation();
                clearHelpTouchResetTimer();
                helpTriggeredByTouchRef.current = true;
                setHelpPressed(true);
                triggerHelpAction();
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                setHelpPressed(false);
                scheduleHelpTouchReset();
              }}
              onTouchCancel={() => {
                setHelpPressed(false);
                scheduleHelpTouchReset();
              }}
              onPointerDown={(e) => {
                if (e.pointerType === 'mouse' && e.button !== 0) return;
                e.stopPropagation();
                e.currentTarget.blur();
                setHelpPressed(true);
              }}
              onPointerUp={() => setHelpPressed(false)}
              onPointerCancel={() => setHelpPressed(false)}
              onPointerLeave={() => setHelpPressed(false)}
              onClick={(e) => {
                e.stopPropagation();
                e.currentTarget.blur();
                setHelpPressed(false);
                if (helpTriggeredByTouchRef.current) {
                  helpTriggeredByTouchRef.current = false;
                  clearHelpTouchResetTimer();
                  return;
                }
                triggerHelpAction();
              }}
              className={`w-13 h-13 md:w-14 md:h-14 rounded-2xl border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg touch-none select-none cursor-pointer transition-transform ${
                pressedControls.interact ? 'bg-amber-300 scale-95' : 'bg-amber-500/90'
              }`}
            >
              <Hand className="w-5 h-5 stroke-[2.5] pointer-events-none" />
              <span className="text-[9px] font-black leading-none mt-0.5 pointer-events-none">
                HELP
              </span>
            </button>
            <button
              type="button"
              aria-label="Jump"
              aria-pressed={pressedControls.jump}
              {...bindControlHandlers('jump')}
              className={`w-14 h-14 md:w-15 md:h-15 rounded-2xl border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg touch-none select-none transition-transform ${
                pressedControls.jump ? 'bg-cyan-200 scale-95' : 'bg-cyan-400/90'
              }`}
            >
              <ArrowUp className="w-6 h-6 stroke-[2.75]" />
              <span className="text-[9px] font-black leading-none">JUMP</span>
            </button>
          </div>
        </div>
      )}

      {/* Pause Modal Overlay */}
      {paused && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-sm w-full p-6 flex flex-col gap-3 text-center">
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
