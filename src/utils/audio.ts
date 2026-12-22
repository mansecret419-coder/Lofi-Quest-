import { DEFAULT_SETTINGS, mergeSettingsWithDefaults } from '../services/storage/gameSave';
import { AudioCategoryKey, PlayerSettings } from '../types/game';

export type MusicTheme = 'menu' | 'hub' | 'adventure';

const CHORDS_BY_THEME: Record<MusicTheme, number[][]> = {
  // Cozy alpine Lo-Fi progression (Cmaj9 -> Am9 -> Fmaj7 -> G6)
  menu: [
    [261.63, 329.63, 392.0, 493.88],
    [220.0, 261.63, 329.63, 392.0],
    [174.61, 220.0, 261.63, 329.63],
    [196.0, 246.94, 293.66, 329.63],
  ],
  // Chill lodge / community hub progression (Fmaj9 -> Dm9 -> Bbmaj7 -> C6)
  hub: [
    [174.61, 220.0, 261.63, 329.63],
    [146.83, 220.0, 261.63, 329.63],
    [233.08, 293.66, 349.23, 440.0],
    [196.0, 261.63, 329.63, 392.0],
  ],
  // Crisp frost adventure progression (Dm -> Bb -> F -> C)
  adventure: [
    [146.83, 220.0, 261.63, 349.23],
    [233.08, 293.66, 349.23, 440.0],
    [174.61, 261.63, 329.63, 440.0],
    [196.0, 261.63, 329.63, 392.0],
  ],
};

class SoundManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxGain: GainNode | null = null;

  private settings: PlayerSettings = mergeSettingsWithDefaults(DEFAULT_SETTINGS);
  private theme: MusicTheme = 'menu';
  private musicLoopTimer: number | null = null;
  private musicStep = 0;
  private audioUnlocked = false;
  private audioRetryAfterMs = 0;

  private teardownContext() {
    const oldCtx = this.ctx;
    this.ctx = null;
    this.masterGain = null;
    this.musicGain = null;
    this.sfxGain = null;
    if (oldCtx && oldCtx.state !== 'closed') {
      try {
        oldCtx.close().catch(() => {});
      } catch {
        // Ignore teardown errors when audio device failed to initialize
      }
    }
  }

  private handleAudioFailure() {
    // Back off so a missing or locked OS audio device does not spam errors
    this.audioRetryAfterMs = Date.now() + 15_000;
    this.teardownContext();
    if (this.musicLoopTimer !== null && typeof window !== 'undefined') {
      window.clearInterval(this.musicLoopTimer);
      this.musicLoopTimer = null;
    }
  }

  private resumeContextSafely(ctx: AudioContext) {
    if (ctx.state !== 'suspended') return;
    try {
      const p = ctx.resume();
      if (p && typeof p.catch === 'function') {
        p.catch(() => {
          this.handleAudioFailure();
        });
      }
    } catch {
      this.handleAudioFailure();
    }
  }

  private getOrCreateContext(createIfNeeded = true): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.teardownContext();
    }
    if (!this.ctx && createIfNeeded) {
      if (Date.now() < this.audioRetryAfterMs) return null;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      try {
        const ctx = new AudioCtx();
        const masterGain = ctx.createGain();
        const musicGain = ctx.createGain();
        const sfxGain = ctx.createGain();

        musicGain.connect(masterGain);
        sfxGain.connect(masterGain);
        masterGain.connect(ctx.destination);

        this.ctx = ctx;
        this.masterGain = masterGain;
        this.musicGain = musicGain;
        this.sfxGain = sfxGain;
        this.applyGains();
      } catch {
        this.handleAudioFailure();
        return null;
      }
    }
    if (this.ctx && this.ctx.state === 'suspended' && this.audioUnlocked) {
      this.resumeContextSafely(this.ctx);
    }
    return this.ctx;
  }

  private applyGains() {
    if (!this.ctx || this.ctx.state === 'closed' || !this.masterGain || !this.musicGain || !this.sfxGain) return;
    try {
      const now = this.ctx.currentTime;
      const master = Math.max(0, Math.min(1, this.settings.masterVolume));
      const music = this.settings.musicEnabled ? Math.max(0, Math.min(1, this.settings.musicVolume)) * 0.24 : 0;
      const sfx = this.settings.soundEnabled ? Math.max(0, Math.min(1, this.settings.sfxVolume)) : 0;

      this.masterGain.gain.setTargetAtTime(master, now, 0.025);
      this.musicGain.gain.setTargetAtTime(music, now, 0.04);
      this.sfxGain.gain.setTargetAtTime(sfx, now, 0.02);
    } catch {
      this.handleAudioFailure();
    }
  }

  public configure(next: PlayerSettings): void;
  public configure(enabled: boolean, sfxVolume: number): void;
  public configure(arg1: PlayerSettings | boolean, arg2?: number): void {
    if (typeof arg1 === 'boolean') {
      this.settings = mergeSettingsWithDefaults({
        ...this.settings,
        soundEnabled: arg1,
        sfxVolume: typeof arg2 === 'number' ? arg2 : this.settings.sfxVolume,
      });
    } else {
      this.settings = mergeSettingsWithDefaults(arg1);
    }
    this.applyGains();
    this.syncMusicLoopState();
  }

  public getSettings(): PlayerSettings {
    return this.settings;
  }

  public unlockAudio() {
    this.audioUnlocked = true;
    const ctx = this.getOrCreateContext(true);
    if (ctx && ctx.state === 'suspended') {
      this.resumeContextSafely(ctx);
    }
    this.applyGains();
    this.syncMusicLoopState();
  }

  public setMusicTheme(theme: MusicTheme) {
    if (this.theme === theme) return;
    this.theme = theme;
    this.musicStep = 0;
  }

  private syncMusicLoopState() {
    if (typeof window === 'undefined') return;
    const shouldPlayMusic =
      this.audioUnlocked &&
      this.settings.masterVolume > 0.001 &&
      this.settings.musicEnabled &&
      this.settings.musicVolume > 0.001;

    if (shouldPlayMusic && this.musicLoopTimer === null) {
      this.triggerMusicStep();
      this.musicLoopTimer = window.setInterval(() => {
        this.triggerMusicStep();
      }, 900);
    } else if (!shouldPlayMusic && this.musicLoopTimer !== null) {
      window.clearInterval(this.musicLoopTimer);
      this.musicLoopTimer = null;
    }
  }

  private triggerMusicStep() {
    if (!this.settings.musicEnabled || this.settings.musicVolume <= 0.001 || this.settings.masterVolume <= 0.001) {
      return;
    }
    const ctx = this.getOrCreateContext(false);
    if (!ctx || !this.musicGain || ctx.state !== 'running') return;

    const chords = CHORDS_BY_THEME[this.theme] || CHORDS_BY_THEME.menu;
    const barIdx = Math.floor(this.musicStep / 4) % chords.length;
    const beatInBar = this.musicStep % 4;
    const chord = chords[barIdx];

    try {
      const now = ctx.currentTime;

      // Beat 0: soft warm Rhodes-like pad chord + gentle bass
      if (beatInBar === 0) {
        chord.forEach((freq, idx) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = idx === 0 ? 'triangle' : 'sine';
          osc.frequency.setValueAtTime(idx === 0 ? freq * 0.5 : freq, now);
          const targetAmp = idx === 0 ? 0.16 : 0.08;
          gain.gain.setValueAtTime(0.0001, now);
          gain.gain.exponentialRampToValueAtTime(targetAmp, now + 0.12);
          gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);
          osc.connect(gain);
          gain.connect(this.musicGain!);
          osc.start(now);
          osc.stop(now + 3.25);
        });
      }

      // Gentle bell / kalimba arpeggio note on each beat
      const arpNote = chord[(beatInBar + barIdx) % chord.length] * (beatInBar === 2 ? 2 : 1);
      const chimeOsc = ctx.createOscillator();
      const chimeGain = ctx.createGain();
      chimeOsc.type = 'sine';
      chimeOsc.frequency.setValueAtTime(arpNote, now + 0.02);
      chimeGain.gain.setValueAtTime(0.0001, now + 0.02);
      chimeGain.gain.exponentialRampToValueAtTime(0.09, now + 0.06);
      chimeGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      chimeOsc.connect(chimeGain);
      chimeGain.connect(this.musicGain);
      chimeOsc.start(now + 0.02);
      chimeOsc.stop(now + 0.76);

      this.musicStep = (this.musicStep + 1) % (chords.length * 4);
    } catch {
      this.handleAudioFailure();
    }
  }

  private getCategoryScale(category: AudioCategoryKey): number {
    if (!this.settings.soundEnabled || this.settings.masterVolume <= 0.001 || this.settings.sfxVolume <= 0.001) {
      return 0;
    }
    const cat = this.settings.audioCategories?.[category];
    if (!cat || !cat.enabled || cat.volume <= 0.001) return 0;
    return cat.volume;
  }

  private playTone(
    category: AudioCategoryKey,
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    endFreq?: number,
    gainScale = 0.16,
    delay = 0
  ) {
    const catScale = this.getCategoryScale(category);
    if (catScale <= 0) return;

    this.audioUnlocked = true;
    const ctx = this.getOrCreateContext(true);
    if (!ctx || !this.sfxGain || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      this.resumeContextSafely(ctx);
    }

    try {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(35, endFreq), start + duration);
      }

      const peak = Math.max(0.0005, gainScale * catScale);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.014);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(this.sfxGain);
      osc.start(start);
      osc.stop(start + duration + 0.02);
    } catch {
      this.handleAudioFailure();
    }
  }

  private playNoiseBurst(category: AudioCategoryKey, duration: number, centerHz: number, gainScale = 0.12) {
    const catScale = this.getCategoryScale(category);
    if (catScale <= 0) return;

    this.audioUnlocked = true;
    const ctx = this.getOrCreateContext(true);
    if (!ctx || !this.sfxGain || ctx.state === 'closed') return;
    if (ctx.state === 'suspended') {
      this.resumeContextSafely(ctx);
    }

    try {
      const sampleCount = Math.max(128, Math.floor(ctx.sampleRate * duration));
      const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < sampleCount; i++) {
        data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
      }

      const source = ctx.createBufferSource();
      source.buffer = buffer;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(centerHz, ctx.currentTime);
      filter.Q.setValueAtTime(1.4, ctx.currentTime);

      const gain = ctx.createGain();
      const peak = Math.max(0.0005, gainScale * catScale);
      gain.gain.setValueAtTime(peak, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);

      source.connect(filter);
      filter.connect(gain);
      gain.connect(this.sfxGain);
      source.start();
    } catch {
      this.handleAudioFailure();
    }
  }

  // --- Categorized Sound Methods ---

  public click() {
    this.playTone('ui', 560, 0.065, 'triangle', 740, 0.11);
  }

  public uiSuccess() {
    this.playTone('ui', 620, 0.08, 'sine', 880, 0.11, 0);
    this.playTone('ui', 930, 0.11, 'triangle', 1046, 0.1, 0.06);
  }

  public footstep() {
    // Crisp snow crunch + soft boot thump
    this.playNoiseBurst('footsteps', 0.065, 1350, 0.11);
    this.playTone('footsteps', 145, 0.055, 'triangle', 85, 0.09);
  }

  public land() {
    this.playNoiseBurst('footsteps', 0.09, 820, 0.14);
    this.playTone('footsteps', 120, 0.09, 'sine', 65, 0.13);
  }

  public jump() {
    this.playTone('jump', 260, 0.14, 'triangle', 560, 0.15);
  }

  public combat() {
    // Punchy yeti strike / slime stomp impact
    this.playNoiseBurst('combat', 0.08, 950, 0.16);
    this.playTone('combat', 210, 0.11, 'square', 92, 0.14, 0);
    this.playTone('combat', 480, 0.1, 'triangle', 680, 0.11, 0.04);
  }

  public enemy() {
    // Slime squish / patrol chirp
    this.playTone('enemy', 310, 0.09, 'sawtooth', 195, 0.075, 0);
    this.playTone('enemy', 240, 0.08, 'triangle', 340, 0.07, 0.05);
  }

  public hurt() {
    this.playTone('damage', 220, 0.18, 'sawtooth', 95, 0.17);
  }

  public coin() {
    this.playTone('collect', 880, 0.08, 'sine', 1175, 0.13, 0);
    this.playTone('collect', 1318, 0.12, 'sine', 1568, 0.12, 0.06);
  }

  public interact() {
    // Environmental gate / rune / cave chime
    this.playTone('environment', 392, 0.1, 'triangle', 523, 0.11, 0);
    this.playTone('environment', 659, 0.16, 'sine', 784, 0.11, 0.07);
  }

  public rescue() {
    this.playTone('environment', 523, 0.1, 'triangle', 659, 0.14, 0);
    this.playTone('environment', 659, 0.1, 'triangle', 784, 0.14, 0.09);
    this.playTone('environment', 1046, 0.22, 'sine', 1175, 0.15, 0.18);
  }

  public victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone('environment', n, 0.22, 'triangle', n * 1.02, 0.14, idx * 0.1);
    });
  }

  public waveCleared() {
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((n, idx) => {
      this.playTone('environment', n, 0.16, 'triangle', n * 1.03, 0.13, idx * 0.075);
    });
    this.playTone('collect', 1046.5, 0.22, 'sine', 1174.66, 0.1, 0.22);
  }

  public countdownTick(isFinalBeat = false) {
    if (isFinalBeat) {
      this.playTone('ui', 784, 0.14, 'triangle', 880, 0.15, 0);
      this.playTone('ui', 1046.5, 0.12, 'sine', 1090, 0.09, 0.04);
    } else {
      this.playTone('ui', 520, 0.09, 'triangle', 460, 0.12, 0);
    }
  }

  public waveStart() {
    this.playTone('environment', 392, 0.11, 'triangle', 523.25, 0.13, 0);
    this.playTone('environment', 587.33, 0.2, 'triangle', 783.99, 0.15, 0.09);
  }

  public gameOver() {
    this.playTone('damage', 349, 0.18, 'sawtooth', 261, 0.14, 0);
    this.playTone('damage', 246, 0.3, 'sawtooth', 146, 0.15, 0.18);
  }

  public previewCategory(category: AudioCategoryKey) {
    this.unlockAudio();
    switch (category) {
      case 'footsteps':
        this.footstep();
        window.setTimeout(() => this.footstep(), 170);
        break;
      case 'jump':
        this.jump();
        break;
      case 'combat':
        this.combat();
        break;
      case 'enemy':
        this.enemy();
        break;
      case 'damage':
        this.hurt();
        break;
      case 'collect':
        this.coin();
        break;
      case 'environment':
        this.rescue();
        break;
      case 'ui':
        this.uiSuccess();
        break;
    }
  }

  public previewMusic() {
    this.unlockAudio();
    this.musicStep = 0;
    this.triggerMusicStep();
  }
}

export const soundFx = new SoundManager();
