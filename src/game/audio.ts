// Web Audio API Layered Dark Gothic BGM & High-Craft Combat/Loot SFX Engine
// Features:
// - 4-stem lookahead-scheduled dynamic BGM (Sanctuary / Wild / Combat Intensity / Boss & Rage)
// - Smooth crossfades + subtle cathedral feedback delay bus
// - Per-rarity ARPG loot drop chimes (normal -> divine gong & celestial arpeggio)
// - Distinct class skill SFX (sword, arcane thunder, vampire, bow, dual guns, necro summon/corpse blast/scythe)
// - Boss-kill bullet-time time-dilation audio drop & legendary unique passive proc stings

import type { ItemQuality } from './types';

export type BgmTrack = 'none' | 'sanctuary' | 'wild' | 'boss';

export interface BgmContext {
  track: BgmTrack;
  inCombat?: boolean;
  bossEnraged?: boolean;
}

const AUDIO_PREFS_KEY = 'moyu_audio_prefs_v1';

interface AudioPrefs {
  muted?: boolean;
  bgmMuted?: boolean;
  dynamicBgm?: boolean;
  sfxVolume?: number;
  bgmVolume?: number;
  hapticsEnabled?: boolean;
}

class SoundManager {
  private ctx: AudioContext | null = null;
  private sfxBus: GainNode | null = null;
  private bgmBus: GainNode | null = null;
  private reverbSend: GainNode | null = null;

  // 4 independent layered BGM stem gain buses for seamless musical crossfading
  private sanctuaryStem: GainNode | null = null;
  private wildStem: GainNode | null = null;
  private combatStem: GainNode | null = null;
  private bossStem: GainNode | null = null;

  private noiseBuf: AudioBuffer | null = null;
  private lastPlayed = new Map<string, number>();

  public muted = false;
  public bgmMuted = false;
  public dynamicBgm = true;
  public hapticsEnabled = true;
  public sfxVolume = 0.85;
  public bgmVolume = 0.62;

  private currentTrack: BgmTrack = 'none';
  private inCombat = false;
  private bossEnraged = false;
  private bgmTimer: number | null = null;
  private nextStepTime = 0;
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
      if (typeof prefs.dynamicBgm === 'boolean') this.dynamicBgm = prefs.dynamicBgm;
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
        dynamicBgm: this.dynamicBgm,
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
    // Transparent master soft-limiter prevents clipping during dense ARPG bursts
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -11;
    limiter.knee.value = 22;
    limiter.ratio.value = 4.5;
    limiter.attack.value = 0.004;
    limiter.release.value = 0.16;
    limiter.connect(ctx.destination);

    const sfx = ctx.createGain();
    sfx.gain.value = this.muted ? 0 : this.sfxVolume;
    sfx.connect(limiter);

    const bgm = ctx.createGain();
    bgm.gain.value = this.bgmMuted ? 0 : this.bgmVolume;
    bgm.connect(limiter);

    // Subtle Gothic cathedral echo send for warm musical ambience
    const reverbSend = ctx.createGain();
    reverbSend.gain.value = 0.26;
    const delay = ctx.createDelay(0.6);
    delay.delayTime.value = 0.27;
    const fb = ctx.createGain();
    fb.gain.value = 0.28;
    const damp = ctx.createBiquadFilter();
    damp.type = 'lowpass';
    damp.frequency.value = 1450;
    reverbSend.connect(delay);
    delay.connect(damp);
    damp.connect(fb);
    fb.connect(delay);
    damp.connect(bgm);

    const makeStem = () => {
      const g = ctx.createGain();
      g.gain.value = 0;
      g.connect(bgm);
      g.connect(reverbSend);
      return g;
    };

    this.sanctuaryStem = makeStem();
    this.wildStem = makeStem();
    this.combatStem = makeStem();
    this.bossStem = makeStem();
    this.sfxBus = sfx;
    this.bgmBus = bgm;
    this.reverbSend = reverbSend;

    // Reusable 1.2s white noise buffer (zero per-hit allocation)
    const len = Math.floor(ctx.sampleRate * 1.2);
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    this.noiseBuf = buf;

    this.applyStemMix(true);
  }

  private ensureSfxCtx(): AudioContext | null {
    if (this.muted || this.sfxVolume <= 0.001) return null;
    return this.ensureCtx();
  }

  private get sfxOut(): AudioNode {
    return this.sfxBus || this.ctx!.destination;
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
      this.applyStemMix(true);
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

  public toggleDynamicBgm(): boolean {
    this.dynamicBgm = !this.dynamicBgm;
    this.applyStemMix(false);
    this.savePrefs();
    return this.dynamicBgm;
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
      // ignore unsupported vibration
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
      this.applyStemMix(false);
      this.startBgmLoop();
    }
    this.savePrefs();
    return this.bgmMuted;
  }

  public setBgmTrack(track: BgmTrack) {
    this.setBgmContext({ track, inCombat: this.inCombat, bossEnraged: this.bossEnraged });
  }

  public setBgmContext(context: BgmContext) {
    const trackChanged = this.currentTrack !== context.track;
    const combatChanged = context.inCombat !== undefined && this.inCombat !== context.inCombat;
    const rageChanged = context.bossEnraged !== undefined && this.bossEnraged !== context.bossEnraged;
    this.currentTrack = context.track;
    if (context.inCombat !== undefined) this.inCombat = context.inCombat;
    if (context.bossEnraged !== undefined) this.bossEnraged = context.bossEnraged;

    if (this.currentTrack === 'none') {
      this.stopBgmLoop();
      return;
    }

    if (trackChanged || combatChanged || rageChanged) {
      this.applyStemMix(false);
    }

    if (!this.bgmMuted && this.ctx && this.ctx.state === 'running' && this.bgmTimer === null) {
      this.startBgmLoop();
    }
  }

  private applyStemMix(immediate: boolean) {
    if (!this.ctx || !this.sanctuaryStem || !this.wildStem || !this.combatStem || !this.bossStem) return;
    const now = this.ctx.currentTime;
    const tc = immediate ? 0.02 : 0.45;
    const isSanc = this.currentTrack === 'sanctuary';
    const isWild = this.currentTrack === 'wild';
    const isBoss = this.currentTrack === 'boss';

    const sancTarget = isSanc ? 1.0 : 0.0;
    const wildTarget = isWild ? 1.0 : isBoss ? 0.42 : 0.0;
    const combatTarget = !this.dynamicBgm
      ? isWild || isBoss
        ? 0.55
        : 0
      : isBoss
      ? 0.92
      : isWild && this.inCombat
      ? 0.88
      : 0.0;
    const bossTarget = isBoss ? (this.bossEnraged ? 1.15 : 0.92) : 0.0;

    this.sanctuaryStem.gain.setTargetAtTime(sancTarget, now, tc);
    this.wildStem.gain.setTargetAtTime(wildTarget, now, tc);
    this.combatStem.gain.setTargetAtTime(combatTarget, now, tc);
    this.bossStem.gain.setTargetAtTime(bossTarget, now, tc);
  }

  private stopBgmLoop() {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
  }

  private startBgmLoop() {
    this.stopBgmLoop();
    if (this.bgmMuted || this.currentTrack === 'none' || !this.ctx) return;

    // Lookahead scheduler at 16th-note resolution (106 BPM -> ~0.1415s per 16th)
    this.nextStepTime = this.ctx.currentTime + 0.04;
    this.scheduleBgmWindow();
    this.bgmTimer = window.setInterval(() => {
      if (this.bgmMuted || !this.ctx || this.ctx.state !== 'running') return;
      this.scheduleBgmWindow();
    }, 50);
  }

  private scheduleBgmWindow() {
    const ctx = this.ctx;
    if (!ctx || this.bgmVolume <= 0.001) return;
    const stepDur = this.currentTrack === 'boss' && this.bossEnraged ? 0.13 : 0.145;
    const horizon = ctx.currentTime + 0.18;
    // Prevent catch-up flood after tab backgrounding
    if (this.nextStepTime < ctx.currentTime - 0.3) {
      this.nextStepTime = ctx.currentTime + 0.04;
    }
    while (this.nextStepTime < horizon) {
      this.scheduleStep(this.bgmStep++, this.nextStepTime, stepDur);
      this.nextStepTime += stepDur;
    }
  }

  private scheduleStep(step: number, t: number, stepDur: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const bar = Math.floor(step / 16) % 4;
    const s = step % 16;

    // Shared harmonic progression in D Minor / Dorian so all 4 layers blend harmoniously!
    // Bar 0: Dm (D3 F3 A3) | Bar 1: Bb (Bb2 D3 F3) | Bar 2: C (C3 E3 G3) | Bar 3: A7/Am (A2 C#3/C3 E3)
    const chords = [
      [146.83, 174.61, 220.0, 293.66],
      [116.54, 146.83, 174.61, 233.08],
      [130.81, 164.81, 196.0, 261.63],
      [110.0, 138.59, 164.81, 220.0],
    ];
    const chord = chords[bar];

    // ---- LAYER 1: SANCTUARY (Cathedral organ pad + celestial harp arpeggios) ----
    if (this.sanctuaryStem && (this.currentTrack === 'sanctuary' || this.sanctuaryStem.gain.value > 0.01)) {
      if (s === 0) {
        chord.slice(0, 3).forEach((freq) => {
          const osc = ctx.createOscillator();
          osc.type = 'triangle';
          osc.frequency.setValueAtTime(freq, t);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = 540;
          const g = ctx.createGain();
          g.gain.setValueAtTime(0.0008, t);
          g.gain.linearRampToValueAtTime(0.022, t + 0.35);
          g.gain.linearRampToValueAtTime(0.015, t + stepDur * 14);
          g.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 16.5);
          osc.connect(lp);
          lp.connect(g);
          g.connect(this.sanctuaryStem!);
          osc.start(t);
          osc.stop(t + stepDur * 17);
        });
      }
      if (s % 4 === 0) {
        const idx = (s / 4) % chord.length;
        const harpFreq = chord[idx] * (s === 12 ? 2 : 1);
        const harp = ctx.createOscillator();
        harp.type = 'sine';
        harp.frequency.setValueAtTime(harpFreq, t);
        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.022, t);
        hg.gain.exponentialRampToValueAtTime(0.0008, t + 0.95);
        harp.connect(hg);
        hg.connect(this.sanctuaryStem);
        harp.start(t);
        harp.stop(t + 1.0);
      }
    }

    // ---- LAYER 2: WILD EXPLORATION (Cello bassline + frame drum + eerie gothic melody) ----
    if (this.wildStem && (this.currentTrack === 'wild' || this.currentTrack === 'boss' || this.wildStem.gain.value > 0.01)) {
      if (s % 2 === 0) {
        const root = chord[0] * 0.5;
        const note = s === 6 || s === 14 ? root * 1.122 : s === 10 ? root * 1.498 : root;
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(note, t);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 320;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.028, t);
        g.gain.exponentialRampToValueAtTime(0.001, t + stepDur * 1.85);
        osc.connect(lp);
        lp.connect(g);
        g.connect(this.wildStem);
        osc.start(t);
        osc.stop(t + stepDur * 1.95);
      }
      if (s === 0 || s === 8) {
        this.playSoftDrum(ctx, this.wildStem, t, s === 0 ? 74 : 62, s === 0 ? 0.044 : 0.028);
      }
      if (s === 2 || s === 10) {
        const melody = [293.66, 349.23, 329.63, 261.63, 293.66, 220.0, 261.63, 277.18];
        const mFreq = melody[(bar * 2 + (s === 10 ? 1 : 0)) % melody.length];
        const lead = ctx.createOscillator();
        lead.type = 'triangle';
        lead.frequency.setValueAtTime(mFreq, t);
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 1100;
        const lg = ctx.createGain();
        lg.gain.setValueAtTime(0.001, t);
        lg.gain.linearRampToValueAtTime(0.018, t + 0.05);
        lg.gain.exponentialRampToValueAtTime(0.0008, t + 0.65);
        lead.connect(lp);
        lp.connect(lg);
        lg.connect(this.wildStem);
        lead.start(t);
        lead.stop(t + 0.7);
      }
    }

    // ---- LAYER 3: COMBAT INTENSITY (Swelling staccato strings + crisp dark percussion) ----
    if (this.combatStem && (this.inCombat || this.currentTrack === 'boss' || this.combatStem.gain.value > 0.01)) {
      // Crisp 16th-note metallic shaker / hi-hat pulse
      if (this.noiseBuf && (s % 2 === 1 || s === 0 || s === 8)) {
        const ns = ctx.createBufferSource();
        ns.buffer = this.noiseBuf;
        const hp = ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 5200;
        const ng = ctx.createGain();
        const peak = s === 4 || s === 12 ? 0.022 : 0.01;
        ng.gain.setValueAtTime(peak, t);
        ng.gain.exponentialRampToValueAtTime(0.0008, t + 0.045);
        ns.connect(hp);
        hp.connect(ng);
        ng.connect(this.combatStem);
        ns.start(t, Math.random() * 0.5, 0.05);
      }
      // Urgent staccato dark string ostinato
      if (s % 2 === 0) {
        const arpIdx = [0, 2, 1, 3, 2, 1, 3, 2][(s / 2) % 8];
        const freq = chord[arpIdx] * (s >= 8 ? 2 : 1);
        const st = ctx.createOscillator();
        st.type = 'sawtooth';
        st.frequency.setValueAtTime(freq, t);
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 980;
        bp.Q.value = 1.4;
        const sg = ctx.createGain();
        sg.gain.setValueAtTime(0.016, t);
        sg.gain.exponentialRampToValueAtTime(0.0008, t + stepDur * 1.3);
        st.connect(bp);
        bp.connect(sg);
        sg.connect(this.combatStem);
        st.start(t);
        st.stop(t + stepDur * 1.4);
      }
      if (s === 4 || s === 12) {
        this.playSoftDrum(ctx, this.combatStem, t, 118, 0.032);
      }
    }

    // ---- LAYER 4: BOSS TENSION & RAGE (War drums + dark brass + gothic choir stabs) ----
    if (this.bossStem && (this.currentTrack === 'boss' || this.bossStem.gain.value > 0.01)) {
      if (s === 0 || s === 3 || s === 6 || s === 8 || s === 12 || (this.bossEnraged && s === 14)) {
        const heavy = s === 0 || s === 8;
        this.playSoftDrum(ctx, this.bossStem, t, heavy ? 96 : 70, heavy ? 0.068 : 0.042);
      }
      // Dark brass fifths / tritone tension when enraged
      if (s === 0 || (this.bossEnraged && s === 8)) {
        const hornFreq = chord[0] * (this.bossEnraged && s === 8 ? 1.414 : 1.0);
        [hornFreq, hornFreq * 1.5].forEach((f, idx) => {
          const br = ctx.createOscillator();
          br.type = 'sawtooth';
          br.frequency.setValueAtTime(f, t);
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.setValueAtTime(this.bossEnraged ? 1250 : 880, t);
          lp.frequency.exponentialRampToValueAtTime(260, t + 0.55);
          const bg = ctx.createGain();
          bg.gain.setValueAtTime(0.001, t);
          bg.gain.linearRampToValueAtTime(idx === 0 ? 0.03 : 0.018, t + 0.04);
          bg.gain.exponentialRampToValueAtTime(0.0008, t + 0.62);
          br.connect(lp);
          lp.connect(bg);
          bg.connect(this.bossStem!);
          br.start(t);
          br.stop(t + 0.65);
        });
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

  // ==================== FINE-TUNED COMBAT, SKILL & LOOT SFX ====================

  public playSlash(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('slash', 52)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.07);
    const dur = heavy ? 0.16 : 0.095;

    if (this.noiseBuf) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      noise.loop = true;

      const filter = ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime((heavy ? 980 : 1480) * j, now);
      filter.frequency.exponentialRampToValueAtTime(heavy ? 240 : 420, now + dur);
      filter.Q.value = 1.65;

      const gain = ctx.createGain();
      gain.gain.setValueAtTime(heavy ? 0.18 : 0.105, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);

      noise.connect(filter);
      filter.connect(gain);
      gain.connect(out);
      noise.start(now, Math.random() * 0.5, dur + 0.01);
    }

    // Steel harmonic glint + low-mid body
    const body = ctx.createOscillator();
    body.type = 'sine';
    body.frequency.setValueAtTime((heavy ? 165 : 195) * j, now);
    body.frequency.exponentialRampToValueAtTime(heavy ? 46 : 68, now + (heavy ? 0.11 : 0.055));
    const bg = ctx.createGain();
    bg.gain.setValueAtTime(heavy ? 0.12 : 0.065, now);
    bg.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.12 : 0.06));
    body.connect(bg);
    bg.connect(out);
    body.start(now);
    body.stop(now + 0.13);

    if (heavy) {
      const ring = ctx.createOscillator();
      ring.type = 'triangle';
      ring.frequency.setValueAtTime(1680 * j, now);
      ring.frequency.exponentialRampToValueAtTime(920, now + 0.11);
      const rg = ctx.createGain();
      rg.gain.setValueAtTime(0.035, now);
      rg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      ring.connect(rg);
      rg.connect(out);
      ring.start(now);
      ring.stop(now + 0.13);
    }
  }

  public playCritSparkle() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('crit', 120)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.05);
    [1480, 2217].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f * j, now + idx * 0.018);
      osc.frequency.exponentialRampToValueAtTime(f * 1.28, now + idx * 0.018 + 0.08);
      const g = ctx.createGain();
      g.gain.setValueAtTime(idx === 0 ? 0.05 : 0.032, now + idx * 0.018);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.018 + 0.095);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.018);
      osc.stop(now + idx * 0.018 + 0.105);
    });
  }

  public playSoftImpact(heavy = false) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('impact', heavy ? 110 : 210)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(heavy ? 128 : 108, now);
    osc.frequency.exponentialRampToValueAtTime(36, now + (heavy ? 0.12 : 0.075));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.15 : 0.085, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.13 : 0.085));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public playDash() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(540, now);
    osc.frequency.exponentialRampToValueAtTime(150, now + 0.14);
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
      lp.frequency.value = 540;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.095, now + idx * 0.08);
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
    if (!ctx || !this.canPlay('thunder', 65)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(280 * this.jitter(0.05), now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.26);

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.setValueAtTime(1020, now);
    lp.frequency.exponentialRampToValueAtTime(180, now + 0.27);

    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.16, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);

    osc.connect(lp);
    lp.connect(gain);
    gain.connect(out);
    osc.start(now);
    osc.stop(now + 0.29);

    // High-voltage crackle spark
    if (this.noiseBuf) {
      const ns = ctx.createBufferSource();
      ns.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(3200, now);
      bp.frequency.exponentialRampToValueAtTime(780, now + 0.16);
      bp.Q.value = 1.8;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.11, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.17);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      ns.start(now, Math.random() * 0.4, 0.18);
    }

    this.playSlash(true);
  }

  /** Necromancer: subterranean bone rattle + hollow spectral rising fifth. */
  public playNecroSummon() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('necro_summon', 120)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // 3 quick crisp bone-clatter transients
    if (this.noiseBuf) {
      [0, 0.055, 0.11].forEach((offset, idx) => {
        const ns = ctx.createBufferSource();
        ns.buffer = this.noiseBuf!;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1750 + idx * 320;
        bp.Q.value = 4.2;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.12, now + offset);
        ng.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.045);
        ns.connect(bp);
        bp.connect(ng);
        ng.connect(out);
        ns.start(now + offset, Math.random() * 0.5, 0.05);
      });
    }

    // Hollow ghostly rising fifth (D3 -> A3 -> F4)
    [146.83, 220.0, 349.23].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f * 0.94, now + idx * 0.045);
      osc.frequency.exponentialRampToValueAtTime(f * 1.04, now + idx * 0.045 + 0.34);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 920;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.045);
      g.gain.linearRampToValueAtTime(0.085, now + idx * 0.045 + 0.04);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.045 + 0.38);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.045);
      osc.stop(now + idx * 0.045 + 0.4);
    });
  }

  /** Necromancer: dark implosion + meaty sub-bass corpse detonation + bone shatter. */
  public playCorpseExplosion(chainIdx = 0) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('corpse_blast', 65)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const pitchBoost = 1 + Math.min(4, chainIdx) * 0.07;

    // Punchy necromantic sub-bass blast
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(145 * pitchBoost, now);
    sub.frequency.exponentialRampToValueAtTime(30, now + 0.28);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.22, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.32);

    // Spectral flame burst + bone crackle
    if (this.noiseBuf) {
      const ns = ctx.createBufferSource();
      ns.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(1600 * pitchBoost, now);
      bp.frequency.exponentialRampToValueAtTime(260, now + 0.24);
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(0.18, now);
      ng.gain.exponentialRampToValueAtTime(0.001, now + 0.26);
      ns.connect(bp);
      bp.connect(ng);
      ng.connect(out);
      ns.start(now, Math.random() * 0.5, 0.28);
    }
  }

  /** Necromancer: sweeping spectral scythe wind & eerie metallic ring. */
  public playSoulScythe() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('soul_scythe', 80)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    const ring = ctx.createOscillator();
    ring.type = 'triangle';
    ring.frequency.setValueAtTime(620, now);
    ring.frequency.exponentialRampToValueAtTime(290, now + 0.26);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.11, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    ring.connect(g);
    g.connect(out);
    ring.start(now);
    ring.stop(now + 0.3);

    this.playSlash(true);
  }

  /** Signature feedback sting for Legendary/Mythic unique equipment passive triggers. */
  public playUniqueProc(kind: 'lightning' | 'shield' | 'burst' | 'harvest') {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay(`unique_${kind}`, 160)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    if (kind === 'shield') {
      [587.33, 880, 1174.66].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(f, now + idx * 0.035);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.11, now + idx * 0.035);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.035 + 0.35);
        osc.connect(g);
        g.connect(out);
        osc.start(now + idx * 0.035);
        osc.stop(now + idx * 0.035 + 0.38);
      });
      return;
    }

    if (kind === 'harvest') {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.exponentialRampToValueAtTime(1318.5, now + 0.14);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.075, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.2);
      return;
    }

    if (kind === 'lightning') {
      const osc = ctx.createOscillator();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(980, now);
      osc.frequency.exponentialRampToValueAtTime(240, now + 0.14);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 1800;
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.09, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      osc.connect(lp);
      lp.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.17);
      return;
    }

    // burst
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(340, now);
    osc.frequency.exponentialRampToValueAtTime(72, now + 0.18);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.13, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.21);
  }

  /** Dramatic cinematic bullet-time drop & triumphant resonance on Boss Kill! */
  public playBossKillSlowMo() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    // 1. Sub-bass time-dilation dive (115Hz -> 26Hz over 0.9s)
    const drop = ctx.createOscillator();
    drop.type = 'sine';
    drop.frequency.setValueAtTime(115, now);
    drop.frequency.exponentialRampToValueAtTime(26, now + 0.92);
    const dg = ctx.createGain();
    dg.gain.setValueAtTime(0.24, now);
    dg.gain.exponentialRampToValueAtTime(0.001, now + 1.05);
    drop.connect(dg);
    dg.connect(out);
    drop.start(now);
    drop.stop(now + 1.1);

    // 2. Ethereal crystalline shockwave shimmer
    [587.33, 880, 1174.66, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = idx % 2 === 0 ? 'triangle' : 'sine';
      osc.frequency.setValueAtTime(f, now + 0.08 + idx * 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + 0.08 + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.095, now + 0.14 + idx * 0.06);
      g.gain.exponentialRampToValueAtTime(0.0008, now + 1.35);
      osc.connect(g);
      g.connect(out);
      osc.start(now + 0.08 + idx * 0.06);
      osc.stop(now + 1.4);
    });
  }

  /** Rarity-stratified ARPG loot drop chimes (Normal -> Divine Legendary Gong!). */
  public playLootDrop(quality: ItemQuality) {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay(`loot_${quality}`, quality === 'divine' ? 120 : 90)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;

    if (quality === 'divine') {
      // Iconic ARPG Legendary Beam Gong + Golden Celestial Arpeggio
      const gong = ctx.createOscillator();
      gong.type = 'triangle';
      gong.frequency.setValueAtTime(146.83, now);
      gong.frequency.exponentialRampToValueAtTime(138, now + 1.1);
      const gg = ctx.createGain();
      gg.gain.setValueAtTime(0.18, now);
      gg.gain.exponentialRampToValueAtTime(0.001, now + 1.25);
      gong.connect(gg);
      gg.connect(out);
      gong.start(now);
      gong.stop(now + 1.3);

      [1174.66, 1479.98, 1760.0, 2349.32, 2959.96].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.055);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.001, now + idx * 0.055);
        g.gain.linearRampToValueAtTime(0.14, now + idx * 0.055 + 0.012);
        g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.055 + 0.65);
        osc.connect(g);
        g.connect(out);
        osc.start(now + idx * 0.055);
        osc.stop(now + idx * 0.055 + 0.7);
      });
      return;
    }

    if (quality === 'elite') {
      [1046.5, 1318.51, 1567.98, 2093.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.12, now + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.05 + 0.42);
        osc.connect(g);
        g.connect(out);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.45);
      });
      return;
    }

    if (quality === 'superior') {
      [1174.66, 1760.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.05);
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.095, now + idx * 0.05);
        g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.05 + 0.24);
        osc.connect(g);
        g.connect(out);
        osc.start(now + idx * 0.05);
        osc.stop(now + idx * 0.05 + 0.26);
      });
      return;
    }

    // normal / good
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime((quality === 'good' ? 1318.5 : 1046.5) * this.jitter(0.05), now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.065, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.15);
  }

  public playGemDrop(rare = false) {
    this.playLootDrop(rare ? 'divine' : 'superior');
  }

  public playPickup() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('pickup', 42)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.05);
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(760 * j, now);
    osc.frequency.exponentialRampToValueAtTime(1280 * j, now + 0.07);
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
      filter.frequency.setValueAtTime(920, now);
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
    this.playLootDrop('divine');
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
    filter.frequency.value = 340;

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
    if (!ctx || !this.canPlay('arrow', 48)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.05);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime((heavy ? 360 : 480) * j, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 115 : 165, now + (heavy ? 0.14 : 0.08));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.125 : 0.082, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.16 : 0.095));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.17 : 0.1));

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
    if (!ctx || !this.canPlay('gun', heavy ? 68 : 38)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const j = this.jitter(0.06);

    const osc = ctx.createOscillator();
    osc.type = heavy ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime((heavy ? 188 : 295) * j, now);
    osc.frequency.exponentialRampToValueAtTime(heavy ? 35 : 58, now + (heavy ? 0.22 : 0.09));
    const g = ctx.createGain();
    g.gain.setValueAtTime(heavy ? 0.165 : 0.105, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + (heavy ? 0.25 : 0.11));
    osc.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + (heavy ? 0.26 : 0.12));

    if (this.noiseBuf) {
      const noise = ctx.createBufferSource();
      noise.buffer = this.noiseBuf;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.setValueAtTime(heavy ? 1240 : 2150, now);
      bp.frequency.exponentialRampToValueAtTime(420, now + (heavy ? 0.18 : 0.08));
      bp.Q.value = 1.1;
      const ng = ctx.createGain();
      ng.gain.setValueAtTime(heavy ? 0.145 : 0.092, now);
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

  /** Metallic armor-shatter + triumphant chord when BOSS stagger bar breaks! */
  public playBossBreak() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [1318.5, 987.77, 739.99, 587.33].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, now + idx * 0.028);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now + idx * 0.028);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.028 + 0.36);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.028);
      osc.stop(now + idx * 0.028 + 0.38);
    });
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(120, now);
    sub.frequency.exponentialRampToValueAtTime(34, now + 0.28);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.2, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.32);
  }

  /** Ethereal blessing chime when activating a field Shrine or Secret Chest. */
  public playShrineActivate() {
    const ctx = this.ensureSfxCtx();
    if (!ctx) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [440, 587.33, 880, 1174.66].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.06);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.001, now + idx * 0.06);
      g.gain.linearRampToValueAtTime(0.12, now + idx * 0.06 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0008, now + idx * 0.06 + 0.55);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.06);
      osc.stop(now + idx * 0.06 + 0.58);
    });
  }

  /** Heavy metallic steel cleave + sub-thump when a Boss lands a physical melee strike. */
  public playBossHeavySlash() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('boss_slash', 120)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(52, now + 0.19);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, now);
    filter.frequency.exponentialRampToValueAtTime(220, now + 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.22);
    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.24);
  }

  /** Air-rending bandpass sweep when a Boss executes a high-speed dash charge. */
  public playBossDashWhoosh() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('boss_dash', 160)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(420, now + 0.09);
    osc.frequency.exponentialRampToValueAtTime(70, now + 0.28);
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(650, now);
    filter.Q.value = 1.8;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.01, now);
    g.gain.linearRampToValueAtTime(0.2, now + 0.06);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(now);
    osc.stop(now + 0.32);
  }

  /** Seismic sub-bass impact when a Boss lands a leap slam / AoE detonation. */
  public playBossLeapSlam() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('boss_slam', 180)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    const sub = ctx.createOscillator();
    sub.type = 'sine';
    sub.frequency.setValueAtTime(105, now);
    sub.frequency.exponentialRampToValueAtTime(28, now + 0.34);
    const sg = ctx.createGain();
    sg.gain.setValueAtTime(0.26, now);
    sg.gain.exponentialRampToValueAtTime(0.001, now + 0.36);
    sub.connect(sg);
    sg.connect(out);
    sub.start(now);
    sub.stop(now + 0.38);

    const crack = ctx.createOscillator();
    crack.type = 'square';
    crack.frequency.setValueAtTime(190, now);
    crack.frequency.exponentialRampToValueAtTime(46, now + 0.14);
    const cg = ctx.createGain();
    cg.gain.setValueAtTime(0.11, now);
    cg.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    crack.connect(cg);
    cg.connect(out);
    crack.start(now);
    crack.stop(now + 0.18);
  }

  /** Resonant guttural roar when a Boss enters Phase 2 Rage. */
  public playBossRageRoar() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('boss_roar', 400)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [92, 138].forEach((baseFreq, i) => {
      const osc = ctx.createOscillator();
      osc.type = i === 0 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(baseFreq * 0.85, now);
      osc.frequency.linearRampToValueAtTime(baseFreq * 1.35, now + 0.18);
      osc.frequency.exponentialRampToValueAtTime(baseFreq * 0.55, now + 0.64);
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(900, now);
      filter.frequency.exponentialRampToValueAtTime(240, now + 0.62);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.01, now);
      g.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.1, now + 0.1);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.66);
      osc.connect(filter);
      filter.connect(g);
      g.connect(out);
      osc.start(now);
      osc.stop(now + 0.68);
    });
  }

  /** Crisp golden harmonic chime when triggering Perfect Dodge counter-window! */
  public playPerfectDodge() {
    const ctx = this.ensureSfxCtx();
    if (!ctx || !this.canPlay('perfect_dodge', 120)) return;
    const out = this.sfxOut;
    const now = ctx.currentTime;
    [880, 1318.5, 1760].forEach((f, idx) => {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(f, now + idx * 0.032);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.14, now + idx * 0.032);
      g.gain.exponentialRampToValueAtTime(0.001, now + idx * 0.032 + 0.32);
      osc.connect(g);
      g.connect(out);
      osc.start(now + idx * 0.032);
      osc.stop(now + idx * 0.032 + 0.34);
    });
  }
}

export const sound = new SoundManager();
