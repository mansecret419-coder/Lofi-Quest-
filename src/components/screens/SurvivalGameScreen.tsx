import React, { useCallback, useEffect, useRef, useState } from 'react';
import Phaser from 'phaser';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CircleDot,
  Clock,
  Gift,
  LogOut,
  Pause,
  Play,
  RotateCcw,
  Settings,
  Snowflake,
  Sparkles,
  Trophy,
  Wind,
} from 'lucide-react';
import { COSMETIC_CATALOG } from '../../data/cosmetics';
import { getSurvivalBattleground } from '../../data/survivalBattlegrounds';
import {
  SURVIVAL_ABILITIES,
  SURVIVAL_HEALTH_PER_HEART,
  SURVIVAL_MAX_HEARTS,
  SURVIVAL_MAX_WAVES,
} from '../../data/survivalConfig';
import { SurvivalScene, SurvivalTouchState } from '../../game/SurvivalScene';
import { submitSurvivalLeaderboardScore } from '../../services/rescue/rescueApi';
import { PlayerProfile } from '../../types/game';
import type {
  SurvivalAbilityId,
  SurvivalBattlegroundId,
  SurvivalHudSnapshot,
  SurvivalRunResult,
} from '../../types/survival';
import { soundFx } from '../../utils/audio';
import { GoldCoinIcon, HeartIcon, LofiCharacter } from '../common/LofiArtwork';

export interface SurvivalSyncState {
  state: 'idle' | 'syncing' | 'pending_claim' | 'synced' | 'error';
  runId?: string;
  coinsGranted?: number;
  xpGranted?: number;
  coinsPending?: number;
  xpPending?: number;
  message?: string;
}

interface SurvivalGameScreenProps {
  profile: PlayerProfile;
  battlegroundId: SurvivalBattlegroundId;
  runAttemptKey: number;
  syncState: SurvivalSyncState;
  result: SurvivalRunResult | null;
  onRunComplete: (result: SurvivalRunResult) => void;
  onClaimRewards: () => void;
  onRetrySync: () => void;
  onRestart: () => void;
  onChangeArena: () => void;
  onReturnLobby: () => void;
  onOpenSettings: () => void;
}

const EMPTY_TOUCH: SurvivalTouchState = { left: false, right: false, jump: false };

export function SurvivalGameScreen({
  profile,
  battlegroundId,
  runAttemptKey,
  syncState,
  result,
  onRunComplete,
  onClaimRewards,
  onRetrySync,
  onRestart,
  onChangeArena,
  onReturnLobby,
  onOpenSettings,
}: SurvivalGameScreenProps) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SurvivalScene | null>(null);
  const onRunCompleteRef = useRef(onRunComplete);
  onRunCompleteRef.current = onRunComplete;

  const touchInputRef = useRef<SurvivalTouchState>({ ...EMPTY_TOUCH });
  const activePointersRef = useRef<Record<keyof SurvivalTouchState, Set<number>>>({
    left: new Set(),
    right: new Set(),
    jump: new Set(),
  });
  const activeTouchesRef = useRef<Record<keyof SurvivalTouchState, Set<number>>>({
    left: new Set(),
    right: new Set(),
    jump: new Set(),
  });

  const bgDef = getSurvivalBattleground(battlegroundId);
  const skin =
    COSMETIC_CATALOG.find((c) => c.id === profile.equippedCosmeticId) || COSMETIC_CATALOG[0];

  const [pressed, setPressed] = useState<SurvivalTouchState>({ ...EMPTY_TOUCH });
  const [paused, setPaused] = useState(false);
  const [boardMsg, setBoardMsg] = useState<string | null>(null);
  const [submittingBoard, setSubmittingBoard] = useState(false);
  const [hud, setHud] = useState<SurvivalHudSnapshot>({
    battlegroundId,
    battlegroundName: bgDef.name,
    hearts: SURVIVAL_MAX_HEARTS,
    maxHearts: SURVIVAL_MAX_HEARTS,
    healthPct: SURVIVAL_HEALTH_PER_HEART,
    wave: 1,
    maxWaves: SURVIVAL_MAX_WAVES,
    waveState: 'intro',
    regularRemaining: 5,
    activeBeasts: 0,
    enemiesRemainingTotal: 5,
    totalCalmed: 0,
    beastsCalmed: 0,
    score: 0,
    coinsEarned: 0,
    elapsedSec: 0,
    paused: false,
    hintText: null,
    playerSlowed: false,
    abilityCooldownsMs: { freeze: 0, snow_ball: 0, wind_blast: 0 },
    abilityMaxCooldownsMs: {
      freeze: SURVIVAL_ABILITIES.freeze.cooldownMs,
      snow_ball: SURVIVAL_ABILITIES.snow_ball.cooldownMs,
      wind_blast: SURVIVAL_ABILITIES.wind_blast.cooldownMs,
    },
    specialBeastActive: false,
  });

  const syncTouch = useCallback((key: keyof SurvivalTouchState) => {
    const active =
      activePointersRef.current[key].size > 0 || activeTouchesRef.current[key].size > 0;
    if (touchInputRef.current[key] !== active) {
      touchInputRef.current[key] = active;
      sceneRef.current?.setTouchInput(key, active);
      setPressed((prev) => (prev[key] === active ? prev : { ...prev, [key]: active }));
    }
  }, []);

  const resetAllInputs = useCallback(() => {
    (Object.keys(EMPTY_TOUCH) as (keyof SurvivalTouchState)[]).forEach((k) => {
      activePointersRef.current[k].clear();
      activeTouchesRef.current[k].clear();
      touchInputRef.current[k] = false;
    });
    sceneRef.current?.resetInputs();
    setPressed({ ...EMPTY_TOUCH });
  }, []);

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev;
      if (next) resetAllInputs();
      sceneRef.current?.setPaused(next);
      return next;
    });
  }, [resetAllInputs]);

  useEffect(() => {
    setBoardMsg(null);
  }, [runAttemptKey, battlegroundId]);

  useEffect(() => {
    const container = hostRef.current;
    if (!container) return;

    let destroyed = false;
    resetAllInputs();
    setPaused(false);

    const game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: container,
      width: 1280,
      height: 720,
      backgroundColor: bgDef.biome === 'alpine_day' ? '#60a5fa' : '#0f172a',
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

    const mountScene = () => {
      if (destroyed) return;
      const launchData = {
        battlegroundId,
        cosmetic: skin,
        touchInput: touchInputRef.current,
        callbacks: {
          onHudUpdate: (snap: SurvivalHudSnapshot) => {
            if (!destroyed) setHud(snap);
          },
          onRunComplete: (res: SurvivalRunResult) => {
            if (!destroyed) {
              resetAllInputs();
              onRunCompleteRef.current(res);
            }
          },
          onTogglePauseRequest: () => {
            if (!destroyed) togglePause();
          },
        },
      };
      const existing = game.scene.getScene('SurvivalScene') as SurvivalScene | null;
      const activeScene =
        existing || (game.scene.add('SurvivalScene', SurvivalScene, true, launchData) as SurvivalScene | null);
      sceneRef.current = activeScene || (game.scene.getScene('SurvivalScene') as SurvivalScene | null);
    };

    if (game.scene?.isBooted) {
      mountScene();
    } else {
      game.events.once(Phaser.Core.Events.READY, mountScene);
    }

    return () => {
      destroyed = true;
      resetAllInputs();
      sceneRef.current = null;
      game.destroy(true);
    };
  }, [battlegroundId, bgDef.biome, runAttemptKey, skin.id, resetAllInputs, togglePause]);

  useEffect(() => {
    const releasePointer = (e: PointerEvent) => {
      (Object.keys(EMPTY_TOUCH) as (keyof SurvivalTouchState)[]).forEach((k) => {
        if (activePointersRef.current[k].delete(e.pointerId)) syncTouch(k);
      });
    };
    const releaseTouch = (e: TouchEvent) => {
      (Object.keys(EMPTY_TOUCH) as (keyof SurvivalTouchState)[]).forEach((k) => {
        let changed = false;
        for (let i = 0; i < e.changedTouches.length; i++) {
          if (activeTouchesRef.current[k].delete(e.changedTouches[i].identifier)) changed = true;
        }
        if (changed) syncTouch(k);
      });
    };
    const handleBlur = () => resetAllInputs();

    window.addEventListener('pointerup', releasePointer);
    window.addEventListener('pointercancel', releasePointer);
    window.addEventListener('touchend', releaseTouch);
    window.addEventListener('touchcancel', releaseTouch);
    window.addEventListener('blur', handleBlur);
    return () => {
      window.removeEventListener('pointerup', releasePointer);
      window.removeEventListener('pointercancel', releasePointer);
      window.removeEventListener('touchend', releaseTouch);
      window.removeEventListener('touchcancel', releaseTouch);
      window.removeEventListener('blur', handleBlur);
    };
  }, [resetAllInputs, syncTouch]);

  const bindDirOrJump = (key: keyof SurvivalTouchState) => ({
    onContextMenu: (e: React.MouseEvent<HTMLButtonElement>) => e.preventDefault(),
    onPointerDown: (e: React.PointerEvent<HTMLButtonElement>) => {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      e.preventDefault();
      e.stopPropagation();
      e.currentTarget.blur();
      activePointersRef.current[key].add(e.pointerId);
      try {
        e.currentTarget.setPointerCapture(e.pointerId);
      } catch {
        // Ignore unsupported synthetic capture
      }
      syncTouch(key);
    },
    onPointerUp: (e: React.PointerEvent<HTMLButtonElement>) => {
      e.preventDefault();
      activePointersRef.current[key].delete(e.pointerId);
      syncTouch(key);
    },
    onPointerCancel: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      syncTouch(key);
    },
    onLostPointerCapture: (e: React.PointerEvent<HTMLButtonElement>) => {
      activePointersRef.current[key].delete(e.pointerId);
      syncTouch(key);
    },
    onTouchStart: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      e.stopPropagation();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current[key].add(e.changedTouches[i].identifier);
      }
      syncTouch(key);
    },
    onTouchEnd: (e: React.TouchEvent<HTMLButtonElement>) => {
      e.preventDefault();
      for (let i = 0; i < e.changedTouches.length; i++) {
        activeTouchesRef.current[key].delete(e.changedTouches[i].identifier);
      }
      syncTouch(key);
    },
  });

  const handleCast = (id: SurvivalAbilityId) => {
    sceneRef.current?.triggerAbility(id);
  };

  const handlePostLeaderboard = async () => {
    if (!result || submittingBoard) return;
    if (syncState.state !== 'synced' && syncState.state !== 'pending_claim') return;
    soundFx.click();
    setSubmittingBoard(true);
    try {
      const json = await submitSurvivalLeaderboardScore({
        battlegroundId: result.battlegroundId,
        runId: syncState.runId,
      });
      setBoardMsg(`Posted! Offchain Verified Score: ${json.entry.score}`);
    } catch (err) {
      setBoardMsg(err instanceof Error ? err.message : 'Unable to post Survival score.');
    } finally {
      setSubmittingBoard(false);
    }
  };

  const showTouch = profile.settings.showTouchControls !== 'keyboard_only';
  const healthBarColor =
    hud.healthPct > 55
      ? 'from-emerald-400 to-cyan-300'
      : hud.healthPct > 25
      ? 'from-amber-400 to-yellow-300'
      : 'from-rose-500 to-orange-400';

  return (
    <div className="relative w-full h-full overflow-hidden bg-[#081529] select-none">
      {/* Phaser Canvas */}
      <div ref={hostRef} tabIndex={-1} className="w-full h-full outline-none" />

      {/* Reference A HUD Layout */}
      <div className="absolute inset-x-0 top-0 z-20 flex items-start justify-between px-3 md:px-5 pt-2.5 pointer-events-none">
        {/* Top-Left: Avatar, Name, Level, Active Health Bar, 3 Red Hearts */}
        <div className="flex flex-col gap-1.5 pointer-events-auto">
          <div className="flex items-center gap-2.5 bg-[#0a1c38]/90 border-2 border-sky-400/60 rounded-xl px-2.5 py-1.5 shadow-lg">
            <LofiCharacter
              pose={hud.hearts <= 1 || hud.healthPct <= 25 ? 'avatarHurt' : 'avatar'}
              scarfColor={skin.scarfColor}
              scarfAccent={skin.scarfAccent}
              className="w-10 h-10 shrink-0"
            />
            <div className="min-w-[138px]">
              <div className="flex items-center justify-between text-xs font-extrabold text-white">
                <span className="truncate max-w-[90px]">{profile.name}</span>
                <span className="text-amber-300 font-mono-num">Lv. {profile.level}</span>
              </div>
              {/* Active Heart Percentage Health Bar */}
              <div className="relative mt-1 h-3 rounded-full bg-slate-950 border border-sky-300/45 overflow-hidden">
                <div
                  className={`h-full bg-gradient-to-r ${healthBarColor} transition-all duration-150`}
                  style={{ width: `${Math.max(0, Math.min(100, hud.healthPct))}%` }}
                />
                <span className="absolute inset-0 flex items-center justify-center text-[9px] font-black text-slate-950 drop-shadow-[0_1px_0_rgba(255,255,255,0.6)] font-mono-num">
                  {hud.healthPct}%
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5 px-2 py-1 rounded-xl bg-[#0a1c38]/88 border border-sky-400/45 w-fit shadow">
            {Array.from({ length: hud.maxHearts }).map((_, idx) => (
              <HeartIcon key={idx} filled={idx < hud.hearts} className="w-5 h-5" />
            ))}
            {hud.playerSlowed && (
              <span className="ml-1 text-[9px] font-black uppercase text-cyan-200 bg-sky-900/90 px-1.5 py-0.5 rounded">
                Slowed
              </span>
            )}
          </div>
        </div>

        {/* Top-Center: Wave X / 100 & Enemies: N */}
        <div className="flex flex-col items-center gap-1 mx-2">
          <div className="px-4 py-1 rounded-xl border-2 border-cyan-300/80 bg-[#0b1f3f]/92 shadow-lg flex items-center gap-2">
            <span className="font-display font-bold text-sm md:text-base text-white tracking-wide font-mono-num">
              Wave {hud.wave} / {hud.maxWaves}
            </span>
          </div>
          <div className="px-3.5 py-0.5 rounded-lg bg-[#091830]/90 border border-sky-300/45 text-[11px] md:text-xs font-extrabold text-amber-200 font-mono-num shadow flex items-center gap-2">
            <span>Enemies: {hud.enemiesRemainingTotal}</span>
            {hud.activeBeasts > 0 && (
              <span className="text-fuchsia-200">
                &bull; {hud.specialBeastActive ? 'Guardian' : 'Beasts'}: {hud.activeBeasts}
              </span>
            )}
          </div>
        </div>

        {/* Top-Right: Pause Button */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <div className="hidden sm:flex items-center gap-1.5 bg-[#0a1c38]/88 border-2 border-amber-400/55 rounded-xl px-2.5 py-1 shadow">
            <GoldCoinIcon className="w-4 h-4" />
            <span className="font-mono-num font-bold text-xs text-white">{hud.coinsEarned}</span>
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

      {/* Transient Wave / Event Hint */}
      {hud.hintText && !result && (
        <div className="absolute inset-x-0 bottom-24 z-20 flex justify-center px-4 pointer-events-none">
          <div className="px-4 py-1.5 rounded-full bg-[#091830]/92 border border-cyan-300/60 text-xs font-bold text-cyan-100 shadow-lg text-center">
            {hud.hintText}
          </div>
        </div>
      )}

      {/* Bottom Controls Overlay — Reference A (NO Attack Button) */}
      {showTouch && !result && (
        <div className="absolute inset-x-0 bottom-3 z-30 flex items-end justify-between px-3 sm:px-5 pointer-events-none">
          {/* Bottom-Left: Left / Right */}
          <div className="flex items-center gap-2.5 pointer-events-auto">
            <button
              type="button"
              aria-label="Move Left"
              aria-pressed={pressed.left}
              {...bindDirOrJump('left')}
              className={`w-13 h-13 md:w-14 md:h-14 rounded-2xl border-2 text-white flex items-center justify-center shadow-lg touch-none select-none transition-transform ${
                pressed.left ? 'bg-cyan-500/85 border-cyan-200 scale-95' : 'bg-[#0b1f3f]/82 border-sky-300/70'
              }`}
            >
              <ArrowLeft className="w-6 h-6 stroke-[2.75]" />
            </button>
            <button
              type="button"
              aria-label="Move Right"
              aria-pressed={pressed.right}
              {...bindDirOrJump('right')}
              className={`w-13 h-13 md:w-14 md:h-14 rounded-2xl border-2 text-white flex items-center justify-center shadow-lg touch-none select-none transition-transform ${
                pressed.right ? 'bg-cyan-500/85 border-cyan-200 scale-95' : 'bg-[#0b1f3f]/82 border-sky-300/70'
              }`}
            >
              <ArrowRight className="w-6 h-6 stroke-[2.75]" />
            </button>
          </div>

          <div className="hidden lg:block px-3 py-1 rounded-full bg-[#091830]/75 border border-sky-400/30 text-[11px] font-bold text-sky-200/85 pointer-events-none">
            A/D Move &bull; Space Jump &bull; Q Freeze &bull; E Snow Ball &bull; R Wind Blast &bull; P Pause
          </div>

          {/* Bottom-Right Grouped: Jump, Freeze, Snow Ball, Wind Blast (NO Attack!) */}
          <div className="flex items-end gap-2 pointer-events-auto">
            {([
              { id: 'freeze' as const, label: 'FREEZE', icon: Snowflake, bg: 'bg-cyan-300/92' },
              { id: 'snow_ball' as const, label: 'SNOW', icon: CircleDot, bg: 'bg-sky-100/92' },
              { id: 'wind_blast' as const, label: 'WIND', icon: Wind, bg: 'bg-blue-300/92' },
            ]).map(({ id, label, icon: Icon, bg }) => {
              const cdMs = hud.abilityCooldownsMs[id];
              const maxCd = Math.max(1, hud.abilityMaxCooldownsMs[id]);
              const pct = Math.min(100, Math.round((cdMs / maxCd) * 100));
              const cooling = cdMs > 0;
              return (
                <button
                  key={id}
                  type="button"
                  aria-label={SURVIVAL_ABILITIES[id].label}
                  onContextMenu={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    if (e.pointerType === 'mouse' && e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();
                    e.currentTarget.blur();
                    handleCast(id);
                  }}
                  onTouchStart={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    handleCast(id);
                  }}
                  className={`relative overflow-hidden w-12 h-12 sm:w-13 sm:h-13 md:w-14 md:h-14 rounded-2xl border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg touch-none select-none active:scale-95 transition-transform ${
                    cooling ? 'bg-slate-600/90 text-white' : bg
                  }`}
                >
                  {cooling && (
                    <div
                      className="absolute inset-x-0 bottom-0 bg-slate-950/65 pointer-events-none"
                      style={{ height: `${pct}%` }}
                    />
                  )}
                  <Icon className="w-5 h-5 stroke-[2.5] relative z-10 pointer-events-none" />
                  <span className="text-[8px] font-black leading-none mt-0.5 relative z-10 pointer-events-none">
                    {cooling ? `${(cdMs / 1000).toFixed(1)}s` : label}
                  </span>
                </button>
              );
            })}

            <button
              type="button"
              aria-label="Jump"
              aria-pressed={pressed.jump}
              {...bindDirOrJump('jump')}
              className={`w-13 h-13 sm:w-14 sm:h-14 md:w-15 md:h-15 rounded-2xl border-2 border-[#0b1c36] text-slate-950 flex flex-col items-center justify-center shadow-lg touch-none select-none transition-transform ${
                pressed.jump ? 'bg-amber-200 scale-95' : 'bg-amber-400/95'
              }`}
            >
              <ArrowUp className="w-6 h-6 stroke-[2.75]" />
              <span className="text-[8px] font-black leading-none">JUMP</span>
            </button>
          </div>
        </div>
      )}

      {/* Pause Overlay */}
      {paused && !result && (
        <div className="fixed inset-0 z-40 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-sm w-full p-6 flex flex-col gap-3 text-center">
            <h2 className="font-display font-bold text-3xl text-white text-stroke-dark">PAUSED</h2>
            <p className="text-xs text-sky-200/85 font-semibold">
              {bgDef.name} &mdash; Wave {hud.wave} / {hud.maxWaves}
            </p>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                togglePause();
              }}
              className="gold-cta py-2.5 rounded-xl font-display font-bold text-base text-slate-950 flex items-center justify-center gap-2"
            >
              <Play className="w-4 h-4 fill-current" />
              Resume Survival
            </button>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onRestart();
              }}
              className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border-2 border-sky-400/50 text-white font-extrabold text-sm flex items-center justify-center gap-2"
            >
              <RotateCcw className="w-4 h-4" />
              Restart Arena
            </button>
            <button
              type="button"
              onClick={() => {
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
              onClick={() => {
                soundFx.click();
                onChangeArena();
              }}
              className="py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/35 border border-rose-400/50 text-rose-100 font-bold text-sm flex items-center justify-center gap-2"
            >
              <LogOut className="w-4 h-4" />
              Switch Battleground
            </button>
          </div>
        </div>
      )}

      {/* Results Overlay */}
      {result && (
        <div className="fixed inset-0 z-50 bg-slate-950/82 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="navy-panel rounded-2xl max-w-md w-full max-h-[92vh] overflow-y-auto p-5 sm:p-6 text-center flex flex-col gap-3">
            <span
              className={`inline-block mx-auto px-3 py-1 rounded-full text-[11px] font-black uppercase tracking-wider border ${
                result.won
                  ? 'bg-emerald-400/20 border-emerald-300 text-emerald-200'
                  : 'bg-cyan-500/20 border-cyan-300 text-cyan-200'
              }`}
            >
              Survival Mode &bull; {result.battlegroundName}
            </span>

            <div className="flex justify-center">
              <LofiCharacter
                pose={result.won ? 'celebrate' : 'hurt'}
                scarfColor={skin.scarfColor}
                scarfAccent={skin.scarfAccent}
                className="w-24 h-24 drop-shadow-[0_10px_20px_rgba(4,12,26,0.75)]"
              />
            </div>

            <h2 className="font-display font-bold text-2xl sm:text-3xl text-white text-stroke-dark">
              {result.won ? 'WAVE 100 CONQUERED!' : `REACHED WAVE ${result.highestWave}`}
            </h2>
            <p className="text-xs text-sky-200/85 font-semibold">
              {result.reason || `Cleared ${result.wavesCleared} waves in ${result.battlegroundName}.`}
            </p>

            <div className="grid grid-cols-2 gap-2 text-left">
              <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-2.5">
                <div className="text-[10px] font-bold text-sky-300 uppercase">Waves Cleared</div>
                <div className="font-mono-num font-black text-lg text-white">
                  {result.wavesCleared} / {SURVIVAL_MAX_WAVES}
                </div>
              </div>
              <div className="rounded-xl bg-[#071326] border border-cyan-400/35 p-2.5">
                <div className="text-[10px] font-bold text-cyan-300 uppercase">Score</div>
                <div className="font-mono-num font-black text-lg text-cyan-200">{result.score}</div>
              </div>
              <div className="rounded-xl bg-[#071326] border border-amber-400/40 p-2.5">
                <div className="text-[10px] font-bold text-amber-300 uppercase">
                  {syncState.state === 'pending_claim' ? 'Coins (Pending)' : 'Coins'}
                </div>
                <div className="font-mono-num font-black text-lg text-amber-300 flex items-center gap-1">
                  <GoldCoinIcon className="w-4 h-4" />
                  +
                  {syncState.state === 'synced'
                    ? syncState.coinsGranted ?? result.coinsEarned
                    : syncState.state === 'pending_claim'
                    ? syncState.coinsPending ?? result.coinsEarned
                    : result.coinsEarned}
                </div>
              </div>
              <div className="rounded-xl bg-[#071326] border border-sky-400/35 p-2.5">
                <div className="text-[10px] font-bold text-sky-300 uppercase flex items-center gap-1">
                  <Clock className="w-3 h-3" /> Time &bull; Calmed
                </div>
                <div className="font-mono-num font-black text-base text-white">
                  {result.durationSec}s &bull; {result.totalCalmed}
                </div>
              </div>
            </div>

            {syncState.state === 'pending_claim' && (
              <div className="rounded-xl bg-amber-500/15 border border-amber-300/60 px-3 py-2.5 text-left flex flex-col gap-2">
                <div className="text-xs font-extrabold text-amber-200 flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-amber-300 shrink-0" />
                  Sign in to permanently save your Survival rewards!
                </div>
                <button
                  type="button"
                  onClick={() => {
                    soundFx.click();
                    onClaimRewards();
                  }}
                  className="gold-cta py-2 rounded-xl font-display font-bold text-sm text-slate-950 flex items-center justify-center gap-1.5"
                >
                  <Gift className="w-4 h-4" />
                  Claim Rewards
                </button>
              </div>
            )}

            {syncState.state === 'error' && (
              <div className="rounded-xl bg-rose-500/15 border border-rose-300/50 px-3 py-2 text-xs text-rose-100 flex items-center justify-between gap-2">
                <span className="text-left">{syncState.message || 'Could not sync run.'}</span>
                <button
                  type="button"
                  onClick={onRetrySync}
                  className="px-2.5 py-1 rounded-lg bg-rose-300 text-slate-950 font-black text-[11px] shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {(syncState.state === 'synced' || syncState.state === 'pending_claim') && result.wavesCleared > 0 && (
              <button
                type="button"
                disabled={submittingBoard}
                onClick={handlePostLeaderboard}
                className="py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/55 text-cyan-100 font-extrabold text-xs flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Trophy className="w-4 h-4 text-amber-300" />
                {submittingBoard ? 'Posting...' : 'Post Verified Score to Leaderboard'}
              </button>
            )}
            {boardMsg && <div className="text-[11px] font-bold text-emerald-200">{boardMsg}</div>}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onRestart();
                }}
                className="gold-cta py-2.5 rounded-xl font-display font-bold text-sm text-slate-950"
              >
                Play Again
              </button>
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onChangeArena();
                }}
                className="py-2.5 rounded-xl bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/50 text-white font-extrabold text-sm"
              >
                Battlegrounds
              </button>
            </div>
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onReturnLobby();
              }}
              className="py-2 rounded-xl bg-slate-800/80 hover:bg-slate-700 text-sky-200 font-bold text-xs"
            >
              Return to Lobby
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
