class SoundManager {
  private ctx: AudioContext | null = null;
  private enabled = true;
  private sfxVolume = 0.7;

  private ensureContext(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public configure(enabled: boolean, sfxVolume: number) {
    this.enabled = enabled;
    this.sfxVolume = Math.max(0, Math.min(1, sfxVolume));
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
    if (!ctx) return;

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
    osc.start(start);
    osc.stop(start + duration + 0.02);
  }

  public click() {
    this.playTone(540, 0.07, 'triangle', 720, 0.1);
  }

  public jump() {
    this.playTone(260, 0.14, 'triangle', 560, 0.14);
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
