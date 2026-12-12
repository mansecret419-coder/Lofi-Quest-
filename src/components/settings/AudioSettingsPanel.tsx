import React, { useState } from 'react';
import {
  CloudUpload,
  Footprints,
  Link2,
  MousePointerClick,
  Music,
  RotateCcw,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles,
  Swords,
  Volume2,
  VolumeX,
  Wind,
  Zap,
} from 'lucide-react';
import { DEFAULT_SETTINGS } from '../../services/storage/gameSave';
import { formatShortAddress } from '../../services/sui/dappKit';
import { uploadSaveToWalrus } from '../../services/storage/walrus';
import { AudioCategoryKey, PlayerProfile, PlayerSettings } from '../../types/game';
import { soundFx } from '../../utils/audio';

interface AudioCategoryMeta {
  key: AudioCategoryKey;
  label: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
}

const AUDIO_CATEGORIES: readonly AudioCategoryMeta[] = [
  {
    key: 'footsteps',
    label: 'Footsteps',
    description: 'Snow crunch steps & platform landings',
    icon: Footprints,
  },
  {
    key: 'jump',
    label: 'Jump Sounds',
    description: 'Lofi leap & air bounce tones',
    icon: Zap,
  },
  {
    key: 'combat',
    label: 'Punch & Combat',
    description: 'Slime stomps, snare cuts & obstacle clears',
    icon: Swords,
  },
  {
    key: 'enemy',
    label: 'Enemy Sounds',
    description: 'Frost slime patrol chirps & squishes',
    icon: Skull,
  },
  {
    key: 'damage',
    label: 'Player Damage',
    description: 'Heart loss, spike hits & defeat alerts',
    icon: ShieldAlert,
  },
  {
    key: 'collect',
    label: 'Collecting Items',
    description: 'Gold coins, Sui shards & field kit pickups',
    icon: Sparkles,
  },
  {
    key: 'environment',
    label: 'Environmental',
    description: 'Rune gates, rescue chimes & level portals',
    icon: Wind,
  },
  {
    key: 'ui',
    label: 'UI Interactions',
    description: 'Menu clicks, saves & button feedback',
    icon: MousePointerClick,
  },
];

interface AudioSettingsPanelProps {
  profile: PlayerProfile;
  onUpdateSettings: (next: PlayerSettings) => void;
  onOpenAccountLink: () => void;
  onOpenSetupDiagnostics: () => void;
  onDisconnectAccount: () => void;
  compact?: boolean;
}

export function AudioSettingsPanel({
  profile,
  onUpdateSettings,
  onOpenAccountLink,
  onOpenSetupDiagnostics,
  onDisconnectAccount,
  compact = false,
}: AudioSettingsPanelProps) {
  const [feedback, setFeedback] = useState<string | null>(null);
  const [walrusMsg, setWalrusMsg] = useState<string | null>(null);
  const s = profile.settings;
  const activeAddr = profile.walletAddress || profile.zkLoginAddress;

  const showToast = (msg: string) => {
    setFeedback(msg);
    window.setTimeout(() => {
      setFeedback((prev) => (prev === msg ? null : prev));
    }, 2400);
  };

  const updateAndApply = (next: PlayerSettings, notice?: string) => {
    soundFx.unlockAudio();
    soundFx.configure(next);
    onUpdateSettings(next);
    if (notice) showToast(notice);
  };

  const updateCategory = (
    key: AudioCategoryKey,
    patch: { enabled?: boolean; volume?: number },
    notice?: string
  ) => {
    const next: PlayerSettings = {
      ...s,
      audioCategories: {
        ...s.audioCategories,
        [key]: {
          ...s.audioCategories[key],
          ...patch,
        },
      },
    };
    updateAndApply(next, notice);
  };

  const handleResetDefaults = () => {
    const fresh: PlayerSettings = {
      ...DEFAULT_SETTINGS,
      audioCategories: {
        footsteps: { ...DEFAULT_SETTINGS.audioCategories.footsteps },
        jump: { ...DEFAULT_SETTINGS.audioCategories.jump },
        combat: { ...DEFAULT_SETTINGS.audioCategories.combat },
        enemy: { ...DEFAULT_SETTINGS.audioCategories.enemy },
        damage: { ...DEFAULT_SETTINGS.audioCategories.damage },
        collect: { ...DEFAULT_SETTINGS.audioCategories.collect },
        environment: { ...DEFAULT_SETTINGS.audioCategories.environment },
        ui: { ...DEFAULT_SETTINGS.audioCategories.ui },
      },
    };
    updateAndApply(fresh, 'Audio & gameplay settings restored to default.');
    soundFx.uiSuccess();
  };

  const handleWalrusBackup = async () => {
    soundFx.click();
    const res = await uploadSaveToWalrus({
      name: profile.name,
      level: profile.level,
      xp: profile.xp,
      coins: profile.coins,
      completedLevelIds: profile.completedLevelIds,
    });
    setWalrusMsg(res.message);
  };

  const masterPct = Math.round(s.masterVolume * 100);
  const musicPct = Math.round(s.musicVolume * 100);
  const sfxPct = Math.round(s.sfxVolume * 100);

  return (
    <div className="flex flex-col gap-3.5">
      {feedback && (
        <div
          role="status"
          className="rounded-xl bg-cyan-500/18 border border-cyan-300/60 px-3.5 py-2 text-xs font-extrabold text-cyan-100 flex items-center justify-between gap-2"
        >
          <span>{feedback}</span>
          <span className="font-mono-num text-[11px] text-cyan-200">Saved</span>
        </div>
      )}

      {/* Primary Audio Channels (Master, Music, Sound Effects) */}
      <section className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display font-bold text-base sm:text-lg text-white">
              Master &amp; Channel Mixers
            </h3>
            <p className="text-[11px] text-sky-200/75 font-semibold">
              Changes apply immediately. Music and sound effects operate independently under Master Volume.
            </p>
          </div>
          <button
            type="button"
            onClick={handleResetDefaults}
            className="min-h-[38px] px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 border border-sky-400/40 text-xs font-extrabold text-sky-100 flex items-center gap-1.5"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Default</span>
          </button>
        </div>

        <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-3'} gap-2.5`}>
          {/* Master Volume */}
          <div className="rounded-xl bg-[#0b1d3a] border border-sky-400/35 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {masterPct > 0 ? (
                  <Volume2 className="w-4 h-4 text-amber-300" />
                ) : (
                  <VolumeX className="w-4 h-4 text-rose-300" />
                )}
                <span className="text-xs font-extrabold text-white">Master Volume</span>
              </div>
              <span className="font-mono-num text-xs font-black text-amber-300">{masterPct}%</span>
            </div>
            <input
              type="range"
              aria-label="Master Volume"
              min={0}
              max={1}
              step={0.05}
              value={s.masterVolume}
              onChange={(e) =>
                updateAndApply({ ...s, masterVolume: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
            <span className="text-[11px] text-sky-200/70">
              Scales all music &amp; sound effect categories together.
            </span>
          </div>

          {/* Background Music */}
          <div className="rounded-xl bg-[#0b1d3a] border border-sky-400/35 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Music className="w-4 h-4 text-cyan-300" />
                <span className="text-xs font-extrabold text-white">Background Music</span>
              </div>
              <button
                type="button"
                aria-pressed={s.musicEnabled}
                onClick={() =>
                  updateAndApply(
                    { ...s, musicEnabled: !s.musicEnabled },
                    !s.musicEnabled ? 'Background music enabled.' : 'Background music muted (SFX unaffected).'
                  )
                }
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                  s.musicEnabled
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                {s.musicEnabled ? 'ON' : 'MUTED'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                aria-label="Background Music Volume"
                min={0}
                max={1}
                step={0.05}
                value={s.musicVolume}
                onChange={(e) =>
                  updateAndApply({ ...s, musicVolume: Number(e.target.value) })
                }
                className="flex-1 accent-cyan-400 cursor-pointer"
              />
              <span className="font-mono-num text-xs font-black text-cyan-200 w-9 text-right">
                {musicPct}%
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-sky-200/70">Chill Lo-Fi alpine synth loop</span>
              <button
                type="button"
                onClick={() => {
                  soundFx.previewMusic();
                  showToast(
                    s.musicEnabled && s.masterVolume > 0 && s.musicVolume > 0
                      ? 'Playing Lo-Fi music preview.'
                      : 'Music channel is currently muted or at 0%.'
                  );
                }}
                className="px-2 py-1 rounded-md bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-300/40 text-[10px] font-extrabold text-cyan-200"
              >
                Test Music
              </button>
            </div>
          </div>

          {/* Master SFX */}
          <div className="rounded-xl bg-[#0b1d3a] border border-sky-400/35 p-3 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Volume2 className="w-4 h-4 text-sky-300" />
                <span className="text-xs font-extrabold text-white">Sound Effects (SFX)</span>
              </div>
              <button
                type="button"
                aria-pressed={s.soundEnabled}
                onClick={() =>
                  updateAndApply(
                    { ...s, soundEnabled: !s.soundEnabled },
                    !s.soundEnabled ? 'Sound effects enabled.' : 'Sound effects muted (Music unaffected).'
                  )
                }
                className={`min-h-[32px] px-2.5 py-1 rounded-lg text-[11px] font-black transition-colors ${
                  s.soundEnabled
                    ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                    : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                }`}
              >
                {s.soundEnabled ? 'ON' : 'MUTED'}
              </button>
            </div>
            <div className="flex items-center gap-2">
              <input
                type="range"
                aria-label="Sound Effects Volume"
                min={0}
                max={1}
                step={0.05}
                value={s.sfxVolume}
                onChange={(e) =>
                  updateAndApply({ ...s, sfxVolume: Number(e.target.value) })
                }
                className="flex-1 accent-sky-400 cursor-pointer"
              />
              <span className="font-mono-num text-xs font-black text-sky-200 w-9 text-right">
                {sfxPct}%
              </span>
            </div>
            <span className="text-[11px] text-sky-200/70">
              Global multiplier for the 8 sound effect channels below.
            </span>
          </div>
        </div>
      </section>

      {/* 8 Independent Individual Sound Controls */}
      <section className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 sm:p-4 flex flex-col gap-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h3 className="font-display font-bold text-base sm:text-lg text-white">
              Individual Sound Effect Controls
            </h3>
            <p className="text-[11px] text-sky-200/75 font-semibold">
              Toggle or tune each gameplay sound independently without affecting any other category.
            </p>
          </div>
          <span className="text-[11px] font-mono-num font-bold text-cyan-200">
            {(Object.values(s.audioCategories).filter((c) => c.enabled).length)} / 8 Active
          </span>
        </div>

        <div className={`grid grid-cols-1 ${compact ? '' : 'sm:grid-cols-2'} gap-2.5`}>
          {AUDIO_CATEGORIES.map((meta) => {
            const Icon = meta.icon;
            const cat = s.audioCategories[meta.key];
            const catPct = Math.round(cat.volume * 100);
            const effectivePct =
              s.soundEnabled && cat.enabled
                ? Math.round(s.masterVolume * s.sfxVolume * cat.volume * 100)
                : 0;

            return (
              <div
                key={meta.key}
                className={`rounded-xl border p-3 flex flex-col gap-2 transition-colors ${
                  cat.enabled
                    ? 'bg-[#0b1d3a] border-sky-400/35'
                    : 'bg-[#08152b]/80 border-slate-700/70'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-sky-500/20 border border-sky-400/35 flex items-center justify-center shrink-0">
                      <Icon className="w-3.5 h-3.5 text-cyan-300" />
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold text-white truncate">{meta.label}</div>
                      <div className="text-[10px] text-sky-200/70 truncate">{meta.description}</div>
                    </div>
                  </div>

                  <button
                    type="button"
                    aria-label={`Toggle ${meta.label}`}
                    aria-pressed={cat.enabled}
                    onClick={() =>
                      updateCategory(
                        meta.key,
                        { enabled: !cat.enabled },
                        `${meta.label} ${!cat.enabled ? 'enabled' : 'muted'}.`
                      )
                    }
                    className={`min-h-[30px] px-2.5 py-1 rounded-lg text-[10px] font-black shrink-0 ${
                      cat.enabled
                        ? 'bg-emerald-400 text-slate-950 hover:bg-emerald-300'
                        : 'bg-slate-700 text-slate-200 hover:bg-slate-600'
                    }`}
                  >
                    {cat.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    aria-label={`${meta.label} Volume`}
                    min={0}
                    max={1}
                    step={0.05}
                    value={cat.volume}
                    onChange={(e) =>
                      updateCategory(meta.key, { volume: Number(e.target.value) })
                    }
                    className="flex-1 accent-cyan-400 cursor-pointer"
                  />
                  <span className="font-mono-num text-[11px] font-bold text-cyan-200 w-9 text-right">
                    {catPct}%
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      soundFx.previewCategory(meta.key);
                      if (effectivePct === 0) {
                        showToast(`${meta.label} is muted (enable Master, SFX, and ${meta.label} to hear preview).`);
                      } else {
                        showToast(`Testing ${meta.label} (${effectivePct}% effective output).`);
                      }
                    }}
                    className="px-2 py-1 rounded-md bg-sky-500/20 hover:bg-sky-500/35 border border-sky-400/40 text-[10px] font-extrabold text-sky-100 shrink-0"
                  >
                    Test
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Controls, Accessibility & Explorer Account */}
      <div className={`grid grid-cols-1 ${compact ? '' : 'md:grid-cols-2'} gap-3`}>
        <section className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 flex flex-col gap-2.5">
          <h3 className="font-display font-bold text-sm text-white">Gameplay &amp; Accessibility</h3>

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-white">On-Screen Touch Controls</div>
              <div className="text-[10px] text-sky-200/70">Show mobile movement &amp; action buttons</div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateAndApply(
                  {
                    ...s,
                    showTouchControls: s.showTouchControls === 'keyboard_only' ? 'auto' : 'keyboard_only',
                  },
                  `Touch controls: ${s.showTouchControls === 'keyboard_only' ? 'Visible' : 'Keyboard Only'}`
                )
              }
              className="min-h-[34px] px-3 py-1 rounded-lg bg-sky-500/25 border border-sky-300/45 text-xs font-extrabold text-cyan-200 shrink-0"
            >
              {s.showTouchControls === 'keyboard_only' ? 'Hidden (KB Only)' : 'Visible'}
            </button>
          </div>

          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-extrabold text-white">Reduced Motion</div>
              <div className="text-[10px] text-sky-200/70">Minimize decorative transitions across menus</div>
            </div>
            <button
              type="button"
              onClick={() =>
                updateAndApply(
                  { ...s, reducedMotion: !s.reducedMotion },
                  `Reduced motion ${!s.reducedMotion ? 'enabled' : 'set to standard'}.`
                )
              }
              className={`min-h-[34px] px-3 py-1 rounded-lg text-xs font-black shrink-0 ${
                s.reducedMotion ? 'bg-cyan-400 text-slate-950' : 'bg-slate-800 text-sky-200'
              }`}
            >
              {s.reducedMotion ? 'ENABLED' : 'STANDARD'}
            </button>
          </div>
        </section>

        <section className="rounded-2xl bg-[#071326] border border-sky-400/35 p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between text-xs">
            <span className="font-display font-bold text-sm text-white">Explorer Account</span>
            <span className="font-mono-num text-cyan-300 font-bold flex items-center gap-1">
              {activeAddr && <ShieldCheck className="w-3.5 h-3.5 text-emerald-300" />}
              {activeAddr ? formatShortAddress(activeAddr) : 'Guest (Local Save)'}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenAccountLink();
              }}
              className="min-h-[36px] py-1.5 px-2.5 rounded-lg bg-cyan-400/20 hover:bg-cyan-400/35 border border-cyan-300/50 text-xs font-extrabold text-cyan-100 flex items-center justify-center gap-1"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>{activeAddr ? 'Switch Link' : 'Upgrade Guest'}</span>
            </button>

            <button
              type="button"
              onClick={handleWalrusBackup}
              className="min-h-[36px] py-1.5 px-2.5 rounded-lg bg-sky-500/15 hover:bg-sky-500/30 border border-sky-400/40 text-xs font-extrabold text-sky-100 flex items-center justify-center gap-1"
            >
              <CloudUpload className="w-3.5 h-3.5" />
              <span>Walrus Backup</span>
            </button>
          </div>

          {walrusMsg && <p className="text-[11px] text-amber-200 leading-snug">{walrusMsg}</p>}

          <div className="flex items-center justify-between pt-1">
            <button
              type="button"
              onClick={() => {
                soundFx.click();
                onOpenSetupDiagnostics();
              }}
              className="text-[11px] font-bold text-cyan-300 underline"
            >
              Sui Environment Status
            </button>
            {activeAddr && (
              <button
                type="button"
                onClick={() => {
                  soundFx.click();
                  onDisconnectAccount();
                }}
                className="text-[11px] font-bold text-rose-300 hover:text-rose-200"
              >
                Disconnect to Guest
              </button>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
