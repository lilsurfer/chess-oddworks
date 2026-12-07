export type SoundCue =
  | 'move'
  | 'capture'
  | 'check'
  | 'castle'
  | 'promote'
  | 'gameStart'
  | 'gameEnd'
  | 'lowTime';

const MUTE_KEY = 'chess_oddworks_muted';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted: boolean;

  constructor() {
    try {
      this.muted = localStorage.getItem(MUTE_KEY) === 'true';
    } catch {
      this.muted = false;
    }
  }

  isMuted(): boolean {
    return this.muted;
  }

  setMuted(next: boolean): void {
    this.muted = next;
    try {
      localStorage.setItem(MUTE_KEY, String(next));
    } catch {
      // Ignore storage errors
    }
  }

  private getContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => undefined);
    }
    return this.ctx;
  }

  private playTone(
    freq: number,
    endFreq: number,
    durationSec: number,
    type: OscillatorType,
    gainPeak: number,
    startOffset = 0
  ): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + durationSec);
    }

    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.linearRampToValueAtTime(gainPeak, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + durationSec + 0.02);
  }

  private playNoiseSnap(durationSec: number, filterFreq: number, gainPeak: number, startOffset = 0): void {
    const ctx = this.getContext();
    if (!ctx) return;

    const now = ctx.currentTime + startOffset;
    const sampleCount = Math.floor(ctx.sampleRate * durationSec);
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (sampleCount * 0.3));
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(filterFreq, now);
    filter.Q.setValueAtTime(1.6, now);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(gainPeak, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + durationSec);

    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
  }

  play(cue: SoundCue): void {
    if (this.muted) return;
    switch (cue) {
      case 'move':
        // Crisp wooden thock
        this.playTone(210, 95, 0.075, 'triangle', 0.28);
        this.playNoiseSnap(0.04, 700, 0.12);
        break;
      case 'capture':
        // Sharper, punchier capture snap
        this.playTone(290, 75, 0.09, 'sawtooth', 0.2);
        this.playNoiseSnap(0.06, 1300, 0.25);
        break;
      case 'castle':
        // Double rook+king wooden tap
        this.playTone(210, 95, 0.07, 'triangle', 0.26, 0);
        this.playNoiseSnap(0.035, 700, 0.1, 0);
        this.playTone(240, 105, 0.07, 'triangle', 0.26, 0.085);
        this.playNoiseSnap(0.035, 800, 0.1, 0.085);
        break;
      case 'check':
        // Distinct alert chime + wooden hit
        this.playTone(220, 95, 0.075, 'triangle', 0.22);
        this.playTone(620, 520, 0.16, 'sine', 0.16, 0.015);
        break;
      case 'promote':
        // Bright ascending promotion arpeggio
        this.playTone(440, 440, 0.09, 'triangle', 0.18, 0);
        this.playTone(554.37, 554.37, 0.09, 'triangle', 0.18, 0.06);
        this.playTone(659.25, 659.25, 0.14, 'triangle', 0.2, 0.12);
        break;
      case 'gameStart':
        // Classic two-tone match start bell
        this.playTone(523.25, 523.25, 0.14, 'triangle', 0.18, 0);
        this.playTone(659.25, 659.25, 0.24, 'triangle', 0.2, 0.12);
        break;
      case 'gameEnd':
        // Resolving chord chime
        this.playTone(523.25, 523.25, 0.22, 'triangle', 0.17, 0);
        this.playTone(659.25, 659.25, 0.24, 'triangle', 0.15, 0.09);
        this.playTone(783.99, 783.99, 0.34, 'triangle', 0.18, 0.18);
        break;
      case 'lowTime':
        // Subtle urgent double tick
        this.playTone(880, 820, 0.07, 'sine', 0.12, 0);
        this.playTone(880, 820, 0.07, 'sine', 0.12, 0.11);
        break;
    }
  }
}

export const soundEngine = new SoundEngine();

export function cueForMove(move: {
  isCheck?: boolean;
  isCheckmate?: boolean;
  isCastle?: boolean;
  captured?: string;
  promotion?: string;
}): SoundCue {
  if (move.isCheckmate) return 'gameEnd';
  if (move.isCheck) return 'check';
  if (move.promotion) return 'promote';
  if (move.isCastle) return 'castle';
  if (move.captured) return 'capture';
  return 'move';
}
