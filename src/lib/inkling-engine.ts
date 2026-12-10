import { getStarterDoodle, type StarterDoodleId } from "./starter-doodles";
import {
  generateHandwrittenTextStrokes,
  resolveDoodleTemplate,
  type DoodlePreset,
  type MountGait,
} from "./doodle-library";

export type InkColor = "#1C1917" | "#DC2626" | "#2563EB" | "#D97706";
export type DrawingTool = "pen" | "eraser";
export type PaperStyle = "dots" | "margin" | "plain";
export type InklingEmotion =
  | "idle"
  | "happy"
  | "curious"
  | "panicked"
  | "grumpy"
  | "shivering"
  | "proud"
  | "sleepy";

export type InklingAction =
  | "idle"
  | "walk_to"
  | "hop"
  | "shiver"
  | "panic"
  | "ride"
  | "dismount";
export type EffectKind =
  | "rain"
  | "steam"
  | "sparkles"
  | "hearts"
  | "fire"
  | "zzz";
export type CanvasCursorMode = "pen" | "eraser" | "grab" | "grabbing";
export type InklingSystemEventKey =
  | "eraser_panic"
  | "picked_up"
  | "ink_wall_trapped"
  | "cage_escaped"
  | "called_back";

export interface ControlInklingArgs {
  emotion?: InklingEmotion;
  action?: InklingAction;
  target_x?: number;
  target_y?: number;
}

export interface SpawnEffectArgs {
  effect: EffectKind;
  x: number;
  y: number;
  duration_ms?: number;
}

export interface DrawDoodleArgs {
  label: string;
  preset?: DoodlePreset;
  text?: string;
  x?: number;
  y?: number;
  scale?: number;
  mount?: boolean;
  escape?: boolean;
  color?: InkColor;
  strokes?: ReadonlyArray<ReadonlyArray<readonly [number, number]>>;
}

export interface InklingSfxHooks {
  onScratchMove?: (velocity: number, isEraser: boolean) => void;
  onScratchStop?: () => void;
  onHopTakeoff?: () => void;
  onHopLand?: () => void;
  onBonk?: () => void;
}

export interface InklingSnapshot {
  isAwake: boolean;
  hasEscapedOffscreen: boolean;
  emotion: InklingEmotion;
  showProceduralEyes: boolean;
  paperStyle: PaperStyle;
  hasWorldInk: boolean;
  isAnimatingDoodle: boolean;
  cursorMode: CanvasCursorMode;
  dpr: number;
  viewport: { width: number; height: number };
}

export interface WakeUpResult {
  ok: boolean;
  reason?: "empty" | "too-small";
  bounds?: { x: number; y: number; width: number; height: number };
}

interface StrokePoint {
  x: number;
  y: number;
  time: number;
  width: number;
}

type ParticleKind =
  | "dust"
  | "sweat"
  | "sparkle"
  | "zzz"
  | "frost"
  | "anger"
  | "question"
  | "glint"
  | "bonk"
  | "rain"
  | "steam"
  | "heart"
  | "fire";

interface EffectEmitter {
  kind: EffectKind;
  x: number;
  y: number;
  elapsed: number;
  duration: number;
  emitAccum: number;
}

interface MountCandidate {
  label: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
  saddleX: number;
  saddleY: number;
  gait: MountGait;
  autoMount: boolean;
  escapeOffscreen: boolean;
}

interface MountedProp {
  label: string;
  spriteCanvas: HTMLCanvasElement;
  width: number;
  height: number;
  /** Offset from mount bottom-center to where Inkling's feet sit in the saddle */
  seatOffsetX: number;
  seatOffsetY: number; // positive = above mount's bottom-center
  gait: MountGait;
  escapeOffscreen: boolean;
}

interface CharacterDrawingTask {
  phase: "approaching" | "sketching";
  label: string;
  color: InkColor;
  segments: AnimatedDoodleSegment[];
  totalLength: number;
  drawnLength: number;
  elapsed: number;
  duration: number;
  approachX: number;
  approachY: number;
  approachElapsed: number;
  sideSign: number;
  tipX: number;
  tipY: number;
  mountCandidate: MountCandidate | null;
}

interface AnimatedDoodleSegment {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  width: number;
  cumStart: number;
  cumEnd: number;
}

interface DoodleDrawAnimation {
  segments: AnimatedDoodleSegment[];
  totalLength: number;
  drawnLength: number;
  elapsed: number;
  duration: number;
  color: InkColor;
}

interface Particle {
  kind: ParticleKind;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  age: number;
  life: number;
  rotation: number;
  vRot: number;
  color: string;
  label?: string;
}

interface LivingCharacter {
  spriteCanvas: HTMLCanvasElement;
  /** Logical dimensions (CSS px) */
  width: number;
  height: number;
  /** Bottom-center anchor in logical coordinates */
  x: number;
  y: number;
  /** Normalized eye placement inside sprite (0..1) */
  eyeAnchorX: number;
  eyeAnchorY: number;
  eyeRadius: number;
  eyeSpacing: number;
  /** Foot geometry computed from bottom ink pixels so drop-shadow grounds physically */
  footCenterOffsetX: number;
  footSpanWidth: number;

  // Motion & walking state
  targetX: number | null;
  targetY: number | null;
  walkPhase: "none" | "anticipation" | "hopping" | "landing";
  phaseTimer: number;
  hopStartX: number;
  hopStartY: number;
  hopEndX: number;
  hopEndY: number;
  hopDuration: number;
  hopPeak: number;
  hopHeight: number;
  facingDir: number; // -1 left, 1 right

  // Spring-damped secondary motion (squash/stretch & tilt)
  scaleX: number;
  scaleY: number;
  scaleVelX: number;
  scaleVelY: number;
  rotation: number;
  rotVel: number;

  // Wake-up entrance timer
  wakeTime: number;

  // Emotion & micro-animation
  emotion: InklingEmotion;
  emotionTime: number;
  emotionParticleTimer: number;

  // Procedural eyes state
  gazeX: number; // -1..1
  gazeY: number; // -1..1
  blinkProgress: number; // 0 open, 1 closed
  blinkState: "open" | "closing" | "opening";
  blinkTimer: number;
  doubleBlinkQueued: boolean;

  // Audio-reactive bounce
  audioTarget: number;
  audioSmoothed: number;

  // Pick-up & drag physics
  isDragged: boolean;
  dragPointerId: number | null;
  dragOffsetX: number;
  dragOffsetY: number;
  dragLift: number;
  isDropping: boolean;
  dropVelocity: number;
  dragVelX: number;
  lastDragX: number;

  // Eraser panic & wall collision / cage-trapped tracking
  lastEraserFleeAt: number;
  recentBonkTimes: number[];
  isTrappedInCage: boolean;
  cagePaceTimer: number;
  cagePaceDir: number;
  lastCageCheckAt: number;
  escapeGraceTimer: number;

  // Mounted prop / riding state (horse, skateboard, rocket, boat, etc.)
  mountedProp: MountedProp | null;
  hasEscapedOffscreen: boolean;
  pendingMount: {
    prop: MountedProp;
    mountAnchorX: number;
    mountAnchorY: number;
    rideAfterX: number | null;
    rideAfterY: number | null;
  } | null;
}

const PAPER_BG = "#FAF6F0";
const MIN_PEN_WIDTH = 1.8;
const MAX_PEN_WIDTH = 6.2;
const ERASER_WIDTH = 26;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Core 60 FPS HiDPI sketchbook & living-character engine.
 * Maintains two logical layers (World Layer + Living Character Layer) composited onto one `<canvas>`.
 */
export class InklingEngine {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;

  // Offscreen HiDPI world ink layer
  private worldCanvas: HTMLCanvasElement;
  private worldCtx: CanvasRenderingContext2D;

  // Cached procedural paper grain pattern
  private paperPattern: CanvasPattern | null = null;
  private paperStyle: PaperStyle = "dots";

  // Viewport & HiDPI metrics
  private width = 1;
  private height = 1;
  private dpr = 1;

  // Tool & active stroke state
  private tool: DrawingTool = "pen";
  private color: InkColor = "#1C1917";
  private isDrawing = false;
  private activePointerId: number | null = null;
  private activePointerType: string | null = null;
  private strokePoints: StrokePoint[] = [];
  private smoothedVelocity = 0;
  private hasWorldInk = false;

  // Pointer tracking for eye gaze & subtle nib preview
  private pointerX: number | null = null;
  private pointerY: number | null = null;
  private lastPointerMoveTime = 0;
  private lastPointerType = "mouse";
  private isCapturingSnapshot = false;

  // Living character & particle effects
  private character: LivingCharacter | null = null;
  private showProceduralEyes = true;
  private particles: Particle[] = [];
  private activeEmitters: EffectEmitter[] = [];
  private doodleAnim: DoodleDrawAnimation | null = null;
  private characterDrawingTask: CharacterDrawingTask | null = null;
  private completedDoodleLabels: string[] = [];
  private pendingControlAction: ControlInklingArgs | null = null;
  private lastDrawnMount: MountCandidate | null = null;
  private cursorMode: CanvasCursorMode = "pen";

  // Animation loop
  private rafId: number | null = null;
  private lastFrameTime = 0;
  private elapsedTime = 0;

  // State change listeners
  private listeners = new Set<(snapshot: InklingSnapshot) => void>();
  private strokeCompleteListeners = new Set<() => void>();
  private systemEventListeners = new Set<
    (key: InklingSystemEventKey, message: string) => void
  >();
  private sfxHooks: InklingSfxHooks = {};

  // Reusable offscreen canvas for lightweight JPEG vision snapshots
  private captureCanvas: HTMLCanvasElement | null = null;
  private captureCtx: CanvasRenderingContext2D | null = null;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false });
    if (!ctx) {
      throw new Error("Could not initialize 2D context for Inkling canvas");
    }
    this.ctx = ctx;

    this.worldCanvas = document.createElement("canvas");
    const worldCtx = this.worldCanvas.getContext("2d", {
      willReadFrequently: true,
    });
    if (!worldCtx) {
      throw new Error("Could not initialize offscreen world layer context");
    }
    this.worldCtx = worldCtx;

    this.paperPattern = this.createPaperGrainPattern();
    this.resize();
  }

  // ---------------------------------------------------------------------------
  // Lifecycle & Subscriptions
  // ---------------------------------------------------------------------------

  public start(): void {
    if (this.rafId !== null) return;
    this.lastFrameTime = performance.now();
    const tick = (now: number) => {
      const rawDt = (now - this.lastFrameTime) / 1000;
      const dt = Math.min(rawDt, 0.05); // Cap dt to avoid physics jumps on tab switch
      this.lastFrameTime = now;
      this.elapsedTime += dt;

      // Keep Retina DPR synced if user drags window between monitors
      const currentDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
      if (Math.abs(currentDpr - this.dpr) > 0.01) {
        this.resize();
      }

      this.update(dt);
      this.render();
      this.rafId = requestAnimationFrame(tick);
    };
    this.rafId = requestAnimationFrame(tick);
  }

  public destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.listeners.clear();
    this.strokeCompleteListeners.clear();
    this.systemEventListeners.clear();
  }

  public onStrokeComplete(listener: () => void): () => void {
    this.strokeCompleteListeners.add(listener);
    return () => {
      this.strokeCompleteListeners.delete(listener);
    };
  }

  public onSystemEvent(
    listener: (key: InklingSystemEventKey, message: string) => void
  ): () => void {
    this.systemEventListeners.add(listener);
    return () => {
      this.systemEventListeners.delete(listener);
    };
  }

  private emitSystemEvent(key: InklingSystemEventKey, message: string): void {
    this.systemEventListeners.forEach((fn) => fn(key, message));
  }

  public setSfxHooks(hooks: InklingSfxHooks): void {
    this.sfxHooks = hooks;
  }

  public subscribe(listener: (snapshot: InklingSnapshot) => void): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getSnapshot(): InklingSnapshot {
    return {
      isAwake: this.character !== null,
      hasEscapedOffscreen: this.character?.hasEscapedOffscreen ?? false,
      emotion: this.character?.emotion ?? "idle",
      showProceduralEyes: this.showProceduralEyes,
      paperStyle: this.paperStyle,
      hasWorldInk: this.hasWorldInk,
      isAnimatingDoodle: this.doodleAnim !== null,
      cursorMode: this.cursorMode,
      dpr: this.dpr,
      viewport: { width: this.width, height: this.height },
    };
  }

  private emit(): void {
    const snap = this.getSnapshot();
    this.listeners.forEach((fn) => fn(snap));
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const nextW = Math.max(1, Math.round(rect.width || window.innerWidth));
    const nextH = Math.max(1, Math.round(rect.height || window.innerHeight));
    const nextDpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));

    const prevW = this.width;
    const prevH = this.height;
    const hadWorld =
      this.worldCanvas.width > 0 && this.worldCanvas.height > 0 && this.hasWorldInk;

    let backupCanvas: HTMLCanvasElement | null = null;
    if (hadWorld) {
      backupCanvas = document.createElement("canvas");
      backupCanvas.width = this.worldCanvas.width;
      backupCanvas.height = this.worldCanvas.height;
      const bCtx = backupCanvas.getContext("2d");
      if (bCtx) {
        bCtx.drawImage(this.worldCanvas, 0, 0);
      }
    }

    this.width = nextW;
    this.height = nextH;
    this.dpr = nextDpr;

    const pixelW = Math.round(nextW * nextDpr);
    const pixelH = Math.round(nextH * nextDpr);

    this.canvas.width = pixelW;
    this.canvas.height = pixelH;
    this.worldCanvas.width = pixelW;
    this.worldCanvas.height = pixelH;

    this.worldCtx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);

    if (backupCanvas) {
      this.worldCtx.drawImage(backupCanvas, 0, 0, prevW, prevH);
    }

    // Keep character within new viewport bounds
    if (this.character) {
      const marginX = Math.max(40, this.character.width * 0.5 + 16);
      const topMin = Math.max(60, this.character.height + 24);
      const bottomMax = Math.max(topMin, this.height - 110);
      this.character.x = clamp(this.character.x, marginX, this.width - marginX);
      this.character.y = clamp(this.character.y, topMin, bottomMax);
    }

    this.emit();
  }

  // ---------------------------------------------------------------------------
  // Tool & Surface Configuration
  // ---------------------------------------------------------------------------

  public setTool(tool: DrawingTool): void {
    this.tool = tool;
    this.updateCursorMode();
  }

  public setColor(color: InkColor): void {
    this.color = color;
    this.tool = "pen";
    this.updateCursorMode();
  }

  public setPaperStyle(style: PaperStyle): void {
    if (this.paperStyle === style) return;
    this.paperStyle = style;
    this.emit();
  }

  public setShowProceduralEyes(show: boolean): void {
    if (this.showProceduralEyes === show) return;
    this.showProceduralEyes = show;
    this.emit();
  }

  public clearPage(): void {
    this.worldCtx.save();
    this.worldCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.worldCtx.clearRect(0, 0, this.worldCanvas.width, this.worldCanvas.height);
    this.worldCtx.restore();

    this.doodleAnim = null;
    this.characterDrawingTask = null;
    this.completedDoodleLabels = [];
    this.pendingControlAction = null;
    this.lastDrawnMount = null;
    this.activeEmitters = [];
    this.sfxHooks.onScratchStop?.();
    this.character = null;
    this.particles = [];
    this.hasWorldInk = false;
    this.isDrawing = false;
    this.strokePoints = [];
    this.updateCursorMode();
    this.emit();
  }

  /**
   * Animates a pre-sketched starter creature drawing itself stroke-by-stroke onto the
   * center (or custom offset) of the World Layer over ~0.8 seconds with dry-paper scratch SFX.
   */
  public animateStarterDoodle(
    doodleId: StarterDoodleId,
    centerNormX = 0.5,
    centerNormY = 0.48
  ): boolean {
    const doodle = getStarterDoodle(doodleId);
    if (!doodle) return false;

    // Start from a clean sheet so Wake Up ✨ extracts the creature cleanly
    this.worldCtx.save();
    this.worldCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.worldCtx.clearRect(0, 0, this.worldCanvas.width, this.worldCanvas.height);
    this.worldCtx.restore();

    this.character = null;
    this.particles = [];
    this.isDrawing = false;
    this.strokePoints = [];
    this.tool = "pen";

    const cx = this.width * clamp(centerNormX, 0.2, 0.8);
    const cy = Math.min(this.height * clamp(centerNormY, 0.28, 0.72), Math.max(180, this.height * 0.54));
    const scale = clamp(
      Math.min(this.width, this.height) * 0.145,
      64,
      doodle.scale + 10
    );

    const segments: AnimatedDoodleSegment[] = [];
    let cum = 0;

    for (const stroke of doodle.strokes) {
      const pts = stroke.points.map(([nx, ny]) => ({
        x: cx + nx * scale,
        y: cy + ny * scale,
      }));
      if (pts.length < 2) continue;

      const baseW = 4.2 * (stroke.widthScale ?? 1);

      // Subdivide via smooth quadratic midpoints for organic hand-sketched curves
      const dense: Array<{ x: number; y: number }> = [pts[0]];
      if (pts.length === 2) {
        const sub = 8;
        for (let k = 1; k <= sub; k++) {
          const t = k / sub;
          dense.push({
            x: lerp(pts[0].x, pts[1].x, t),
            y: lerp(pts[0].y, pts[1].y, t),
          });
        }
      } else {
        for (let i = 1; i < pts.length - 1; i++) {
          const p0 =
            i === 1
              ? pts[0]
              : {
                  x: (pts[i - 1].x + pts[i].x) * 0.5,
                  y: (pts[i - 1].y + pts[i].y) * 0.5,
                };
          const cp = pts[i];
          const p2 =
            i === pts.length - 2
              ? pts[pts.length - 1]
              : {
                  x: (pts[i].x + pts[i + 1].x) * 0.5,
                  y: (pts[i].y + pts[i + 1].y) * 0.5,
                };
          const sub = 7;
          for (let k = 1; k <= sub; k++) {
            const t = k / sub;
            const inv = 1 - t;
            dense.push({
              x: inv * inv * p0.x + 2 * inv * t * cp.x + t * t * p2.x,
              y: inv * inv * p0.y + 2 * inv * t * cp.y + t * t * p2.y,
            });
          }
        }
      }

      for (let i = 1; i < dense.length; i++) {
        const a = dense[i - 1];
        const b = dense[i];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 0.2) continue;
        // Organic nib pressure taper at stroke ends
        const u = i / dense.length;
        const taper = 0.8 + 0.25 * Math.sin(u * Math.PI);
        segments.push({
          x0: a.x,
          y0: a.y,
          x1: b.x,
          y1: b.y,
          width: baseW * taper,
          cumStart: cum,
          cumEnd: cum + segLen,
        });
        cum += segLen;
      }
    }

    if (cum <= 0 || segments.length === 0) return false;

    this.doodleAnim = {
      segments,
      totalLength: cum,
      drawnLength: 0,
      elapsed: 0,
      duration: 0.82,
      color: this.color,
    };
    this.hasWorldInk = true;
    this.updateCursorMode();
    this.emit();
    return true;
  }

  // ---------------------------------------------------------------------------
  // Pointer Input, Pick-Up Drag, Eraser Panic & Fountain Pen Engine
  // ---------------------------------------------------------------------------

  private hitTestCharacter(x: number, y: number): boolean {
    const c = this.character;
    if (!c) return false;
    const seatLift = c.mountedProp ? c.mountedProp.seatOffsetY : 0;
    const halfW = Math.max(20, c.width * 0.44);
    const topY = c.y - seatLift - c.hopHeight - c.dragLift - c.height * 0.94;
    const bottomY = c.y - c.hopHeight - c.dragLift + 4;
    return x >= c.x - halfW && x <= c.x + halfW && y >= topY && y <= bottomY;
  }

  private updateCursorMode(): void {
    let next: CanvasCursorMode = this.tool === "eraser" ? "eraser" : "pen";
    if (this.character?.isDragged) {
      next = "grabbing";
    } else if (
      this.character &&
      this.tool === "pen" &&
      !this.isDrawing &&
      this.pointerX !== null &&
      this.pointerY !== null &&
      this.hitTestCharacter(this.pointerX, this.pointerY)
    ) {
      next = "grab";
    }
    if (next !== this.cursorMode) {
      this.cursorMode = next;
      this.emit();
    }
  }

  private checkEraserPanic(pointerX: number, pointerY: number): void {
    const c = this.character;
    if (!c || this.tool !== "eraser" || c.isDragged || c.isDropping) return;

    const charCenterY = c.y - c.height * 0.5;
    const dx = c.x - pointerX;
    const dy = charCenterY - pointerY;
    const dist = Math.hypot(dx, dy);

    // Slightly tighter radius while trapped in a cage so the user can erase a doorway cleanly
    const panicRadius = c.isTrappedInCage ? 92 : 140;
    if (dist > panicRadius) return;

    if (c.emotion !== "panicked") {
      this.setEmotion("panicked");
    }

    // Re-plan frantic escape sprint to the opposite side of the canvas (throttled ~420ms)
    if (this.elapsedTime - c.lastEraserFleeAt >= 0.42 || c.walkPhase === "none") {
      c.lastEraserFleeAt = this.elapsedTime;

      const padX = Math.max(125, c.width * 0.65 + 48);
      const minY = Math.max(220, c.height + 84);
      const maxY = Math.max(minY + 20, this.height - 130);

      // Push strongly toward the opposite half of the canvas from the eraser pointer
      const dirX = dist > 1 ? dx / dist : pointerX < this.width * 0.5 ? 1 : -1;
      const dirY = dist > 1 ? dy / dist : 0;

      const oppositeX =
        pointerX < this.width * 0.5
          ? lerp(this.width * 0.68, this.width - padX, 0.35 + Math.random() * 0.5)
          : lerp(padX, this.width * 0.32, 0.15 + Math.random() * 0.5);
      const escapeX = clamp(
        lerp(c.x + dirX * 320, oppositeX, 0.65),
        padX,
        Math.max(padX, this.width - padX)
      );
      const escapeY = clamp(
        c.y + dirY * 180 + (Math.random() - 0.5) * 90,
        minY,
        maxY
      );

      this.walkTo(escapeX, escapeY);
    }

    this.emitSystemEvent(
      "eraser_panic",
      "[SYSTEM EVENT: The human is chasing you with the ERASER! React in panic and tell them to put it down!]"
    );
  }

  public handlePointerDown(
    clientX: number,
    clientY: number,
    pointerId: number,
    pressure: number,
    pointerType = "mouse"
  ): void {
    // Prevent accidental iPad palm touches from interrupting an active Apple Pencil stroke
    if (
      this.isDrawing &&
      this.activePointerType === "pen" &&
      pointerType === "touch"
    ) {
      return;
    }

    const pos = this.toLogical(clientX, clientY);
    this.pointerX = pos.x;
    this.pointerY = pos.y;
    this.lastPointerMoveTime = this.elapsedTime;
    this.lastPointerType = pointerType;

    // Pick-Up & Drag: if user presses directly on an awake Inkling (non-eraser), lift it off the paper
    if (
      this.character &&
      this.tool === "pen" &&
      this.hitTestCharacter(pos.x, pos.y)
    ) {
      const c = this.character;
      // If Inkling was riding a mount, leave the mount cleanly stamped on the page when plucked off
      if (c.mountedProp) {
        const m = c.mountedProp;
        this.worldCtx.save();
        this.worldCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
        this.worldCtx.translate(c.x, c.y);
        if (c.facingDir < 0) this.worldCtx.scale(-1, 1);
        this.worldCtx.drawImage(m.spriteCanvas, -m.width * 0.5, -m.height, m.width, m.height);
        this.worldCtx.restore();
        this.hasWorldInk = true;
        c.mountedProp = null;
      }
      c.pendingMount = null;
      c.isDragged = true;
      c.isTrappedInCage = false;
      c.isDropping = false;
      c.dropVelocity = 0;
      c.dragPointerId = pointerId;
      c.dragOffsetX = c.x - pos.x;
      c.dragOffsetY = c.y - pos.y;
      c.lastDragX = c.x;
      c.dragVelX = 0;
      c.targetX = null;
      c.targetY = null;
      c.walkPhase = "none";
      c.hopHeight = 0;
      c.scaleX = 0.9;
      c.scaleY = 1.14;
      c.scaleVelX = 0;
      c.scaleVelY = 0;

      this.sfxHooks.onHopTakeoff?.();
      this.spawnDustPuffs(c.x, c.y, 4, 0.75);
      this.updateCursorMode();
      this.emitSystemEvent(
        "picked_up",
        "[SYSTEM EVENT: The human just picked you up off the paper and is dangling you in mid-air! React dramatically!]"
      );
      return;
    }

    // Cancel any running starter-doodle animation if user starts sketching manually
    if (this.doodleAnim) {
      this.finishStarterDoodleImmediately();
    }

    this.isDrawing = true;
    this.activePointerId = pointerId;
    this.activePointerType = pointerType;
    this.smoothedVelocity = 0.2;

    const initialWidth = this.computePenWidth(0.2, pressure, pointerType);
    const pt: StrokePoint = {
      x: pos.x,
      y: pos.y,
      time: performance.now(),
      width: initialWidth,
    };
    this.strokePoints = [pt];

    this.drawInkDot(pos.x, pos.y, initialWidth);
    this.sfxHooks.onScratchMove?.(0.25, this.tool === "eraser");
    if (this.tool === "pen") {
      this.hasWorldInk = true;
      this.emit();
    }
    this.checkEraserPanic(pos.x, pos.y);
  }

  public handlePointerMove(
    clientX: number,
    clientY: number,
    pointerId: number,
    pressure: number,
    pointerType = "mouse"
  ): void {
    const pos = this.toLogical(clientX, clientY);
    this.pointerX = pos.x;
    this.pointerY = pos.y;
    this.lastPointerMoveTime = this.elapsedTime;
    this.lastPointerType = pointerType;

    // Handle active Inkling drag
    if (this.character?.isDragged && this.character.dragPointerId === pointerId) {
      const c = this.character;
      const padX = Math.max(30, c.width * 0.45);
      const minY = Math.max(56, c.height + 16);
      const maxY = Math.max(minY, this.height - 96);

      const nextX = clamp(pos.x + c.dragOffsetX, padX, Math.max(padX, this.width - padX));
      const nextY = clamp(pos.y + c.dragOffsetY, minY, maxY);

      const dx = nextX - c.lastDragX;
      c.dragVelX = lerp(c.dragVelX, clamp(dx, -42, 42), 0.45);
      c.lastDragX = nextX;
      c.x = nextX;
      c.y = nextY;

      if (Math.abs(dx) > 0.6) {
        c.facingDir = dx > 0 ? 1 : -1;
      }
      return;
    }

    // Eraser cursor proximity panic even when hovering without clicking
    if (this.tool === "eraser" && this.character) {
      this.checkEraserPanic(pos.x, pos.y);
    }

    if (!this.isDrawing || this.activePointerId !== pointerId) {
      this.updateCursorMode();
      return;
    }

    const prev = this.strokePoints[this.strokePoints.length - 1];
    const dx = pos.x - prev.x;
    const dy = pos.y - prev.y;
    const dist = Math.hypot(dx, dy);
    if (dist < 0.75) return;

    const now = performance.now();
    const dtMs = Math.max(1, now - prev.time);
    const instantVel = dist / dtMs; // px per ms
    this.smoothedVelocity = lerp(this.smoothedVelocity, instantVel, 0.35);

    this.sfxHooks.onScratchMove?.(
      this.smoothedVelocity,
      this.tool === "eraser"
    );

    const nextWidth = this.computePenWidth(
      this.smoothedVelocity,
      pressure,
      pointerType
    );
    const nextPt: StrokePoint = {
      x: pos.x,
      y: pos.y,
      time: now,
      width: nextWidth,
    };

    this.strokePoints.push(nextPt);

    const count = this.strokePoints.length;
    if (count === 2) {
      const p0 = this.strokePoints[0];
      const p1 = this.strokePoints[1];
      const mid = { x: (p0.x + p1.x) * 0.5, y: (p0.y + p1.y) * 0.5 };
      this.drawTaperedQuadSegment(
        p0.x,
        p0.y,
        (p0.x + mid.x) * 0.5,
        (p0.y + mid.y) * 0.5,
        mid.x,
        mid.y,
        p0.width,
        (p0.width + p1.width) * 0.5
      );
    } else if (count >= 3) {
      const p0 = this.strokePoints[count - 3];
      const p1 = this.strokePoints[count - 2];
      const p2 = this.strokePoints[count - 1];

      const startX = (p0.x + p1.x) * 0.5;
      const startY = (p0.y + p1.y) * 0.5;
      const endX = (p1.x + p2.x) * 0.5;
      const endY = (p1.y + p2.y) * 0.5;

      const startW = (p0.width + p1.width) * 0.5;
      const endW = (p1.width + p2.width) * 0.5;

      this.drawTaperedQuadSegment(
        startX,
        startY,
        p1.x,
        p1.y,
        endX,
        endY,
        startW,
        endW
      );
    }

    if (this.tool === "pen" && !this.hasWorldInk) {
      this.hasWorldInk = true;
      this.emit();
    }
  }

  public handlePointerUp(pointerId: number): void {
    // Drop Inkling back onto paper with squishy landing bounce
    if (this.character?.isDragged && this.character.dragPointerId === pointerId) {
      const c = this.character;
      c.isDragged = false;
      c.dragPointerId = null;
      c.isDropping = true;
      c.dropVelocity = 40;
      c.rotVel += clamp(-c.dragVelX * 0.08, -2.5, 2.5);
      c.dragVelX = 0;
      this.updateCursorMode();
      return;
    }

    if (!this.isDrawing || this.activePointerId !== pointerId) return;

    // Finish tail of quadratic curve cleanly
    const count = this.strokePoints.length;
    if (count >= 2) {
      const prev = this.strokePoints[count - 2];
      const last = this.strokePoints[count - 1];
      const startX = (prev.x + last.x) * 0.5;
      const startY = (prev.y + last.y) * 0.5;
      this.drawTaperedQuadSegment(
        startX,
        startY,
        (startX + last.x) * 0.5,
        (startY + last.y) * 0.5,
        last.x,
        last.y,
        (prev.width + last.width) * 0.5,
        Math.max(MIN_PEN_WIDTH * 0.85, last.width * 0.78)
      );
    }

    // Subtle organic reaction when user finishes drawing something near an awake Inkling
    if (this.character && this.tool === "pen" && count >= 3) {
      const last = this.strokePoints[count - 1];
      const dist = Math.hypot(
        last.x - this.character.x,
        last.y - (this.character.y - this.character.height * 0.5)
      );
      if (dist < 320 && this.character.emotion === "idle") {
        // Gentle intrigued micro-squash
        this.character.scaleVelY += 1.6;
        this.character.scaleVelX -= 1.2;
      }
    }

    this.isDrawing = false;
    this.activePointerId = null;
    this.activePointerType = null;
    this.strokePoints = [];
    this.sfxHooks.onScratchStop?.();

    if (this.tool === "eraser") {
      this.recomputeHasWorldInk();
    }

    // Check immediately if the user just boxed Inkling in or erased a doorway!
    if (this.character && !this.character.isDragged) {
      this.evaluateCageEnclosure(this.character);
    }

    this.strokeCompleteListeners.forEach((fn) => fn());
  }

  public handlePointerLeave(): void {
    this.pointerX = null;
    this.pointerY = null;
    this.updateCursorMode();
  }

  private toLogical(clientX: number, clientY: number): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect();
    return {
      x: clientX - rect.left,
      y: clientY - rect.top,
    };
  }

  private computePenWidth(
    velocity: number,
    pressure: number,
    pointerType = "mouse"
  ): number {
    if (this.tool === "eraser") return ERASER_WIDTH;

    // Fast strokes taper thin; slow strokes pool richer like a real fountain nib
    const speedFactor = clamp(velocity / 2.2, 0, 1);
    const velWidth = lerp(MAX_PEN_WIDTH, MIN_PEN_WIDTH, Math.pow(speedFactor, 0.72));

    // Apple Pencil / stylus native pressure curve blended smoothly with velocity
    const isStylus =
      pointerType === "pen" || (pressure > 0 && Math.abs(pressure - 0.5) > 0.02);
    if (isStylus && pressure > 0) {
      const curvedPressure = Math.pow(clamp(pressure, 0.05, 1), 0.85);
      const pressureWidth = lerp(
        MIN_PEN_WIDTH * 0.75,
        MAX_PEN_WIDTH * 1.35,
        curvedPressure
      );
      return lerp(velWidth, pressureWidth, pointerType === "pen" ? 0.72 : 0.55);
    }
    return velWidth;
  }

  private drawInkDot(x: number, y: number, width: number): void {
    const ctx = this.worldCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (this.tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillStyle = "rgba(0,0,0,1)";
    } else {
      ctx.globalCompositeOperation = "source-over";
      ctx.fillStyle = this.color;
    }
    ctx.beginPath();
    ctx.arc(x, y, width * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawTaperedQuadSegment(
    x0: number,
    y0: number,
    cx: number,
    cy: number,
    x1: number,
    y1: number,
    w0: number,
    w1: number
  ): void {
    const ctx = this.worldCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (this.tool === "eraser") {
      ctx.globalCompositeOperation = "destination-out";
      ctx.strokeStyle = "rgba(0,0,0,1)";
      ctx.lineWidth = ERASER_WIDTH;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.quadraticCurveTo(cx, cy, x1, y1);
      ctx.stroke();
      ctx.restore();
      return;
    }

    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = this.color;

    // Approximate curve arc length to subdivide smoothly for silky variable width
    const approxLen =
      Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
    const steps = Math.max(4, Math.min(48, Math.ceil(approxLen / 1.5)));

    let prevX = x0;
    let prevY = y0;

    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const inv = 1 - t;
      const px = inv * inv * x0 + 2 * inv * t * cx + t * t * x1;
      const py = inv * inv * y0 + 2 * inv * t * cy + t * t * y1;
      const w = lerp(w0, w1, t);

      ctx.lineWidth = w;
      ctx.beginPath();
      ctx.moveTo(prevX, prevY);
      ctx.lineTo(px, py);
      ctx.stroke();

      prevX = px;
      prevY = py;
    }

    ctx.restore();
  }

  private recomputeHasWorldInk(): void {
    const w = this.worldCanvas.width;
    const h = this.worldCanvas.height;
    if (w <= 0 || h <= 0) {
      this.hasWorldInk = false;
      this.emit();
      return;
    }
    const data = this.worldCtx.getImageData(0, 0, w, h).data;
    let found = false;
    // Stride by 16 pixels for instant scan
    for (let i = 3; i < data.length; i += 64) {
      if (data[i] > 12) {
        found = true;
        break;
      }
    }
    if (!found) {
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 12) {
          found = true;
          break;
        }
      }
    }
    if (found !== this.hasWorldInk) {
      this.hasWorldInk = found;
      this.emit();
    }
  }

  // ---------------------------------------------------------------------------
  // Wake Up Extraction & Sleep
  // ---------------------------------------------------------------------------

  public wakeUp(): WakeUpResult {
    if (this.character) {
      return { ok: true };
    }

    // Complete any running starter-doodle animation first so the whole creature wakes up cleanly
    if (this.doodleAnim) {
      this.finishStarterDoodleImmediately();
    }

    const pw = this.worldCanvas.width;
    const ph = this.worldCanvas.height;
    if (pw === 0 || ph === 0) {
      return { ok: false, reason: "empty" };
    }

    const img = this.worldCtx.getImageData(0, 0, pw, ph);
    const data = img.data;

    let minX = pw;
    let minY = ph;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < ph; y++) {
      const rowOffset = y * pw * 4;
      for (let x = 0; x < pw; x++) {
        const alpha = data[rowOffset + x * 4 + 3];
        if (alpha > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) {
      return { ok: false, reason: "empty" };
    }

    // Small 2 device-pixel padding so antialiased edges remain spotless
    const pad = Math.ceil(2 * this.dpr);
    const srcX = Math.max(0, minX - pad);
    const srcY = Math.max(0, minY - pad);
    const srcRight = Math.min(pw, maxX + 1 + pad);
    const srcBottom = Math.min(ph, maxY + 1 + pad);
    const srcW = srcRight - srcX;
    const srcH = srcBottom - srcY;

    const logicalW = srcW / this.dpr;
    const logicalH = srcH / this.dpr;

    if (logicalW < 6 && logicalH < 6) {
      return { ok: false, reason: "too-small" };
    }

    // Extract exact HiDPI pixels into offscreen sprite canvas
    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = srcW;
    spriteCanvas.height = srcH;
    const spriteCtx = spriteCanvas.getContext("2d");
    if (!spriteCtx) {
      return { ok: false, reason: "empty" };
    }
    spriteCtx.drawImage(
      this.worldCanvas,
      srcX,
      srcY,
      srcW,
      srcH,
      0,
      0,
      srcW,
      srcH
    );

    // Clear those exact pixels from World Layer
    this.worldCtx.save();
    this.worldCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.worldCtx.clearRect(srcX, srcY, srcW, srcH);
    this.worldCtx.restore();
    this.hasWorldInk = false;

    // Find upper-body ink centroid so procedural eyes sit naturally on the "head/face"
    const upperStartY = Math.floor(srcH * 0.08);
    const upperEndY = Math.max(upperStartY + 1, Math.floor(srcH * 0.48));
    let sumX = 0;
    let sumY = 0;
    let weight = 0;

    for (let y = upperStartY; y < upperEndY; y++) {
      const worldY = srcY + y;
      const rowOffset = worldY * pw * 4;
      for (let x = 0; x < srcW; x++) {
        const worldX = srcX + x;
        const a = data[rowOffset + worldX * 4 + 3];
        if (a > 24) {
          sumX += x * a;
          sumY += y * a;
          weight += a;
        }
      }
    }

    const eyeAnchorX =
      weight > 0 ? clamp(sumX / weight / srcW, 0.28, 0.72) : 0.5;
    const eyeAnchorY =
      weight > 0 ? clamp(sumY / weight / srcH, 0.2, 0.42) : 0.3;

    const minDim = Math.min(logicalW, logicalH);
    const eyeRadius = clamp(minDim * 0.085, 4.8, 10.5);
    const eyeSpacing = clamp(eyeRadius * 2.55, 13, Math.max(15, logicalW * 0.34));

    // Measure bottom 22% ink footprint so drop-shadow grounds directly beneath the feet
    const footStartY = Math.floor(srcH * 0.78);
    let footMinX = srcW;
    let footMaxX = -1;
    for (let y = footStartY; y < srcH; y++) {
      const worldY = srcY + y;
      const rowOffset = worldY * pw * 4;
      for (let x = 0; x < srcW; x++) {
        const worldX = srcX + x;
        if (data[rowOffset + worldX * 4 + 3] > 24) {
          if (x < footMinX) footMinX = x;
          if (x > footMaxX) footMaxX = x;
        }
      }
    }
    const footCenterOffsetX =
      footMaxX >= footMinX
        ? ((footMinX + footMaxX) * 0.5 - srcW * 0.5) / this.dpr
        : 0;
    const footSpanWidth =
      footMaxX >= footMinX
        ? clamp(((footMaxX - footMinX) / this.dpr) * 1.15, logicalW * 0.42, logicalW * 0.92)
        : logicalW * 0.74;

    // Anchor at bottom-center of extracted bounding box
    const anchorX = (srcX + srcW * 0.5) / this.dpr;
    const anchorY = (srcY + srcH) / this.dpr;

    this.character = {
      spriteCanvas,
      width: logicalW,
      height: logicalH,
      x: anchorX,
      y: anchorY,
      eyeAnchorX,
      eyeAnchorY,
      eyeRadius,
      eyeSpacing,
      footCenterOffsetX,
      footSpanWidth,

      targetX: null,
      targetY: null,
      walkPhase: "hopping",
      phaseTimer: 0,
      hopStartX: anchorX,
      hopStartY: anchorY,
      hopEndX: anchorX,
      hopEndY: anchorY,
      hopDuration: 0.34,
      hopPeak: 24,
      hopHeight: 0,
      facingDir: 1,

      scaleX: 0.88,
      scaleY: 1.15,
      scaleVelX: 0,
      scaleVelY: 0,
      rotation: 0,
      rotVel: 0,

      wakeTime: 0,

      emotion: "idle",
      emotionTime: 0,
      emotionParticleTimer: 0,

      gazeX: 0,
      gazeY: 0,
      blinkProgress: 0,
      blinkState: "open",
      blinkTimer: 0.55,
      doubleBlinkQueued: true,

      audioTarget: 0,
      audioSmoothed: 0,

      isDragged: false,
      dragPointerId: null,
      dragOffsetX: 0,
      dragOffsetY: 0,
      dragLift: 0,
      isDropping: false,
      dropVelocity: 0,
      dragVelX: 0,
      lastDragX: anchorX,

      lastEraserFleeAt: -10,
      recentBonkTimes: [],
      isTrappedInCage: false,
      cagePaceTimer: 0.7,
      cagePaceDir: 1,
      lastCageCheckAt: 0,
      escapeGraceTimer: 0,

      mountedProp: null,
      hasEscapedOffscreen: false,
      pendingMount: null,
    };

    // Celebratory wake-up sparkle burst & dust puff
    this.spawnSparkles(anchorX, anchorY - logicalH * 0.55, 8);
    this.spawnDustPuffs(anchorX, anchorY, 6, 1.1);

    this.emit();
    return {
      ok: true,
      bounds: {
        x: srcX / this.dpr,
        y: srcY / this.dpr,
        width: logicalW,
        height: logicalH,
      },
    };
  }

  public sleep(): void {
    if (!this.character) return;

    const c = this.character;
    // Stamp any mounted prop (e.g., horse) back onto World Layer first
    if (c.mountedProp) {
      const m = c.mountedProp;
      this.worldCtx.save();
      this.worldCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      this.worldCtx.translate(c.x, c.y);
      if (c.facingDir < 0) {
        this.worldCtx.scale(-1, 1);
      }
      this.worldCtx.drawImage(
        m.spriteCanvas,
        -m.width * 0.5,
        -m.height,
        m.width,
        m.height
      );
      this.worldCtx.restore();
    }

    // Stamp Inkling cleanly back onto the World Layer at its current resting position
    const seatLift = c.mountedProp ? c.mountedProp.seatOffsetY : 0;
    const seatShiftX = c.mountedProp
      ? c.mountedProp.seatOffsetX * (c.facingDir < 0 ? -1 : 1)
      : 0;
    this.worldCtx.save();
    this.worldCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.worldCtx.drawImage(
      c.spriteCanvas,
      c.x + seatShiftX - c.width * 0.5,
      c.y - seatLift - c.height,
      c.width,
      c.height
    );
    this.worldCtx.restore();

    this.spawnDustPuffs(c.x, c.y, 5, 0.7);
    this.characterDrawingTask = null;
    this.pendingControlAction = null;
    this.sfxHooks.onScratchStop?.();
    this.character = null;
    this.hasWorldInk = true;
    this.emit();
  }

  // ---------------------------------------------------------------------------
  // Character Control API
  // ---------------------------------------------------------------------------

  public setEmotion(emotion: InklingEmotion): void {
    if (!this.character) return;
    this.character.emotion = emotion;
    this.character.emotionTime = 0;
    this.character.emotionParticleTimer = 0.05;

    // Immediate expressive impulse on emotion switch
    switch (emotion) {
      case "happy":
        this.character.scaleVelY += 4.2;
        this.character.scaleVelX -= 2.8;
        this.spawnSparkles(
          this.character.x,
          this.character.y - this.character.height * 0.7,
          6
        );
        break;
      case "panicked":
        this.character.scaleVelY += 3.5;
        this.character.scaleVelX -= 2.5;
        this.spawnSweatDrop(this.character);
        break;
      case "curious":
        this.character.rotVel += 2.2;
        this.spawnQuestionMark(this.character);
        break;
      case "grumpy":
        this.character.scaleVelY -= 3.2;
        this.character.scaleVelX += 3.0;
        break;
      case "proud":
        this.character.scaleVelY += 3.6;
        this.character.scaleVelX += 1.2;
        this.spawnGlints(this.character, 4);
        break;
      case "shivering":
        this.character.scaleVelX -= 2.2;
        break;
      case "sleepy":
        this.character.scaleVelY -= 1.5;
        break;
      default:
        break;
    }

    this.emit();
  }

  public walkTo(x: number, y: number, allowOffscreen = false): void {
    if (!this.character) return;
    const c = this.character;

    if (allowOffscreen) {
      c.targetX = x;
      c.targetY = y;
    } else {
      const padX = Math.max(48, c.width * 0.5 + 24);
      const minY = Math.max(72, c.height + 28);
      const maxY = Math.max(minY + 10, this.height - 118);

      c.targetX = clamp(x, padX, Math.max(padX, this.width - padX));
      c.targetY = clamp(y, minY, maxY);
    }

    if (c.walkPhase === "none") {
      this.beginAnticipation(c);
    }
  }

  public walkToRandom(): { x: number; y: number } | null {
    if (!this.character) return null;
    const c = this.character;

    const padX = Math.max(64, c.width * 0.5 + 40);
    const minY = Math.max(88, c.height + 44);
    const maxY = Math.max(minY + 20, this.height - 132);

    // Pick a point noticeably away from current position so hopping physics shine
    let bestX = c.x;
    let bestY = c.y;
    let bestDist = -1;

    for (let i = 0; i < 6; i++) {
      const rx = lerp(padX, Math.max(padX, this.width - padX), Math.random());
      const ry = lerp(minY, maxY, Math.random());
      const d = Math.hypot(rx - c.x, ry - c.y);
      if (d > bestDist && d > 140) {
        bestDist = d;
        bestX = rx;
        bestY = ry;
        break;
      }
      if (d > bestDist) {
        bestDist = d;
        bestX = rx;
        bestY = ry;
      }
    }

    this.walkTo(bestX, bestY);
    return { x: bestX, y: bestY };
  }

  /**
   * Audio-reactive bounce hook (0..1). Call per-frame from an audio analyser or voice stream
   * so the Inkling rhythmically bounces and squashes as it talks.
   */
  public setAudioAmplitude(level: number): void {
    if (!this.character) return;
    this.character.audioTarget = clamp(level, 0, 1);
  }

  /**
   * Perform an expressive in-place hop with anticipation, squash/stretch, and dust puffs.
   */
  public hop(): void {
    if (!this.character) return;
    const c = this.character;
    c.hopStartX = c.x;
    c.hopStartY = c.y;
    c.hopEndX = c.x;
    c.hopEndY = c.y;
    c.hopDuration = 0.36;
    c.hopPeak = 36;
    c.phaseTimer = 0;
    c.walkPhase = "hopping";
    c.scaleX = 0.84;
    c.scaleY = 1.2;
    c.scaleVelX = 0;
    c.scaleVelY = 0;
    this.spawnDustPuffs(c.x, c.y, 5, 0.95);
    this.sfxHooks.onHopTakeoff?.();
  }

  /**
   * Execute a Gemini Live `control_inkling` tool call using normalized 0..1000 coordinates.
   * Queues automatically if Inkling is currently mid-sketch so tool calls never fight each other.
   */
  public controlInkling(args: ControlInklingArgs): { ok: boolean } {
    if (!this.character) return { ok: false };

    // If Inkling is actively sketching a doodle, queue the follow-up command cleanly
    if (this.characterDrawingTask) {
      if (args.action === "ride" && this.characterDrawingTask.mountCandidate) {
        this.characterDrawingTask.mountCandidate.autoMount = true;
      }
      this.pendingControlAction = args;
      return { ok: true };
    }

    const validEmotions: InklingEmotion[] = [
      "idle",
      "happy",
      "curious",
      "panicked",
      "grumpy",
      "shivering",
      "proud",
      "sleepy",
    ];

    if (args.emotion && validEmotions.includes(args.emotion)) {
      this.setEmotion(args.emotion);
    }

    const hasTarget =
      typeof args.target_x === "number" &&
      Number.isFinite(args.target_x) &&
      typeof args.target_y === "number" &&
      Number.isFinite(args.target_y);

    const targetPxX = hasTarget
      ? (clamp(args.target_x as number, 0, 1000) / 1000) * this.width
      : null;
    const targetPxY = hasTarget
      ? (clamp(args.target_y as number, 0, 1000) / 1000) * this.height
      : null;

    switch (args.action) {
      case "ride":
        this.mountLastProp(targetPxX, targetPxY);
        break;
      case "dismount":
        this.dismountProp();
        break;
      case "walk_to":
        if (targetPxX !== null && targetPxY !== null) {
          this.walkTo(targetPxX, targetPxY);
        } else {
          this.walkToRandom();
        }
        break;
      case "hop":
        if (targetPxX !== null && targetPxY !== null) {
          this.walkTo(targetPxX, targetPxY);
        } else {
          this.hop();
        }
        break;
      case "shiver":
        if (!args.emotion) {
          this.setEmotion("shivering");
        }
        break;
      case "panic": {
        this.setEmotion("panicked");
        const c = this.character;
        if (c) {
          this.spawnSweatDrop(c);
          this.spawnSweatDrop(c);
          this.spawnSweatDrop(c);
        }
        if (targetPxX !== null && targetPxY !== null) {
          this.walkTo(targetPxX, targetPxY);
        } else if (c) {
          // Recoil backwards away from the scary drawing / last pointer location
          const awayDir =
            this.pointerX !== null
              ? c.x >= this.pointerX
                ? 1
                : -1
              : c.x > this.width * 0.5
              ? -1
              : 1;
          this.walkTo(c.x + awayDir * 145, c.y + 18);
        } else {
          this.hop();
        }
        break;
      }
      case "idle":
        if (!args.emotion) {
          this.setEmotion("idle");
        }
        break;
      default:
        if (targetPxX !== null && targetPxY !== null) {
          this.walkTo(targetPxX, targetPxY);
        }
        break;
    }

    return { ok: true };
  }

  /**
   * Extracts the most recently drawn rideable prop (e.g., horse, skateboard, rocket)
   * from the World Layer and leaps Inkling right onto its saddle to ride across the page!
   */
  public mountLastProp(
    rideToX: number | null = null,
    rideToY: number | null = null
  ): boolean {
    const c = this.character;
    if (!c) return false;

    // If already riding, gallop/cruise right to the requested destination
    if (c.mountedProp) {
      if (rideToX !== null && rideToY !== null) {
        this.walkTo(rideToX, rideToY);
      } else {
        this.startCelebratoryRide(c);
      }
      return true;
    }

    const cand = this.lastDrawnMount;
    if (!cand) {
      this.walkToRandom();
      return false;
    }

    const pad = Math.ceil(10 * this.dpr);
    const pw = this.worldCanvas.width;
    const ph = this.worldCanvas.height;
    const roiLeft = clamp(Math.floor(cand.minX * this.dpr) - pad, 0, pw - 1);
    const roiTop = clamp(Math.floor(cand.minY * this.dpr) - pad, 0, ph - 1);
    const roiRight = clamp(Math.ceil(cand.maxX * this.dpr) + pad, roiLeft + 1, pw);
    const roiBottom = clamp(Math.ceil(cand.maxY * this.dpr) + pad, roiTop + 1, ph);
    const roiW = roiRight - roiLeft;
    const roiH = roiBottom - roiTop;
    if (roiW < 4 || roiH < 4) return false;

    const img = this.worldCtx.getImageData(roiLeft, roiTop, roiW, roiH);
    const data = img.data;
    let minX = roiW;
    let minY = roiH;
    let maxX = -1;
    let maxY = -1;

    for (let y = 0; y < roiH; y++) {
      const row = y * roiW * 4;
      for (let x = 0; x < roiW; x++) {
        if (data[row + x * 4 + 3] > 12) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }

    if (maxX < minX || maxY < minY) return false;

    const edgePad = Math.ceil(2 * this.dpr);
    const srcX = Math.max(0, roiLeft + minX - edgePad);
    const srcY = Math.max(0, roiTop + minY - edgePad);
    const srcRight = Math.min(pw, roiLeft + maxX + 1 + edgePad);
    const srcBottom = Math.min(ph, roiTop + maxY + 1 + edgePad);
    const srcW = srcRight - srcX;
    const srcH = srcBottom - srcY;

    const spriteCanvas = document.createElement("canvas");
    spriteCanvas.width = srcW;
    spriteCanvas.height = srcH;
    const sCtx = spriteCanvas.getContext("2d");
    if (!sCtx) return false;

    sCtx.drawImage(this.worldCanvas, srcX, srcY, srcW, srcH, 0, 0, srcW, srcH);

    // Clear the prop pixels from the static World Layer — it's now a living rideable mount!
    this.worldCtx.save();
    this.worldCtx.setTransform(1, 0, 0, 1, 0, 0);
    this.worldCtx.clearRect(srcX, srcY, srcW, srcH);
    this.worldCtx.restore();
    this.recomputeHasWorldInk();

    const logicalW = srcW / this.dpr;
    const logicalH = srcH / this.dpr;
    const mountAnchorX = (srcX + srcW * 0.5) / this.dpr;
    const mountAnchorY = (srcY + srcH) / this.dpr;

    const seatOffsetX = clamp(cand.saddleX - mountAnchorX, -logicalW * 0.3, logicalW * 0.3);
    const seatOffsetY = clamp(mountAnchorY - cand.saddleY, logicalH * 0.18, logicalH * 0.78);

    const prop: MountedProp = {
      label: cand.label,
      spriteCanvas,
      width: logicalW,
      height: logicalH,
      seatOffsetX,
      seatOffsetY,
      gait: cand.gait,
      escapeOffscreen: cand.escapeOffscreen,
    };

    this.lastDrawnMount = null;

    // Launch Inkling in a joyful high-arc mounting leap straight into the saddle!
    c.pendingMount = {
      prop,
      mountAnchorX,
      mountAnchorY,
      rideAfterX: rideToX,
      rideAfterY: rideToY,
    };
    c.targetX = mountAnchorX + seatOffsetX;
    c.targetY = mountAnchorY - seatOffsetY;
    c.hopStartX = c.x;
    c.hopStartY = c.y;
    c.hopEndX = c.targetX;
    c.hopEndY = c.targetY;
    c.hopDuration = 0.42;
    c.hopPeak = 54;
    c.phaseTimer = 0;
    c.walkPhase = "hopping";
    c.facingDir = c.hopEndX >= c.x ? 1 : -1;
    c.scaleX = 0.84;
    c.scaleY = 1.22;
    c.scaleVelX = 0;
    c.scaleVelY = 0;
    this.spawnDustPuffs(c.x, c.y, 5, 0.95);
    this.sfxHooks.onHopTakeoff?.();
    return true;
  }

  private startCelebratoryRide(c: LivingCharacter): void {
    // Organic "fed up" getaway rocket blasts diagonally up & completely off the top-right edge!
    if (c.mountedProp?.gait === "fly" && c.mountedProp.escapeOffscreen) {
      this.walkTo(this.width + 260, -240, true);
      return;
    }

    const padX = Math.max(84, (c.mountedProp?.width ?? c.width) * 0.5 + 32);
    const targetX =
      c.x < this.width * 0.5
        ? clamp(this.width * 0.78, padX, Math.max(padX, this.width - padX))
        : clamp(this.width * 0.22, padX, Math.max(padX, this.width - padX));
    const targetY = clamp(
      c.y + (Math.random() - 0.5) * 60,
      Math.max(120, c.height + (c.mountedProp?.height ?? 60) + 20),
      Math.max(140, this.height - 122)
    );
    this.walkTo(targetX, targetY);
  }

  /**
   * Calls Inkling back onto the center of the sketchbook after a getaway rocket escape!
   */
  public callBackFromEscape(): boolean {
    const c = this.character;
    if (!c) return false;
    c.mountedProp = null;
    c.pendingMount = null;
    c.hasEscapedOffscreen = false;
    c.targetX = null;
    c.targetY = null;
    c.walkPhase = "none";
    c.x = this.width * 0.5;
    c.y = clamp(this.height * 0.56, Math.max(140, c.height + 40), Math.max(180, this.height - 140));
    c.dragLift = 110;
    c.isDropping = true;
    c.dropVelocity = 0;
    c.hopHeight = 0;
    c.rotation = 0;
    this.setEmotion("happy");
    this.spawnSparkles(c.x, c.y - c.height * 0.55, 10);
    this.sfxHooks.onHopTakeoff?.();
    this.emit();
    this.emitSystemEvent(
      "called_back",
      "[SYSTEM EVENT: The human apologized and called you back onto the sketchbook page! React playfully and forgive them (for now) in 1–2 short sentences!]"
    );
    return true;
  }

  public dismountProp(): void {
    const c = this.character;
    if (!c || !c.mountedProp) return;

    const m = c.mountedProp;
    // Stamp the mount cleanly back onto the sketchbook page
    this.worldCtx.save();
    this.worldCtx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.worldCtx.translate(c.x, c.y);
    if (c.facingDir < 0) {
      this.worldCtx.scale(-1, 1);
    }
    this.worldCtx.drawImage(m.spriteCanvas, -m.width * 0.5, -m.height, m.width, m.height);
    this.worldCtx.restore();
    this.hasWorldInk = true;

    const dismountX = clamp(
      c.x + c.facingDir * (m.width * 0.55 + 24),
      48,
      Math.max(48, this.width - 48)
    );
    c.mountedProp = null;
    c.hopStartX = c.x;
    c.hopStartY = c.y - m.seatOffsetY;
    c.hopEndX = dismountX;
    c.hopEndY = c.y;
    c.targetX = dismountX;
    c.targetY = c.y;
    c.hopDuration = 0.34;
    c.hopPeak = 32;
    c.phaseTimer = 0;
    c.walkPhase = "hopping";
    this.sfxHooks.onHopTakeoff?.();
    this.emit();
  }

  /**
   * Spawns a hand-drawn ink living effect at normalized 0..1000 coordinates for `duration_ms`.
   */
  public spawnEffect(args: SpawnEffectArgs): { ok: boolean } {
    const validEffects: EffectKind[] = [
      "rain",
      "steam",
      "sparkles",
      "hearts",
      "fire",
      "zzz",
    ];
    if (!validEffects.includes(args.effect)) {
      return { ok: false };
    }

    const logicalX = (clamp(args.x, 0, 1000) / 1000) * this.width;
    const logicalY = (clamp(args.y, 0, 1000) / 1000) * this.height;
    const durationSec = clamp((args.duration_ms ?? 6000) / 1000, 1, 20);

    this.activeEmitters.push({
      kind: args.effect,
      x: logicalX,
      y: logicalY,
      elapsed: 0,
      duration: durationSec,
      emitAccum: 1, // Emit an immediate initial burst on the very first frame
    });

    // Keep emitter count bounded cleanly for guaranteed 60 FPS
    if (this.activeEmitters.length > 10) {
      this.activeEmitters.shift();
    }

    return { ok: true };
  }

  /**
   * Corner-preserving polyline subdivision: keeps sharp angles crisp (roofs, ears, digits)
   * while smoothing gentle bends organically like a fountain pen.
   */
  private buildCornerPreservingSegments(
    polylines: Array<{ pts: Array<{ x: number; y: number }>; widthScale?: number }>
  ): {
    segments: AnimatedDoodleSegment[];
    totalLength: number;
    bounds: { minX: number; minY: number; maxX: number; maxY: number };
  } {
    const segments: AnimatedDoodleSegment[] = [];
    let cum = 0;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const poly of polylines) {
      const pts = poly.pts;
      if (pts.length < 2) continue;

      const baseW = 3.9 * (poly.widthScale ?? 1);
      const dense: Array<{ x: number; y: number }> = [pts[0]];

      for (let i = 0; i < pts.length - 1; i++) {
        const a = pts[i];
        const b = pts[i + 1];
        const segLen = Math.hypot(b.x - a.x, b.y - a.y);
        if (segLen < 0.2) continue;

        // Check if corner at b is sharp or gentle
        let useCurve = false;
        let cp = b;
        let nextEnd = b;

        if (i + 2 < pts.length) {
          const c = pts[i + 2];
          const v1x = b.x - a.x;
          const v1y = b.y - a.y;
          const v2x = c.x - b.x;
          const v2y = c.y - b.y;
          const l1 = Math.hypot(v1x, v1y) || 1;
          const l2 = Math.hypot(v2x, v2y) || 1;
          const dot = (v1x * v2x + v1y * v2y) / (l1 * l2);

          // Gentle bend (> ~120° interior angle): subtly round the corner; sharp corner: stay crisp!
          if (dot > 0.45 && l1 > 6 && l2 > 6) {
            useCurve = true;
            const trim = Math.min(0.28, 7 / Math.min(l1, l2));
            const entry = {
              x: lerp(b.x, a.x, trim),
              y: lerp(b.y, a.y, trim),
            };
            const exit = {
              x: lerp(b.x, c.x, trim),
              y: lerp(b.y, c.y, trim),
            };

            const subLin = Math.max(2, Math.ceil(Math.hypot(entry.x - dense[dense.length - 1].x, entry.y - dense[dense.length - 1].y) / 6));
            const startPt = dense[dense.length - 1];
            for (let k = 1; k <= subLin; k++) {
              const t = k / subLin;
              dense.push({
                x: lerp(startPt.x, entry.x, t),
                y: lerp(startPt.y, entry.y, t),
              });
            }

            cp = b;
            nextEnd = exit;
            const subQuad = 5;
            for (let k = 1; k <= subQuad; k++) {
              const t = k / subQuad;
              const inv = 1 - t;
              dense.push({
                x: inv * inv * entry.x + 2 * inv * t * cp.x + t * t * nextEnd.x,
                y: inv * inv * entry.y + 2 * inv * t * cp.y + t * t * nextEnd.y,
              });
            }
          }
        }

        if (!useCurve) {
          const startPt = dense[dense.length - 1];
          const d = Math.hypot(b.x - startPt.x, b.y - startPt.y);
          const steps = Math.max(2, Math.min(18, Math.ceil(d / 6)));
          for (let k = 1; k <= steps; k++) {
            const t = k / steps;
            dense.push({
              x: lerp(startPt.x, b.x, t),
              y: lerp(startPt.y, b.y, t),
            });
          }
        }
      }

      for (let i = 1; i < dense.length; i++) {
        const p0 = dense[i - 1];
        const p1 = dense[i];
        const len = Math.hypot(p1.x - p0.x, p1.y - p0.y);
        if (len < 0.15) continue;

        minX = Math.min(minX, p0.x, p1.x);
        minY = Math.min(minY, p0.y, p1.y);
        maxX = Math.max(maxX, p0.x, p1.x);
        maxY = Math.max(maxY, p0.y, p1.y);

        const u = i / dense.length;
        const taper = 0.82 + 0.24 * Math.sin(u * Math.PI);
        segments.push({
          x0: p0.x,
          y0: p0.y,
          x1: p1.x,
          y1: p1.y,
          width: baseW * taper,
          cumStart: cum,
          cumEnd: cum + len,
        });
        cum += len;
      }
    }

    return {
      segments,
      totalLength: cum,
      bounds: {
        minX: Number.isFinite(minX) ? minX : 0,
        minY: Number.isFinite(minY) ? minY : 0,
        maxX: Number.isFinite(maxX) ? maxX : 0,
        maxY: Number.isFinite(maxY) ? maxY : 0,
      },
    };
  }

  /**
   * Has Inkling physically waddle over to the starting point and sketch a storybook prop,
   * handwritten text (like "= 5"), or custom strokes onto the World Layer in real time.
   */
  public drawDoodle(args: DrawDoodleArgs): { ok: boolean; drawn: string } {
    // Don't interrupt an active ride-mount sketch (e.g., horse) with a delayed previous tool call
    if (this.characterDrawingTask?.mountCandidate?.autoMount && !args.mount) {
      return { ok: true, drawn: args.label || "doodle" };
    }

    const label = (args.label || args.text || args.preset || "doodle").trim() || "doodle";
    const validColors: InkColor[] = [
      "#1C1917",
      "#DC2626",
      "#2563EB",
      "#D97706",
    ];
    const strokeColor: InkColor =
      args.color && validColors.includes(args.color) ? args.color : "#1C1917";

    // Determine target logical center (x, y)
    let centerX: number | null =
      typeof args.x === "number" && Number.isFinite(args.x)
        ? (clamp(args.x, 80, 920) / 1000) * this.width
        : null;
    let centerY: number | null =
      typeof args.y === "number" && Number.isFinite(args.y)
        ? (clamp(args.y, 100, 820) / 1000) * this.height
        : null;

    // Extract raw stroke centroid if Gemini provided strokes without explicit x/y
    const rawPolys: Array<{ pts: Array<{ x: number; y: number }>; widthScale?: number }> = [];
    let rawSumX = 0;
    let rawSumY = 0;
    let rawCount = 0;

    for (const rawStroke of args.strokes || []) {
      if (!Array.isArray(rawStroke) || rawStroke.length < 2) continue;
      const pts = rawStroke
        .filter(
          (pt) =>
            Array.isArray(pt) &&
            pt.length >= 2 &&
            Number.isFinite(pt[0]) &&
            Number.isFinite(pt[1])
        )
        .map(([nx, ny]) => {
          const lx = (clamp(nx, 30, 970) / 1000) * this.width;
          const ly = (clamp(ny, 35, 880) / 1000) * this.height;
          rawSumX += lx;
          rawSumY += ly;
          rawCount++;
          return { x: lx, y: ly };
        });
      if (pts.length >= 2) {
        rawPolys.push({ pts });
      }
    }

    if (centerX === null || centerY === null) {
      if (rawCount > 0) {
        centerX = rawSumX / rawCount;
        centerY = rawSumY / rawCount;
      } else if (this.character) {
        // Pick a clean open spot right beside Inkling
        const offsetDir = this.character.x > this.width * 0.55 ? -1 : 1;
        centerX = clamp(
          this.character.x + offsetDir * Math.max(130, this.character.width * 0.95),
          110,
          Math.max(120, this.width - 110)
        );
        centerY = clamp(
          this.character.y - this.character.height * 0.45,
          140,
          Math.max(160, this.height - 170)
        );
      } else {
        centerX = this.width * 0.55;
        centerY = this.height * 0.48;
      }
    }

    const userScale = clamp(
      typeof args.scale === "number" && Number.isFinite(args.scale)
        ? args.scale
        : 1,
      0.55,
      1.6
    );

    let chosenPolys: Array<{ pts: Array<{ x: number; y: number }>; widthScale?: number }> = [];
    let mountCandidate: MountCandidate | null = null;

    // 1. Handwritten text mode (e.g., "= 5", "HI!", "42")
    if (args.text && args.text.trim().length > 0) {
      const charH = clamp(44 * userScale, 28, 72);
      const textStrokes = generateHandwrittenTextStrokes(
        args.text,
        centerX,
        centerY,
        charH
      );
      chosenPolys = textStrokes.map((pts) => ({ pts, widthScale: 1.05 }));
    } else {
      // 2. Storybook template mode (explicit preset OR recognized label when raw strokes are sparse)
      const template = resolveDoodleTemplate(args.preset, args.label);
      const shouldUseTemplate =
        template !== null &&
        (Boolean(args.preset) || rawPolys.length < 5);

      if (template && shouldUseTemplate) {
        const radius = clamp(
          template.baseRadius * userScale,
          44,
          Math.min(this.width, this.height) * 0.22
        );
        // Clamp center so the whole prop fits cleanly inside the sketchbook page
        const cx = clamp(centerX, radius + 28, Math.max(radius + 28, this.width - radius - 28));
        const cy = clamp(centerY, radius + 36, Math.max(radius + 36, this.height - radius - 110));

        chosenPolys = template.strokes.map((st) => ({
          widthScale: st.widthScale,
          pts: st.points.map(([nx, ny]) => ({
            x: cx + nx * radius,
            y: cy + ny * radius,
          })),
        }));

        if (template.rideable || args.mount) {
          const [sx, sy] = template.saddleOffset ?? [0, -0.15];
          const isEscapeRocket =
            (template.gait ?? "gallop") === "fly" &&
            (Boolean(args.escape) ||
              /getaway|escape|quit|leave|blast/i.test(label));
          mountCandidate = {
            label,
            minX: cx - radius,
            minY: cy - radius,
            maxX: cx + radius,
            maxY: cy + radius,
            saddleX: cx + sx * radius,
            saddleY: cy + sy * radius,
            gait: template.gait ?? "gallop",
            autoMount: Boolean(args.mount),
            escapeOffscreen: isEscapeRocket,
          };
        }
      } else {
        // 3. Freeform custom strokes from Gemini
        chosenPolys = rawPolys;
      }
    }

    const built = this.buildCornerPreservingSegments(chosenPolys);
    if (built.segments.length === 0 || built.totalLength <= 0) {
      return { ok: false, drawn: label };
    }

    // Refine mountCandidate bounds to exact drawn ink bounds
    if (mountCandidate) {
      mountCandidate.minX = built.bounds.minX;
      mountCandidate.minY = built.bounds.minY;
      mountCandidate.maxX = built.bounds.maxX;
      mountCandidate.maxY = built.bounds.maxY;
    } else if (args.mount) {
      mountCandidate = {
        label,
        minX: built.bounds.minX,
        minY: built.bounds.minY,
        maxX: built.bounds.maxX,
        maxY: built.bounds.maxY,
        saddleX: (built.bounds.minX + built.bounds.maxX) * 0.5,
        saddleY: lerp(built.bounds.minY, built.bounds.maxY, 0.38),
        gait: "gallop",
        autoMount: true,
        escapeOffscreen: Boolean(args.escape),
      };
    }

    const first = built.segments[0];
    const duration = clamp(built.totalLength / 320, 0.85, 2.7);

    // If Inkling is currently riding something else and draws a new doodle, dismount cleanly first
    if (this.character?.mountedProp && mountCandidate?.autoMount) {
      this.dismountProp();
    }

    // For handwritten text/math answers, stand cleanly to the RIGHT so Inkling never covers the user's equation
    const sideSign = args.text
      ? 1
      : this.character && this.character.x > first.x0
      ? 1
      : -1;
    const standOffset = this.character
      ? Math.max(38, this.character.width * 0.55 + 14)
      : 48;
    const approachX = clamp(
      first.x0 + sideSign * standOffset,
      48,
      Math.max(48, this.width - 48)
    );
    const approachY = clamp(
      first.y0 + (this.character ? this.character.height * 0.35 : 30),
      84,
      Math.max(94, this.height - 118)
    );

    this.characterDrawingTask = {
      phase: this.character ? "approaching" : "sketching",
      label,
      color: strokeColor,
      segments: built.segments,
      totalLength: built.totalLength,
      drawnLength: 0,
      elapsed: 0,
      duration,
      approachX,
      approachY,
      approachElapsed: 0,
      sideSign,
      tipX: first.x0,
      tipY: first.y0,
      mountCandidate,
    };

    if (this.character) {
      this.character.isDragged = false;
      this.walkTo(approachX, approachY);
    }

    return { ok: true, drawn: label };
  }

  /**
   * Capture a lightweight JPEG snapshot (base64 without data URI prefix) of the full canvas
   * (Paper + World Layer + Character Layer) downscaled to `maxWidth` pixels wide.
   */
  public captureSnapshot(maxWidth = 768, quality = 0.72): string | null {
    if (this.width <= 0 || this.height <= 0) return null;

    // Ensure the visible canvas reflects the latest frame without transient cursor chrome
    this.isCapturingSnapshot = true;
    this.render();
    this.isCapturingSnapshot = false;

    const aspect = this.height / this.width;
    const targetW = Math.min(maxWidth, Math.max(1, Math.round(this.width)));
    const targetH = Math.max(1, Math.round(targetW * aspect));

    if (!this.captureCanvas) {
      this.captureCanvas = document.createElement("canvas");
      this.captureCtx = this.captureCanvas.getContext("2d");
    }
    if (!this.captureCtx) return null;

    if (
      this.captureCanvas.width !== targetW ||
      this.captureCanvas.height !== targetH
    ) {
      this.captureCanvas.width = targetW;
      this.captureCanvas.height = targetH;
    }

    this.captureCtx.drawImage(this.canvas, 0, 0, targetW, targetH);
    const dataUrl = this.captureCanvas.toDataURL("image/jpeg", quality);
    const commaIdx = dataUrl.indexOf(",");
    return commaIdx >= 0 ? dataUrl.slice(commaIdx + 1) : null;
  }

  public getCharacterNormalizedPosition(): { x: number; y: number } | null {
    if (!this.character || this.width <= 0 || this.height <= 0) return null;
    return {
      x: Math.round(clamp((this.character.x / this.width) * 1000, 0, 1000)),
      y: Math.round(clamp((this.character.y / this.height) * 1000, 0, 1000)),
    };
  }

  public getDemoCharacterState(): {
    isAwake: boolean;
    x: number;
    y: number;
    width: number;
    height: number;
    emotion: InklingEmotion;
    isDragged: boolean;
    isTrappedInCage: boolean;
    isDrawingDoodle: boolean;
    isMounted: boolean;
    isWalking: boolean;
    completedDoodles: string[];
  } | null {
    if (!this.character) return null;
    const c = this.character;
    return {
      isAwake: true,
      x: c.x,
      y: c.y,
      width: c.width,
      height: c.height,
      emotion: c.emotion,
      isDragged: c.isDragged,
      isTrappedInCage: c.isTrappedInCage,
      isDrawingDoodle: this.characterDrawingTask !== null,
      isMounted: c.mountedProp !== null,
      isWalking: c.walkPhase !== "none",
      completedDoodles: [...this.completedDoodleLabels],
    };
  }

  // ---------------------------------------------------------------------------
  // Simulation Update (60 FPS)
  // ---------------------------------------------------------------------------

  private update(dt: number): void {
    this.updateStarterDoodleAnimation(dt);
    this.updateEffectEmitters(dt);
    this.updateCharacterDrawingTask(dt);
    this.updateParticles(dt);

    const c = this.character;
    if (!c) return;

    c.wakeTime += dt;
    c.emotionTime += dt;
    if (c.escapeGraceTimer > 0) {
      c.escapeGraceTimer = Math.max(0, c.escapeGraceTimer - dt);
    }

    // Audio smoothing (fast attack, organic decay)
    const audioRate = c.audioTarget > c.audioSmoothed ? 24 : 11;
    c.audioSmoothed = lerp(
      c.audioSmoothed,
      c.audioTarget,
      1 - Math.exp(-audioRate * dt)
    );

    // Pick-up lift, dangling pendulum tilt, & drop landing bounce
    if (c.isDragged) {
      c.dragLift = lerp(c.dragLift, 88, 1 - Math.exp(-14 * dt));
      // Dangling swing proportional to horizontal drag velocity
      const targetSwing = clamp(-c.dragVelX * 0.028, -0.46, 0.46);
      c.rotVel += ((targetSwing - c.rotation) * 145 - c.rotVel * 9.5) * dt;
      c.rotation = clamp(c.rotation + c.rotVel * dt, -0.54, 0.54);
      c.dragVelX *= Math.exp(-9.5 * dt);

      // Gentle pinched stretch while held in mid-air
      c.scaleX = lerp(c.scaleX, 0.91, 1 - Math.exp(-10 * dt));
      c.scaleY = lerp(c.scaleY, 1.11, 1 - Math.exp(-10 * dt));
      c.scaleVelX = 0;
      c.scaleVelY = 0;
    } else {
      if (c.isDropping) {
        c.dropVelocity += 2450 * dt;
        c.dragLift -= c.dropVelocity * dt;
        if (c.dragLift <= 0) {
          c.dragLift = 0;
          c.isDropping = false;
          c.dropVelocity = 0;
          // Squishy landing bounce + ink-dust puff
          c.scaleX = 1.28;
          c.scaleY = 0.72;
          c.scaleVelX = 0;
          c.scaleVelY = 0;
          this.spawnDustPuffs(c.x, c.y, 9, 1.25);
          this.sfxHooks.onHopLand?.();
        }
      } else {
        c.dragLift = lerp(c.dragLift, 0, 1 - Math.exp(-18 * dt));
      }

      // While actively erasing near a trapped Inkling, re-check every 180ms so it escapes
      // the instant a doorway opens!
      if (
        c.isTrappedInCage &&
        this.isDrawing &&
        this.tool === "eraser" &&
        this.elapsedTime - c.lastCageCheckAt >= 0.18
      ) {
        this.evaluateCageEnclosure(c);
      }

      // Autonomous nervous pacing & head-bonking while trapped inside a drawn ink box
      if (
        c.isTrappedInCage &&
        c.walkPhase === "none" &&
        !this.characterDrawingTask &&
        !c.mountedProp
      ) {
        c.cagePaceTimer -= dt;
        if (c.cagePaceTimer <= 0) {
          c.cagePaceTimer = 0.85 + Math.random() * 0.45;
          c.cagePaceDir *= -1;
          const paceDist = Math.max(95, c.width * 1.15);
          const paceY = c.y + (Math.random() - 0.5) * 44;
          this.walkTo(c.x + c.cagePaceDir * paceDist, paceY);
        }
      }

      // Detect when Inkling's getaway rocket has zoomed completely off the top-right edge
      if (
        c.mountedProp?.escapeOffscreen &&
        !c.hasEscapedOffscreen &&
        (c.x > this.width + 70 || c.y < -45)
      ) {
        c.hasEscapedOffscreen = true;
        c.targetX = null;
        c.targetY = null;
        c.walkPhase = "none";
        this.emit();
      }

      // Check eraser proximity if pointer is hovering on canvas
      if (
        this.tool === "eraser" &&
        this.pointerX !== null &&
        this.pointerY !== null
      ) {
        this.checkEraserPanic(this.pointerX, this.pointerY);
      }

      // Walking state machine (with ink-wall collision)
      this.updateWalking(c, dt);

      // Spring-damper back toward neutral squash/stretch (1, 1) and tilt (0)
      const stiffness = 175;
      const damping = 14;
      c.scaleVelX += ((1 - c.scaleX) * stiffness - c.scaleVelX * damping) * dt;
      c.scaleVelY += ((1 - c.scaleY) * stiffness - c.scaleVelY * damping) * dt;
      c.scaleX = clamp(c.scaleX + c.scaleVelX * dt, 0.68, 1.4);
      c.scaleY = clamp(c.scaleY + c.scaleVelY * dt, 0.68, 1.4);

      c.rotVel += ((0 - c.rotation) * 120 - c.rotVel * 12) * dt;
      c.rotation = clamp(c.rotation + c.rotVel * dt, -0.5, 0.5);
    }

    // Emotion-specific continuous micro-particles
    this.updateEmotionParticles(c, dt);

    // Procedural eye blinking & gaze tracking
    this.updateEyes(c, dt);
  }

  private drawDoodleSegmentsUpTo(targetLen: number): void {
    const anim = this.doodleAnim;
    if (!anim) return;

    const ctx = this.worldCtx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.globalCompositeOperation = "source-over";
    ctx.strokeStyle = anim.color;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    for (const seg of anim.segments) {
      if (seg.cumEnd <= anim.drawnLength) continue;
      if (seg.cumStart >= targetLen) break;

      const segSpan = seg.cumEnd - seg.cumStart;
      if (segSpan <= 0) continue;

      const t0 = clamp((anim.drawnLength - seg.cumStart) / segSpan, 0, 1);
      const t1 = clamp((targetLen - seg.cumStart) / segSpan, 0, 1);
      if (t1 <= t0) continue;

      const sx = lerp(seg.x0, seg.x1, t0);
      const sy = lerp(seg.y0, seg.y1, t0);
      const ex = lerp(seg.x0, seg.x1, t1);
      const ey = lerp(seg.y0, seg.y1, t1);

      ctx.lineWidth = seg.width;
      ctx.beginPath();
      ctx.moveTo(sx, sy);
      ctx.lineTo(ex, ey);
      ctx.stroke();
    }

    ctx.restore();
    anim.drawnLength = targetLen;
  }

  private updateStarterDoodleAnimation(dt: number): void {
    const anim = this.doodleAnim;
    if (!anim) return;

    anim.elapsed += dt;
    const rawT = clamp(anim.elapsed / anim.duration, 0, 1);
    // Smooth organic drafting speed curve
    const eased =
      rawT < 0.5 ? 2 * rawT * rawT : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
    const nextLen = eased * anim.totalLength;
    const deltaLen = nextLen - anim.drawnLength;

    if (deltaLen > 0.1) {
      this.drawDoodleSegmentsUpTo(nextLen);
      const speedPxPerMs = deltaLen / Math.max(8, dt * 1000);
      this.sfxHooks.onScratchMove?.(clamp(speedPxPerMs * 0.85, 0.2, 1.4), false);
    }

    if (rawT >= 1) {
      this.doodleAnim = null;
      this.sfxHooks.onScratchStop?.();
      this.emit();
    }
  }

  private finishStarterDoodleImmediately(): void {
    const anim = this.doodleAnim;
    if (!anim) return;
    this.drawDoodleSegmentsUpTo(anim.totalLength);
    this.doodleAnim = null;
    this.sfxHooks.onScratchStop?.();
    this.emit();
  }

  private updateEffectEmitters(dt: number): void {
    for (let i = this.activeEmitters.length - 1; i >= 0; i--) {
      const em = this.activeEmitters[i];
      em.elapsed += dt;
      if (em.elapsed >= em.duration) {
        this.activeEmitters.splice(i, 1);
        continue;
      }

      // Emit rate per effect type
      const rate =
        em.kind === "rain"
          ? 38
          : em.kind === "fire"
          ? 18
          : em.kind === "sparkles"
          ? 10
          : em.kind === "steam"
          ? 5.5
          : em.kind === "hearts"
          ? 4.5
          : 2.2; // zzz

      em.emitAccum += dt * rate;
      while (em.emitAccum >= 1) {
        em.emitAccum -= 1;
        this.emitEffectParticle(em);
      }
    }
  }

  private emitEffectParticle(em: EffectEmitter): void {
    switch (em.kind) {
      case "rain": {
        this.particles.push({
          kind: "rain",
          x: em.x + (Math.random() - 0.5) * 124,
          y: em.y + (Math.random() - 0.5) * 14,
          vx: -42 + (Math.random() - 0.5) * 14,
          vy: 275 + Math.random() * 95,
          size: 12 + Math.random() * 6,
          alpha: 0.94,
          age: 0,
          life: 0.65 + Math.random() * 0.25,
          rotation: 0.14,
          vRot: 0,
          color: "#2563EB",
        });
        break;
      }
      case "steam": {
        this.particles.push({
          kind: "steam",
          x: em.x + (Math.random() - 0.5) * 44,
          y: em.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 8,
          vy: -34 - Math.random() * 18,
          size: 14 + Math.random() * 8,
          alpha: 0.62,
          age: 0,
          life: 1.35 + Math.random() * 0.45,
          rotation: Math.random() * Math.PI * 2, // phase offset for sine wiggle
          vRot: 3.2 + Math.random() * 1.4,
          color: "#57534E",
        });
        break;
      }
      case "sparkles": {
        this.spawnSparkles(
          em.x + (Math.random() - 0.5) * 56,
          em.y + (Math.random() - 0.5) * 56,
          1
        );
        break;
      }
      case "hearts": {
        this.particles.push({
          kind: "heart",
          x: em.x + (Math.random() - 0.5) * 52,
          y: em.y + (Math.random() - 0.5) * 14,
          vx: (Math.random() - 0.5) * 14,
          vy: -36 - Math.random() * 20,
          size: 6.5 + Math.random() * 4,
          alpha: 0.95,
          age: 0,
          life: 1.25 + Math.random() * 0.45,
          rotation: (Math.random() - 0.5) * 0.35,
          vRot: (Math.random() - 0.5) * 0.7,
          color: "#DC2626",
        });
        break;
      }
      case "fire": {
        const fireColors = ["#DC2626", "#EA580C", "#D97706"];
        this.particles.push({
          kind: "fire",
          x: em.x + (Math.random() - 0.5) * 34,
          y: em.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 20,
          vy: -56 - Math.random() * 44,
          size: 6 + Math.random() * 6,
          alpha: 0.95,
          age: 0,
          life: 0.42 + Math.random() * 0.24,
          rotation: (Math.random() - 0.5) * 0.28,
          vRot: (Math.random() - 0.5) * 1.6,
          color: fireColors[Math.floor(Math.random() * fireColors.length)],
        });
        break;
      }
      case "zzz": {
        this.spawnZzz(
          em.x + (Math.random() - 0.5) * 24,
          em.y + (Math.random() - 0.5) * 10
        );
        break;
      }
    }
  }

  private updateCharacterDrawingTask(dt: number): void {
    const task = this.characterDrawingTask;
    if (!task) return;

    const c = this.character;

    // Phase 1: Waddle over near the starting point of the artwork
    if (task.phase === "approaching") {
      task.approachElapsed += dt;
      if (!c) {
        task.phase = "sketching";
        return;
      }
      const dist = Math.hypot(c.x - task.approachX, c.y - task.approachY);
      const arrived = dist < 34 || c.walkPhase === "none" || task.approachElapsed > 2.4;
      if (arrived) {
        c.targetX = null;
        c.targetY = null;
        c.walkPhase = "none";
        c.hopHeight = 0;
        task.phase = "sketching";
        task.elapsed = 0;
      }
      return;
    }

    // Phase 2: Sketch strokes onto World Layer in real time while Inkling moves along with the tip
    task.elapsed += dt;
    const rawT = clamp(task.elapsed / task.duration, 0, 1);
    const nextLen = rawT * task.totalLength;
    const deltaLen = nextLen - task.drawnLength;

    if (deltaLen > 0.1) {
      const ctx = this.worldCtx;
      ctx.save();
      ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.strokeStyle = task.color;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";

      for (const seg of task.segments) {
        if (seg.cumEnd <= task.drawnLength) continue;
        if (seg.cumStart >= nextLen) break;

        const segSpan = seg.cumEnd - seg.cumStart;
        if (segSpan <= 0) continue;

        const t0 = clamp((task.drawnLength - seg.cumStart) / segSpan, 0, 1);
        const t1 = clamp((nextLen - seg.cumStart) / segSpan, 0, 1);
        if (t1 <= t0) continue;

        const sx = lerp(seg.x0, seg.x1, t0);
        const sy = lerp(seg.y0, seg.y1, t0);
        const ex = lerp(seg.x0, seg.x1, t1);
        const ey = lerp(seg.y0, seg.y1, t1);

        ctx.lineWidth = seg.width;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        task.tipX = ex;
        task.tipY = ey;
      }
      ctx.restore();

      task.drawnLength = nextLen;
      if (!this.hasWorldInk) {
        this.hasWorldInk = true;
      }

      const speedPxPerMs = deltaLen / Math.max(8, dt * 1000);
      this.sfxHooks.onScratchMove?.(clamp(speedPxPerMs * 0.85, 0.22, 1.35), false);

      // Choreograph Inkling gently waddling/leaning alongside its moving pen tip
      if (c && !c.isDragged) {
        const standOffset = Math.max(36, c.width * 0.52 + 12);
        const desiredX = clamp(
          task.tipX + task.sideSign * standOffset,
          44,
          Math.max(44, this.width - 44)
        );
        const desiredY = clamp(
          task.tipY + c.height * 0.34,
          76,
          Math.max(86, this.height - 114)
        );
        const followRate = 1 - Math.exp(-5.5 * dt);
        c.x = lerp(c.x, desiredX, followRate);
        c.y = lerp(c.y, desiredY, followRate);
        c.facingDir = task.tipX >= c.x ? 1 : -1;
        // Expressive little drafting wobble & lean toward the pen tip
        c.rotation = lerp(
          c.rotation,
          -task.sideSign * 0.1 + Math.sin(this.elapsedTime * 16) * 0.04,
          1 - Math.exp(-12 * dt)
        );
        c.hopHeight = Math.abs(Math.sin(this.elapsedTime * 12)) * 4;
      }
    }

    if (rawT >= 1) {
      const endX = task.tipX;
      const endY = task.tipY;
      const mountCandidate = task.mountCandidate;
      this.completedDoodleLabels.push(task.label);
      this.characterDrawingTask = null;
      this.sfxHooks.onScratchStop?.();
      this.hasWorldInk = true;
      this.spawnSparkles(endX, endY, 6);

      if (mountCandidate) {
        this.lastDrawnMount = mountCandidate;
      }

      const queued = this.pendingControlAction;
      this.pendingControlAction = null;

      if (c) {
        c.hopHeight = 0;
        if (mountCandidate?.autoMount || queued?.action === "ride") {
          const rideX =
            typeof queued?.target_x === "number"
              ? (clamp(queued.target_x, 0, 1000) / 1000) * this.width
              : null;
          const rideY =
            typeof queued?.target_y === "number"
              ? (clamp(queued.target_y, 0, 1000) / 1000) * this.height
              : null;
          this.setEmotion(queued?.emotion ?? "happy");
          this.mountLastProp(rideX, rideY);
        } else if (queued) {
          this.controlInkling(queued);
        } else {
          this.setEmotion("proud");
        }
      } else {
        this.emit();
      }
    }
  }

  private beginAnticipation(c: LivingCharacter): void {
    if (c.targetX === null || c.targetY === null) return;
    const dx = c.targetX - c.x;
    if (Math.abs(dx) > 2) {
      c.facingDir = dx >= 0 ? 1 : -1;
    }
    c.walkPhase = "anticipation";
    c.phaseTimer = 0;
  }

  private startNextHop(c: LivingCharacter): void {
    if (c.targetX === null || c.targetY === null) {
      c.walkPhase = "none";
      return;
    }

    const dx = c.targetX - c.x;
    const dy = c.targetY - c.y;
    const dist = Math.hypot(dx, dy);

    if (dist < 4) {
      c.x = c.targetX;
      c.y = c.targetY;
      c.targetX = null;
      c.targetY = null;
      c.walkPhase = "none";
      c.hopHeight = 0;
      return;
    }

    if (Math.abs(dx) > 1.5) {
      c.facingDir = dx >= 0 ? 1 : -1;
    }

    // Break long walks into buoyant discrete hops (or smooth gallops/glides when riding!)
    const gait = c.mountedProp?.gait;
    const maxStep =
      gait === "fly"
        ? 340
        : gait === "roll" || gait === "float"
        ? 220
        : gait === "gallop"
        ? 215
        : clamp(Math.max(76, c.width * 0.95), 76, 138);
    const stepRatio = dist > maxStep ? maxStep / dist : 1;

    c.hopStartX = c.x;
    c.hopStartY = c.y;
    c.hopEndX = c.x + dx * stepRatio;
    c.hopEndY = c.y + dy * stepRatio;

    const hopDist = Math.hypot(c.hopEndX - c.hopStartX, c.hopEndY - c.hopStartY);
    const speedMul =
      c.emotion === "panicked"
        ? 0.72
        : gait === "fly"
        ? 0.52
        : gait === "gallop"
        ? 0.62
        : gait === "roll"
        ? 0.85
        : 1;
    c.hopDuration = clamp(0.26 + hopDist * 0.0014, 0.26, 0.44) * speedMul;
    c.hopPeak =
      gait === "roll"
        ? 4
        : gait === "float"
        ? 9
        : gait === "fly"
        ? 28
        : gait === "gallop"
        ? clamp(16 + hopDist * 0.14, 16, 30)
        : clamp(18 + hopDist * 0.22, 18, 46);
    c.phaseTimer = 0;
    c.walkPhase = "hopping";

    // Takeoff stretch impulse + dust puffs + cartoon pop footstep
    c.scaleX = gait === "roll" ? 1.04 : 0.87;
    c.scaleY = gait === "roll" ? 0.97 : 1.16;
    c.scaleVelX = 0;
    c.scaleVelY = 0;
    this.spawnDustPuffs(c.x, c.y, gait === "gallop" ? 6 : 4, gait === "gallop" ? 1.05 : 0.85);
    this.sfxHooks.onHopTakeoff?.();
  }

  /**
   * Samples the World Layer alpha channel around a logical point to detect drawn ink walls.
   */
  private hasSolidInkAt(logicalX: number, logicalY: number, radiusLogical = 5): boolean {
    if (!this.hasWorldInk) return false;
    const pw = this.worldCanvas.width;
    const ph = this.worldCanvas.height;
    if (pw <= 0 || ph <= 0) return false;

    const r = Math.max(2, Math.round(radiusLogical * this.dpr));
    const cx = Math.round(logicalX * this.dpr);
    const cy = Math.round(logicalY * this.dpr);

    const sx = clamp(cx - r, 0, pw - 1);
    const sy = clamp(cy - r, 0, ph - 1);
    const ex = clamp(cx + r, 0, pw);
    const ey = clamp(cy + r, 0, ph);
    const sw = ex - sx;
    const sh = ey - sy;
    if (sw <= 0 || sh <= 0) return false;

    const data = this.worldCtx.getImageData(sx, sy, sw, sh).data;
    let solidCount = 0;
    for (let i = 3; i < data.length; i += 4) {
      if (data[i] > 45) {
        solidCount++;
        if (solidCount >= 3) return true;
      }
    }
    return false;
  }

  private triggerWallBonk(
    c: LivingCharacter,
    dirX: number,
    dirY: number,
    impactX: number,
    impactY: number
  ): void {
    // Recoil gently back from the ink wall
    c.x -= dirX * 7;
    c.y -= dirY * 5;
    c.targetX = null;
    c.targetY = null;
    c.walkPhase = "none";

    // Drop smoothly back to paper if mid-hop
    if (c.hopHeight > 2) {
      c.dragLift = Math.max(c.dragLift, c.hopHeight);
      c.hopHeight = 0;
      c.isDropping = true;
      c.dropVelocity = 90;
    } else {
      c.hopHeight = 0;
    }

    // Cartoon wall-bonk squash & recoil tilt
    c.scaleX = 0.78;
    c.scaleY = 1.22;
    c.scaleVelX = 2.8;
    c.scaleVelY = -2.4;
    c.rotVel = -Math.sign(dirX || c.facingDir) * 3.8;

    this.spawnBonkBurst(impactX, impactY);
    this.sfxHooks.onBonk?.();

    // Track repeated bonks within 10s (e.g., boxed in by ink walls)
    const now = this.elapsedTime;
    c.recentBonkTimes = c.recentBonkTimes.filter((t) => now - t < 10);
    c.recentBonkTimes.push(now);

    if (c.recentBonkTimes.length >= 2) {
      this.emitSystemEvent(
        "ink_wall_trapped",
        "[SYSTEM EVENT: You just bonked into an ink wall drawn by the human and might be trapped! Ask them to erase a doorway.]"
      );
    }
  }

  /**
   * Single-ROI 8-ray enclosure check around an awake Inkling:
   * - Detects when the user draws a closed box/cage around Inkling -> starts nervous pacing & begging for a doorway.
   * - Detects the instant the user erases a gap -> Inkling squeezes out through the doorway & celebrates!
   */
  private evaluateCageEnclosure(c: LivingCharacter): void {
    c.lastCageCheckAt = this.elapsedTime;
    if (c.isDragged || c.mountedProp || this.characterDrawingTask) return;

    const pw = this.worldCanvas.width;
    const ph = this.worldCanvas.height;
    if (pw <= 0 || ph <= 0) return;

    const cx = c.x;
    const cy = c.y - c.height * 0.42;
    const maxR = clamp(Math.max(c.width, c.height) * 1.65, 115, 250);
    const minStartR = Math.max(18, Math.min(c.width, c.height) * 0.24);

    if (!this.hasWorldInk) {
      if (c.isTrappedInCage) {
        this.triggerCageEscape(c, 0, maxR * 0.7);
      }
      return;
    }

    // Grab one compact ROI ImageData covering the probe circle for <0.15ms raycasting
    const roiLeft = clamp(Math.floor((cx - maxR - 6) * this.dpr), 0, pw - 1);
    const roiTop = clamp(Math.floor((cy - maxR - 6) * this.dpr), 0, ph - 1);
    const roiRight = clamp(Math.ceil((cx + maxR + 6) * this.dpr), roiLeft + 1, pw);
    const roiBottom = clamp(Math.ceil((cy + maxR + 6) * this.dpr), roiTop + 1, ph);
    const roiW = roiRight - roiLeft;
    const roiH = roiBottom - roiTop;
    if (roiW < 8 || roiH < 8) return;

    const data = this.worldCtx.getImageData(roiLeft, roiTop, roiW, roiH).data;
    const probePatch = (lx: number, ly: number): boolean => {
      const px = Math.round(lx * this.dpr) - roiLeft;
      const py = Math.round(ly * this.dpr) - roiTop;
      const r = Math.max(2, Math.round(4 * this.dpr));
      let hits = 0;
      for (let dy = -r; dy <= r; dy += 2) {
        const yy = py + dy;
        if (yy < 0 || yy >= roiH) continue;
        const row = yy * roiW * 4;
        for (let dx = -r; dx <= r; dx += 2) {
          const xx = px + dx;
          if (xx < 0 || xx >= roiW) continue;
          if (data[row + xx * 4 + 3] > 60) {
            hits++;
            if (hits >= 3) return true;
          }
        }
      }
      return false;
    };

    const rayCount = 16;
    const openIndices: number[] = [];
    let blockedCount = 0;
    let cardinalBlocked = 0;

    for (let i = 0; i < rayCount; i++) {
      const angle = (i / rayCount) * Math.PI * 2;
      const cosA = Math.cos(angle);
      const sinA = Math.sin(angle);
      let hit = false;

      for (let r = minStartR; r <= maxR; r += 5) {
        const lx = cx + cosA * r;
        const ly = cy + sinA * r;
        if (lx < 4 || lx > this.width - 4 || ly < 4 || ly > this.height - 4) {
          hit = true;
          break;
        }
        if (probePatch(lx, ly)) {
          hit = true;
          break;
        }
      }

      if (hit) {
        blockedCount++;
        if (i % 4 === 0) cardinalBlocked++; // 0°, 90°, 180°, 270°
      } else {
        openIndices.push(i);
      }
    }

    const nowEnclosed = blockedCount >= 14 || (cardinalBlocked === 4 && blockedCount >= 12);

    if (!c.isTrappedInCage && nowEnclosed) {
      c.isTrappedInCage = true;
      c.cagePaceTimer = 0.35;
      if (c.emotion === "idle" || c.emotion === "happy" || c.emotion === "proud") {
        this.setEmotion("panicked");
      }
      this.emitSystemEvent(
        "ink_wall_trapped",
        "[SYSTEM EVENT: The human just trapped you inside a drawn ink box! Pace nervously and beg them to erase a doorway.]"
      );
      return;
    }

    // If previously trapped and the user erased a cozy doorway opening, squeeze straight out & celebrate!
    if (c.isTrappedInCage && openIndices.length >= 2 && blockedCount <= 13) {
      // Pick center of the widest open ray gap
      let sumCos = 0;
      let sumSin = 0;
      for (const idx of openIndices) {
        const a = (idx / rayCount) * Math.PI * 2;
        sumCos += Math.cos(a);
        sumSin += Math.sin(a);
      }
      const escapeAngle = Math.atan2(sumSin, sumCos);
      this.triggerCageEscape(c, escapeAngle, maxR * 0.95);
    }
  }

  private triggerCageEscape(
    c: LivingCharacter,
    escapeAngle: number,
    escapeDist: number
  ): void {
    c.isTrappedInCage = false;
    c.recentBonkTimes = [];
    c.escapeGraceTimer = 0.75;
    this.setEmotion("happy");
    this.spawnSparkles(c.x, c.y - c.height * 0.65, 10);

    const targetX = c.x + Math.cos(escapeAngle) * escapeDist;
    const targetY = c.y + Math.sin(escapeAngle) * escapeDist;
    this.walkTo(targetX, targetY);

    this.emitSystemEvent(
      "cage_escaped",
      "[SYSTEM EVENT: The human just erased a doorway in your ink box and you squeezed out to freedom! Celebrate joyfully!]"
    );
  }

  private updateWalking(c: LivingCharacter, dt: number): void {
    if (c.walkPhase === "none") {
      c.hopHeight = 0;
      return;
    }

    if (c.walkPhase === "anticipation") {
      const dur = c.emotion === "panicked" ? 0.055 : 0.095;
      c.phaseTimer += dt;
      const t = clamp(c.phaseTimer / dur, 0, 1);
      // Anticipation crouch before springing
      c.scaleX = lerp(1, 1.15, t);
      c.scaleY = lerp(1, 0.84, t);
      c.rotation = lerp(0, -c.facingDir * 0.08, t);
      c.hopHeight = 0;

      if (t >= 1) {
        this.startNextHop(c);
      }
      return;
    }

    if (c.walkPhase === "hopping") {
      c.phaseTimer += dt;
      const t = clamp(c.phaseTimer / c.hopDuration, 0, 1);

      // Ease horizontal slightly while keeping arc snappy
      const easeT = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const nextX = lerp(c.hopStartX, c.hopEndX, easeT);
      const nextY = lerp(c.hopStartY, c.hopEndY, easeT);

      // Real Ink-Wall Collision: sample World Layer ahead of horizontal/vertical motion
      // (Skipped during mounting leaps or while approaching a freshly sketched doodle)
      const stepDx = nextX - c.x;
      const stepDy = nextY - c.y;
      const stepDist = Math.hypot(stepDx, stepDy);
      const skipWallCheck =
        c.pendingMount !== null ||
        c.mountedProp !== null ||
        this.characterDrawingTask !== null ||
        c.escapeGraceTimer > 0;
      if (this.hasWorldInk && !skipWallCheck && stepDist > 0.4) {
        const dirX = stepDx / stepDist;
        const dirY = stepDy / stepDist;
        const edgeOffsetX = dirX * Math.max(12, c.width * 0.36);
        const edgeOffsetY = dirY * Math.max(10, c.height * 0.2);

        // Swept sub-stepping prevents fast panicked hops from tunneling through thin 1-pass ink strokes
        const subSteps = Math.max(1, Math.min(4, Math.ceil(stepDist / 4)));
        for (let s = 1; s <= subSteps; s++) {
          const frac = s / subSteps;
          const sx = lerp(c.x, nextX, frac);
          const sy = lerp(c.y, nextY, frac);
          const midProbeX = sx + edgeOffsetX;
          const midProbeY = sy - c.height * 0.38 + edgeOffsetY;
          const lowProbeX = sx + edgeOffsetX;
          const lowProbeY = sy - c.height * 0.14 + edgeOffsetY;

          if (
            this.hasSolidInkAt(midProbeX, midProbeY, 4) ||
            this.hasSolidInkAt(lowProbeX, lowProbeY, 4)
          ) {
            this.triggerWallBonk(c, dirX, dirY, midProbeX, midProbeY);
            return;
          }
        }
      }

      c.x = nextX;
      c.y = nextY;
      c.hopHeight = Math.sin(t * Math.PI) * c.hopPeak;

      // Rich blazing rocket flame, sparkles & smoke exhaust when flying a mounted rocket
      if (c.mountedProp?.gait === "fly") {
        for (let f = 0; f < 2; f++) {
          this.particles.push({
            kind: "fire",
            x: c.x - c.facingDir * 8 + (Math.random() - 0.5) * 18,
            y: c.y - c.hopHeight + 8 + (Math.random() - 0.5) * 6,
            vx: -c.facingDir * (55 + Math.random() * 45) + (Math.random() - 0.5) * 20,
            vy: 65 + Math.random() * 55,
            size: 7 + Math.random() * 6,
            alpha: 0.96,
            age: 0,
            life: 0.42 + Math.random() * 0.16,
            rotation: 0,
            vRot: 0,
            color: Math.random() < 0.45 ? "#DC2626" : "#D97706",
          });
        }
        if (Math.random() < 0.45) {
          this.spawnSparkles(
            c.x - c.facingDir * 14 + (Math.random() - 0.5) * 18,
            c.y - c.hopHeight + 16,
            1
          );
        }
        if (Math.random() < 0.45) {
          this.spawnDustPuffs(c.x - c.facingDir * 12, c.y - c.hopHeight + 14, 1, 0.9);
        }
      }

      // Dynamic lean & slight air stretch/waddle (or spirited gallop rock!)
      const gallopRock =
        c.mountedProp?.gait === "gallop"
          ? c.facingDir * Math.sin(t * Math.PI * 2) * 0.14
          : c.facingDir * (0.14 * Math.sin(t * Math.PI) + 0.05 * Math.cos(t * Math.PI * 2));
      c.rotation = lerp(c.rotation, gallopRock, 1 - Math.exp(-18 * dt));

      if (t >= 1) {
        c.x = c.hopEndX;
        c.y = c.hopEndY;
        c.hopHeight = 0;

        // Complete mounting leap into the saddle!
        if (c.pendingMount) {
          const pm = c.pendingMount;
          c.pendingMount = null;
          c.mountedProp = pm.prop;
          c.x = pm.mountAnchorX;
          c.y = pm.mountAnchorY;
          c.walkPhase = "none";
          c.targetX = null;
          c.targetY = null;
          c.scaleX = 1.2;
          c.scaleY = 0.82;
          c.scaleVelX = 0;
          c.scaleVelY = 0;
          this.spawnSparkles(c.x, c.y - pm.prop.seatOffsetY - c.height * 0.5, 8);
          this.spawnDustPuffs(c.x, c.y, 7, 1.1);
          this.sfxHooks.onHopLand?.();

          // Launch right into a celebratory gallop / ride across the sketchbook!
          if (pm.rideAfterX !== null && pm.rideAfterY !== null) {
            this.walkTo(pm.rideAfterX, pm.rideAfterY);
          } else {
            this.startCelebratoryRide(c);
          }
          return;
        }

        // Landing squash + ink-dust burst + muted paper pop
        c.scaleX = c.mountedProp?.gait === "roll" ? 1.04 : 1.19;
        c.scaleY = c.mountedProp?.gait === "roll" ? 0.96 : 0.81;
        c.scaleVelX = 0;
        c.scaleVelY = 0;
        this.spawnDustPuffs(c.x, c.y, c.mountedProp ? 7 : 6, c.mountedProp ? 1.1 : 1.0);
        this.sfxHooks.onHopLand?.();

        c.walkPhase = "landing";
        c.phaseTimer = 0;
      }
      return;
    }

    if (c.walkPhase === "landing") {
      c.phaseTimer += dt;
      if (c.phaseTimer >= 0.075) {
        if (c.targetX !== null && c.targetY !== null) {
          const rem = Math.hypot(c.targetX - c.x, c.targetY - c.y);
          if (rem > 6) {
            this.startNextHop(c);
            return;
          }
        }
        c.targetX = null;
        c.targetY = null;
        c.walkPhase = "none";
      }
    }
  }

  private updateEmotionParticles(c: LivingCharacter, dt: number): void {
    c.emotionParticleTimer -= dt;
    if (c.emotionParticleTimer > 0) return;

    const topY = c.y - c.height;
    const midY = c.y - c.height * 0.55;

    switch (c.emotion) {
      case "panicked":
        this.spawnSweatDrop(c);
        c.emotionParticleTimer = 0.22 + Math.random() * 0.16;
        break;
      case "happy":
        this.spawnSparkles(c.x, midY, 2);
        c.emotionParticleTimer = 0.42 + Math.random() * 0.25;
        break;
      case "shivering":
        this.spawnFrostTick(c);
        c.emotionParticleTimer = 0.18 + Math.random() * 0.14;
        break;
      case "sleepy":
        this.spawnZzz(c.x + c.width * 0.28, topY + 6);
        c.emotionParticleTimer = 0.95 + Math.random() * 0.35;
        break;
      case "grumpy":
        this.spawnAngerPuff(c.x + (Math.random() - 0.5) * c.width * 0.4, topY);
        c.emotionParticleTimer = 0.55 + Math.random() * 0.25;
        break;
      case "curious":
        if (Math.random() < 0.6) {
          this.spawnQuestionMark(c);
        }
        c.emotionParticleTimer = 1.6 + Math.random() * 0.8;
        break;
      case "proud":
        this.spawnGlints(c, 1);
        c.emotionParticleTimer = 0.65 + Math.random() * 0.3;
        break;
      default:
        c.emotionParticleTimer = 0.6;
        break;
    }
  }

  private updateEyes(c: LivingCharacter, dt: number): void {
    // 1. Blinking state machine
    if (c.blinkState === "open") {
      c.blinkTimer -= dt;
      if (c.blinkTimer <= 0) {
        c.blinkState = "closing";
      }
    } else if (c.blinkState === "closing") {
      c.blinkProgress += dt * 15;
      if (c.blinkProgress >= 1) {
        c.blinkProgress = 1;
        c.blinkState = "opening";
      }
    } else if (c.blinkState === "opening") {
      c.blinkProgress -= dt * 11;
      if (c.blinkProgress <= 0) {
        c.blinkProgress = 0;
        c.blinkState = "open";
        if (c.doubleBlinkQueued) {
          c.doubleBlinkQueued = false;
          c.blinkTimer = 0.11;
        } else {
          const base = c.emotion === "panicked" ? 1.1 : c.emotion === "sleepy" ? 1.6 : 2.6;
          c.blinkTimer = base + Math.random() * 2.8;
          c.doubleBlinkQueued = Math.random() < 0.18;
        }
      }
    }

    // 2. Gaze direction target
    const eyeWorldX = c.x + (c.eyeAnchorX - 0.5) * c.width;
    const eyeWorldY = c.y - c.hopHeight - c.dragLift - (1 - c.eyeAnchorY) * c.height;

    let targetGazeX = 0;
    let targetGazeY = 0;

    if (c.isDragged) {
      // Look nervously down at the paper below while dangling in mid-air
      targetGazeX = clamp(-c.dragVelX * 0.05, -0.75, 0.75);
      targetGazeY = 0.72;
    } else if (this.characterDrawingTask?.phase === "sketching") {
      // Concentrate intently on the stroke tip while sketching!
      const dx = this.characterDrawingTask.tipX - eyeWorldX;
      const dy = this.characterDrawingTask.tipY - eyeWorldY;
      const d = Math.hypot(dx, dy) || 1;
      targetGazeX = (dx / d) * 0.9;
      targetGazeY = (dy / d) * 0.75;
    } else if (c.emotion === "panicked") {
      // Rapid darting eyes when panicked
      targetGazeX = Math.sin(this.elapsedTime * 19) * 0.9;
      targetGazeY = Math.cos(this.elapsedTime * 13) * 0.5;
    } else if (c.walkPhase !== "none" && c.targetX !== null && c.targetY !== null) {
      const dx = c.targetX - eyeWorldX;
      const dy = c.targetY - eyeWorldY;
      const d = Math.hypot(dx, dy) || 1;
      targetGazeX = (dx / d) * 0.85;
      targetGazeY = (dy / d) * 0.65;
    } else if (
      this.pointerX !== null &&
      this.pointerY !== null &&
      (this.isDrawing || this.elapsedTime - this.lastPointerMoveTime < 5)
    ) {
      const dx = this.pointerX - eyeWorldX;
      const dy = this.pointerY - eyeWorldY;
      const d = Math.hypot(dx, dy);
      const strength = clamp(d / 140, 0, 1);
      if (d > 1) {
        targetGazeX = (dx / d) * strength;
        targetGazeY = (dy / d) * strength;
      }
    } else {
      // Gentle idle glance around the page
      targetGazeX = Math.sin(this.elapsedTime * 0.7) * 0.32;
      targetGazeY = Math.sin(this.elapsedTime * 0.45 + 1.2) * 0.16;
    }

    const gazeRate = c.emotion === "panicked" ? 24 : 12;
    c.gazeX = lerp(c.gazeX, targetGazeX, 1 - Math.exp(-gazeRate * dt));
    c.gazeY = lerp(c.gazeY, targetGazeY, 1 - Math.exp(-gazeRate * dt));
  }

  // ---------------------------------------------------------------------------
  // Particle Spawners & Updater
  // ---------------------------------------------------------------------------

  private spawnDustPuffs(x: number, y: number, count: number, intensity: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.PI + (Math.random() - 0.5) * Math.PI * 0.95;
      const speed = (22 + Math.random() * 48) * intensity;
      this.particles.push({
        kind: "dust",
        x: x + (Math.random() - 0.5) * 18,
        y: y - 2 + (Math.random() - 0.5) * 4,
        vx: Math.cos(angle) * speed * (Math.random() < 0.5 ? -1 : 1),
        vy: -Math.abs(Math.sin(angle)) * speed * 0.45 - 8,
        size: (2.8 + Math.random() * 3.8) * intensity,
        alpha: 0.48,
        age: 0,
        life: 0.34 + Math.random() * 0.24,
        rotation: Math.random() * Math.PI * 2,
        vRot: (Math.random() - 0.5) * 4,
        color: "#57534E",
      });
    }
  }

  private spawnSparkles(x: number, y: number, count: number): void {
    const palette = ["#D97706", "#F59E0B", "#1C1917"];
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const dist = 16 + Math.random() * 36;
      this.particles.push({
        kind: "sparkle",
        x: x + Math.cos(angle) * dist,
        y: y + Math.sin(angle) * dist * 0.8,
        vx: Math.cos(angle) * (18 + Math.random() * 28),
        vy: Math.sin(angle) * (14 + Math.random() * 22) - 24,
        size: 5 + Math.random() * 5,
        alpha: 1,
        age: 0,
        life: 0.55 + Math.random() * 0.35,
        rotation: Math.random() * Math.PI,
        vRot: (Math.random() - 0.5) * 5,
        color: palette[i % palette.length],
      });
    }
  }

  private spawnSweatDrop(c: LivingCharacter): void {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.particles.push({
      kind: "sweat",
      x: c.x + side * (c.width * 0.36 + 6),
      y: c.y - c.height * (0.72 + Math.random() * 0.2),
      vx: side * (36 + Math.random() * 34),
      vy: -55 - Math.random() * 35,
      size: 5 + Math.random() * 2.5,
      alpha: 0.95,
      age: 0,
      life: 0.55 + Math.random() * 0.2,
      rotation: 0,
      vRot: 0,
      color: "#2563EB",
    });
  }

  private spawnFrostTick(c: LivingCharacter): void {
    const side = Math.random() < 0.5 ? -1 : 1;
    this.particles.push({
      kind: "frost",
      x: c.x + side * (c.width * 0.45 + 6 + Math.random() * 8),
      y: c.y - c.height * (0.25 + Math.random() * 0.6),
      vx: side * (12 + Math.random() * 14),
      vy: (Math.random() - 0.5) * 16,
      size: 4 + Math.random() * 3.5,
      alpha: 0.85,
      age: 0,
      life: 0.32 + Math.random() * 0.18,
      rotation: side > 0 ? 0 : Math.PI,
      vRot: 0,
      color: "#60A5FA",
    });
  }

  private spawnZzz(x: number, y: number): void {
    this.particles.push({
      kind: "zzz",
      x,
      y,
      vx: 10 + Math.random() * 6,
      vy: -26 - Math.random() * 8,
      size: 11 + Math.random() * 5,
      alpha: 0.85,
      age: 0,
      life: 1.5,
      rotation: -0.15 + Math.random() * 0.3,
      vRot: (Math.random() - 0.5) * 0.35,
      color: "#57534E",
      label: Math.random() < 0.5 ? "z" : "Z",
    });
  }

  private spawnAngerPuff(x: number, y: number): void {
    this.particles.push({
      kind: "anger",
      x,
      y,
      vx: (Math.random() - 0.5) * 18,
      vy: -32 - Math.random() * 14,
      size: 6 + Math.random() * 3.5,
      alpha: 0.9,
      age: 0,
      life: 0.65 + Math.random() * 0.25,
      rotation: Math.random() * Math.PI,
      vRot: (Math.random() - 0.5) * 3,
      color: "#DC2626",
    });
  }

  private spawnQuestionMark(c: LivingCharacter): void {
    this.particles.push({
      kind: "question",
      x: c.x + c.facingDir * (c.width * 0.38 + 10),
      y: c.y - c.height - 6,
      vx: c.facingDir * 6,
      vy: -22,
      size: 16,
      alpha: 0.95,
      age: 0,
      life: 1.05,
      rotation: c.facingDir * 0.12,
      vRot: 0,
      color: "#1C1917",
      label: "?",
    });
  }

  private spawnGlints(c: LivingCharacter, count: number): void {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: "glint",
        x: c.x + (Math.random() - 0.5) * c.width * 0.95,
        y: c.y - c.height * (0.65 + Math.random() * 0.45),
        vx: (Math.random() - 0.5) * 14,
        vy: -18 - Math.random() * 12,
        size: 6 + Math.random() * 4,
        alpha: 0.95,
        age: 0,
        life: 0.75 + Math.random() * 0.25,
        rotation: 0,
        vRot: 2.2,
        color: "#D97706",
      });
    }
  }

  private spawnBonkBurst(x: number, y: number): void {
    // Radial comic impact lines + dust puffs at the ink-wall collision point
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2 + (Math.random() - 0.5) * 0.4;
      this.particles.push({
        kind: "bonk",
        x: x + Math.cos(a) * 4,
        y: y + Math.sin(a) * 4,
        vx: Math.cos(a) * (42 + Math.random() * 26),
        vy: Math.sin(a) * (42 + Math.random() * 26),
        size: 5 + Math.random() * 3,
        alpha: 1,
        age: 0,
        life: 0.28 + Math.random() * 0.1,
        rotation: a,
        vRot: 0,
        color: i % 2 === 0 ? "#1C1917" : "#D97706",
      });
    }
    this.spawnDustPuffs(x, y + 6, 4, 0.75);
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.age += dt;
      if (p.age >= p.life) {
        this.particles.splice(i, 1);
        continue;
      }

      const progress = p.age / p.life;

      if (p.kind === "sweat") {
        p.vy += 260 * dt; // Gravity arc for sweat drops
      } else if (p.kind === "dust") {
        p.vx *= Math.exp(-4.5 * dt);
        p.vy *= Math.exp(-3.5 * dt);
        p.size += 8 * dt;
      } else if (p.kind === "zzz") {
        p.x += Math.sin(p.age * 4) * 14 * dt;
      } else if (p.kind === "steam") {
        p.x += Math.sin(p.age * 3.5 + p.rotation) * 16 * dt;
        p.size += 5 * dt;
      } else if (p.kind === "heart") {
        p.x += Math.sin(p.age * 4.5 + p.size) * 16 * dt;
      } else if (p.kind === "fire") {
        p.vx += Math.sin(p.age * 24 + p.size) * 35 * dt;
        p.size = Math.max(1.5, p.size - 7 * dt);
      } else if (p.kind === "sparkle" || p.kind === "glint") {
        p.vx *= Math.exp(-2.8 * dt);
        p.vy *= Math.exp(-2.8 * dt);
      }

      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rotation += p.vRot * dt;
      p.alpha = progress < 0.15 ? progress / 0.15 : 1 - (progress - 0.15) / 0.85;
    }
  }

  // ---------------------------------------------------------------------------
  // Rendering (Single HiDPI Canvas: Paper + World Layer + Character Layer)
  // ---------------------------------------------------------------------------

  private render(): void {
    const ctx = this.ctx;
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);

    // 1. Paper surface + procedural grain + optional grid/margin
    this.renderPaperSurface(ctx);

    // 2. World Layer (all user ink strokes)
    ctx.drawImage(this.worldCanvas, 0, 0, this.width, this.height);

    // 3. Dust particles behind character feet
    this.renderParticles(ctx, "back");

    // 4. Living Character Layer
    if (this.character) {
      this.renderCharacter(ctx, this.character);
    }

    // 5. Expressive particles in front (sweat, sparkles, rain, steam, hearts, fire, etc.)
    this.renderParticles(ctx, "front");

    // 5b. Active ink-nib spark while Inkling is sketching its own doodle
    if (this.characterDrawingTask?.phase === "sketching") {
      const { tipX, tipY, color } = this.characterDrawingTask;
      ctx.save();
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(tipX, tipY, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#D97706";
      ctx.lineWidth = 1.2;
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.arc(
        tipX,
        tipY,
        5.5 + Math.sin(this.elapsedTime * 22) * 1.5,
        0,
        Math.PI * 2
      );
      ctx.stroke();
      ctx.restore();
    }

    // 6. Subtle tactile nib / eraser cursor preview (excluded from vision snapshots)
    if (!this.isCapturingSnapshot) {
      this.renderCursorPreview(ctx);
    }

    ctx.restore();
  }

  private renderCursorPreview(ctx: CanvasRenderingContext2D): void {
    if (
      this.pointerX === null ||
      this.pointerY === null ||
      this.lastPointerType === "touch" ||
      this.cursorMode === "grab" ||
      this.cursorMode === "grabbing"
    ) {
      return;
    }

    ctx.save();
    if (this.tool === "eraser") {
      ctx.strokeStyle = "rgba(28, 25, 23, 0.32)";
      ctx.fillStyle = "rgba(250, 246, 240, 0.35)";
      ctx.lineWidth = 1.2;
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, ERASER_WIDTH * 0.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (!this.isDrawing) {
      // Crisp tiny ink-nib dot so pointer placement feels tactile like Paper/Procreate
      ctx.fillStyle = this.color;
      ctx.globalAlpha = 0.72;
      ctx.beginPath();
      ctx.arc(this.pointerX, this.pointerY, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private createPaperGrainPattern(): CanvasPattern | null {
    const tile = document.createElement("canvas");
    const size = 180;
    tile.width = size;
    tile.height = size;
    const tCtx = tile.getContext("2d");
    if (!tCtx) return null;

    // Deterministic LCG for consistent warm organic sketchbook grain
    let seed = 42197;
    const rand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Subtle paper speckles
    for (let i = 0; i < 950; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const r = 0.4 + rand() * 0.9;
      const warm = rand() > 0.45;
      tCtx.fillStyle = warm
        ? `rgba(148, 126, 98, ${0.02 + rand() * 0.032})`
        : `rgba(87, 83, 78, ${0.014 + rand() * 0.022})`;
      tCtx.fillRect(x, y, r, r);
    }

    // Ultra-faint paper pulp fibers
    tCtx.lineWidth = 0.6;
    for (let i = 0; i < 36; i++) {
      const x = rand() * size;
      const y = rand() * size;
      const len = 4 + rand() * 9;
      const angle = rand() * Math.PI * 2;
      tCtx.strokeStyle = `rgba(168, 148, 120, ${0.025 + rand() * 0.03})`;
      tCtx.beginPath();
      tCtx.moveTo(x, y);
      tCtx.lineTo(x + Math.cos(angle) * len, y + Math.sin(angle) * len);
      tCtx.stroke();
    }

    return this.ctx.createPattern(tile, "repeat");
  }

  private renderPaperSurface(ctx: CanvasRenderingContext2D): void {
    // Warm cream paper base
    ctx.fillStyle = PAPER_BG;
    ctx.fillRect(0, 0, this.width, this.height);

    // Subtle procedural grain overlay
    if (this.paperPattern) {
      ctx.fillStyle = this.paperPattern;
      ctx.fillRect(0, 0, this.width, this.height);
    }

    // Optional dot-grid or notebook margin
    if (this.paperStyle === "dots") {
      const spacing = 28;
      ctx.fillStyle = "rgba(120, 108, 94, 0.22)";
      for (let y = spacing; y < this.height; y += spacing) {
        for (let x = spacing; x < this.width; x += spacing) {
          ctx.beginPath();
          ctx.arc(x, y, 0.95, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    } else if (this.paperStyle === "margin") {
      const lineSpacing = 32;
      ctx.strokeStyle = "rgba(120, 113, 108, 0.11)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let y = 76; y < this.height; y += lineSpacing) {
        const py = Math.floor(y) + 0.5;
        ctx.moveTo(0, py);
        ctx.lineTo(this.width, py);
      }
      ctx.stroke();

      // Classic warm crimson margin rule
      const marginX = Math.floor(Math.min(88, this.width * 0.14)) + 0.5;
      ctx.strokeStyle = "rgba(220, 38, 38, 0.16)";
      ctx.beginPath();
      ctx.moveTo(marginX, 0);
      ctx.lineTo(marginX, this.height);
      ctx.stroke();
    }

    // Subtle warm edge vignette to make the sketchbook page feel tactile
    const vignette = ctx.createRadialGradient(
      this.width * 0.5,
      this.height * 0.48,
      Math.min(this.width, this.height) * 0.35,
      this.width * 0.5,
      this.height * 0.5,
      Math.max(this.width, this.height) * 0.78
    );
    vignette.addColorStop(0, "rgba(250, 246, 240, 0)");
    vignette.addColorStop(1, "rgba(166, 146, 120, 0.10)");
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, this.width, this.height);
  }

  private renderCharacter(ctx: CanvasRenderingContext2D, c: LivingCharacter): void {
    const t = this.elapsedTime;
    const et = c.emotionTime;

    // 1. Base breathing loop (volume-preserving Pixar squash-and-stretch)
    const breathSpeed =
      c.emotion === "sleepy"
        ? 1.5
        : c.emotion === "panicked"
        ? 9.5
        : c.emotion === "proud"
        ? 2.2
        : 2.85;
    const breathAmp =
      c.emotion === "sleepy"
        ? 0.048
        : c.emotion === "proud"
        ? 0.042
        : 0.032;
    const breathWave = Math.sin(t * breathSpeed);
    let emoScaleX = 1 - breathWave * breathAmp;
    let emoScaleY = 1 + breathWave * breathAmp;

    let emoOffsetX = 0;
    let emoOffsetY = 0;
    let emoTilt = 0;

    // 2. Emotion-specific micro-animations
    switch (c.emotion) {
      case "happy": {
        // Joyful double-hop rhythm every ~1.25s
        const cycle = et % 1.25;
        let bounce = 0;
        if (cycle < 0.26) {
          bounce = Math.sin((cycle / 0.26) * Math.PI) * 20;
        } else if (cycle >= 0.32 && cycle < 0.58) {
          bounce = Math.sin(((cycle - 0.32) / 0.26) * Math.PI) * 26;
        }
        emoOffsetY -= bounce;
        if (bounce > 1) {
          const lift = bounce / 26;
          emoScaleY *= 1 + lift * 0.1;
          emoScaleX *= 1 - lift * 0.08;
        }
        emoTilt += Math.sin(et * 7.5) * 0.075;
        break;
      }
      case "curious": {
        // Pronounced inquisitive head tilt & lean
        const settle = 1 - Math.exp(-et * 6);
        emoTilt += (0.21 + Math.sin(et * 2.1) * 0.035) * settle;
        emoScaleY *= 1.03;
        emoScaleX *= 0.97;
        break;
      }
      case "panicked": {
        // Rapid frantic jitter + tiny nervous micro-hops
        emoOffsetX += Math.sin(t * 62) * 3.8 + Math.cos(t * 47) * 1.8;
        emoOffsetY -= Math.abs(Math.sin(t * 20)) * 7.5;
        emoTilt += Math.sin(t * 44) * 0.08;
        emoScaleX *= 0.94 + Math.sin(t * 36) * 0.05;
        emoScaleY *= 1.06 - Math.sin(t * 36) * 0.05;
        break;
      }
      case "grumpy": {
        // Compressed stubborn low stance + heavy slow sway
        emoScaleX *= 1.08;
        emoScaleY *= 0.91;
        emoTilt += Math.sin(et * 3.2) * 0.04;
        break;
      }
      case "shivering": {
        // High-frequency horizontal cold tremble + tucked posture
        emoOffsetX += Math.sin(t * 78) * 3.4;
        emoTilt += Math.sin(t * 64) * 0.035;
        emoScaleX *= 0.92;
        emoScaleY *= 0.96;
        break;
      }
      case "proud": {
        // Puffed-up tall chest expansion & confident subtle sway
        emoScaleX *= 1.06;
        emoScaleY *= 1.09;
        emoTilt += Math.sin(et * 2.2) * 0.045 - 0.03;
        break;
      }
      case "sleepy": {
        // Slow drooping sway
        emoScaleX *= 1.04;
        emoScaleY *= 0.94;
        emoTilt += Math.sin(et * 1.3) * 0.11;
        break;
      }
      default:
        break;
    }

    // 3. Audio-reactive speech bounce
    let audioBounceY = 0;
    let audioScaleX = 1;
    let audioScaleY = 1;
    if (c.audioSmoothed > 0.01) {
      const pulse = 0.55 + 0.45 * Math.sin(t * 28);
      const amp = c.audioSmoothed * (0.65 + 0.35 * pulse);
      audioBounceY = amp * 11;
      audioScaleY = 1 + amp * 0.16;
      audioScaleX = 1 - amp * 0.11;
    }

    // 3b. Subtle curious lean toward active pen tip when user draws nearby
    let penWatchTilt = 0;
    if (
      this.isDrawing &&
      this.tool === "pen" &&
      this.pointerX !== null &&
      this.pointerY !== null &&
      c.walkPhase === "none" &&
      (c.emotion === "idle" || c.emotion === "curious")
    ) {
      const dx = this.pointerX - c.x;
      const dy = this.pointerY - (c.y - c.height * 0.5);
      const dist = Math.hypot(dx, dy);
      if (dist < 380 && dist > 12) {
        const proximity = 1 - dist / 380;
        penWatchTilt = clamp(dx / 240, -1, 1) * 0.095 * proximity;
      }
    }

    const totalLift = c.hopHeight + c.dragLift - emoOffsetY + audioBounceY;
    const finalScaleX = c.scaleX * emoScaleX * audioScaleX;
    const finalScaleY = c.scaleY * emoScaleY * audioScaleY;
    const finalRotation = c.rotation + (c.isDragged ? 0 : emoTilt + penWatchTilt);

    // 3c. If Inkling is mid-leap onto a waiting extracted mount, draw the waiting mount on the paper
    if (c.pendingMount) {
      const pm = c.pendingMount;
      ctx.save();
      ctx.translate(pm.mountAnchorX, pm.mountAnchorY);
      ctx.drawImage(
        pm.prop.spriteCanvas,
        -pm.prop.width * 0.5,
        -pm.prop.height,
        pm.prop.width,
        pm.prop.height
      );
      ctx.restore();
    }

    // 4. Feathered physical drop-shadow directly beneath feet (or beneath the mounted prop!)
    const activeFootSpan = c.mountedProp
      ? Math.max(c.mountedProp.width * 0.8, c.footSpanWidth)
      : c.footSpanWidth;
    const liftFactor = clamp(totalLift / 88, 0, 1);
    const flyExitFade =
      c.mountedProp?.gait === "fly"
        ? clamp((c.y - 120) / 260, 0, 1)
        : 1;
    const shadowScale = lerp(1.0, 0.68, liftFactor);
    const outerAlpha = lerp(0.2, 0.125, liftFactor) * flyExitFade;
    const coreAlpha = lerp(0.15, 0.065, liftFactor) * flyExitFade;

    const shadowX =
      c.x + (c.mountedProp ? 0 : c.footCenterOffsetX) + emoOffsetX * 0.45;
    const shadowY = c.y + 2.5;
    const shadowRx = Math.max(
      14,
      activeFootSpan * 0.52 * shadowScale * clamp(finalScaleX, 0.82, 1.24)
    );
    const shadowRy = Math.max(
      4.5,
      Math.min(12, activeFootSpan * 0.13) * shadowScale
    );

    ctx.save();
    // Soft ambient penumbra
    ctx.translate(shadowX, shadowY);
    ctx.scale(1, shadowRy / shadowRx);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRx);
    grad.addColorStop(0, `rgba(28, 25, 23, ${outerAlpha.toFixed(3)})`);
    grad.addColorStop(0.58, `rgba(28, 25, 23, ${(outerAlpha * 0.48).toFixed(3)})`);
    grad.addColorStop(1, "rgba(28, 25, 23, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(0, 0, shadowRx, 0, Math.PI * 2);
    ctx.fill();

    // Tight grounded contact occlusion directly under the feet when near paper
    if (coreAlpha > 0.025) {
      const coreGrad = ctx.createRadialGradient(0, 0, 0, 0, 0, shadowRx * 0.58);
      coreGrad.addColorStop(0, `rgba(28, 25, 23, ${coreAlpha.toFixed(3)})`);
      coreGrad.addColorStop(1, "rgba(28, 25, 23, 0)");
      ctx.fillStyle = coreGrad;
      ctx.beginPath();
      ctx.arc(0, 0, shadowRx * 0.58, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 5. Transform & render mounted prop (if riding!) + extracted HiDPI Inkling sprite + eyes
    const mount = c.mountedProp;
    if (mount) {
      const mountPitch =
        mount.gait === "float"
          ? Math.sin(t * 3.4) * 0.07
          : mount.gait === "fly"
          ? c.facingDir * 0.16
          : c.rotation * 0.85;
      const mountBob =
        mount.gait === "fly"
          ? 14 + Math.sin(t * 5) * 5
          : mount.gait === "float"
          ? Math.sin(t * 3.2) * 3
          : 0;
      const flipX = c.facingDir < 0 ? -1 : 1;

      ctx.save();
      ctx.translate(c.x + emoOffsetX, c.y - totalLift - mountBob);
      ctx.rotate(mountPitch);

      // Draw the mount (horse / skateboard / rocket / boat) facing direction of travel
      ctx.save();
      ctx.scale(flipX * lerp(1, finalScaleX, 0.45), lerp(1, finalScaleY, 0.45));
      ctx.drawImage(
        mount.spriteCanvas,
        -mount.width * 0.5,
        -mount.height,
        mount.width,
        mount.height
      );
      ctx.restore();

      // Seat Inkling right in the saddle on top of the mount!
      ctx.translate(mount.seatOffsetX * flipX, -mount.seatOffsetY);
      ctx.rotate(emoTilt * 0.7);
      ctx.scale(finalScaleX * 0.86, finalScaleY * 0.86);
      ctx.drawImage(c.spriteCanvas, -c.width * 0.5, -c.height, c.width, c.height);
      if (this.showProceduralEyes) {
        this.renderProceduralEyes(ctx, c);
      }
      ctx.restore();
    } else {
      ctx.save();
      ctx.translate(c.x + emoOffsetX, c.y - totalLift);
      ctx.rotate(finalRotation);
      ctx.scale(finalScaleX, finalScaleY);

      // Draw sprite anchored at bottom-center (0, 0)
      ctx.drawImage(c.spriteCanvas, -c.width * 0.5, -c.height, c.width, c.height);

      // Expressive procedural eyes overlaid cleanly near upper-center
      if (this.showProceduralEyes) {
        this.renderProceduralEyes(ctx, c);
      }

      ctx.restore();
    }

    // 6. Subtle hand-drawn ink speech arcs pulsing beside head while talking
    if (c.audioSmoothed > 0.09) {
      this.renderSpeechArcs(
        ctx,
        c,
        totalLift + (mount ? mount.seatOffsetY : 0)
      );
    }
  }

  private renderSpeechArcs(
    ctx: CanvasRenderingContext2D,
    c: LivingCharacter,
    totalLift: number
  ): void {
    const side = c.facingDir >= 0 ? 1 : -1;
    const originX = c.x + side * (c.width * 0.48 + 8);
    const originY = c.y - totalLift - c.height * 0.72;
    const amp = clamp((c.audioSmoothed - 0.08) / 0.75, 0, 1);

    ctx.save();
    ctx.translate(originX, originY);
    if (side < 0) ctx.scale(-1, 1);
    ctx.strokeStyle = "#1C1917";
    ctx.lineCap = "round";

    for (let i = 0; i < 3; i++) {
      const wave = 0.5 + 0.5 * Math.sin(this.elapsedTime * 16 - i * 1.15);
      const alpha = amp * (0.48 - i * 0.11) * (0.45 + 0.55 * wave);
      if (alpha < 0.04) continue;
      const radius = 6 + i * 5.5 + wave * 2.2;
      ctx.globalAlpha = clamp(alpha, 0, 0.55);
      ctx.lineWidth = 1.65 - i * 0.2;
      ctx.beginPath();
      ctx.arc(0, 0, radius, -0.58, 0.58);
      ctx.stroke();
    }
    ctx.restore();
  }

  private renderProceduralEyes(
    ctx: CanvasRenderingContext2D,
    c: LivingCharacter
  ): void {
    const centerX = (c.eyeAnchorX - 0.5) * c.width;
    const centerY = -(1 - c.eyeAnchorY) * c.height;
    const halfGap = c.eyeSpacing * 0.5;
    const baseR = c.eyeRadius;

    const eyes = [
      { x: centerX - halfGap, side: -1 as const },
      { x: centerX + halfGap, side: 1 as const },
    ];

    for (const eye of eyes) {
      ctx.save();
      ctx.translate(eye.x, centerY);

      let rx = baseR * 0.92;
      let ry = baseR * 1.12;

      if (c.emotion === "panicked") {
        rx *= 1.18;
        ry *= 1.22;
      } else if (c.emotion === "curious" && eye.side === 1) {
        rx *= 1.14;
        ry *= 1.16;
      } else if (c.emotion === "shivering") {
        ry *= 0.84;
      }

      // Apply blink squash
      const blinkFactor = 1 - c.blinkProgress * 0.92;
      const openRy = Math.max(1.2, ry * blinkFactor);

      // Happy peak squint: joyful curved crescent eyes (^ ^)
      const isHappySquint =
        c.emotion === "happy" &&
        c.blinkProgress < 0.3 &&
        Math.sin(c.emotionTime * 5) > 0.35;

      if (isHappySquint) {
        ctx.strokeStyle = "#1C1917";
        ctx.lineWidth = Math.max(1.8, baseR * 0.28);
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.arc(0, baseR * 0.25, rx * 0.9, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
        ctx.restore();
        continue;
      }

      // Crisp white sclera with hand-inked outline
      ctx.fillStyle = "#FFFDF9";
      ctx.strokeStyle = "#1C1917";
      ctx.lineWidth = Math.max(1.5, baseR * 0.22);

      ctx.beginPath();
      ctx.ellipse(0, 0, rx, openRy, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Clip interior for pupil & emotion eyelids
      if (openRy > 2.2) {
        ctx.save();
        ctx.beginPath();
        ctx.ellipse(0, 0, Math.max(0.5, rx - 0.8), Math.max(0.5, openRy - 0.8), 0, 0, Math.PI * 2);
        ctx.clip();

        // Pupil size reacts to emotion (tiny pinpricks when panicked!)
        const pupilScale =
          c.emotion === "panicked" ? 0.34 : c.emotion === "curious" ? 0.56 : 0.5;
        const pupilR = Math.max(1.8, baseR * pupilScale);
        const maxOffsetX = Math.max(0, rx - pupilR - 1);
        const maxOffsetY = Math.max(0, openRy - pupilR - 1);

        const px = c.gazeX * maxOffsetX;
        const py = c.gazeY * maxOffsetY;

        ctx.fillStyle = "#1C1917";
        ctx.beginPath();
        ctx.arc(px, py, pupilR, 0, Math.PI * 2);
        ctx.fill();

        // Pixar-style glossy catchlight specular dot
        if (pupilR >= 2.2) {
          ctx.fillStyle = "#FFFFFF";
          ctx.beginPath();
          ctx.arc(
            px + pupilR * 0.32,
            py - pupilR * 0.32,
            Math.max(0.9, pupilR * 0.32),
            0,
            Math.PI * 2
          );
          ctx.fill();
        }

        // Emotion eyelids inside clip
        if (c.emotion === "sleepy" || c.emotion === "proud") {
          const lidDrop = c.emotion === "sleepy" ? 0.56 : 0.34;
          const lidY = -openRy + openRy * 2 * lidDrop;
          ctx.fillStyle = PAPER_BG;
          ctx.fillRect(-rx - 2, -openRy - 2, rx * 2 + 4, lidY + openRy + 2);
          ctx.strokeStyle = "#1C1917";
          ctx.lineWidth = Math.max(1.4, baseR * 0.2);
          ctx.beginPath();
          ctx.moveTo(-rx - 1, lidY);
          ctx.lineTo(rx + 1, lidY);
          ctx.stroke();
        } else if (c.emotion === "grumpy") {
          ctx.fillStyle = PAPER_BG;
          ctx.beginPath();
          ctx.moveTo(-rx - 2, -openRy - 2);
          ctx.lineTo(rx + 2, -openRy - 2);
          ctx.lineTo(rx + 2, eye.side === -1 ? 0.5 : -openRy * 0.45);
          ctx.lineTo(-rx - 2, eye.side === -1 ? -openRy * 0.45 : 0.5);
          ctx.closePath();
          ctx.fill();
        }

        ctx.restore();
      }

      // Expressive ink eyebrows above eyes for key emotions
      ctx.strokeStyle = "#1C1917";
      ctx.lineWidth = Math.max(1.6, baseR * 0.24);
      ctx.lineCap = "round";

      if (c.emotion === "grumpy") {
        ctx.beginPath();
        ctx.moveTo(-rx * 1.1, eye.side === -1 ? -ry * 1.1 : -ry * 0.55);
        ctx.lineTo(rx * 1.1, eye.side === -1 ? -ry * 0.55 : -ry * 1.1);
        ctx.stroke();
      } else if (c.emotion === "panicked") {
        ctx.beginPath();
        ctx.moveTo(-rx * 0.9, eye.side === -1 ? -ry * 1.05 : -ry * 1.45);
        ctx.lineTo(rx * 0.9, eye.side === -1 ? -ry * 1.45 : -ry * 1.05);
        ctx.stroke();
      } else if (c.emotion === "curious" && eye.side === 1) {
        ctx.beginPath();
        ctx.arc(0, -ry * 1.05, rx * 0.85, Math.PI * 1.15, Math.PI * 1.85);
        ctx.stroke();
      }

      ctx.restore();
    }
  }

  private renderParticles(
    ctx: CanvasRenderingContext2D,
    layer: "back" | "front"
  ): void {
    for (const p of this.particles) {
      const isBack = p.kind === "dust";
      if ((layer === "back") !== isBack) continue;

      ctx.save();
      ctx.globalAlpha = clamp(p.alpha, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rotation);

      switch (p.kind) {
        case "dust": {
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(0, 0, p.size, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case "sweat": {
          // Hand-drawn teardrop
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.25);
          ctx.bezierCurveTo(s * 0.9, -s * 0.2, s * 0.9, s * 0.95, 0, s * 0.95);
          ctx.bezierCurveTo(-s * 0.9, s * 0.95, -s * 0.9, -s * 0.2, 0, -s * 1.25);
          ctx.fill();
          // Tiny highlight
          ctx.fillStyle = "rgba(255,255,255,0.75)";
          ctx.beginPath();
          ctx.arc(-s * 0.24, s * 0.12, s * 0.2, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case "sparkle":
        case "glint": {
          // Four-point crisp hand-inked star
          const s = p.size;
          const inner = s * 0.26;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          for (let i = 0; i < 8; i++) {
            const rad = i % 2 === 0 ? s : inner;
            const a = (i * Math.PI) / 4;
            if (i === 0) ctx.moveTo(Math.cos(a) * rad, Math.sin(a) * rad);
            else ctx.lineTo(Math.cos(a) * rad, Math.sin(a) * rad);
          }
          ctx.closePath();
          ctx.fill();
          break;
        }
        case "frost": {
          // Crisp cold shiver arcs
          const s = p.size;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-s * 0.4, -s);
          ctx.quadraticCurveTo(s * 0.6, 0, -s * 0.4, s);
          ctx.stroke();
          break;
        }
        case "anger": {
          // Comic red anger vein / steam puffs
          const s = p.size;
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.8;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.arc(-s * 0.48, -s * 0.48, s * 0.42, 0, Math.PI * 0.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s * 0.48, s * 0.48, s * 0.42, Math.PI, Math.PI * 1.5);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(s * 0.48, -s * 0.48, s * 0.42, Math.PI * 0.5, Math.PI);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(-s * 0.48, s * 0.48, s * 0.42, Math.PI * 1.5, Math.PI * 2);
          ctx.stroke();
          break;
        }
        case "zzz":
        case "question": {
          ctx.fillStyle = p.color;
          ctx.font = `700 ${Math.round(p.size)}px ui-rounded, system-ui, sans-serif`;
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(p.label ?? "?", 0, 0);
          break;
        }
        case "bonk": {
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(-p.size * 0.5, 0);
          ctx.lineTo(p.size * 0.85, 0);
          ctx.stroke();
          break;
        }
        case "rain": {
          // Crisp slanted hand-drawn cobalt ink raindrop stroke
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 2.6;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(0, -p.size * 0.58);
          ctx.lineTo(0, p.size * 0.58);
          ctx.stroke();
          break;
        }
        case "steam": {
          // Delicate wavy rising ink steam wisp
          const h = p.size;
          const sway = Math.sin(p.age * 5.2 + p.rotation) * 3.8;
          ctx.rotate(-p.rotation); // Keep steam oriented vertically
          ctx.strokeStyle = p.color;
          ctx.lineWidth = 1.65;
          ctx.lineCap = "round";
          ctx.beginPath();
          ctx.moveTo(0, h * 0.5);
          ctx.bezierCurveTo(
            sway,
            h * 0.16,
            -sway,
            -h * 0.16,
            sway * 0.6,
            -h * 0.5
          );
          ctx.stroke();
          break;
        }
        case "heart": {
          // Tiny hand-drawn brick-red ink heart
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.strokeStyle = "#1C1917";
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.moveTo(0, s * 0.45);
          ctx.bezierCurveTo(
            -s * 0.95,
            -s * 0.15,
            -s * 0.65,
            -s * 0.95,
            0,
            -s * 0.35
          );
          ctx.bezierCurveTo(
            s * 0.65,
            -s * 0.95,
            s * 0.95,
            -s * 0.15,
            0,
            s * 0.45
          );
          ctx.fill();
          ctx.stroke();
          break;
        }
        case "fire": {
          // Flickering hand-drawn orange/red ink flame tongue
          const s = p.size;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.moveTo(0, -s * 1.25);
          ctx.bezierCurveTo(
            s * 0.82,
            -s * 0.25,
            s * 0.72,
            s * 0.85,
            0,
            s * 0.85
          );
          ctx.bezierCurveTo(
            -s * 0.72,
            s * 0.85,
            -s * 0.82,
            -s * 0.25,
            0,
            -s * 1.25
          );
          ctx.fill();
          break;
        }
      }

      ctx.restore();
    }
  }
}
