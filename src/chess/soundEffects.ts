class SoundEngine {
  private ctx: AudioContext | null = null;
  public enabled = true;
  public volume = 0.7;

  private getCtx(): AudioContext | null {
    if (!this.enabled || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private playTone(freq: number, duration: number, type: OscillatorType, gainPeak: number, delay = 0) {
    const ctx = this.getCtx();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.001, gainPeak * this.volume), now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playMove() {
    this.playTone(210, 0.075, 'triangle', 0.25);
    this.playTone(115, 0.055, 'sine', 0.2, 0.005);
  }

  playCapture() {
    this.playTone(165, 0.11, 'sawtooth', 0.18);
    this.playTone(95, 0.12, 'triangle', 0.28);
  }

  playCastle() {
    this.playTone(210, 0.065, 'triangle', 0.22, 0);
    this.playTone(245, 0.065, 'triangle', 0.22, 0.09);
  }

  playCheck() {
    this.playTone(540, 0.16, 'sine', 0.24);
    this.playTone(810, 0.14, 'triangle', 0.14, 0.03);
  }

  playPromotion() {
    this.playTone(440, 0.1, 'triangle', 0.2, 0);
    this.playTone(660, 0.14, 'sine', 0.22, 0.07);
  }

  playGameStart() {
    this.playTone(330, 0.12, 'sine', 0.18, 0);
    this.playTone(440, 0.16, 'sine', 0.2, 0.09);
  }

  playGameEnd(victory: boolean) {
    if (victory) {
      this.playTone(440, 0.16, 'triangle', 0.2, 0);
      this.playTone(554, 0.16, 'triangle', 0.2, 0.1);
      this.playTone(659, 0.28, 'sine', 0.24, 0.2);
    } else {
      this.playTone(392, 0.18, 'sine', 0.18, 0);
      this.playTone(311, 0.26, 'triangle', 0.18, 0.12);
    }
  }

  playLowTime() {
    this.playTone(760, 0.07, 'sine', 0.15);
  }

  playTick() {
    this.playTone(900, 0.025, 'sine', 0.06);
  }
}

export const soundFX = new SoundEngine();
