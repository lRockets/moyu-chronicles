// Web Audio API Dark Gothic SFX + Procedural Dynamic BGM Synthesizer
// Features: Master DynamicsCompressor, separate SFX/BGM buses with dynamic ducking,
// cached noise buffers, soft-clip saturation, stereo panning, anti-spam throttling,
// class-differentiated attack SFX, enemy hit/crit/kill impacts, and hero hurt/block/dodge audio.

import { HeroClassId } from './types';

export type BgmTrack = 'none' | 'sanctuary' | 'wild' | 'boss';

export type HeroAttackStyle =
  | 'light'
  | 'heavy'
  | 'combo'
  | 'finisher'
  | 'whirlwind'
  | 'fireball'
  | 'firestorm';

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
  private compressor: DynamicsCompressorNode | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private whiteNoiseBuf: AudioBuffer | null = null;
  private pinkNoiseBuf: AudioBuffer | null = null;
  private satCurveSoft: Float32Array<ArrayBuffer> | null = null;
  private satCurveHard: Float32Array<ArrayBuffer> | null = null;

  public muted = false;
  public bgmMuted = false;
  public hapticsEnabled = true;
  public sfxVolume = 0.88;
  public bgmVolume = 0.65;

  private currentTrack: BgmTrack = 'none';
  private bgmTimer: number | null = null;
  private bgmStep = 0;
  private lastPlayed = new Map<string, number>();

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
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14;
    comp.knee.value = 18;
    comp.ratio.value = 6;
    comp.attack.value = 0.003;
    comp.release.value = 0.14;
    comp.connect(ctx.destination);

    const sfx = ctx.createGain();
    sfx.gain.value = this.muted ? 0 : this.sfxVolume;
    sfx.connect(comp);

    const bgm = ctx.createGain();
    bgm.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    bgm.connect(comp);

    this.compressor = comp;
    this.sfxBus = sfx;
    this.bgmBus = bgm;

    // Pre-generate 1.2s white & pink noise buffers once to avoid per-hit GC churn
    const len = Math.floor(ctx.sampleRate * 1.2);
    const white = ctx.createBuffer(1, len, ctx.sampleRate);
    const wData = white.getChannelData(0);
    for (let i = 0; i < len; i++) {
      wData[i] = Math.random() * 2 - 1;
    }
    this.whiteNoiseBuf = white;

    const pink = ctx.createBuffer(1, len, ctx.sampleRate);
    const pData = pink.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const wn = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + wn * 0.0555179;
      b1 = 0.99332 * b1 + wn * 0.0750759;
      b2 = 0.96900 * b2 + wn * 0.1538520;
      b3 = 0.86650 * b3 + wn * 0.3104856;
      b4 = 0.55000 * b4 + wn * 0.5329522;
      b5 = -0.7616 * b5 - wn * 0.0168980;
      pData[i] = Math.max(-1, Math.min(1, (b0 + b1 + b2 + b3 + b4 + b5 + b6 + wn * 0.5362) * 0.13));
      b6 = wn * 0.115926;
    }
    this.pinkNoiseBuf = pink;

    this.satCurveSoft = this.makeSaturationCurve(3.5);
    this.satCurveHard = this.makeSaturationCurve(11);
  }

  private makeSaturationCurve(drive: number): Float32Array<ArrayBuffer> {
    const samples = 512;
    const curve = new Float32Array(new ArrayBuffer(samples * 4));
    for (let i = 0; i < samples; i++) {
      const x = (i * 2) / samples - 1;
      curve[i] = Math.tanh(x * drive) / Math.tanh(drive);
    }
    return curve;
  }

  private ensureSfxCtx(): AudioContext | null {
    if (this.muted || this.sfxVolume <= 0.001) return null;
    return this.ensureCtx();
  }

  private canPlay(key: string, minGapMs: number): boolean {
    if (minGapMs <= 0) return true;
    const now = performance.now();
    const prev = this.lastPlayed.get(key) || 0;
    if (now - prev < minGapMs) return false;
    this.lastPlayed.set(key, now);
    return true;
  }

  private jitter(amount = 0.1): number {
    return 1 + (Math.random() * 2 - 1) * amount;
  }

  private createOut(ctx: AudioContext, pan = 0): AudioNode {
    const bus = this.sfxBus || ctx.destination;
    if (Math.abs(pan) > 0.04 && typeof ctx.createStereoPanner === 'function') {
      const panner = ctx.createStereoPanner();
      panner.pan.value = Math.max(-0.6, Math.min(0.6, pan));
      panner.connect(bus);
      return panner;
    }
    return bus;
  }

  private createShaper(ctx: AudioContext, hard = false): WaveShaperNode {
    const shaper = ctx.createWaveShaper();
    shaper.curve = hard ? this.satCurveHard : this.satCurveSoft;
    shaper.oversample = 'none';
    return shaper;
  }

  private createNoiseSource(ctx: AudioContext, pink = true): AudioBufferSourceNode {
    const src = ctx.createBufferSource();
    src.buffer = pink ? this.pinkNoiseBuf : this.whiteNoiseBuf;
    src.loop = true;
    return src;
  }

  private duckBgm(depth = 0.45, holdSec = 0.2) {
    if (!this.ctx || !this.bgmBus || this.bgmMuted || this.bgmVolume <= 0.001) return;
    const now = this.ctx.currentTime;
    const target = this.bgmVolume;
    const ducked = Math.max(0.02, target * (1 - depth));
    this.bgmBus.gain.cancelScheduledValues(now);
    this.bgmBus.gain.setValueAtTime(Math.max(0.02, this.bgmBus.gain.value), now);
    this.bgmBus.gain.linearRampToValueAtTime(ducked, now + 0.02);
    this.bgmBus.gain.exponentialRampToValueAtTime(target, now + holdSec);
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
    if (this.hapticsEnabled) this.vibrate(18);
    this.savePrefs();
    return this.hapticsEnabled;
  }

  public vibrate(pattern: number | number[]) {
    if (!this.hapticsEnabled || typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return;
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
    const out = this.bgmBus;
    if (!ctx || !out || this.bgmVolume <= 0.001) return;
    const now = ctx.currentTime;
    const step = this.bgmStep++;

    if (this.currentTrack === 'sanctuary') {
      // D minor haunting gothic pipe-organ pad + gentle cathedral harp arpeggio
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
          g.gain.linearRampToValueAtTime(0.026, now + 0.6);
          g.gain.linearRampToValueAtTime(0.018, now + 3.2);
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
      hg.gain.setValueAtTime(0.028, now);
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
      g.gain.setValueAtTime(0.036, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.35);

      if (step % 4 === 0) {
        this.playSoftDrum(ctx, out, now, 75, 0.05);
      }
      if (step % 8 === 2 || step % 8 === 5) {
        const lead = [293.66, 349.23, 329.63, 261.63][Math.floor(step / 4) % 4];
        const lOsc = ctx.createOscillator();
        lOsc.type = 'triangle';
        lOsc.frequency.setValueAtTime(lead, now);
        const lg = ctx.createGain();
        lg.gain.setValueAtTime(0.022, now);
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
      g.gain.setValueAtTime(0.046, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.23);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.24);

      if (step % 2 === 0) {
        this.playSoftDrum(ctx, out, now, step % 4 === 0 ? 92 : 68, step % 4 === 0 ? 0.072 : 0.044);
      }
      if (step % 8 === 0) {
        const brass = ctx.createOscillator();
        brass.type = 'sawtooth';
        brass.frequency.setValueAtTime(step % 16 === 0 ? 293.66 : 311.13, now);
        const bf = ctx.createBiquadFilter();
        bf.type = 'lowpass';
        bf.frequency.value = 950;
        const bg = ctx.createGain();
        bg.gain.setValueAtTime(0.028, now);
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

  // ==================== CLASS-DIFFERENTIATED ATTACK SFX ====================

  public playHeroAttack(
    classId: HeroClassId,
    style: HeroAttackStyle = 'light',
    comboStep = 0,
    pan = 0
  ) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    if (!this.canPlay(`hero_atk_${style}`, style === 'combo' ? 42 : 50)) return;

    const now = ctx.currentTime;
    const out = this.createOut(ctx, pan);
    const pitchLift = 1 + Math.min(comboStep, 6) * 0.055;
    const j = this.jitter(0.07) * pitchLift;

    if (classId === 'mage') {
      if (style === 'firestorm') {
        this.playFirestormInternal(ctx, out, now);
        return;
      }
      if (style === 'fireball' || style === 'heavy') {
        // Blazing Fireball Ignition: warm flame whoosh + crackling ember roar
        const noise = this.createNoiseSource(ctx, true);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(760 * j, now);
        bp.frequency.exponentialRampToValueAtTime(190, now + 0.22);
        bp.Q.value = 1.1;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.001, now);
        ng.gain.linearRampToValueAtTime(0.24, now + 0.02);
        ng.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        noise.start(now, Math.random() * 0.5, 0.25);

        const roar = ctx.createOscillator();
        roar.type = 'sawtooth';
        roar.frequency.setValueAtTime(185 * j, now);
        roar.frequency.exponentialRampToValueAtTime(54, now + 0.19);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 480;
        const rg = ctx.createGain();
        rg.gain.setValueAtTime(0.14, now);
        rg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        roar.connect(lp);
        lp.connect(rg);
        rg.connect(out);
        roar.start(now);
        roar.stop(now + 0.21);
        return;
      }

      // Mage Light Arcane Bolt: crystalline wand cast chirp + ethereal sparkle
      const chirp = ctx.createOscillator();
      chirp.type = 'sine';
      chirp.frequency.setValueAtTime(480 * j, now);
      chirp.frequency.exponentialRampToValueAtTime(1180 * j, now + 0.045);
      chirp.frequency.exponentialRampToValueAtTime(520 * j, now + 0.11);
      const cg = ctx.createGain();
      cg.gain.setValueAtTime(0.001, now);
      cg.gain.linearRampToValueAtTime(0.12, now + 0.012);
      cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      chirp.connect(cg);
      cg.connect(out);
      chirp.start(now);
      chirp.stop(now + 0.13);

      const overtone = ctx.createOscillator();
      overtone.type = 'triangle';
      overtone.frequency.setValueAtTime(1420 * j, now);
      overtone.frequency.exponentialRampToValueAtTime(860 * j, now + 0.09);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0.055, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
      overtone.connect(og);
      og.connect(out);
      overtone.start(now);
      overtone.stop(now + 0.1);

      const fizz = this.createNoiseSource(ctx, false);
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.value = 3200;
      const fg = ctx.createGain();
      fg.gain.setValueAtTime(0.06, now);
      fg.gain.exponentialRampToValueAtTime(0.001, now + 0.08);
      fizz.connect(hp);
      hp.connect(fg);
      fg.connect(out);
      fizz.start(now, Math.random() * 0.5, 0.09);
      return;
    }

    if (classId === 'vampire') {
      // Vampire Twin Crimson Claws: razor high-Q dual shred + dark crimson swoop
      const isHeavy = style === 'heavy' || style === 'finisher' || style === 'whirlwind';
      const dur = isHeavy ? 0.22 : 0.11;

      // Double staggered claw tear
      const shreds = isHeavy ? [0, 0.028, 0.062] : [0, 0.022];
      shreds.forEach((delay, idx) => {
        const noise = this.createNoiseSource(ctx, false);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        const startF = (2400 + idx * 550) * j;
        bp.frequency.setValueAtTime(startF, now + delay);
        bp.frequency.exponentialRampToValueAtTime((isHeavy ? 420 : 680) * j, now + delay + dur * 0.85);
        bp.Q.value = 2.4;

        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + delay);
        g.gain.linearRampToValueAtTime(isHeavy ? 0.19 : 0.13, now + delay + 0.01);
        g.gain.exponentialRampToValueAtTime(0.001, now + delay + dur);

        noise.connect(bp);
        bp.connect(g);
        g.connect(out);
        noise.start(now + delay, Math.random() * 0.5, dur + 0.02);
      });

      // Dark crimson resonant blade-whisper
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime((isHeavy ? 360 : 440) * j, now);
      osc.frequency.exponentialRampToValueAtTime(isHeavy ? 95 : 155, now + dur);
      const lp = ctx.createBiquadFilter();
      lp.type = 'bandpass';
      lp.frequency.value = isHeavy ? 620 : 900;
      lp.Q.value = 1.6;
      const shaper = this.createShaper(ctx, false);
      const og = ctx.createGain();
      og.gain.setValueAtTime(isHeavy ? 0.13 : 0.075, now);
      og.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(shaper);
      shaper.connect(lp);
      lp.connect(og);
      og.connect(out);
      osc.start(now);
      osc.stop(now + dur + 0.02);

      if (isHeavy) {
        const sub = ctx.createOscillator();
        sub.type = 'sine';
        sub.frequency.setValueAtTime(145, now);
        sub.frequency.exponentialRampToValueAtTime(38, now + 0.18);
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.18, now);
        sg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
        sub.connect(sg);
        sg.connect(out);
        sub.start(now);
        sub.stop(now + 0.21);
      }
      return;
    }

    // Warrior Greatsword: layered heavy air-cleave whoosh + steel ring + sub-weight
    const isHeavy = style === 'heavy' || style === 'finisher' || style === 'whirlwind';
    const dur = style === 'whirlwind' ? 0.28 : isHeavy ? 0.2 : 0.125;

    // 1) Air-cleaving sword whoosh (pink noise bandpass sweep)
    const whoosh = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isHeavy ? 960 : 1280) * j, now);
    bp.frequency.exponentialRampToValueAtTime(isHeavy ? 185 : 310, now + dur);
    bp.Q.value = style === 'whirlwind' ? 2.1 : 1.45;
    const wg = ctx.createGain();
    wg.gain.setValueAtTime(0.001, now);
    wg.gain.linearRampToValueAtTime(isHeavy ? 0.25 : 0.16, now + 0.016);
    wg.gain.exponentialRampToValueAtTime(0.001, now + dur);
    whoosh.connect(bp);
    bp.connect(wg);
    wg.connect(out);
    whoosh.start(now, Math.random() * 0.5, dur + 0.02);

    // 2) Forged steel blade ring (dual detuned metallic partials)
    const ringFreqs = isHeavy ? [520 * j, 1290 * j] : [690 * j, 1580 * j];
    ringFreqs.forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.72, now + (isHeavy ? 0.13 : 0.08));
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(idx === 0 ? (isHeavy ? 0.095 : 0.06) : (isHeavy ? 0.05 : 0.032), now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.14 : 0.085));
      osc.connect(rg);
      rg.connect(out);
      osc.start(now);
      osc.stop(now + 0.15);
    });

    // 3) Greatsword kinetic body thump
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime((isHeavy ? 150 : 175) * j, now);
    body.frequency.exponentialRampToValueAtTime(isHeavy ? 40 : 62, now + (isHeavy ? 0.15 : 0.08));
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(isHeavy ? 0.2 : 0.1, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (isHeavy ? 0.16 : 0.085));
    body.connect(bg);
    bg.connect(out);
    body.start(now);
    body.stop(now + 0.17);
  }

  private playFirestormInternal(ctx: AudioContext, out: AudioNode, now: number) {
    this.duckBgm(0.28, 0.32);
    // Roaring inferno vortex sweep
    const noise = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(240, now);
    bp.frequency.exponentialRampToValueAtTime(1050, now + 0.12);
    bp.frequency.exponentialRampToValueAtTime(210, now + 0.42);
    bp.Q.value = 1.2;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.001, now);
    ng.gain.linearRampToValueAtTime(0.28, now + 0.04);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.44);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now, Math.random() * 0.5, 0.46);

    // Deep magma eruption bass
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(135, now);
    sub.frequency.exponentialRampToValueAtTime(32, now + 0.3);
    const shaper = this.createShaper(ctx, false);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.24, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.32);
    sub.connect(shaper);
    shaper.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.34);
  }

  public playPetAttack(isRanged: boolean, pan = 0) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('pet_atk', 120)) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, pan);
    const j = this.jitter(0.12);

    if (isRanged) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(680 * j, now);
      osc.frequency.exponentialRampToValueAtTime(1240 * j, now + 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.055, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.08);
    } else {
      const noise = this.createNoiseSource(ctx, true);
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1550 * j, now);
      bp.frequency.exponentialRampToValueAtTime(480, now + 0.07);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.07, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.075);
      noise.connect(bp);
      bp.connect(g);
      g.connect(out);
      noise.start(now, Math.random() * 0.5, 0.08);
    }
  }

  // Legacy alias kept for compatibility
  public playSlash(heavy = false) {
    this.playHeroAttack('warrior', heavy ? 'heavy' : 'light');
  }

  // ==================== ENEMY HIT / CRIT / DEATH IMPACT SFX ====================

  public playEnemyHit(opts: {
    isCrit?: boolean;
    heavy?: boolean;
    magic?: boolean;
    suppressed?: boolean;
    fromPet?: boolean;
    pan?: number;
  } = {}) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;

    const key = opts.isCrit ? 'enemy_crit' : opts.fromPet ? 'pet_hit' : 'enemy_hit';
    const gap = opts.isCrit ? 45 : opts.fromPet ? 95 : 38;
    if (!this.canPlay(key, gap)) return;

    const now = ctx.currentTime;
    const out = this.createOut(ctx, opts.pan ?? 0);
    const j = this.jitter(0.11);
    const scale = opts.fromPet ? 0.55 : opts.heavy ? 1.18 : 1.0;

    // Glancing metallic deflection when suppressed by higher BP enemy
    if (opts.suppressed && !opts.isCrit) {
      [1140 * j, 1780 * j].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.85, now + 0.06);
        const g = ctx.createGain();
        g.gain.setValueAtTime((idx === 0 ? 0.09 : 0.05) * scale, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.065);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.07);
      });
      return;
    }

    // 1) Meaty Physical Impact Punch (saturated pitch-drop thwack)
    const punch = ctx.createOscillator();
    punch.type = 'sine';
    punch.frequency.setValueAtTime((opts.isCrit ? 240 : opts.magic ? 290 : 205) * j, now);
    punch.frequency.exponentialRampToValueAtTime(opts.isCrit ? 38 : 50, now + (opts.isCrit ? 0.1 : 0.068));
    const shaper = this.createShaper(ctx, !!opts.isCrit);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime((opts.isCrit ? 0.28 : opts.magic ? 0.15 : 0.21) * scale, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + (opts.isCrit ? 0.115 : 0.075));
    punch.connect(shaper);
    shaper.connect(pg);
    pg.connect(out);
    punch.start(now);
    punch.stop(now + 0.125);

    // 2) Crisp Weapon-on-Armor/Flesh Crack (or Elemental Sizzle for Magic)
    const crack = this.createNoiseSource(ctx, !opts.magic);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    if (opts.magic) {
      bp.frequency.setValueAtTime(2800 * j, now);
      bp.frequency.exponentialRampToValueAtTime(880, now + 0.085);
      bp.Q.value = 1.8;
    } else {
      bp.frequency.setValueAtTime((opts.isCrit ? 1900 : 1480) * j, now);
      bp.frequency.exponentialRampToValueAtTime(520, now + 0.055);
      bp.Q.value = 1.25;
    }
    const cg = ctx.createGain();
    cg.gain.setValueAtTime((opts.isCrit ? 0.24 : 0.16) * scale, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + (opts.magic ? 0.095 : 0.06));
    crack.connect(bp);
    bp.connect(cg);
    cg.connect(out);
    crack.start(now, Math.random() * 0.5, 0.1);

    // 3) Signature Critical Hit Metallic Bite + Spark Ring!
    if (opts.isCrit) {
      const critFreqs = [1640 * j, 2460 * j];
      critFreqs.forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = idx === 0 ? 'triangle' : 'sine';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 1.12, now + 0.03);
        osc.frequency.exponentialRampToValueAtTime(f * 0.92, now + 0.15);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now);
        g.gain.linearRampToValueAtTime((idx === 0 ? 0.11 : 0.075) * scale, now + 0.008);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.17);
      });
    }
  }

  public playMonsterDeath(isBoss = false, pan = 0) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    if (!isBoss && !this.canPlay('mob_death', 85)) return;

    const now = ctx.currentTime;
    const out = this.createOut(ctx, pan);
    const j = this.jitter(0.1);

    if (isBoss) {
      this.duckBgm(0.55, 0.75);
      // Earth-shaking gothic Boss collapse
      const sub = ctx.createOscillator();
      sub.type = 'sine';
      sub.frequency.setValueAtTime(102, now);
      sub.frequency.exponentialRampToValueAtTime(24, now + 0.58);
      const shaper = this.createShaper(ctx, true);
      const sg = ctx.createGain();
      sg.gain.setValueAtTime(0.32, now);
      sg.gain.exponentialRampToValueAtTime(0.001, now + 0.62);
      sub.connect(shaper);
      shaper.connect(sg);
      sg.connect(out);
      sub.start(now);
      sub.stop(now + 0.65);

      [146.83, 220.0, 293.66].forEach((f) => {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.78, now + 0.65);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(680, now);
        lp.frequency.exponentialRampToValueAtTime(160, now + 0.65);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.075, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.68);
        osc.connect(lp);
        lp.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.7);
      });
      return;
    }

    // Normal mob guttural collapse & spirit puff
    const groan = ctx.createOscillator();
    groan.type = 'sawtooth';
    groan.frequency.setValueAtTime(145 * j, now);
    groan.frequency.exponentialRampToValueAtTime(42, now + 0.19);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 380;
    const gg = ctx.createGain();
    gg.gain.setValueAtTime(0.1, now);
    gg.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    groan.connect(lp);
    lp.connect(gg);
    gg.connect(out);
    groan.start(now);
    groan.stop(now + 0.21);

    const puff = this.createNoiseSource(ctx, true);
    const pbp = ctx.createBiquadFilter();
    pbp.type = 'bandpass';
    pbp.frequency.setValueAtTime(640 * j, now);
    pbp.frequency.exponentialRampToValueAtTime(180, now + 0.16);
    const pg = ctx.createGain();
    pg.gain.setValueAtTime(0.09, now);
    pg.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
    puff.connect(pbp);
    pbp.connect(pg);
    pg.connect(out);
    puff.start(now, Math.random() * 0.5, 0.18);
  }

  // ==================== HERO GETTING-HIT / BLOCK / DODGE / DEATH SFX ====================

  public playHeroHit(opts: {
    heavy?: boolean;
    isBoss?: boolean;
    hpRatio?: number;
    classId?: HeroClassId;
  } = {}) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;

    const isMajor = !!(opts.heavy || opts.isBoss);
    if (!this.canPlay('hero_hit', isMajor ? 55 : 95)) return;

    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const j = this.jitter(0.09);

    if (isMajor) {
      this.duckBgm(0.4, 0.26);
    }

    // 1) Heavy Visceral Body Impact Thud (deep bass blow)
    const thud = ctx.createOscillator();
    thud.type = 'sine';
    thud.frequency.setValueAtTime((isMajor ? 185 : 155) * j, now);
    thud.frequency.exponentialRampToValueAtTime(isMajor ? 28 : 40, now + (isMajor ? 0.19 : 0.12));
    const shaper = this.createShaper(ctx, isMajor);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(isMajor ? 0.34 : 0.24, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + (isMajor ? 0.21 : 0.135));
    thud.connect(shaper);
    shaper.connect(tg);
    tg.connect(out);
    thud.start(now);
    thud.stop(now + 0.22);

    // 2) Armor / Flesh Crunch Texture (class-tailored)
    const crunch = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime((isMajor ? 920 : 1150) * j, now);
    bp.frequency.exponentialRampToValueAtTime(240, now + 0.1);
    bp.Q.value = 1.1;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(isMajor ? 0.24 : 0.17, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    crunch.connect(bp);
    bp.connect(cg);
    cg.connect(out);
    crunch.start(now, Math.random() * 0.5, 0.12);

    if (opts.classId === 'warrior') {
      // Heavy plate armor metallic rattle
      [485 * j, 820 * j, 1290 * j].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now);
        osc.frequency.exponentialRampToValueAtTime(f * 0.88, now + 0.085);
        const g = ctx.createGain();
        g.gain.setValueAtTime(idx === 0 ? 0.075 : 0.04, now);
        g.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
        osc.connect(g);
        g.connect(out);
        osc.start(now);
        osc.stop(now + 0.095);
      });
    } else if (opts.classId === 'mage') {
      // Arcane robe ward shiver
      const ward = ctx.createOscillator();
      ward.type = 'sine';
      ward.frequency.setValueAtTime(640 * j, now);
      ward.frequency.exponentialRampToValueAtTime(230, now + 0.11);
      const wg = ctx.createGain();
      wg.gain.setValueAtTime(0.08, now);
      wg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      ward.connect(wg);
      wg.connect(out);
      ward.start(now);
      ward.stop(now + 0.13);
    }

    // 3) Subtle Dark Strain / Pain Inflection (low vocal-formant dip)
    const strain = ctx.createOscillator();
    strain.type = 'sawtooth';
    strain.frequency.setValueAtTime((isMajor ? 185 : 210) * j, now + 0.01);
    strain.frequency.exponentialRampToValueAtTime((isMajor ? 92 : 118) * j, now + 0.11);
    const formant = ctx.createBiquadFilter();
    formant.type = 'bandpass';
    formant.frequency.value = 440;
    formant.Q.value = 2.6;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now + 0.01);
    sg.gain.linearRampToValueAtTime(isMajor ? 0.12 : 0.08, now + 0.025);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    strain.connect(formant);
    formant.connect(sg);
    sg.connect(out);
    strain.start(now + 0.01);
    strain.stop(now + 0.13);

    // 4) Low-HP Heartbeat Warning Pulse when below 30% HP
    if (opts.hpRatio !== undefined && opts.hpRatio > 0 && opts.hpRatio <= 0.3 && this.canPlay('low_hp_beat', 1200)) {
      [0.08, 0.24].forEach((offset, idx) => {
        const hb = ctx.createOscillator();
        hb.type = 'sine';
        hb.frequency.setValueAtTime(idx === 0 ? 64 : 54, now + offset);
        hb.frequency.exponentialRampToValueAtTime(30, now + offset + 0.11);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(idx === 0 ? 0.22 : 0.15, now + offset);
        hg.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        hb.connect(hg);
        hg.connect(out);
        hb.start(now + offset);
        hb.stop(now + offset + 0.13);
      });
    }
  }

  public playFusedBlock(isBoss = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('fused_block', 75)) return;

    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const j = this.jitter(0.08);

    // Crisp arcane barrier deflection (distinct from raw HP damage!)
    const thump = ctx.createOscillator();
    thump.type = 'sine';
    thump.frequency.setValueAtTime(isBoss ? 155 : 130, now);
    thump.frequency.exponentialRampToValueAtTime(52, now + 0.085);
    const tg = ctx.createGain();
    tg.gain.setValueAtTime(isBoss ? 0.19 : 0.13, now);
    tg.gain.exponentialRampToValueAtTime(0.001, now + 0.095);
    thump.connect(tg);
    tg.connect(out);
    thump.start(now);
    thump.stop(now + 0.1);

    // Crystalline ward ring
    [760 * j, 1140 * j].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now);
      osc.frequency.exponentialRampToValueAtTime(f * 0.82, now + 0.11);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.11 : 0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.13);
    });
  }

  public playPerfectDodge() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('perfect_dodge', 120)) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);

    // Shimmering time-slip chime rewarding clutch dodge
    [880, 1318.5, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.022);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.022);
      g.gain.linearRampToValueAtTime(0.11, now + idx * 0.022 + 0.01);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.022 + 0.24);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.022);
      osc.stop(now + idx * 0.022 + 0.26);
    });
  }

  public playHeroDeath() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    this.duckBgm(0.65, 1.1);

    // Solemn dark cathedral bell toll (D minor)
    [146.83, 220.0, 311.13, 440.0].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 1.25);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.2 : 0.08, now);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.3);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 1.35);
    });
  }

  // ==================== OTHER COMBAT & SYSTEM SFX ====================

  public playDash() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);

    // Crisp wind-step whoosh + subtle sine glide
    const noise = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(1400, now);
    bp.frequency.exponentialRampToValueAtTime(280, now + 0.14);
    bp.Q.value = 1.6;
    const ng = ctx.createGain();
    ng.gain.setValueAtTime(0.14, now);
    ng.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    noise.connect(bp);
    bp.connect(ng);
    ng.connect(out);
    noise.start(now, Math.random() * 0.5, 0.16);

    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(520, now);
    osc.frequency.exponentialRampToValueAtTime(160, now + 0.13);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playBossWarning() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    [220, 277.18].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(f, now + idx * 0.08);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 540;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + idx * 0.08);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.08 + 0.28);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.08);
      osc.stop(now + idx * 0.08 + 0.3);
    });
  }

  public playShieldShatter() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    this.duckBgm(0.35, 0.3);

    // Glass/crystal shatter noise + cascading shards
    const burst = this.createNoiseSource(ctx, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 2600;
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.18, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    burst.connect(hp);
    hp.connect(bg);
    bg.connect(out);
    burst.start(now, Math.random() * 0.5, 0.17);

    [1780, 1410, 990, 640].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.028);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, now + idx * 0.028);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.028 + 0.22);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.028);
      osc.stop(now + idx * 0.028 + 0.24);
    });
  }

  public playThunder(mastery = 0, pan = 0) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('thunder', 55)) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, pan);
    const boost = 1 + Math.min(mastery, 5) * 0.06;
    this.duckBgm(0.32, 0.32);

    // 1) Razor electric lightning crack
    const crack = this.createNoiseSource(ctx, false);
    const hp = ctx.createBiquadFilter();
    hp.type = 'bandpass';
    hp.frequency.setValueAtTime(3400, now);
    hp.frequency.exponentialRampToValueAtTime(680, now + 0.11);
    hp.Q.value = 1.1;
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.24 * boost, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
    crack.connect(hp);
    hp.connect(cg);
    cg.connect(out);
    crack.start(now, Math.random() * 0.5, 0.13);

    // 2) Electric arc discharge buzz
    const arc = ctx.createOscillator();
    arc.type = 'sawtooth';
    arc.frequency.setValueAtTime(360, now);
    arc.frequency.exponentialRampToValueAtTime(38, now + 0.24);
    const shaper = this.createShaper(ctx, false);
    const ag = ctx.createGain();
    ag.gain.setValueAtTime(0.18 * boost, now);
    ag.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
    arc.connect(shaper);
    shaper.connect(ag);
    ag.connect(out);
    arc.start(now);
    arc.stop(now + 0.27);

    // 3) Deep rolling thunder boom tail
    const rumble = this.createNoiseSource(ctx, true);
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(520, now + 0.02);
    lp.frequency.exponentialRampToValueAtTime(110, now + 0.42);
    const rg = ctx.createGain();
    rg.gain.setValueAtTime(0.001, now);
    rg.gain.linearRampToValueAtTime(0.26 * boost, now + 0.03);
    rg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    rumble.connect(lp);
    lp.connect(rg);
    rg.connect(out);
    rumble.start(now, Math.random() * 0.5, 0.46);
  }

  public playPotionDrink(isMana = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);

    // Liquid gulp double-bubble + warm recovery chime
    [0, 0.065].forEach((offset, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      const base = isMana ? 380 + idx * 120 : 300 + idx * 110;
      osc.frequency.setValueAtTime(base, now + offset);
      osc.frequency.exponentialRampToValueAtTime(base * 1.75, now + offset + 0.055);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.11, now + offset);
      g.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.065);
      osc.connect(g);
      g.connect(out);
      osc.start(now + offset);
      osc.stop(now + offset + 0.07);
    });

    const chime = ctx.createOscillator();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(isMana ? 1174.66 : 987.77, now + 0.11);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.075, now + 0.11);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.34);
    chime.connect(cg);
    cg.connect(out);
    chime.start(now + 0.11);
    chime.stop(now + 0.36);
  }

  public playTeleport() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);

    const swirl = this.createNoiseSource(ctx, true);
    const bp = ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.setValueAtTime(260, now);
    bp.frequency.exponentialRampToValueAtTime(1600, now + 0.28);
    bp.Q.value = 3.0;
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.001, now);
    sg.gain.linearRampToValueAtTime(0.16, now + 0.08);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    swirl.connect(bp);
    bp.connect(sg);
    sg.connect(out);
    swirl.start(now, Math.random() * 0.5, 0.38);

    [293.66, 440.0, 587.33, 880.0].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.04);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.085, now + idx * 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.04 + 0.32);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.04);
      osc.stop(now + idx * 0.04 + 0.35);
    });
  }

  public playGemDrop(rare = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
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
      gain.connect(out);
      osc.start(now + idx * 0.055);
      osc.stop(now + idx * 0.055 + 0.5);
    });
  }

  public playPickup() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('pickup', 40)) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const j = this.jitter(0.06);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(740 * j, now);
    osc.frequency.exponentialRampToValueAtTime(1240 * j, now + 0.07);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playFuse() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    [330, 493.88, 659.25, 987.77].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.11, now + idx * 0.045);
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
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const notes = [440, 554.37, 659.25, 880, 1108.73, 1318.51];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(freq, now + idx * 0.06);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, now + idx * 0.06);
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
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    this.duckBgm(0.55, 0.7);

    // Sub-bass shockwave + ascending gothic brass chord
    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(140, now);
    boom.frequency.exponentialRampToValueAtTime(28, now + 0.45);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.3, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.48);
    boom.connect(bg);
    bg.connect(out);
    boom.start(now);
    boom.stop(now + 0.5);

    [110, 164.81, 220, 329.63].forEach((freq) => {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(freq, now);
      osc.frequency.linearRampToValueAtTime(freq * 1.04, now + 0.62);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(1100, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.72);

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.095, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.76);

      osc.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      osc.start(now);
      osc.stop(now + 0.8);
    });
  }

  public playBossSpawn() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(82.4, now);
    osc.frequency.linearRampToValueAtTime(65.4, now + 0.9);

    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 340;

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.2, now);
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
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0.13, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.4);
      osc.connect(gain);
      gain.connect(out);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.42);
    });
  }

  public playPetSynergy() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    this.duckBgm(0.55, 0.72);

    // Celestial Eudemon roar / shimmering brass horn + resonant sub-boom
    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(165, now);
    boom.frequency.exponentialRampToValueAtTime(30, now + 0.42);
    const shaper = this.createShaper(ctx, false);
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(0.3, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
    boom.connect(shaper);
    shaper.connect(bg);
    bg.connect(out);
    boom.start(now);
    boom.stop(now + 0.48);

    [293.66, 440.0, 587.33, 880.0, 1174.66].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx < 2 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.035);
      osc.frequency.exponentialRampToValueAtTime(freq * 1.03, now + idx * 0.035 + 0.45);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.035);
      g.gain.linearRampToValueAtTime(idx < 2 ? 0.095 : 0.11, now + idx * 0.035 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.55);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.035);
      osc.stop(now + idx * 0.035 + 0.58);
    });
  }

  public playGoblinSpawn() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    // Mischievous golden coin cascade giggle
    [987.77, 1318.51, 1567.98, 1975.53, 2637.02].forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + idx * 0.045);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.13, now + idx * 0.045);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.28);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.3);
    });
  }

  public playError() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const out = this.createOut(ctx, 0);
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.linearRampToValueAtTime(110, now + 0.14);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);
    osc.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.16);
  }
}

export const sound = new SoundManager();
