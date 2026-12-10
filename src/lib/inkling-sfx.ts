import { studioAudioBus } from "./studio-audio-bus";

/**
 * Pure Web Audio API procedural sound effects synthesizer for Inkling.
 * Zero external audio assets — generates tactile dry-paper pencil scratches,
 * a warm magical Wake Up chime, and soft cartoon-pop footsteps.
 */
export class InklingSfx {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private muted = false;

  // Continuous filtered-noise pencil scratch synth
  private noiseBuffer: AudioBuffer | null = null;
  private scratchSource: AudioBufferSourceNode | null = null;
  private scratchBandpass: BiquadFilterNode | null = null;
  private scratchHighpass: BiquadFilterNode | null = null;
  private scratchGain: GainNode | null = null;
  private scratchIdleTimer: number | null = null;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (this.masterGain && this.ctx) {
      const now = this.ctx.currentTime;
      this.masterGain.gain.cancelScheduledValues(now);
      this.masterGain.gain.setTargetAtTime(muted ? 0 : 1, now, 0.015);
    }
    if (muted) {
      this.stopScratch();
    }
  }

  private ensureContext(): AudioContext | null {
    const ctx = studioAudioBus.ensureContext();
    const busOut = studioAudioBus.getMasterOutput();
    if (!ctx || !busOut) return null;

    if (this.ctx !== ctx || !this.masterGain) {
      this.ctx = ctx;
      this.masterGain = ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : 1;
      this.masterGain.connect(busOut);
      this.noiseBuffer = this.createPaperNoiseBuffer(ctx);
      this.scratchSource = null;
    }

    if (ctx.state === "suspended") {
      void ctx.resume();
    }
    return ctx;
  }

  /**
   * Generates a 2-second loopable soft pink-ish paper grain noise buffer.
   */
  private createPaperNoiseBuffer(ctx: AudioContext): AudioBuffer {
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);

    // Subtle Paul Kellet pink-noise approximation for warm organic paper texture
    let b0 = 0;
    let b1 = 0;
    let b2 = 0;
    let b3 = 0;
    let b4 = 0;
    let b5 = 0;
    let b6 = 0;
    for (let i = 0; i < length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99886 * b0 + white * 0.0555179;
      b1 = 0.99332 * b1 + white * 0.0750759;
      b2 = 0.96900 * b2 + white * 0.1538520;
      b3 = 0.86650 * b3 + white * 0.3104856;
      b4 = 0.55000 * b4 + white * 0.5329522;
      b5 = -0.7616 * b5 - white * 0.0168980;
      const pink = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.06;
      b6 = white * 0.115926;
      // Blend tiny high-frequency dry-paper grit
      data[i] = Math.max(-1, Math.min(1, pink * 0.72 + white * 0.16));
    }
    return buffer;
  }

  private ensureScratchGraph(ctx: AudioContext): void {
    if (this.scratchSource || !this.masterGain || !this.noiseBuffer) return;

    const source = ctx.createBufferSource();
    source.buffer = this.noiseBuffer;
    source.loop = true;

    const highpass = ctx.createBiquadFilter();
    highpass.type = "highpass";
    highpass.frequency.value = 950;

    const bandpass = ctx.createBiquadFilter();
    bandpass.type = "bandpass";
    bandpass.frequency.value = 3100;
    bandpass.Q.value = 1.6;

    const gain = ctx.createGain();
    gain.gain.value = 0;

    source.connect(highpass);
    highpass.connect(bandpass);
    bandpass.connect(gain);
    gain.connect(this.masterGain);
    source.start();

    this.scratchSource = source;
    this.scratchHighpass = highpass;
    this.scratchBandpass = bandpass;
    this.scratchGain = gain;
  }

  /**
   * Modulates the soft dry-paper pencil/nib scratch according to stroke velocity (px/ms).
   */
  public updateScratch(velocity: number, isEraser = false): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    this.ensureScratchGraph(ctx);
    if (!this.scratchGain || !this.scratchBandpass || !this.scratchHighpass) {
      return;
    }

    const now = ctx.currentTime;
    const clampedVel = Math.max(0, Math.min(2.6, velocity));
    const norm = Math.min(1, clampedVel / 1.8);

    // Subtle dry-paper graphite/nib rustle — crisp for pen, warmer muffled rub for eraser
    const targetFreq = isEraser
      ? 920 + norm * 420
      : 2650 + norm * 1700 + (Math.random() - 0.5) * 140;
    const targetHp = isEraser ? 320 : 1050;
    const targetGain = isEraser
      ? 0.012 + norm * 0.032
      : 0.008 + Math.pow(norm, 0.75) * 0.036;

    this.scratchHighpass.frequency.setTargetAtTime(targetHp, now, 0.02);
    this.scratchBandpass.frequency.setTargetAtTime(targetFreq, now, 0.018);
    this.scratchGain.gain.setTargetAtTime(targetGain, now, 0.014);

    // Auto-fade scratch to silence if pointer pauses mid-stroke
    if (this.scratchIdleTimer !== null) {
      window.clearTimeout(this.scratchIdleTimer);
    }
    this.scratchIdleTimer = window.setTimeout(() => {
      this.scratchIdleTimer = null;
      this.stopScratch();
    }, 75);
  }

  public stopScratch(): void {
    if (this.scratchIdleTimer !== null) {
      window.clearTimeout(this.scratchIdleTimer);
      this.scratchIdleTimer = null;
    }
    if (!this.ctx || !this.scratchGain) return;
    const now = this.ctx.currentTime;
    this.scratchGain.gain.cancelScheduledValues(now);
    this.scratchGain.gain.setTargetAtTime(0, now, 0.022);
  }

  /**
   * Warm crystalline pentatonic shimmer chime when clicking "Wake Up ✨".
   */
  public playWakeUpChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    // Sparkling major-9th celesta-like arpeggio: G5, B5, D6, F#6, A6
    const notes = [783.99, 987.77, 1174.66, 1479.98, 1760.0];

    notes.forEach((freq, i) => {
      const start = now + i * 0.052;
      const osc = ctx.createOscillator();
      const overtone = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      overtone.type = "triangle";
      overtone.frequency.setValueAtTime(freq * 2, start);

      const overtoneGain = ctx.createGain();
      overtoneGain.gain.setValueAtTime(0.16, start);

      const peak = 0.055 - i * 0.004;
      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(peak, start + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.52);

      osc.connect(env);
      overtone.connect(overtoneGain);
      overtoneGain.connect(env);
      env.connect(this.masterGain!);

      osc.start(start);
      overtone.start(start);
      osc.stop(start + 0.56);
      overtone.stop(start + 0.56);
    });
  }

  /**
   * Soft warm two-note settle chime when Inkling goes back to sleep.
   */
  public playSleepChime(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const notes = [783.99, 587.33]; // G5 -> D5 gentle sigh

    notes.forEach((freq, i) => {
      const start = now + i * 0.08;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();

      osc.type = "sine";
      osc.frequency.setValueAtTime(freq, start);

      env.gain.setValueAtTime(0.0001, start);
      env.gain.linearRampToValueAtTime(0.04, start + 0.014);
      env.gain.exponentialRampToValueAtTime(0.0001, start + 0.3);

      osc.connect(env);
      env.connect(this.masterGain!);
      osc.start(start);
      osc.stop(start + 0.34);
    });
  }

  /**
   * Soft rubbery cartoon-pop upward boop on hop takeoff.
   */
  public playHopTakeoff(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();

    osc.type = "sine";
    osc.frequency.setValueAtTime(220 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(430 * jitter, now + 0.068);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.055, now + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.08);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.09);
  }

  /**
   * Soft muted cartoon-pop paper footstep on hop landing.
   */
  public playHopLand(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const jitter = 0.92 + Math.random() * 0.16;

    // Tiny pitched pop thud
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(250 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(105 * jitter, now + 0.055);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.052, now + 0.006);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.072);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.08);

    // Subtle paper dust tap
    if (this.noiseBuffer) {
      const tap = ctx.createBufferSource();
      tap.buffer = this.noiseBuffer;
      const filter = ctx.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.value = 1400 * jitter;
      filter.Q.value = 1.2;

      const tapEnv = ctx.createGain();
      tapEnv.gain.setValueAtTime(0.0001, now);
      tapEnv.gain.linearRampToValueAtTime(0.025, now + 0.005);
      tapEnv.gain.exponentialRampToValueAtTime(0.0001, now + 0.048);

      tap.connect(filter);
      filter.connect(tapEnv);
      tapEnv.connect(this.masterGain);
      tap.start(now, Math.random() * 1.2, 0.06);
    }
  }

  /**
   * Cute hollow rubbery cartoon "bonk!" when Inkling hits an ink wall.
   */
  public playBonk(): void {
    if (this.muted) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.masterGain) return;

    const now = ctx.currentTime;
    const jitter = 0.94 + Math.random() * 0.12;

    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.type = "triangle";
    osc.frequency.setValueAtTime(340 * jitter, now);
    osc.frequency.exponentialRampToValueAtTime(145 * jitter, now + 0.045);
    osc.frequency.exponentialRampToValueAtTime(220 * jitter, now + 0.11);

    env.gain.setValueAtTime(0.0001, now);
    env.gain.linearRampToValueAtTime(0.085, now + 0.008);
    env.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);

    osc.connect(env);
    env.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.14);
  }

  public destroy(): void {
    this.stopScratch();
    if (this.scratchSource) {
      try {
        this.scratchSource.stop();
        this.scratchSource.disconnect();
      } catch {
        // ignore
      }
      this.scratchSource = null;
    }
    if (this.masterGain) {
      try {
        this.masterGain.disconnect();
      } catch {
        // ignore
      }
      this.masterGain = null;
    }
    this.ctx = null;
    this.scratchBandpass = null;
    this.scratchHighpass = null;
    this.scratchGain = null;
    this.noiseBuffer = null;
  }
}
