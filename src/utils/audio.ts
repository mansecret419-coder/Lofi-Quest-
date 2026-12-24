class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private sfxVolume = 0.7;
  private musicVolume = 0.65;

  private musicGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private musicStep = 0;
  private musicActive = false;

  private readonly ambientChords: number[][] = [
    [220.0, 261.63, 329.63, 392.0], // Am7
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [196.0, 246.94, 293.66, 392.0], // G6
    [164.81, 196.0, 246.94, 329.63], // Em7
  ];

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public configure(enabled: boolean, sfxVolume: number, musicVolume = this.musicVolume) {
    this.enabled = enabled;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
    this.musicVolume = Math.max(0, Math.min(1, musicVolume));

    if (this.musicGain && this.ctx) {
      const target = this.enabled && this.musicActive ? this.musicVolume * 0.08 : 0;
      this.musicGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.12);
    }

    if (!this.enabled || this.musicVolume <= 0.001) {
      this.stopMusicLoop();
    } else if (this.musicActive && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  public unlock() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => {
        if (this.enabled && this.musicActive && this.musicVolume > 0.001 && !this.musicTimer) {
          this.startMusicLoop();
        }
      }).catch(() => {});
    } else if (this.enabled && this.musicActive && this.musicVolume > 0.001 && !this.musicTimer) {
      this.startMusicLoop();
    }
  }

  public setMusicActive(active: boolean) {
    this.musicActive = active;
    if (!active) {
      this.stopMusicLoop();
      return;
    }
    if (this.enabled && this.musicVolume > 0.001) {
      this.startMusicLoop();
    }
  }

  private startMusicLoop() {
    if (typeof window === 'undefined' || this.musicTimer !== null) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    if (!this.musicGain) {
      this.musicGain = ctx.createGain();
      this.musicGain.gain.setValueAtTime(this.musicVolume * 0.08, ctx.currentTime);
      this.musicGain.connect(ctx.destination);
    } else {
      this.musicGain.gain.setTargetAtTime(this.musicVolume * 0.08, ctx.currentTime, 0.15);
    }

    const playChord = () => {
      if (!this.enabled || !this.musicActive || this.musicVolume <= 0.001 || !this.ctx || !this.musicGain) {
        return;
      }
      if (this.ctx.state !== 'running') return;

      const chord = this.ambientChords[this.musicStep % this.ambientChords.length];
      this.musicStep += 1;
      const now = this.ctx.currentTime;

      chord.forEach((freq, idx) => {
        if (!this.ctx || !this.musicGain) return;
        const osc = this.ctx.createOscillator();
        const noteGain = this.ctx.createGain();
        osc.type = idx === 0 ? 'sine' : 'triangle';
        osc.frequency.setValueAtTime(freq, now);

        const peak = idx === 0 ? 0.38 : 0.18;
        noteGain.gain.setValueAtTime(0.0001, now);
        noteGain.gain.linearRampToValueAtTime(peak, now + 0.65);
        noteGain.gain.exponentialRampToValueAtTime(0.0001, now + 3.4);

        osc.connect(noteGain);
        noteGain.connect(this.musicGain);
        osc.onended = () => {
          osc.disconnect();
          noteGain.disconnect();
        };
        osc.start(now + idx * 0.06);
        osc.stop(now + 3.5);
      });
    };

    playChord();
    this.musicTimer = window.setInterval(playChord, 3200);
  }

  private stopMusicLoop() {
    if (typeof window !== 'undefined' && this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    endFreq?: number,
    gainScale = 0.16,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || this.sfxVolume <= 0.001) return;

    const schedule = () => {
      const start = ctx.currentTime + delay;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, start);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(40, endFreq), start + duration);
      }

      const peak = Math.max(0.001, gainScale * this.sfxVolume);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(peak, start + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
      };
      osc.start(start);
      osc.stop(start + duration + 0.02);
    };

    if (ctx.state === 'suspended') {
      ctx.resume().then(schedule).catch(() => {});
    } else {
      schedule();
    }
  }

  public click() {
    this.playTone(540, 0.07, 'triangle', 720, 0.1);
  }

  public jump() {
    this.playTone(260, 0.14, 'triangle', 560, 0.14);
  }

  public land() {
    this.playTone(135, 0.08, 'sine', 75, 0.08);
  }

  public pushCrate() {
    this.playTone(115, 0.09, 'sawtooth', 90, 0.055);
  }

  public coin() {
    this.playTone(880, 0.08, 'sine', 1175, 0.12, 0);
    this.playTone(1318, 0.12, 'sine', 1568, 0.11, 0.06);
  }

  public interact() {
    this.playTone(360, 0.09, 'square', 520, 0.09, 0);
    this.playTone(620, 0.14, 'triangle', 760, 0.1, 0.07);
  }

  public rescue() {
    this.playTone(523, 0.1, 'triangle', 659, 0.13, 0);
    this.playTone(659, 0.1, 'triangle', 784, 0.13, 0.09);
    this.playTone(1046, 0.22, 'sine', 1175, 0.15, 0.18);
  }

  public teleport() {
    this.playTone(980, 0.12, 'sine', 420, 0.09, 0);
    this.playTone(660, 0.16, 'triangle', 1240, 0.08, 0.08);
  }

  public bossCast() {
    this.playTone(210, 0.2, 'sawtooth', 120, 0.09, 0);
    this.playTone(440, 0.14, 'triangle', 260, 0.08, 0.06);
  }

  public hurt() {
    this.playTone(220, 0.18, 'sawtooth', 95, 0.16);
  }

  public victory() {
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.22, 'triangle', n * 1.02, 0.14, idx * 0.1);
    });
  }

  public gameOver() {
    this.playTone(349, 0.18, 'sawtooth', 261, 0.13, 0);
    this.playTone(246, 0.3, 'sawtooth', 146, 0.14, 0.18);
  }
}

export const soundFx = new SoundManager();
