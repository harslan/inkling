/**
 * Shared Web Audio bus for Inkling so both Gemini Live 24kHz voice playback
 * and synthesized Inkling SFX route cleanly into BOTH the user's speakers
 * (`audioContext.destination`) AND a single `MediaStreamAudioDestinationNode`
 * for sample-accurate 60 FPS studio video recording.
 */
class StudioAudioBus {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private mediaDest: MediaStreamAudioDestinationNode | null = null;
  private keepAliveOsc: OscillatorNode | null = null;
  private keepAliveGain: GainNode | null = null;

  public ensureContext(): AudioContext | null {
    if (typeof window === "undefined") return null;

    if (!this.ctx || this.ctx.state === "closed") {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;

      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = 1;
      this.masterGain.connect(this.ctx.destination);

      this.mediaDest = this.ctx.createMediaStreamDestination();
      this.masterGain.connect(this.mediaDest);
    }

    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }

    return this.ctx;
  }

  public getMasterOutput(): GainNode | null {
    this.ensureContext();
    return this.masterGain;
  }

  public getCaptureAudioStream(): MediaStream | null {
    const ctx = this.ensureContext();
    if (!ctx || !this.mediaDest) return null;
    this.startKeepAlive(ctx);
    return this.mediaDest.stream;
  }

  /**
   * Feeds an inaudible -100 dB constant tone into the capture destination while recording
   * so Chrome's MediaRecorder Opus track keeps smooth timestamps during silent pauses.
   */
  private startKeepAlive(ctx: AudioContext): void {
    if (this.keepAliveOsc || !this.mediaDest) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 20;
    gain.gain.value = 0.00001;
    osc.connect(gain);
    gain.connect(this.mediaDest);
    osc.start();
    this.keepAliveOsc = osc;
    this.keepAliveGain = gain;
  }

  public stopKeepAlive(): void {
    if (this.keepAliveOsc) {
      try {
        this.keepAliveOsc.stop();
        this.keepAliveOsc.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveOsc = null;
    }
    if (this.keepAliveGain) {
      try {
        this.keepAliveGain.disconnect();
      } catch {
        // ignore
      }
      this.keepAliveGain = null;
    }
  }
}

export const studioAudioBus = new StudioAudioBus();
