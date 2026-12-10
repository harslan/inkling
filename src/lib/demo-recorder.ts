import type { DrawingTool, InkColor } from "./inkling-engine";
import type { LiveSessionStatus } from "./gemini-live";
import { studioAudioBus } from "./studio-audio-bus";

export interface DemoHudState {
  color: InkColor;
  tool: DrawingTool;
  isAwake: boolean;
  liveStatus: LiveSessionStatus;
  /** Top-center muted sans-serif pill for the human's voice prompt (Beat 5) */
  humanCaption: string | null;
  /** Bottom-center warm serif Inkling voice caption (auto-driven by Gemini outputTranscript or fallback) */
  inklingCaption: string | null;
  pointer: {
    x: number;
    y: number;
    visible: boolean;
    dragging?: boolean;
  } | null;
}

const INK_SWATCHES: InkColor[] = ["#1C1917", "#DC2626", "#2563EB", "#D97706"];

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w * 0.5, h * 0.5);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
      if (lines.length === maxLines - 1) {
        const rest = words.slice(i).join(" ");
        let trimmed = rest;
        while (
          trimmed.length > 4 &&
          ctx.measureText(`${trimmed}…`).width > maxWidth
        ) {
          trimmed = trimmed.slice(0, -1).trimEnd();
        }
        lines.push(trimmed === rest ? rest : `${trimmed}…`);
        return lines;
      }
    }
  }
  lines.push(current);
  return lines;
}

/**
 * 60 FPS Studio Demo Recorder (`?demo=1` mode).
 * Composites the HiDPI Inkling `<canvas>`, burned-in warm serif Inkling captions,
 * subtle top-center human prompt caption, minimal floating bottom ink toolbar,
 * and choreographed pen/eraser cursor into a 1920x1080 60fps canvas stream muxed
 * with the shared Web Audio studio bus (Gemini Live 24kHz voice + all SFX).
 */
export class DemoRecorder {
  private sourceCanvas: HTMLCanvasElement;
  private getHudState: () => DemoHudState;

  private compositeCanvas: HTMLCanvasElement;
  private compositeCtx: CanvasRenderingContext2D;

  private mediaRecorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private rafId: number | null = null;
  private isRecording = false;

  // Smooth fade states for both burned-in caption layers
  private humanCaptionOpacity = 0;
  private lastHumanCaption = "";
  private inklingCaptionOpacity = 0;
  private lastInklingCaption = "";

  // Native 1080p 16:9 output canvas
  private readonly outW = 1920;
  private readonly outH = 1080;

  constructor(
    sourceCanvas: HTMLCanvasElement,
    getHudState: () => DemoHudState
  ) {
    this.sourceCanvas = sourceCanvas;
    this.getHudState = getHudState;

    this.compositeCanvas = document.createElement("canvas");
    this.compositeCanvas.width = this.outW;
    this.compositeCanvas.height = this.outH;
    const ctx = this.compositeCanvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Could not initialize 2D context for DemoRecorder");
    }
    this.compositeCtx = ctx;
  }

  public get recording(): boolean {
    return this.isRecording;
  }

  public start(): void {
    if (this.isRecording) return;

    this.chunks = [];
    this.humanCaptionOpacity = 0;
    this.lastHumanCaption = "";
    this.inklingCaptionOpacity = 0;
    this.lastInklingCaption = "";

    // Paint Frame 1 immediately before capturing the stream
    this.drawCompositeFrame();

    const videoStream = this.compositeCanvas.captureStream(60);
    const audioStream = studioAudioBus.getCaptureAudioStream();

    const combined = new MediaStream();
    videoStream.getVideoTracks().forEach((track) => combined.addTrack(track));
    if (audioStream) {
      audioStream.getAudioTracks().forEach((track) => combined.addTrack(track));
    }

    const preferredMimes = [
      "video/webm;codecs=vp9,opus",
      "video/webm;codecs=vp8,opus",
      "video/webm",
    ];
    const mimeType =
      preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || "";

    const options: MediaRecorderOptions = {
      videoBitsPerSecond: 12_000_000,
      audioBitsPerSecond: 192_000,
    };
    if (mimeType) {
      options.mimeType = mimeType;
    }

    const recorder = new MediaRecorder(combined, options);
    recorder.ondataavailable = (event) => {
      if (event.data && event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    this.mediaRecorder = recorder;
    this.isRecording = true;
    recorder.start(250);

    const loop = () => {
      if (!this.isRecording) return;
      this.drawCompositeFrame();
      this.rafId = requestAnimationFrame(loop);
    };
    this.rafId = requestAnimationFrame(loop);
  }

  public async stopAndGetBlob(): Promise<Blob> {
    if (!this.isRecording || !this.mediaRecorder) {
      return new Blob(this.chunks, { type: "video/webm" });
    }

    this.isRecording = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const recorder = this.mediaRecorder;
    this.mediaRecorder = null;

    return new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        studioAudioBus.stopKeepAlive();
        resolve(
          new Blob(this.chunks, {
            type: recorder.mimeType || "video/webm",
          })
        );
      };
      try {
        recorder.requestData();
      } catch {
        // ignore
      }
      recorder.stop();
    });
  }

  public async stopAndReturnBase64(): Promise<{
    base64: string;
    mimeType: string;
    bytes: number;
  }> {
    const blob = await this.stopAndGetBlob();
    const base64 = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => {
        const str = String(reader.result || "");
        const marker = ";base64,";
        const idx = str.indexOf(marker);
        resolve(idx >= 0 ? str.slice(idx + marker.length) : str);
      };
      reader.onerror = () => reject(reader.error);
      // Plain octet-stream prevents codec commas like "vp9,opus" from splitting the data URI prefix
      reader.readAsDataURL(
        new Blob([blob], { type: "application/octet-stream" })
      );
    });

    return {
      base64,
      mimeType: blob.type || "video/webm",
      bytes: blob.size,
    };
  }

  public async stopAndDownload(
    filename = "inkling-launch-demo.webm"
  ): Promise<Blob> {
    const blob = await this.stopAndGetBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 5000);
    return blob;
  }

  public destroy(): void {
    this.isRecording = false;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.mediaRecorder && this.mediaRecorder.state !== "inactive") {
      try {
        this.mediaRecorder.stop();
      } catch {
        // ignore
      }
    }
    this.mediaRecorder = null;
    studioAudioBus.stopKeepAlive();
  }

  // ---------------------------------------------------------------------------
  // 60 FPS Studio Composite Renderer (1920x1080)
  // ---------------------------------------------------------------------------

  private drawCompositeFrame(): void {
    const ctx = this.compositeCtx;
    const hud = this.getHudState();

    // 1. Copy HiDPI sketchbook canvas (Paper + World Ink + Living Inkling + Effects)
    ctx.drawImage(this.sourceCanvas, 0, 0, this.outW, this.outH);

    const rect = this.sourceCanvas.getBoundingClientRect();
    const logicalW = Math.max(1, rect.width || 1280);
    const logicalH = Math.max(1, rect.height || 720);
    const sx = this.outW / logicalW;
    const sy = this.outH / logicalH;

    ctx.save();
    ctx.scale(sx, sy);

    // 2. Warm serif top-left "Inkling" title
    ctx.font = '500 19px "Newsreader", Georgia, serif';
    ctx.fillStyle = "rgba(41, 37, 36, 0.72)";
    ctx.textAlign = "left";
    ctx.textBaseline = "top";
    ctx.fillText("Inkling", 22, 16);

    // 3. Human top-center caption pill (muted clean sans-serif, used for Beat 5)
    if (hud.humanCaption) {
      this.lastHumanCaption = hud.humanCaption;
      this.humanCaptionOpacity = Math.min(1, this.humanCaptionOpacity + 0.14);
    } else {
      this.humanCaptionOpacity = Math.max(0, this.humanCaptionOpacity - 0.1);
    }

    if (this.humanCaptionOpacity > 0.01 && this.lastHumanCaption) {
      ctx.save();
      ctx.globalAlpha = this.humanCaptionOpacity;
      ctx.font = '500 15px "Geist", system-ui, -apple-system, sans-serif';
      const textW = ctx.measureText(this.lastHumanCaption).width;
      const pillW = textW + 34;
      const pillH = 36;
      const pillX = (logicalW - pillW) * 0.5;
      const pillY = 16;

      ctx.shadowColor = "rgba(28, 25, 23, 0.14)";
      ctx.shadowBlur = 18;
      ctx.shadowOffsetY = 5;
      ctx.fillStyle = "rgba(28, 25, 23, 0.84)";
      drawRoundedRect(ctx, pillX, pillY, pillW, pillH, 18);
      ctx.fill();

      ctx.shadowColor = "transparent";
      ctx.fillStyle = "rgba(250, 246, 240, 0.94)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(
        this.lastHumanCaption,
        logicalW * 0.5,
        pillY + pillH * 0.5 + 0.5
      );
      ctx.restore();
    }

    // 4. Inkling's burned-in warm serif voice caption just above the floating toolbar
    if (hud.inklingCaption) {
      this.lastInklingCaption = hud.inklingCaption;
      this.inklingCaptionOpacity = Math.min(
        1,
        this.inklingCaptionOpacity + 0.16
      );
    } else {
      this.inklingCaptionOpacity = Math.max(
        0,
        this.inklingCaptionOpacity - 0.075
      );
    }

    if (this.inklingCaptionOpacity > 0.01 && this.lastInklingCaption) {
      this.drawInklingVoiceCaption(
        ctx,
        logicalW,
        logicalH,
        this.lastInklingCaption,
        this.inklingCaptionOpacity
      );
    }

    // 5. Minimal floating bottom-center glassmorphic ink toolbar
    this.drawStudioToolbar(ctx, logicalW, logicalH, hud);

    // 6. Choreographed Pen / Grab / pink-Eraser cursor
    if (hud.pointer && hud.pointer.visible) {
      this.drawStudioCursor(
        ctx,
        hud.pointer.x,
        hud.pointer.y,
        hud.tool,
        hud.color,
        Boolean(hud.pointer.dragging)
      );
    }

    ctx.restore();
  }

  private drawInklingVoiceCaption(
    ctx: CanvasRenderingContext2D,
    logicalW: number,
    logicalH: number,
    text: string,
    opacity: number
  ): void {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.font = '500 20px "Newsreader", Georgia, serif';

    const maxTextW = Math.min(760, logicalW - 120);
    const lines = wrapTextLines(ctx, text, maxTextW, 2);
    if (lines.length === 0) {
      ctx.restore();
      return;
    }

    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width));
    const lineH = 26;
    const padX = 24;
    const padY = 11;
    const pillW = maxLineW + padX * 2;
    const pillH = lines.length * lineH + padY * 2 - 4;
    const pillX = (logicalW - pillW) * 0.5;
    // Sits cleanly right above the bottom floating toolbar (toolbar top is logicalH - 72)
    const pillY = logicalH - 86 - pillH;

    ctx.shadowColor = "rgba(28, 25, 23, 0.11)";
    ctx.shadowBlur = 18;
    ctx.shadowOffsetY = 6;
    ctx.fillStyle = "rgba(250, 246, 240, 0.88)";
    drawRoundedRect(ctx, pillX, pillY, pillW, pillH, Math.min(18, pillH * 0.5));
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(28, 25, 23, 0.10)";
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = "#1C1917";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const startY = pillY + padY + lineH * 0.5 - 1;
    lines.forEach((line, idx) => {
      ctx.fillText(line, logicalW * 0.5, startY + idx * lineH);
    });

    ctx.restore();
  }

  private drawStudioToolbar(
    ctx: CanvasRenderingContext2D,
    logicalW: number,
    logicalH: number,
    hud: DemoHudState
  ): void {
    const barW = 472;
    const barH = 52;
    const barX = (logicalW - barW) * 0.5;
    const barY = logicalH - 20 - barH;

    ctx.save();
    ctx.shadowColor = "rgba(28, 25, 23, 0.18)";
    ctx.shadowBlur = 28;
    ctx.shadowOffsetY = 10;
    ctx.fillStyle = "rgba(250, 246, 240, 0.88)";
    drawRoundedRect(ctx, barX, barY, barW, barH, barH * 0.5);
    ctx.fill();

    ctx.shadowColor = "transparent";
    ctx.strokeStyle = "rgba(28, 25, 23, 0.11)";
    ctx.lineWidth = 1;
    ctx.stroke();

    const cy = barY + barH * 0.5;
    let cx = barX + 26;

    for (const swatch of INK_SWATCHES) {
      const active = hud.tool === "pen" && hud.color === swatch;
      if (active) {
        ctx.strokeStyle = "rgba(28, 25, 23, 0.78)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(cx, cy, 13.5, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.fillStyle = swatch;
      ctx.beginPath();
      ctx.arc(cx, cy, active ? 10.5 : 9.8, 0, Math.PI * 2);
      ctx.fill();
      cx += 31;
    }

    cx += 2;
    ctx.fillStyle = "rgba(28, 25, 23, 0.1)";
    ctx.fillRect(cx, cy - 10, 1, 20);
    cx += 24;

    const drawIconBtn = (
      x: number,
      active: boolean,
      drawGlyph: () => void
    ) => {
      if (active) {
        ctx.fillStyle = "#1C1917";
        ctx.beginPath();
        ctx.arc(x, cy, 17, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.save();
      ctx.strokeStyle = active ? "#FAF6F0" : "#44403C";
      ctx.fillStyle = active ? "#FAF6F0" : "#44403C";
      ctx.lineWidth = 1.6;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      drawGlyph();
      ctx.restore();
    };

    drawIconBtn(cx, hud.tool === "pen", () => {
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 5);
      ctx.lineTo(cx - 1, cy - 5);
      ctx.lineTo(cx + 5, cy - 1);
      ctx.closePath();
      ctx.stroke();
    });
    cx += 38;

    drawIconBtn(cx, false, () => {
      ctx.beginPath();
      ctx.moveTo(cx, cy - 6);
      ctx.lineTo(cx + 4, cy);
      ctx.lineTo(cx - 4, cy);
      ctx.closePath();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx - 3.5, cy + 4.5, 2.3, 0, Math.PI * 2);
      ctx.stroke();
      ctx.strokeRect(cx + 1.5, cy + 2.2, 4.5, 4.5);
    });
    cx += 38;

    drawIconBtn(cx, hud.tool === "eraser", () => {
      ctx.beginPath();
      ctx.moveTo(cx - 5, cy + 4);
      ctx.lineTo(cx + 1, cy - 5);
      ctx.lineTo(cx + 6, cy - 1);
      ctx.lineTo(cx, cy + 5);
      ctx.closePath();
      ctx.stroke();
    });
    cx += 38;

    drawIconBtn(cx, false, () => {
      ctx.strokeRect(cx - 5, cy - 5, 10, 10);
      ctx.beginPath();
      ctx.moveTo(cx, cy - 5);
      ctx.lineTo(cx, cy + 5);
      ctx.moveTo(cx - 5, cy);
      ctx.lineTo(cx + 5, cy);
      ctx.stroke();
    });
    cx += 36;

    drawIconBtn(cx, false, () => {
      ctx.beginPath();
      ctx.ellipse(cx, cy, 6.5, 4, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx, cy, 1.8, 0, Math.PI * 2);
      ctx.fill();
    });
    cx += 26;

    ctx.fillStyle = "rgba(28, 25, 23, 0.1)";
    ctx.fillRect(cx, cy - 10, 1, 20);
    cx += 12;

    const pillW = hud.isAwake ? 82 : 104;
    const pillH = 36;
    const pillY = cy - pillH * 0.5;

    ctx.fillStyle = hud.isAwake ? "rgba(231, 229, 228, 0.85)" : "#1C1917";
    drawRoundedRect(ctx, cx, pillY, pillW, pillH, 18);
    ctx.fill();
    if (hud.isAwake) {
      ctx.strokeStyle = "rgba(28, 25, 23, 0.15)";
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    ctx.fillStyle = hud.isAwake ? "#1C1917" : "#FAF6F0";
    ctx.font = '500 13.5px "Geist", system-ui, -apple-system, sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      hud.isAwake ? "☾ Sleep" : "Wake Up ✨",
      cx + pillW * 0.5,
      cy + 0.5
    );

    const dotX = cx + pillW + 15;
    const ls = hud.liveStatus;
    if (ls.state === "connected") {
      const haloScale = 1 + (ls.isSpeaking ? 0.85 : ls.micLevel * 1.4);
      ctx.fillStyle = ls.isSpeaking
        ? "rgba(245, 158, 11, 0.35)"
        : "rgba(16, 185, 129, 0.32)";
      ctx.beginPath();
      ctx.arc(dotX, cy, 5 * haloScale, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle =
      ls.state === "connecting"
        ? "#F59E0B"
        : ls.state === "connected"
        ? ls.isSpeaking
          ? "#F59E0B"
          : "#10B981"
        : ls.state === "error"
        ? "#EF4444"
        : "rgba(28, 25, 23, 0.2)";
    ctx.beginPath();
    ctx.arc(dotX, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawStudioCursor(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    tool: DrawingTool,
    color: InkColor,
    isDragging = false
  ): void {
    ctx.save();
    if (isDragging) {
      // Crisp charming closed grabbing-hand cursor pinching the top of Inkling's head
      ctx.translate(x, y);
      ctx.shadowColor = "rgba(28, 25, 23, 0.24)";
      ctx.shadowBlur = 12;
      ctx.shadowOffsetY = 4;
      ctx.fillStyle = "#FFF7ED";
      ctx.strokeStyle = "#1C1917";
      ctx.lineWidth = 1.9;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";

      // Small cuff / wrist above the pinching hand
      drawRoundedRect(ctx, -8, -22, 16, 10, 4);
      ctx.fill();
      ctx.stroke();

      // Main pinching palm + curled fingers gripping downward
      drawRoundedRect(ctx, -13, -14, 26, 19, 8);
      ctx.fill();
      ctx.stroke();

      // Side thumb tuck
      drawRoundedRect(ctx, -17, -7, 8, 10, 4);
      ctx.fill();
      ctx.stroke();

      ctx.shadowColor = "transparent";
      // Crisp curled finger creases
      ctx.beginPath();
      ctx.moveTo(-6, -4);
      ctx.lineTo(-6, 4);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 4.5);
      ctx.moveTo(6, -4);
      ctx.lineTo(6, 4);
      ctx.stroke();
    } else if (tool === "eraser") {
      ctx.translate(x, y);
      ctx.strokeStyle = "rgba(28, 25, 23, 0.45)";
      ctx.fillStyle = "rgba(250, 246, 240, 0.55)";
      ctx.lineWidth = 1.6;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.arc(0, 0, 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Unmistakable tilted pink-and-cream block sketchbook eraser icon
      ctx.setLineDash([]);
      ctx.rotate(-0.42);
      ctx.shadowColor = "rgba(28, 25, 23, 0.22)";
      ctx.shadowBlur = 10;
      ctx.shadowOffsetY = 3;
      ctx.fillStyle = "#FB7185";
      ctx.strokeStyle = "#1C1917";
      ctx.lineWidth = 1.8;
      drawRoundedRect(ctx, 8, -10, 26, 17, 3.5);
      ctx.fill();
      ctx.stroke();
      ctx.shadowColor = "transparent";
      ctx.fillStyle = "#FAF6F0";
      ctx.fillRect(8, -10, 10, 17);
      ctx.strokeRect(8, -10, 10, 17);
    } else {
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "rgba(250, 246, 240, 0.9)";
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
    ctx.restore();
  }
}
