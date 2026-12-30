// Web Audio API Dark Gothic SFX + Procedural Dynamic BGM Synthesizer
// Modes: 'sanctuary' (Cronus gothic organ & harp), 'wild' (dark cello ostinato), 'boss' (epic war drums & brass)

export type BgmTrack = 'none' | 'sanctuary' | 'wild' | 'boss';

class SoundManager {
  private ctx: AudioContext | null = null;
  public muted = false;
  public bgmMuted = false;

  private currentTrack: BgmTrack = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  private ensureCtx(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private ensureSfxCtx(): AudioContext | null {
    if (this.muted) return null;
    return this.ensureCtx();
  }

  public unlock() {
    const ctx = this.ensureCtx();
    if (ctx && !this.bgmMuted && this.currentTrack !== 'none' && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    if (this.bgmMuted) {
      this.stopBgmLoop();
    } else if (this.currentTrack !== 'none') {
      this.ensureCtx();
      this.startBgmLoop();
    }
    return this.bgmMuted;
  }

  public setBgmTrack(track: BgmTrack) {
    if (this.currentTrack === track) return;
    this.currentTrack = track;
    this.bgmStep = 0;
    this.stopBgmLoop();
    if (track !== 'none' && !this.bgmMuted && this.ctx && this.ctx.state === 'running') {
      this.startBgmLoop();
    }
  }

  private stopBgmLoop() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop() {
    this.stopBgmLoop();
    if (this.bgmMuted || this.currentTrack === 'none') return;

    const intervalMs =
      this.currentTrack === 'boss' ? 240 : this.currentTrack === 'wild' ? 360 : 520;

    this.playBgmBeat();
    this.bgmTimer = window.setInterval(() => {
      if (this.bgmMuted || !this.ctx || this.ctx.state !== 'running') return;
      this.playBgmBeat();
    }, intervalMs);
  }

  private playBgmBeat() {
    const ctx = this.ctx;
    if (!ctx) return;
    const now = ctx.currentTime;
    const step = this.bgmStep++;

    if (this.currentTrack === 'sanctuary') {
      // D minor haunting gothic pipe-organ pad + gentle cathedral harp arpeggio
      const chords = [
        [146.83, 220.0, 293.66, 349.23], // Dm
        [116.54, 174.61, 233.08, 293.66], // Bb
        [130.81, 196.0, 261.63, 329.63], // C
        [110.0, 164.81, 220.0, 277.18], // A major (gothic harmonic minor pull!)
      ];
      const chordIdx = Math.floor(step / 8) % chords.length;
      const chord = chords[chordIdx];

      // Organ chord sustain every 8 beats
      if (step % 8 === 0) {
        chord.slice(0, 3).forEach((freq) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, now);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 620;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.001, now);
          g.gain.linearRampToValueAtTime(0.022, now + 0.6);
          g.gain.linearRampToValueAtTime(0.016, now + 3.2);
          g.gain.exponentialRampToValueAtTime(0.0008, now + 4.2);
          osc.connect(lp);
          lp.connect(g);
          g.connect(ctx.destination);
          osc.start(now);
          osc.stop(now + 4.25);
        });
      }

      // Delicate gothic harp pluck
      const arpNote = chord[step % chord.length] * (step % 4 === 3 ? 2 : 1);
      const harp = ctx.createOscillator();
      harp.type = 'sine';
      harp.frequency.setValueAtTime(arpNote, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.024, now);
      hg.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);
      harp.connect(hg);
      hg.connect(ctx.destination);
      harp.start(now);
      harp.stop(now + 1.2);
    } else if (this.currentTrack === 'wild') {
      // Dark wilderness cello bass ostinato + moody percussion
      const bassLine = [73.42, 73.42, 87.31, 82.41, 65.41, 65.41, 82.41, 73.42];
      const freq = bassLine[step % bassLine.length];

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 340;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.032, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.35);

      if (step % 4 === 0) {
        this.playSoftDrum(ctx, now, 75, 0.045);
      }
      if (step % 8 === 2 || step % 8 === 5) {
        const lead = [293.66, 349.23, 329.63, 261.63][Math.floor(step / 4) % 4];
        const lOsc = ctx.createOscillator();
        lOsc.type = 'triangle';
        lOsc.frequency.setValueAtTime(lead, now);
        const lg = ctx.createGain();
        lg.gain.setValueAtTime(0.018, now);
        lg.gain.exponentialRampToValueAtTime(0.0008, now + 0.75);
        lOsc.connect(lg);
        lg.connect(ctx.destination);
        lOsc.start(now);
        lOsc.stop(now + 0.78);
      }
    } else if (this.currentTrack === 'boss') {
      // Intense Epic Boss War Drums + Low Dark Brass Ostinato!
      const riff = [73.42, 73.42, 110.0, 87.31, 73.42, 65.41, 82.41, 110.0];
      const freq = riff[step % riff.length];

      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(520, now);
      lp.frequency.exponentialRampToValueAtTime(180, now + 0.22);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.042, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.24);

      if (step % 2 === 0) {
        this.playSoftDrum(ctx, now, step % 4 === 0 ? 92 : 68, step % 4 === 0 ? 0.068 : 0.04);
      }
      if (step % 8 === 0) {
        // Ominous high brass stab
        const brass = ctx.createOscillator();
        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(step % 16 === 0 ? 293.66 : 311.13, now);
        const bf = ctx.createBiquadFilter();
        bf.type = 'lowpass';
        bf.frequency.value = 950;
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.024, now);
        bg.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
        brass.connect(bf);
        bf.connect(bg);
        bg.connect(ctx.destination);
        brass.start(now);
        brass.stop(now + 0.7);
      }
    }
  }

  private playSoftDrum(ctx: AudioContext, now: number, startFreq: number, volume: number) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // ==================== SFX ====================

  public playSlash(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const bufferSize = Math.floor(ctx.sampleRate * (heavy ? 0.16 : 0.09));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }

    const noise = ctx.createBufferSource();
    noise.buffer = buffer;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(heavy ? 900 : 1400, now);
    filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 420, now + (heavy ? 0.15 : 0.08));
    filter.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(heavy ? 0.2 : 0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.09));

    noise.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    noise.start(now);
  }

  public playDash() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playBossWarning() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [220, 277.18].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.1, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.26);
      osc.connect(lp);
      lp.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.28);
    });
  }

  public playShieldShatter() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [1680, 1320, 960, 620].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.03);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.12, now + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.22);
      osc.connect(g);
      g.connect(ctx.destination);
      osc.start(now + idx * 0.03);
      osc.stop(now + idx * 0.03 + 0.24);
    });
  }

  public playThunder() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.27);

    this.playSlash(true);
  }

  public playGemDrop(rare = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = rare ? [1567.98, 2093.0, 2637.02, 3135.96] : [1318.5, 1975.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(rare ? 0.16 : 0.1, now + idx * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + (rare ? 0.45 : 0.22));

      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.5);
    });
  }

  public playPickup() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740, now);
    osc.frequency.exponentialRampToValueAtTime(1240, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playFuse() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [330, 493.88, 659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.36);
    });
  }

  public playEvolutionSuccess() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.6);
    });
  }

  public playXpAwaken() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [110, 164.81, 220, 329.63].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.03, now + 0.6);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(220, now + 0.7);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playBossSpawn() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(82.4, now);
    osc.frequency.linearRampToValueAtTime(65.4, now + 0.9);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.18, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playLevelUp() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.42);
    });
  }

  public playError() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}

export const sound = new SoundManager();
