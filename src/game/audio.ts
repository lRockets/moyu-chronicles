// Web Audio API Clean Dark Gothic SFX + Procedural Dynamic BGM Synthesizer
// Balanced & fatigue-free: gentle master limiter, cached noise buffer, subtle pitch variation,
// anti-spam throttling, warm lowpass filtering, and independent SFX/BGM volume + haptics.

export type BgmTrack = 'none' | 'sanctuary' | 'wild' | 'boss';

const AUDIO_PREFS_KEY = 'moyu_audio_prefs_v1';

interface AudioPrefs {
  muted?: boolean;
  bgmMuted?: boolean;
  sfxVolume?: number;
  bgmVolume?: number;
  hapticsEnabled?: boolean;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();

  public muted = false;
  public bgmMuted = false;
  public hapticsEnabled = true;
  public sfxVolume = 0.85;
  public bgmVolume = 0.62;

  private currentTrack: BgmTrack = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;

  constructor() {
    this.loadPrefs();
  }

  private loadPrefs() {
    if (typeof window === 'undefined') return;
    try {
      const raw = localStorage.getItem(AUDIO_PREFS_KEY);
      if (!raw) return;
      const prefs = JSON.parse(raw) as AudioPrefs;
      if (typeof prefs.muted === 'boolean') this.muted = prefs.muted;
      if (typeof prefs.bgmMuted === 'boolean') this.bgmMuted = prefs.bgmMuted;
      if (typeof prefs.sfxVolume === 'number') this.sfxVolume = Math.max(0, Math.min(1, prefs.sfxVolume));
      if (typeof prefs.bgmVolume === 'number') this.bgmVolume = Math.max(0, Math.min(1, prefs.bgmVolume));
      if (typeof prefs.hapticsEnabled === 'boolean') this.hapticsEnabled = prefs.hapticsEnabled;
    } catch {
      // ignore storage errors
    }
  }

  private savePrefs() {
    if (typeof window === 'undefined') return;
    try {
      const prefs: AudioPrefs = {
        muted: this.muted,
        bgmMuted: this.bgmMuted,
        sfxVolume: this.sfxVolume,
        bgmVolume: this.bgmVolume,
        hapticsEnabled: this.hapticsEnabled,
      };
      localStorage.setItem(AUDIO_PREFS_KEY, JSON.stringify(prefs));
    } catch {
      // ignore storage errors
    }
  }

  private ensureCtx(): AudioContext | null {
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
        this.setupGraph(this.ctx);
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  private setupGraph(ctx: AudioContext) {
    // Transparent soft limiter to prevent clipping during multi-mob bursts
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -12;
    limiter.knee.value = 24;
    limiter.ratio.value = 4;
    limiter.attack.value = 0.005;
    limiter.release.value = 0.16;
    limiter.connect(ctx.destination);

    const sfx = ctx.createGain();
    sfx.gain.value = this.muted ? 0 : this.sfxVolume;
    sfx.connect(limiter);

    const bgm = ctx.createGain();
    bgm.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    bgm.connect(limiter);

    this.sfxBus = sfx;
    this.bgmBus = bgm;

    // Pre-generate 1s reusable noise buffer to avoid per-attack allocations
    const len = Math.floor(ctx.sampleRate * 1.0);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    this.noiseBuf = buf;
  }

  private ensureSfxCtx(): AudioContext | null {
    if (this.muted || this.sfxVolume <= 0.001) return null;
    return this.ensureCtx();
  }

  private get sfxOut(): AudioNode {
    return this.sfxBus || this.ctx!.destination;
  }

  private get bgmOut(): AudioNode {
    return this.bgmBus || this.ctx!.destination;
  }

  private canPlay(key: string, minGapMs: number): boolean {
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private jitter(range = 0.06): number {
    return 1 + (Math.random() * 2 - 1) * range;
  }

  public unlock() {
    const ctx = this.ensureCtx();
    if (ctx && !this.bgmMuted && this.currentTrack !== 'none' && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  public setSfxVolume(vol: number) {
    this.sfxVolume = Math.max(0, Math.min(1, vol));
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.02);
    }
    this.savePrefs();
  }

  public setBgmVolume(vol: number) {
    this.bgmVolume = Math.max(0, Math.min(1, vol));
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(this.bgmMuted ? 0 : this.bgmVolume, this.ctx.currentTime, 0.03);
    }
    this.savePrefs();
  }

  public toggleHaptics(): boolean {
    this.hapticsEnabled = !this.hapticsEnabled;
    if (this.hapticsEnabled) this.vibrate(12, 0);
    this.savePrefs();
    return this.hapticsEnabled;
  }

  public vibrate(pattern: number | number[], minGapMs = 420) {
    if (!this.hapticsEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
    if (minGapMs > 0 && !this.canPlay('haptic_global', minGapMs)) return;
    try {
      navigator.vibrate(pattern);
    } catch {
      // ignore unsupported or blocked vibration
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.sfxBus && this.ctx) {
      this.sfxBus.gain.setTargetAtTime(this.muted ? 0 : this.sfxVolume, this.ctx.currentTime, 0.015);
    }
    this.savePrefs();
    return this.muted;
  }

  public toggleBgm(): boolean {
    this.bgmMuted = !this.bgmMuted;
    if (this.bgmBus && this.ctx) {
      this.bgmBus.gain.setTargetAtTime(this.bgmMuted ? 0 : this.bgmVolume, this.ctx.currentTime, 0.03);
    }
    if (this.bgmMuted) {
      this.stopBgmLoop();
    } else if (this.currentTrack !== 'none') {
      this.ensureCtx();
      this.startBgmLoop();
    }
    this.savePrefs();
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
    if (!ctx || this.bgmVolume <= 0.001) return;
    const out = this.bgmOut;
    const now = ctx.currentTime;
    const step = this.bgmStep++;

    if (this.currentTrack === 'sanctuary') {
      const chords = [
        [146.83, 220.0, 293.66, 349.23],
        [116.54, 174.61, 233.08, 293.66],
        [130.81, 196.0, 261.63, 329.63],
        [110.0, 164.81, 220.0, 277.18],
      ];
      const chordIdx = Math.floor(step / 8) % chords.length;
      const chord = chords[chordIdx];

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
          g.connect(out);
          osc.start(now);
          osc.stop(now + 4.25);
        });
      }

      const arpNote = chord[step % chord.length] * (step % 4 === 3 ? 2 : 1);
      const harp = ctx.createOscillator();
      harp.type = 'sine';
      harp.frequency.setValueAtTime(arpNote, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.024, now);
      hg.gain.exponentialRampToValueAtTime(0.0008, now + 1.15);
      harp.connect(hg);
      hg.connect(out);
      harp.start(now);
      harp.stop(now + 1.2);
    } else if (this.currentTrack === 'wild') {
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
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.35);

      if (step % 4 === 0) {
        this.playSoftDrum(ctx, out, now, 75, 0.045);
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
        lg.connect(out);
        lOsc.start(now);
        lOsc.stop(now + 0.78);
      }
    } else if (this.currentTrack === 'boss') {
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
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.24);

      if (step % 2 === 0) {
        this.playSoftDrum(ctx, out, now, step % 4 === 0 ? 92 : 68, step % 4 === 0 ? 0.068 : 0.04);
      }
      if (step % 8 === 0) {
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
        bg.connect(out);
        brass.start(now);
        brass.stop(now + 0.7);
      }
    }
  }

  private playSoftDrum(ctx: AudioContext, out: AudioNode, now: number, startFreq: number, volume: number) {
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(28, now + 0.14);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  // ==================== CLEAN, BALANCED COMBAT SFX ====================

  public playSlash(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('slash', 55)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.07);
    const dur = heavy ? 0.15 : 0.09;

    // Clean airy blade whoosh
    if (this.noiseBuf) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((heavy ? 920 : 1380) * j, now);
      filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 420, now + dur);
      filter.Q.value = 1.5;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(heavy ? 0.17 : 0.1, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now, Math.random() * 0.5, dur + 0.01);
    }

    // Subtle tactile low-mid weight (warm sine, zero harsh distortion)
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime((heavy ? 155 : 185) * j, now);
    body.frequency.exponentialRampToValueAtTime(heavy ? 48 : 68, now + (heavy ? 0.1 : 0.055));
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(heavy ? 0.11 : 0.06, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.11 : 0.06));
    body.connect(bg);
    bg.connect(out);
    body.start(now);
    body.stop(now + 0.12);
  }

  /** Subtle airy chime on critical strikes (heavily throttled so it stays crisp and pleasant). */
  public playCritSparkle() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('crit', 130)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1480 * this.jitter(0.05), now);
    osc.frequency.exponentialRampToValueAtTime(1960, now + 0.075);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.045, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  /** Gentle muffled low thump when taking a noticeable hit (clean, unobtrusive). */
  public playSoftImpact(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('impact', heavy ? 120 : 220)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 120 : 105, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + (heavy ? 0.11 : 0.075));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.14 : 0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.12 : 0.085));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playDash() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playBossWarning() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [220, 277.18].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 500;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.095, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.26);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.28);
    });
  }

  public playShieldShatter() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [1680, 1320, 960, 620].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.03);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + idx * 0.03);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.03 + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.03);
      osc.stop(now + idx * 0.03 + 0.24);
    });
  }

  public playThunder() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('thunder', 70)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(260, now);
    osc.frequency.exponentialRampToValueAtTime(42, now + 0.24);

    // Warm lowpass prevents harsh buzzy highs
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(920, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.25);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.26);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.27);

    this.playSlash(true);
  }

  public playGemDrop(rare = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const notes = rare ? [1567.98, 2093.0, 2637.02, 3135.96] : [1318.5, 1975.5];

    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.055);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.001, now + idx * 0.055);
      gain.gain.linearRampToValueAtTime(rare ? 0.14 : 0.09, now + idx * 0.055 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.055 + (rare ? 0.45 : 0.22));

      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.5);
    });
  }

  public playPickup() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('pickup', 45)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.05);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740 * j, now);
    osc.frequency.exponentialRampToValueAtTime(1240 * j, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.085, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playFuse() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [330, 493.88, 659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.1, now + idx * 0.045);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.35);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.36);
    });
  }

  public playEvolutionSuccess() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now + idx * 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.06 + 0.55);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.6);
    });
  }

  public playXpAwaken() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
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
      gain.gain.setValueAtTime(0.085, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.75);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.78);
    });
  }

  public playPetSynergy() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [293.66, 440.0, 587.33, 880.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.04);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + idx * 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.45);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.48);
    });
  }

  public playGoblinSpawn() {
    this.playGemDrop(true);
  }

  public playBossSpawn() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(82.4, now);
    osc.frequency.linearRampToValueAtTime(65.4, now + 0.9);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 320;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.95);

    osc.connect(filter);
    filter.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 1.0);
  }

  public playLevelUp() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.12, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.42);
    });
  }

  public playHeroFall() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // Deep Gothic cathedral toll (D2 + fifth + bronze overtones)
    [
      { freq: 73.42, gain: 0.22, dur: 2.3, type: 'triangle' as OscillatorType },
      { freq: 110.0, gain: 0.14, dur: 1.9, type: 'sine' as OscillatorType },
      { freq: 146.83, gain: 0.11, dur: 1.7, type: 'triangle' as OscillatorType },
      { freq: 218.5, gain: 0.065, dur: 1.35, type: 'sine' as OscillatorType },
      { freq: 293.66, gain: 0.045, dur: 1.05, type: 'sine' as OscillatorType },
    ].forEach(({ freq, gain: peak, dur, type }) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.985, now + dur);

      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(900, now);
      lp.frequency.exponentialRampToValueAtTime(240, now + dur);

      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now);
      g.gain.linearRampToValueAtTime(peak, now + 0.025);
      g.gain.exponentialRampToValueAtTime(0.0008, now + dur);

      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.05);
    });

    // Descending elegy triad (A3 -> F3 -> D3)
    [220.0, 174.61, 146.83].forEach((freq, idx) => {
      const start = now + 0.22 + idx * 0.24;
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.075, start + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.85);
      osc.connect(g);
      g.connect(out);
      osc.start(start);
      osc.stop(start + 0.9);
    });
  }

  public playRevive() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // Warm sanctuary bass anchor
    const bass = ctx.createOscillator();
    bass.type = 'triangle';
    bass.frequency.setValueAtTime(146.83, now);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.001, now);
    bg.gain.linearRampToValueAtTime(0.11, now + 0.08);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 1.15);
    bass.connect(bg);
    bg.connect(out);
    bass.start(now);
    bass.stop(now + 1.2);

    // Rising sacred revival arpeggio (D major)
    [293.66, 369.99, 440.0, 587.33, 739.99].forEach((freq, i) => {
      const start = now + i * 0.075;
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, start);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, start);
      g.gain.linearRampToValueAtTime(0.1, start + 0.03);
      g.gain.exponentialRampToValueAtTime(0.0008, start + 0.65);
      osc.connect(g);
      g.connect(out);
      osc.start(start);
      osc.stop(start + 0.7);
    });
  }

  public playArrowShot(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('arrow', 50)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // Bowstring twang
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(heavy ? 360 : 480, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 115 : 165, now + (heavy ? 0.14 : 0.08));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.12 : 0.08, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.095));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.17 : 0.1));

    // Crisp wind whoosh
    if (this.noiseBuf) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 2200 : 2800, now);
      bp.frequency.exponentialRampToValueAtTime(900, now + 0.12);
      bp.Q.value = 1.6;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.09 : 0.055, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.13);
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(now);
      noise.stop(now + 0.14);
    }
  }

  public playGunshot(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('gun', heavy ? 70 : 40)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // Punchy powder thump
    const osc = ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(heavy ? 185 : 290, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 36 : 58, now + (heavy ? 0.22 : 0.09));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.16 : 0.1, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.25 : 0.11));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.26 : 0.12));

    // Sharp metallic crack
    if (this.noiseBuf) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 1200 : 2100, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + (heavy ? 0.18 : 0.08));
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.14 : 0.09, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.2 : 0.09));
      noise.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      noise.start(now);
      noise.stop(now + (heavy ? 0.21 : 0.1));
    }
  }

  public playError() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.075, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}

export const sound = new SoundManager();
