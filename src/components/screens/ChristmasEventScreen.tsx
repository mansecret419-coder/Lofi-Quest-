import React, { useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  FastForward,
  Gift,
  Hand,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
} from 'lucide-react';
import {
  CHRISTMAS_EVENT_CLUES,
  CHRISTMAS_EVENT_GIFTS,
  CHRISTMAS_EVENT_INTRO_DIALOGUE,
  CHRISTMAS_EVENT_REUNION_DIALOGUE,
  CHRISTMAS_EVENT_SCENES,
  CHRISTMAS_EVENT_TITLE,
  ChristmasEventSceneNumber,
} from '../../data/christmasEvent';
import {
  ChristmasEventHudSnapshot,
  ChristmasEventResult,
  ChristmasEventScene,
  ChristmasTouchInput,
} from '../../game/ChristmasEventScene';
import { useGameConfig } from '../../services/config/GameConfigContext';
import {
  ChristmasEventProgress,
  loadChristmasEventProgress,
  recordChristmasEventCompletion,
  recordChristmasEventSceneReached,
} from '../../services/storage/christmasEventSave';
import { PlayerProfile } from '../../types/game';
import { soundFx } from '../../utils/audio';
import { HeartIcon, LofiCharacter } from '../common/LofiArtwork';
import {
  MissionResultsScreen,
  formatDurationMmSs,
} from '../common/MissionResultsScreen';
import { ChristmasEventWelcomeScreen } from './ChristmasEventWelcomeScreen';

interface ChristmasEventScreenProps {
  profile: PlayerProfile;
  onExit: () => void;
}

function VillagerPortrait() {
  return (
    <svg viewBox="0 0 64 64" className="w-full h-full" shapeRendering="crispEdges" aria-hidden="true">
      {/* Warm cream background */}
      <rect width="64" height="64" fill="#efd8b3" />
      {/* Shoulders & red winter coat */}
      <rect x="10" y="48" width="44" height="16" rx="4" fill="#8b261d" stroke="#240b06" strokeWidth="3" />
      {/* Olive scarf */}
      <rect x="18" y="45" width="28" height="9" rx="2" fill="#4f6d3a" stroke="#1e2a14" strokeWidth="2.5" />
      {/* Hair back */}
      <rect x="14" y="22" width="36" height="24" rx="4" fill="#4f2912" stroke="#1f0f06" strokeWidth="2.5" />
      {/* Face */}
      <rect x="18" y="24" width="28" height="22" rx="4" fill="#f3be94" stroke="#261006" strokeWidth="2.5" />
      {/* Cheeks */}
      <rect x="20" y="36" width="5" height="3" fill="#e58c73" opacity="0.6" />
      <rect x="39" y="36" width="5" height="3" fill="#e58c73" opacity="0.6" />
      {/* Worried eyebrows */}
      <rect x="22" y="28" width="6" height="2.5" fill="#3a1c0a" />
      <rect x="36" y="28" width="6" height="2.5" fill="#3a1c0a" />
      {/* Wide surprised eyes */}
      <rect x="22" y="31" width="5" height="6" fill="#ffffff" stroke="#1f0f06" strokeWidth="1.5" />
      <rect x="24" y="32" width="3" height="4" fill="#1a0d06" />
      <rect x="37" y="31" width="5" height="6" fill="#ffffff" stroke="#1f0f06" strokeWidth="1.5" />
      <rect x="39" y="32" width="3" height="4" fill="#1a0d06" />
      {/* Worried open mouth */}
      <rect x="27" y="39" width="10" height="5" rx="1.5" fill="#4d1812" stroke="#1f0f06" strokeWidth="1.5" />
      <rect x="29" y="40" width="6" height="1.5" fill="#f8fafc" />
      {/* Hair bangs */}
      <path d="M16 24 H48 V28 H40 V25 H30 V29 H22 V26 H16 Z" fill="#6b3818" />
      {/* Santa beanie crown */}
      <path
        d="M12 22 C14 7 40 5 52 18 L54 24 H12 Z"
        fill="#cc2b2b"
        stroke="#2a0a07"
        strokeWidth="3"
        strokeLinejoin="round"
      />
      {/* White fur pom-pom */}
      <circle cx="53" cy="18" r="6" fill="#f8fafc" stroke="#1e293b" strokeWidth="2.5" />
      {/* White fur trim */}
      <rect x="11" y="19" width="42" height="7" rx="3" fill="#f8fafc" stroke="#1e293b" strokeWidth="2.5" />
    </svg>
  );
}

export function ChristmasEventScreen({ profile, onExit }: ChristmasEventScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<ChristmasEventScene | null>(null);
  const touchRef = useRef<ChristmasTouchInput>({
    left: false,
    right: false,
    jump: false,
    interact: false,
  });

  const { activeCosmetics } = useGameConfig();
  const skin = activeCosmetics.find((c) => c.id === profile.equippedCosmeticId) || activeCosmetics[0];
  const skinRef = useRef(skin);
  skinRef.current = skin;

  const [hasStarted, setHasStarted] = useState(false);
  const startingRef = useRef(false);
  const [savedProgress, setSavedProgress] = useState<ChristmasEventProgress>(() =>
    loadChristmasEventProgress()
  );
  const [attemptKey, setAttemptKey] = useState(1);
  const [startScene, setStartScene] = useState<ChristmasEventSceneNumber>(1);
  const [paused, setPaused] = useState(false);
  const [introOpen, setIntroOpen] = useState(true);
  const [initError, setInitError] = useState<string | null>(null);
  const [reunionStep, setReunionStep] = useState<number | null>(null);
  const [endResult, setEndResult] = useState<{
    result: ChristmasEventResult;
    newlyCompleted: boolean;
  } | null>(null);

  const [hud, setHud] = useState<ChristmasEventHudSnapshot>({
    sceneNumber: 1,
    sceneTitle: CHRISTMAS_EVENT_SCENES[0].title,
    sceneSubtitle: CHRISTMAS_EVENT_SCENES[0].subtitle,
    hearts: 3,
    maxHearts: 3,
    cluesFound: [],
    cluesTotal: CHRISTMAS_EVENT_CLUES.length,
    giftsFound: 0,
    giftsTotal: CHRISTMAS_EVENT_GIFTS.length,
    sentinelDefeated: false,
    behemothDefeated: false,
    santaFreed: false,
    cageUnlocked: false,
    bannerText: null,
    dialogue: null,
    bossHud: null,
    nearPrompt: null,
    elapsedSec: 0,
    paused: false,
    ended: false,
  });

  const introOpenRef = useRef(introOpen);
  const endResultRef = useRef(endResult);
  const reunionStepRef = useRef(reunionStep);
  const hudRef = useRef(hud);
  introOpenRef.current = introOpen;
  endResultRef.current = endResult;
  reunionStepRef.current = reunionStep;
  hudRef.current = hud;

  const togglePause = () => {
    if (introOpenRef.current || endResultRef.current || reunionStepRef.current !== null) return;
    setPaused((prev) => {
      const next = !prev;
      sceneRef.current?.setPaused(next);
      return next;
    });
  };

  useEffect(() => {
    if (!hasStarted) return;
    const container = hostRef.current;
    if (!container) return;

    touchRef.current = {
      left: false,
      right: false,
      jump: false,
      interact: false,
    };
    setPaused(false);
    setEndResult(null);
    setReunionStep(null);
    const shouldShowIntro = startScene === 1;
    introOpenRef.current = shouldShowIntro;
    setIntroOpen(shouldShowIntro);

    setInitError(null);
    let game: Phaser.Game | null = null;
    try {
      game = new Phaser.Game({
        type: Phaser.AUTO,
        parent: container,
        width: 1280,
        height: 720,
        backgroundColor: '#0b1838',
        render: {
          pixelArt: true,
          antialias: false,
        },
        scale: {
          mode: Phaser.Scale.FIT,
          autoCenter: Phaser.Scale.CENTER_BOTH,
        },
        physics: {
          default: 'arcade',
          arcade: {
            gravity: { x: 0, y: 1180 },
            debug: false,
          },
        },
        scene: [],
      });

      game.events.once('ready', () => {
        if (!game) return;
        const activeScene = game.scene.add('ChristmasEventScene', ChristmasEventScene, true, {
          cosmetic: skinRef.current,
          initialScene: startScene,
          initialCluesFound: loadChristmasEventProgress().cluesFound,
          touchInput: touchRef.current,
          callbacks: {
            onHudUpdate: (snapshot: ChristmasEventHudSnapshot) => setHud(snapshot),
            onSceneReached: (scene: ChristmasEventSceneNumber, clues: string[]) => {
              setSavedProgress((prev) => recordChristmasEventSceneReached(prev, scene, clues));
            },
            onRunComplete: (result: ChristmasEventResult) => {
              setEndResult({ result, newlyCompleted: false });
            },
            onTogglePauseRequest: () => {
              if (introOpenRef.current || endResultRef.current || reunionStepRef.current !== null) return;
              setPaused((prev) => {
                const next = !prev;
                sceneRef.current?.setPaused(next);
                return next;
              });
            },
            onReunionTrigger: () => {
              setReunionStep(0);
            },
          },
        }) as ChristmasEventScene;

        sceneRef.current = activeScene;
        if (introOpenRef.current) {
          activeScene?.setPaused(true);
        }
      });
    } catch (err) {
      console.error('ChristmasEventScreen Phaser init failed:', err);
      setInitError(err instanceof Error ? err.message : 'Unable to start the event renderer on this device.');
    }

    return () => {
      sceneRef.current = null;
      try {
        game?.destroy(true);
      } catch {
        // Ignore teardown errors after failed init
      }
    };
  }, [hasStarted, attemptKey, startScene]);

  const dismissIntro = () => {
    if (!introOpenRef.current) return;
    soundFx.click();
    introOpenRef.current = false;
    setIntroOpen(false);
    sceneRef.current?.setPaused(false);
  };

  useEffect(() => {
    if (!hasStarted || !introOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ' || e.key === 'e' || e.key === 'E' || e.key === 'Escape') {
        e.preventDefault();
        dismissIntro();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [hasStarted, introOpen]);

  const finishReunionDialogue = () => {
    soundFx.victory();
    const curHud = hudRef.current;
    const latest = loadChristmasEventProgress();
    const completion = recordChristmasEventCompletion(latest, {
      durationSec: Math.max(1, curHud.elapsedSec),
      giftsFound: curHud.giftsFound,
      cluesFound: curHud.cluesFound,
      sentinelDefeated: curHud.sentinelDefeated,
      behemothDefeated: curHud.behemothDefeated,
      santaFreed: true,
    });
    setSavedProgress(completion.progress);
    setReunionStep(null);
    setEndResult({
      result: {
        won: true,
        durationSec: Math.max(1, curHud.elapsedSec),
        cluesFound: curHud.cluesFound,
        giftsFound: curHud.giftsFound,
        sentinelDefeated: true,
        behemothDefeated: true,
        santaFreed: true,
      },
      newlyCompleted: completion.newlyCompleted,
    });
  };

  const setTouch = (key: keyof ChristmasTouchInput, active: boolean) => {
    touchRef.current[key] = active;
  };

  const touchBind = (key: keyof ChristmasTouchInput) => ({
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore if capture is unsupported in synthetic events.
      }
      setTouch(key, true);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      try {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
          e.currentTarget.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore.
      }
      setTouch(key, false);
    },
    onPointerCancel: () => setTouch(key, false),
    onLostPointerCapture: () => setTouch(key, false),
  });

  const restartAtScene = (scene: ChristmasEventSceneNumber) => {
    soundFx.click();
    setStartScene(scene);
    setAttemptKey((k) => k + 1);
  };

  const xpPct = Math.min(100, Math.round((profile.xp / Math.max(1, profile.xpToNext)) * 100));
  const showTouch = profile.settings.showTouchControls !== 'keyboard_only';

  if (!hasStarted) {
    return (
      <ChristmasEventWelcomeScreen
        profile={profile}
        onBack={onExit}
        onStart={() => {
          if (startingRef.current) return;
          startingRef.current = true;
          setStartScene(1);
          setHasStarted(true);
        }}
      />
    );
  }

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#060f26]">
      <div ref={hostRef} className="w-full h-full" />

      {initError && (
        <div className="absolute inset-0 z-50 flex items-center justify-center bg-[#060f26]/95 p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full p-5 text-center space-y-3">
            <h2 className="font-display font-bold text-xl text-white">Event Renderer Unavailable</h2>
            <p className="text-xs text-sky-200/85 leading-relaxed">{initError}</p>
            <div className="flex items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setInitError(null);
                  setAttemptKey((k) => k + 1);
                }}
                className="px-4 py-2 rounded-xl bg-cyan-400 hover:bg-cyan-300 text-slate-950 font-black text-xs"
              >
                Retry
              </button>
              <button
                type="button"
                onClick={onExit}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-sky-100 font-bold text-xs border border-sky-400/35"
              >
                Back to Modes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* TOP HUD (hidden during opening villager dialogue so Scene 1 stays clean like IMG_2638) */}
      {!introOpen && (
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between px-3 md:px-5 pt-2.5 pointer-events-none gap-2">
        {/* Top-Left: Lofi Avatar, Level & 3 Hearts */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-2 bg-[#0a1c38]/90 border-2 border-sky-400/60 rounded-xl px-2.5 py-1.5 shadow-lg">
            <LofiCharacter
              pose={hud.hearts <= 1 ? 'avatarHurt' : 'avatar'}
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-9 h-9 shrink-0"
            />
            <div className="min-w-[110px]">
              <div className="flex items-center justify-between text-[11px] font-extrabold text-white">
                <span className="truncate max-w-[82px]">{profile.name}</span>
                <span className="text-amber-300 font-mono-num">Lv. {profile.level}</span>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-slate-900 border border-sky-300/35 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-cyan-400 to-sky-300" style={{ width: `${xpPct}%` }} />
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1 px-2 py-1 rounded-xl bg-[#0a1c38]/88 border border-sky-400/45 w-fit shadow">
            {Array.from({ length: hud.maxHearts }).map((_, i) => (
              <HeartIcon key={i} filled={i < hud.hearts} className="w-5 h-5" />
            ))}
          </div>
        </div>

        {/* Top-Center: Event Scroll Banner + Boss Bar */}
        <div className="flex flex-col items-center gap-1.5 max-w-md flex-1">
          <div className="px-4 py-1.5 rounded-xl bg-[#0d1f44]/92 border-2 border-amber-300/85 shadow-lg flex items-center gap-2.5">
            <ScrollText className="w-5 h-5 text-amber-300 shrink-0" />
            <div className="text-center leading-tight">
              <div className="font-display font-bold text-xs md:text-sm text-white tracking-wide">
                {CHRISTMAS_EVENT_TITLE}
              </div>
              <div className="text-[10px] md:text-[11px] font-extrabold text-amber-200">
                {hud.sceneTitle}
                {hud.sceneNumber === 1 ? ` · Clues ${hud.cluesFound.length}/${hud.cluesTotal}` : ''}
              </div>
            </div>
          </div>

          {hud.bossHud && (
            <div
              className={`w-64 sm:w-80 rounded-xl bg-[#091228]/94 border-2 px-3 py-1.5 shadow-xl ${
                hud.bossHud.accent === 'violet' ? 'border-violet-400/80' : 'border-cyan-400/80'
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-black uppercase tracking-wider text-white">
                <span className={hud.bossHud.accent === 'violet' ? 'text-violet-200' : 'text-cyan-200'}>
                  {hud.bossHud.name}
                </span>
                <span className="text-amber-200">
                  {hud.bossHud.telegraphing ? 'INCOMING!' : hud.bossHud.phaseLabel}
                </span>
              </div>
              <div className="mt-1 h-2.5 rounded-full bg-slate-900 border border-white/20 overflow-hidden">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.bossHud.accent === 'violet'
                      ? 'bg-gradient-to-r from-violet-500 via-fuchsia-400 to-cyan-300'
                      : 'bg-gradient-to-r from-rose-500 to-amber-400'
                  }`}
                  style={{
                    width: `${Math.max(0, Math.round((hud.bossHud.hp / Math.max(1, hud.bossHud.maxHp)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          )}

          {!introOpen && hud.bannerText && (
            <div className="px-3.5 py-1 rounded-xl bg-[#081730]/92 border border-cyan-300/60 text-[11px] font-bold text-cyan-100 shadow-lg text-center">
              {hud.bannerText}
            </div>
          )}

          {!introOpen && hud.dialogue && (
            <div className="max-w-sm rounded-xl bg-white/95 text-slate-950 border-2 border-[#0b1c36] px-3.5 py-1.5 shadow-xl text-center">
              <div className="text-[9px] font-black uppercase tracking-wider text-rose-700 leading-tight">
                {hud.dialogue.speaker}
              </div>
              <div className="text-[11px] md:text-xs font-extrabold leading-snug">
                &ldquo;{hud.dialogue.text}&rdquo;
              </div>
            </div>
          )}

          {!introOpen && hud.nearPrompt && !hud.dialogue && (
            <div className="px-3 py-1 rounded-lg bg-amber-400 text-slate-950 font-black text-[11px] border-2 border-[#0b1c36] shadow">
              {hud.nearPrompt}
            </div>
          )}
        </div>

        {/* Top-Right: Gifts Counter + Pause */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="flex items-center gap-1.5 bg-[#0a1c38]/90 border-2 border-rose-400/60 rounded-xl px-2.5 py-1 shadow">
            <Gift className="w-4 h-4 text-rose-300" />
            <span className="font-mono-num font-bold text-xs text-white">
              {hud.giftsFound}/{hud.giftsTotal}
            </span>
          </div>

          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              soundFx.click();
              togglePause();
            }}
            aria-label={paused ? 'Resume event' : 'Pause event'}
            className="w-10 h-10 rounded-xl bg-[#0a1c38]/92 border-2 border-sky-400/65 hover:border-cyan-300 text-white flex items-center justify-center shadow-lg"
          >
            {paused ? <Play className="w-5 h-5" /> : <Pause className="w-5 h-5" />}
          </button>
        </div>
      </div>
      )}

      {/* Bottom Touch & Ability Controls */}
      {!introOpen && showTouch && (
        <div className="absolute inset-x-0 bottom-3 z-20 flex items-end justify-between px-3 md:px-5 pointer-events-none gap-2">
          {/* Left / Right */}
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Move Left"
              {...touchBind('left')}
              className="touch-none select-none w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-[#0b1f3f]/82 active:bg-cyan-500/70 border-2 border-sky-300/70 text-white flex items-center justify-center shadow-lg"
            >
              <ArrowLeft className="w-6 h-6" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              {...touchBind('right')}
              className="touch-none select-none w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-[#0b1f3f]/82 active:bg-cyan-500/70 border-2 border-sky-300/70 text-white flex items-center justify-center shadow-lg"
            >
              <ArrowRight className="w-6 h-6" />
            </button>
          </div>

          <div className="hidden lg:block px-3 py-1 rounded-full bg-[#091830]/80 border border-sky-400/35 text-[10px] font-bold text-sky-200/90">
            A/D Move &bull; Space Jump &bull; E Use &bull; Jump on Enemies to Stomp &bull; P Pause
          </div>

          {/* USE + JUMP */}
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Interact"
              {...touchBind('interact')}
              className="touch-none select-none w-12 h-12 md:w-14 md:h-14 rounded-2xl bg-amber-400/95 active:bg-amber-300 border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg"
            >
              <Hand className="w-4 h-4 md:w-5 md:h-5 stroke-[2.5]" />
              <span className="text-[8px] font-black leading-none mt-0.5">USE</span>
            </button>

            <button
              type="button"
              aria-label="Jump"
              {...touchBind('jump')}
              className="touch-none select-none w-13 h-13 md:w-15 md:h-15 rounded-2xl bg-emerald-400/95 active:bg-emerald-300 border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg"
            >
              <ArrowUp className="w-5 h-5 md:w-6 md:h-6 stroke-[2.75]" />
              <span className="text-[8px] font-black leading-none">JUMP</span>
            </button>
          </div>
        </div>
      )}

      {/* OPENING VILLAGER DIALOGUE OVERLAY (Matches IMG_2638 exact reference) */}
      {introOpen && (
        <div className="fixed inset-0 z-40 pointer-events-auto">
          {/* Subtle top scrim keeps moonlit sky crisp without dimming the village */}
          <div
            aria-hidden="true"
            className="absolute inset-x-0 top-0 h-24 bg-gradient-to-b from-[#02081b]/45 to-transparent pointer-events-none"
          />

          {/* Top-right SKIP button + optional Resume Scene checkpoint */}
          <div className="absolute top-3 right-3 sm:top-4 sm:right-5 z-50 flex flex-col items-end gap-2">
            <button
              type="button"
              onClick={dismissIntro}
              className="px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-lg bg-[#0d172c]/92 hover:bg-[#16274a] active:translate-y-0.5 border-2 border-slate-300/75 text-white font-display font-bold text-xs sm:text-sm tracking-wider flex items-center gap-1.5 shadow-[0_4px_14px_rgba(0,0,0,0.65)] transition-colors"
            >
              SKIP <FastForward className="w-3.5 h-3.5 sm:w-4 sm:h-4 fill-current" />
            </button>

            {savedProgress.checkpointScene > 1 && (
              <button
                type="button"
                onClick={() => restartAtScene(savedProgress.checkpointScene)}
                className="px-3 py-1 rounded-lg bg-[#0c2348]/92 hover:bg-sky-700/80 border border-sky-300/70 text-sky-100 font-extrabold text-[11px] shadow-md"
              >
                Resume Scene {savedProgress.checkpointScene}
              </button>
            )}
          </div>

          {/* Upper-center cream parchment speech bubble leaving Villager & Lofi visible below */}
          <div className="absolute inset-x-0 top-[10%] sm:top-[14%] flex justify-center px-3 sm:px-6 pointer-events-none">
            <button
              type="button"
              onClick={dismissIntro}
              aria-label="Continue dialogue and begin Scene 1"
              className="pointer-events-auto relative text-left max-w-[600px] w-[92vw] sm:w-[76vw] cursor-pointer group focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-300 rounded-2xl"
            >
              {/* Crimson Villager nameplate overlapping top-left edge */}
              <div className="relative z-20 inline-flex items-center ml-[74px] sm:ml-[96px] -mb-3 sm:-mb-3.5 px-4 sm:px-6 py-0.5 sm:py-1 rounded-lg bg-gradient-to-b from-[#a82424] via-[#861818] to-[#5e0f0f] border-[3px] border-[#260905] shadow-[0_3px_0_#1a0704]">
                <span
                  className="font-display font-bold text-sm sm:text-lg text-[#fff7e8] tracking-wide"
                  style={{ textShadow: '0 2px 0 #2b0905' }}
                >
                  {CHRISTMAS_EVENT_INTRO_DIALOGUE.speaker}
                </span>
              </div>

              {/* Main cream parchment speech bubble */}
              <div className="relative z-10 flex items-center gap-3 sm:gap-4 rounded-2xl bg-gradient-to-b from-[#fbf0da] via-[#f7e5c5] to-[#ebd0a4] border-[4px] border-[#3d1f0e] ring-2 ring-[#120703]/90 px-3 sm:px-5 pt-4 sm:pt-5 pb-4 sm:pb-5 shadow-[0_12px_28px_rgba(2,8,24,0.72),inset_0_-6px_0_rgba(168,120,66,0.22)]">
                {/* Left protruding pixel-art Villager portrait frame */}
                <div className="relative shrink-0 -ml-1 sm:-ml-2 w-16 h-16 sm:w-22 sm:h-22 rounded-xl bg-[#efd8b3] border-[4px] border-[#3d1f0e] ring-2 ring-[#f7e5c5] overflow-hidden shadow-[0_4px_8px_rgba(0,0,0,0.35)]">
                  <VillagerPortrait />
                </div>

                {/* Dialogue body */}
                <p className="flex-1 min-w-0 font-sans font-extrabold text-[13px] sm:text-lg md:text-[20px] leading-snug text-[#2a1306] pr-4 sm:pr-6">
                  {CHRISTMAS_EVENT_INTRO_DIALOGUE.text}
                </p>

                {/* Small bottom-right dialogue-advance triangle */}
                <svg
                  viewBox="0 0 18 14"
                  className="absolute right-3 bottom-2.5 sm:right-4 sm:bottom-3 w-3.5 h-3 sm:w-4 sm:h-3.5 group-hover:translate-y-0.5 transition-transform"
                  aria-hidden="true"
                >
                  <polygon
                    points="2,2 16,2 9,12"
                    fill="#7c241b"
                    stroke="#2a1008"
                    strokeWidth="2"
                    strokeLinejoin="round"
                  />
                </svg>
              </div>

              {/* Speech bubble downward tail pointing toward the Villager below */}
              <svg
                viewBox="0 0 42 30"
                className="relative z-10 -mt-[4px] ml-[36%] sm:ml-[38%] w-9 h-7 sm:w-11 sm:h-8 drop-shadow-[0_4px_4px_rgba(2,8,24,0.45)]"
                aria-hidden="true"
              >
                <path
                  d="M2 0 L18 28 L40 0"
                  fill="#ebd0a4"
                  stroke="#3d1f0e"
                  strokeWidth="5"
                  strokeLinejoin="round"
                />
                <rect x="0" y="-2" width="42" height="5" fill="#ebd0a4" />
              </svg>
            </button>
          </div>
        </div>
      )}

      {/* SANTA REUNION DIALOGUE */}
      {reunionStep !== null && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-lg w-full p-6 flex flex-col gap-4 border-2 border-emerald-300/80">
            <div className="text-[11px] font-black uppercase tracking-wider text-emerald-300">
              Santa Is Free!
            </div>
            <div className="rounded-xl bg-amber-50 text-slate-950 border-[3px] border-[#0b1c36] p-4 shadow-lg">
              <div className="inline-block px-2.5 py-0.5 rounded-md bg-red-600 text-white text-[10px] font-black uppercase tracking-wider mb-1.5">
                {CHRISTMAS_EVENT_REUNION_DIALOGUE[reunionStep].speaker}
              </div>
              <p className="text-sm sm:text-base font-extrabold leading-relaxed">
                &ldquo;{CHRISTMAS_EVENT_REUNION_DIALOGUE[reunionStep].text}&rdquo;
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                if (reunionStep < CHRISTMAS_EVENT_REUNION_DIALOGUE.length - 1) {
                  setReunionStep(reunionStep + 1);
                } else {
                  finishReunionDialogue();
                }
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950"
            >
              {reunionStep < CHRISTMAS_EVENT_REUNION_DIALOGUE.length - 1 ? 'Continue' : 'Return to Village'}
            </button>
          </div>
        </div>
      )}

      {/* PAUSE OVERLAY */}
      {paused && !introOpen && !endResult && reunionStep === null && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-sm w-full p-6 flex flex-col gap-3 text-center">
            <h2 className="font-display font-bold text-3xl text-white text-stroke-dark">PAUSED</h2>
            <p className="text-xs text-sky-200/85 font-semibold">{hud.sceneTitle}</p>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                togglePause();
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" /> Resume Event
            </button>
            <button
              type="button"
              onClick={() => restartAtScene(hud.sceneNumber)}
              className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border-2 border-sky-400/50 text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" /> Restart Scene {hud.sceneNumber}
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onExit();
              }}
              className="py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 font-bold text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" /> Exit Event
            </button>
          </div>
        </div>
      )}

      {/* VICTORY / GAME OVER OVERLAY */}
      {endResult && (() => {
        const res = endResult.result;
        const guardiansDefeated = (res.sentinelDefeated ? 1 : 0) + (res.behemothDefeated ? 1 : 0);
        const starsEarned =
          (res.cluesFound.length >= CHRISTMAS_EVENT_CLUES.length ? 1 : 0) +
          (guardiansDefeated >= 2 ? 1 : 0) +
          (res.santaFreed ? 1 : 0);

        return (
          <MissionResultsScreen
            outcome={res.won ? 'victory' : 'defeat'}
            theme="christmas"
            missionTitle={CHRISTMAS_EVENT_TITLE}
            modeLabel={
              res.won
                ? 'Special Event · Santa Rescued'
                : `Scene ${hud.sceneNumber} · ${hud.sceneTitle}`
            }
            stars={
              res.won
                ? {
                    earned: starsEarned,
                    total: 3,
                    caption: 'Clues found, both guardians defeated, and Santa rescued',
                  }
                : undefined
            }
            stats={[
              {
                id: 'clues',
                label: 'Clues Found',
                value: `${res.cluesFound.length} / ${CHRISTMAS_EVENT_CLUES.length}`,
                complete: res.cluesFound.length >= CHRISTMAS_EVENT_CLUES.length,
                highlight: res.cluesFound.length >= CHRISTMAS_EVENT_CLUES.length ? 'green' : 'default',
                icon: 'clue',
              },
              {
                id: 'gifts',
                label: 'Gifts Found',
                value: `${res.giftsFound} / ${CHRISTMAS_EVENT_GIFTS.length}`,
                complete: res.giftsFound >= CHRISTMAS_EVENT_GIFTS.length,
                highlight: res.giftsFound >= CHRISTMAS_EVENT_GIFTS.length ? 'green' : 'default',
                icon: 'gift',
              },
              {
                id: 'guardians',
                label: 'Guardians Defeated',
                value: `${guardiansDefeated} / 2`,
                complete: guardiansDefeated >= 2,
                highlight: guardiansDefeated >= 2 ? 'gold' : 'default',
                icon: 'guardian',
              },
              {
                id: 'time',
                label: res.won ? 'Time' : 'Time Spent',
                value: formatDurationMmSs(res.durationSec),
                highlight: res.won ? 'gold' : 'default',
                icon: 'time',
              },
            ]}
            rewards={
              res.won
                ? [
                    {
                      id: 'event-badge',
                      label: savedProgress.completionBadgeLabel || 'Santa Rescuer — New Year Hero',
                      value: endResult.newlyCompleted ? 'New Badge!' : 'Badge Earned',
                      kind: 'badge',
                    },
                  ]
                : []
            }
            stampLabel={res.won ? 'Great Job!' : undefined}
            failureReason={!res.won ? res.reason : undefined}
            note={
              res.won
                ? {
                    body: endResult.newlyCompleted
                      ? 'Event completion badge unlocked and saved separately from Story Mode.'
                      : 'Event already cleared — completion badge preserved with no duplicate rewards.',
                    tone: 'emerald',
                  }
                : undefined
            }
            scarfColor={skin.scarfColor}
            scarfAccent={skin.scarfAccent}
            reducedMotion={profile.settings.reducedMotion}
            actions={
              res.won
                ? [
                    {
                      id: 'modes',
                      label: 'Return to Game Modes',
                      variant: 'secondary',
                      icon: 'home',
                      onClick: onExit,
                    },
                    {
                      id: 'play-again',
                      label: 'Play Again',
                      variant: 'primary',
                      icon: 'retry',
                      onClick: () => restartAtScene(1),
                    },
                  ]
                : [
                    {
                      id: 'modes',
                      label: 'Return to Game Modes',
                      variant: 'secondary',
                      icon: 'home',
                      onClick: onExit,
                    },
                    {
                      id: 'retry-scene',
                      label: `Retry Scene ${hud.sceneNumber}`,
                      variant: 'primary',
                      icon: 'retry',
                      onClick: () => restartAtScene(hud.sceneNumber),
                    },
                    ...(hud.sceneNumber > 1
                      ? [
                          {
                            id: 'restart-event',
                            label: 'Restart Event',
                            variant: 'blue' as const,
                            icon: 'play' as const,
                            onClick: () => restartAtScene(1),
                          },
                        ]
                      : []),
                  ]
            }
          />
        );
      })()}
    </div>
  );
}
