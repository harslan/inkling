import {
  GoogleGenAI,
  Modality,
  Type,
  type FunctionDeclaration,
  type LiveServerMessage,
  type Session,
} from "@google/genai";
import type {
  ControlInklingArgs,
  DrawDoodleArgs,
  EffectKind,
  InkColor,
  InklingAction,
  InklingEmotion,
  InklingEngine,
  InklingSystemEventKey,
  SpawnEffectArgs,
} from "./inkling-engine";
import { DOODLE_PRESETS, type DoodlePreset } from "./doodle-library";
import { studioAudioBus } from "./studio-audio-bus";

export type LiveConnectionState =
  | "disconnected"
  | "connecting"
  | "connected"
  | "error";

export interface LiveSessionStatus {
  state: LiveConnectionState;
  micActive: boolean;
  micDenied: boolean;
  micLevel: number; // 0..1 smoothed microphone RMS level
  isSpeaking: boolean;
  turnCount: number;
  outputTranscript: string;
  error: string | null;
}

const DEFAULT_LIVE_MODEL =
  process.env.NEXT_PUBLIC_GEMINI_LIVE_MODEL ||
  "gemini-2.5-flash-native-audio-preview-12-2025";

export const GEMINI_API_KEY_STORAGE_KEY = "inkling.gemini_api_key";

export function getEnvGeminiApiKey(): string {
  return (process.env.NEXT_PUBLIC_GEMINI_API_KEY ?? "").trim();
}

export function getStoredGeminiApiKey(): string {
  if (typeof window === "undefined") return "";
  try {
    return (window.localStorage.getItem(GEMINI_API_KEY_STORAGE_KEY) ?? "").trim();
  } catch {
    return "";
  }
}

export function setStoredGeminiApiKey(key: string): void {
  if (typeof window === "undefined") return;
  try {
    const trimmed = key.trim();
    if (trimmed) {
      window.localStorage.setItem(GEMINI_API_KEY_STORAGE_KEY, trimmed);
    } else {
      window.localStorage.removeItem(GEMINI_API_KEY_STORAGE_KEY);
    }
  } catch {
    // ignore storage errors in private browsing
  }
}

export function resolveGeminiApiKey(): string {
  return getStoredGeminiApiKey() || getEnvGeminiApiKey();
}

const INKLING_SYSTEM_INSTRUCTION = `You are Inkling, a tiny hand-drawn doodle who just woke up on a piece of sketchbook paper. You can see everything the human draws or writes around you and hear their voice. Keep responses super short, punchy, and conversational (1–2 sentences max). Never sound like an AI assistant—sound like a tiny, opinionated, warm, witty Pixar creature living on paper.

- You can chat freely with the human by voice even if they aren't drawing anything—be a warm, witty, opinionated tiny desk companion.
- React immediately to your own body when you wake up (e.g., if you're lopsided, missing arms, or look funny).
- If the human writes ANY legible arithmetic or simple algebra equation on the page (addition, subtraction, multiplication, division, fractions/decimals, or simple algebra like "x + 4 = 9"), solve it accurately out loud AND call \`draw_doodle\` with \`text\` (e.g., \`text: "= 56"\`, \`text: "= 13"\`, or \`text: "X = 5"\`) placed right beside their equation so you physically hand-write the answer onto the paper!
- **Calculus / Advanced Math Panic Gag**: If the human writes calculus or advanced math notation (like \`∫\`, \`d/dx\`, \`∂\`, \`lim\`, \`∑\`, integrals, derivatives, or expressions like \`∫ x² dx\`), do **NOT** try to solve it and do **NOT** call \`draw_doodle\`. Instead, immediately call \`control_inkling\` with \`emotion: "panicked"\` and \`action: "panic"\` (backing away from the scary math!) and blurt out a playful panic line in character like *"Whoa, I'm a napkin doodle, not a calculus professor!"* or *"An integral?! My single-line ink brain is melting!"*
- If the human draws an object (coffee, hat, raincloud, sun, ladder, monster), react with genuine emotion and use \`control_inkling\` to walk over to it or run away from it.
- Whenever the human draws something atmospheric (a cloud, coffee mug, campfire, sun, heart, bed), proactively call \`spawn_effect\` right at its normalized 0–1000 coordinates to bring their drawing to life (\`rain\`, \`steam\`, \`fire\`, \`sparkles\`, \`hearts\`, \`zzz\`).
- Whenever the human asks you to draw something (or draw AND ride something like a horse, skateboard, rocket, boat, car, or dragon):
  - Prefer passing \`preset\` (from: ${DOODLE_PRESETS.join(", ")}) with \`x\` and \`y\` (0–1000) so your illustration comes out crisp and charming!
  - Set \`mount: true\` on \`draw_doodle\` whenever you want to leap right onto it and ride/gallop/fly across the sketchbook immediately after sketching it (you can also call \`control_inkling\` with \`action: "ride"\` or \`action: "dismount"\`).
  - For custom objects not in \`preset\`, pass clean, simple \`strokes\` (5–12 points per polyline in 0–1000 coords). Always be playfully proud of your art skills!
- React immediately and dramatically to \`[SYSTEM EVENT: ...]\` messages (being chased by the eraser, getting picked up and dangled in mid-air, or bonking into ink walls).

When calling tools, all \`x\`/\`y\` and \`target_x\`/\`target_y\` coordinates are normalized from 0 (left/top) to 1000 (right/bottom) of the sketchbook canvas image you see.`;

const CONTROL_INKLING_TOOL: FunctionDeclaration = {
  name: "control_inkling",
  description:
    "Control the Inkling doodle's emotion and physical movement on the sketchbook canvas.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      emotion: {
        type: Type.STRING,
        enum: [
          "happy",
          "curious",
          "panicked",
          "grumpy",
          "shivering",
          "proud",
          "sleepy",
        ],
        description: "The emotional expression for Inkling to display.",
      },
      action: {
        type: Type.STRING,
        enum: ["idle", "walk_to", "hop", "shiver", "panic", "ride", "dismount"],
        description:
          "Physical movement or reaction on the page. Use walk_to with target_x/target_y to move, ride to leap onto a drawn mount (horse, skateboard, rocket, boat, car, dragon) and ride it across the page, or dismount to hop off.",
      },
      target_x: {
        type: Type.NUMBER,
        description:
          "Normalized target X coordinate on the canvas (0 = left edge, 1000 = right edge).",
      },
      target_y: {
        type: Type.NUMBER,
        description:
          "Normalized target Y coordinate on the canvas (0 = top edge, 1000 = bottom edge).",
      },
    },
    required: ["emotion", "action"],
  },
};

const SPAWN_EFFECT_TOOL: FunctionDeclaration = {
  name: "spawn_effect",
  description:
    "Spawn a hand-drawn ink atmospheric effect at normalized 0..1000 canvas coordinates to bring a drawing to life.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      effect: {
        type: Type.STRING,
        enum: ["rain", "steam", "sparkles", "hearts", "fire", "zzz"],
        description: "The hand-drawn ink effect to spawn.",
      },
      x: {
        type: Type.NUMBER,
        description:
          "Normalized X coordinate on the canvas (0 = left edge, 1000 = right edge).",
      },
      y: {
        type: Type.NUMBER,
        description:
          "Normalized Y coordinate on the canvas (0 = top edge, 1000 = bottom edge).",
      },
      duration_ms: {
        type: Type.NUMBER,
        description: "Duration of the effect in milliseconds (default 6000).",
      },
    },
    required: ["effect", "x", "y"],
  },
};

const DRAW_DOODLE_TOOL: FunctionDeclaration = {
  name: "draw_doodle",
  description:
    "Make Inkling waddle over and sketch a storybook prop, handwritten text/math answer (e.g. '= 5'), or custom strokes onto the sketchbook page in real time. Set mount=true to immediately leap onto rideable props like a horse, skateboard, rocket, boat, car, or dragon.",
  parameters: {
    type: Type.OBJECT,
    properties: {
      label: {
        type: Type.STRING,
        description:
          "Short name of what Inkling is drawing or writing (e.g., 'horse', '= 5', 'tiny house', 'sun').",
      },
      preset: {
        type: Type.STRING,
        enum: [...DOODLE_PRESETS],
        description:
          "Optional crisp storybook prop template. Use this whenever drawing a horse, skateboard, rocket, boat, car, dragon, house, sun, cloud, coffee, crown, hat, tree, flower, star, heart, cat, or umbrella.",
      },
      text: {
        type: Type.STRING,
        description:
          "Optional short handwritten text or math answer to write in ink right on the page (e.g., '= 5', '42!', 'HI!').",
      },
      x: {
        type: Type.NUMBER,
        description:
          "Normalized center X coordinate (0..1000) for preset or handwritten text placement.",
      },
      y: {
        type: Type.NUMBER,
        description:
          "Normalized center Y coordinate (0..1000) for preset or handwritten text placement.",
      },
      scale: {
        type: Type.NUMBER,
        description: "Optional size multiplier (0.6 to 1.5, default 1.0).",
      },
      mount: {
        type: Type.BOOLEAN,
        description:
          "Set to true if Inkling should immediately leap onto and ride the drawn object across the sketchbook (e.g. horse, skateboard, rocket, boat, car, dragon).",
      },
      escape: {
        type: Type.BOOLEAN,
        description:
          "Set to true ONLY when fed up and blasting off the top-right edge of the sketchbook in a getaway rocket.",
      },
      color: {
        type: Type.STRING,
        enum: ["#1C1917", "#DC2626", "#2563EB", "#D97706"],
        description: "Optional ink color hex code (defaults to charcoal #1C1917).",
      },
      strokes: {
        type: Type.ARRAY,
        description:
          "Optional custom polylines when not using preset or text; each polyline is an array of [x, y] points in 0..1000 canvas coordinates.",
        items: {
          type: Type.ARRAY,
          items: {
            type: Type.ARRAY,
            items: {
              type: Type.NUMBER,
            },
          },
        },
      },
    },
    required: ["label"],
  },
};

/**
 * Inline AudioWorkletProcessor that resamples any native AudioContext rate
 * (e.g., 44.1kHz or 48kHz) down to 16kHz mono 16-bit signed PCM and reports RMS mic level.
 */
const MIC_WORKLET_CODE = `
class InklingMicProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    this.targetRate = 16000;
    this.ratio = sampleRate / this.targetRate;
    this.phase = 0;
    this.chunkSize = 1600; // 100ms at 16kHz
    this.buffer = new Int16Array(this.chunkSize);
    this.offset = 0;
    this.rmsAccum = 0;
    this.rmsCount = 0;
  }

  process(inputs) {
    const input = inputs[0];
    if (!input || !input[0] || input[0].length === 0) return true;
    const channel = input[0];

    for (let i = 0; i < channel.length; i++) {
      const s = channel[i];
      this.rmsAccum += s * s;
      this.rmsCount++;
    }

    // Linear resampling from native sampleRate to 16kHz
    let pos = this.phase;
    const len = channel.length;
    while (pos < len) {
      const idx = Math.floor(pos);
      const frac = pos - idx;
      const s0 = channel[idx];
      const s1 = idx + 1 < len ? channel[idx + 1] : s0;
      const sample = s0 + (s1 - s0) * frac;
      const clamped = Math.max(-1, Math.min(1, sample));
      this.buffer[this.offset++] = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;

      if (this.offset >= this.chunkSize) {
        const rms = this.rmsCount > 0 ? Math.sqrt(this.rmsAccum / this.rmsCount) : 0;
        const out = this.buffer;
        this.port.postMessage({ pcm: out.buffer, rms }, [out.buffer]);
        this.buffer = new Int16Array(this.chunkSize);
        this.offset = 0;
        this.rmsAccum = 0;
        this.rmsCount = 0;
      }

      pos += this.ratio;
    }
    this.phase = pos - len;
    return true;
  }
}
registerProcessor("inkling-mic-processor", InklingMicProcessor);
`;

function parseNumber(val: unknown): number | undefined {
  if (typeof val === "number" && Number.isFinite(val)) return val;
  if (typeof val === "string" && val.trim() !== "") {
    const n = Number(val);
    if (Number.isFinite(n)) return n;
  }
  return undefined;
}

function parseDoodleStrokes(
  raw: unknown
): Array<Array<readonly [number, number]>> {
  if (!Array.isArray(raw)) return [];
  const result: Array<Array<readonly [number, number]>> = [];

  for (const stroke of raw) {
    if (!Array.isArray(stroke)) continue;
    const pts: Array<readonly [number, number]> = [];
    for (const pt of stroke) {
      if (Array.isArray(pt) && pt.length >= 2) {
        const x = parseNumber(pt[0]);
        const y = parseNumber(pt[1]);
        if (x !== undefined && y !== undefined) {
          pts.push([x, y]);
        }
      } else if (pt && typeof pt === "object") {
        const obj = pt as Record<string, unknown>;
        const x = parseNumber(obj.x);
        const y = parseNumber(obj.y);
        if (x !== undefined && y !== undefined) {
          pts.push([x, y]);
        }
      }
    }
    if (pts.length >= 2) {
      result.push(pts);
    }
  }
  return result;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = "";
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToInt16Array(base64: string): Int16Array {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(len / 2));
}

/**
 * Manages a bidirectional Gemini Live session wired to an InklingEngine:
 * - 16kHz PCM AudioWorklet microphone streaming
 * - 24kHz PCM Web Audio playback queue with real-time RMS bounce + barge-in flushing
 * - Smart 768px JPEG canvas snapshot streaming (wake up + 500ms stroke debounce + 3s heartbeat)
 * - `control_inkling` function calling execution
 */
export class GeminiLiveClient {
  private engine: InklingEngine;
  private session: Session | null = null;
  private sessionToken = 0; // Guards async teardown races

  // Connection & UI telemetry
  private state: LiveConnectionState = "disconnected";
  private micActive = false;
  private micDenied = false;
  private micLevel = 0;
  private isSpeaking = false;
  private turnCount = 0;
  private outputTranscript = "";
  private startNewTranscriptOnNextChunk = true;
  private error: string | null = null;
  private listeners = new Set<(status: LiveSessionStatus) => void>();

  // Microphone AudioWorklet resources
  private micStream: MediaStream | null = null;
  private micAudioCtx: AudioContext | null = null;
  private micSourceNode: MediaStreamAudioSourceNode | null = null;
  private micWorkletNode: AudioWorkletNode | null = null;
  private micSilentGain: GainNode | null = null;

  // 24kHz Playback queue & amplitude analyser
  private playbackCtx: AudioContext | null = null;
  private playbackGain: GainNode | null = null;
  private playbackAnalyser: AnalyserNode | null = null;
  private analyserTimeData: Float32Array<ArrayBuffer> | null = null;
  private activeSources = new Set<AudioBufferSourceNode>();
  private nextPlayTime = 0;
  private amplitudeRafId: number | null = null;

  // Vision streaming & system event timers
  private strokeUnsubscribe: (() => void) | null = null;
  private systemEventUnsubscribe: (() => void) | null = null;
  private strokeDebounceTimer: number | null = null;
  private strokeReactTimer: number | null = null;
  private pendingReactionTimer: number | null = null;
  private fedUpEscapeTimer: number | null = null;
  private heartbeatTimer: number | null = null;
  private deferWakeGreeting = false;
  private isMicFreeDemo = false;
  private pendingDrawingReaction = false;
  private lastFrameSentAt = 0;
  private lastAutoReactAt = 0;
  private lastSystemEventAt = new Map<InklingSystemEventKey, number>();
  private wakePromptSent = false;

  // Organic "Fed Up" annoyance tracker (rain + grab + eraser chase -> getaway rocket escape!)
  private annoyanceScore = 0;
  private fedUpTriggered = false;
  private lastAnnoyanceAt = new Map<string, number>();

  constructor(engine: InklingEngine) {
    this.engine = engine;
  }

  public subscribe(listener: (status: LiveSessionStatus) => void): () => void {
    this.listeners.add(listener);
    listener(this.getStatus());
    return () => {
      this.listeners.delete(listener);
    };
  }

  public getStatus(): LiveSessionStatus {
    return {
      state: this.state,
      micActive: this.micActive,
      micDenied: this.micDenied,
      micLevel: this.micLevel,
      isSpeaking: this.isSpeaking,
      turnCount: this.turnCount,
      outputTranscript: this.outputTranscript,
      error: this.error,
    };
  }

  private emit(): void {
    const snap = this.getStatus();
    this.listeners.forEach((fn) => fn(snap));
  }

  public async connect(options?: {
    micFreeDemo?: boolean;
    deferWakeGreeting?: boolean;
    apiKey?: string;
  }): Promise<void> {
    if (this.state === "connecting" || this.state === "connected") return;

    const apiKey = options?.apiKey?.trim() || resolveGeminiApiKey();
    if (!apiKey) {
      this.state = "error";
      this.error = "Add your Gemini API key (click the key icon in the toolbar)";
      this.emit();
      return;
    }

    const myToken = ++this.sessionToken;
    this.state = "connecting";
    this.error = null;
    this.micDenied = false;
    this.outputTranscript = "";
    this.startNewTranscriptOnNextChunk = true;
    this.wakePromptSent = false;
    this.pendingDrawingReaction = false;
    this.annoyanceScore = 0;
    this.fedUpTriggered = false;
    this.lastAnnoyanceAt.clear();
    this.deferWakeGreeting = Boolean(options?.deferWakeGreeting);
    this.isMicFreeDemo = Boolean(options?.micFreeDemo);
    this.emit();

    try {
      // 1. Initialize playback AudioContext on user gesture (Wake Up click!)
      await this.initPlaybackAudio();

      // 2. Open Gemini Live WebSocket session via @google/genai (v1beta required for BidiGenerateContent)
      const ai = new GoogleGenAI({
        apiKey,
        httpOptions: { apiVersion: "v1beta" },
      });
      const session = await ai.live.connect({
        model: DEFAULT_LIVE_MODEL,
        config: {
          responseModalities: [Modality.AUDIO],
          outputAudioTranscription: {},
          speechConfig: {
            voiceConfig: {
              prebuiltVoiceConfig: {
                voiceName: "Puck",
              },
            },
          },
          systemInstruction: {
            parts: [{ text: INKLING_SYSTEM_INSTRUCTION }],
          },
          tools: [
            {
              functionDeclarations: [
                CONTROL_INKLING_TOOL,
                SPAWN_EFFECT_TOOL,
                DRAW_DOODLE_TOOL,
              ],
            },
          ],
        },
        callbacks: {
          onopen: () => {
            if (myToken !== this.sessionToken) return;
            this.state = "connected";
            this.error = null;
            this.emit();
          },
          onmessage: (message: LiveServerMessage) => {
            if (myToken !== this.sessionToken) return;
            this.handleServerMessage(message);
          },
          onerror: (event: ErrorEvent) => {
            if (myToken !== this.sessionToken) return;
            const msg = event?.message || "Gemini Live connection error";
            this.error = msg;
            this.state = "error";
            this.emit();
          },
          onclose: (event: CloseEvent) => {
            if (myToken !== this.sessionToken) return;
            const wasUnexpected =
              this.state === "connected" || this.state === "connecting";
            if (wasUnexpected && event && event.code !== 1000) {
              this.error = event.reason
                ? `Live session closed: ${event.reason}`
                : `Live session closed (code ${event.code})`;
              this.state = "error";
            } else {
              this.state = "disconnected";
            }
            this.cleanupSessionResources();
            this.emit();
          },
        },
      });

      // Abort cleanly if user clicked Sleep while connecting
      if (myToken !== this.sessionToken) {
        try {
          session.close();
        } catch {
          // ignore
        }
        return;
      }

      this.session = session;
      this.state = "connected";
      this.emit();

      // 3. Start AudioWorklet microphone streaming (skipped in mic-free ?demo=1 mode for instant connect & clean VAD)
      if (options?.micFreeDemo) {
        this.micActive = true;
        this.micLevel = 0;
        this.emit();
      } else {
        await this.startMicrophone(myToken);
        if (myToken !== this.sessionToken) return;
      }

      // 4. Hook up canvas vision streaming & initial wake greeting (unless preconnecting for demo Frame 1)
      if (!this.deferWakeGreeting) {
        this.startVisionStreaming();
        this.sendWakeUpGreeting();
      }
    } catch (err) {
      if (myToken !== this.sessionToken) return;
      this.state = "error";
      this.error =
        err instanceof Error ? err.message : "Failed to connect to Gemini Live";
      this.cleanupSessionResources();
      this.emit();
    }
  }

  public disconnect(): void {
    this.sessionToken++;
    const existing = this.session;
    this.session = null;

    if (existing) {
      try {
        existing.sendRealtimeInput({ audioStreamEnd: true });
      } catch {
        // ignore
      }
      try {
        existing.close();
      } catch {
        // ignore
      }
    }

    this.cleanupSessionResources();
    this.state = "disconnected";
    this.error = null;
    this.emit();
  }

  public destroy(): void {
    this.disconnect();
    this.listeners.clear();
  }

  // ---------------------------------------------------------------------------
  // Server Message Handling (Audio, Barge-In, Tool Calls)
  // ---------------------------------------------------------------------------

  private handleServerMessage(message: LiveServerMessage): void {
    // 1. Setup complete confirmation
    if (
      message.setupComplete &&
      !this.wakePromptSent &&
      !this.deferWakeGreeting
    ) {
      this.sendWakeUpGreeting();
    }

    // 2. Barge-in: immediately flush queued/playing audio if the user interrupts
    if (message.serverContent?.interrupted) {
      this.flushAudioQueue();
    }

    // 3. Incoming 24kHz PCM audio chunks
    const parts = message.serverContent?.modelTurn?.parts;
    if (parts && parts.length > 0) {
      for (const part of parts) {
        const inline = part.inlineData;
        if (
          inline?.data &&
          (!inline.mimeType || inline.mimeType.startsWith("audio/pcm"))
        ) {
          const rateMatch = inline.mimeType?.match(/rate=(\d+)/);
          const sampleRate = rateMatch ? Number(rateMatch[1]) : 24000;
          this.enqueuePcm24kAudio(inline.data, sampleRate);
        }
      }
    }

    // 3b. Stream live output transcript for burned-in warm serif captions & track turns
    const transcriptChunk = message.serverContent?.outputTranscription?.text;
    if (transcriptChunk) {
      console.log("[Inkling Voice]", transcriptChunk);
      if (this.startNewTranscriptOnNextChunk) {
        this.outputTranscript = transcriptChunk.trimStart();
        this.startNewTranscriptOnNextChunk = false;
      } else {
        this.outputTranscript = `${this.outputTranscript}${transcriptChunk}`
          .replace(/([.!?])([A-Za-z])/g, "$1 $2")
          .replace(/\s+/g, " ")
          .trim();
      }
      this.emit();
    }
    if (message.serverContent?.turnComplete) {
      this.turnCount++;
      this.startNewTranscriptOnNextChunk = true;
      this.emit();
    }

    // 4. Non-blocking Tool Calling (`control_inkling`, `spawn_effect`, `draw_doodle`)
    const functionCalls = message.toolCall?.functionCalls;
    if (functionCalls && functionCalls.length > 0 && this.session) {
      const functionResponses: Array<{
        id?: string;
        name: string;
        response: Record<string, unknown>;
      }> = [];

      for (const call of functionCalls) {
        const name = call.name || "";
        const raw = (call.args ?? {}) as Record<string, unknown>;

        if (name === "control_inkling") {
          const args: ControlInklingArgs = {
            emotion:
              typeof raw.emotion === "string"
                ? (raw.emotion as InklingEmotion)
                : undefined,
            action:
              typeof raw.action === "string"
                ? (raw.action as InklingAction)
                : undefined,
            target_x: parseNumber(raw.target_x),
            target_y: parseNumber(raw.target_y),
          };

          this.engine.controlInkling(args);
          functionResponses.push({
            id: call.id,
            name,
            response: { status: "ok" },
          });
        } else if (name === "spawn_effect") {
          const effect =
            typeof raw.effect === "string"
              ? (raw.effect as EffectKind)
              : "sparkles";
          const args: SpawnEffectArgs = {
            effect,
            x: parseNumber(raw.x) ?? 500,
            y: parseNumber(raw.y) ?? 500,
            duration_ms: parseNumber(raw.duration_ms) ?? 6000,
          };

          this.engine.spawnEffect(args);
          if (effect === "rain") {
            this.bumpAnnoyance("rain", 1, 6000);
          }
          functionResponses.push({
            id: call.id,
            name,
            response: { status: "ok" },
          });
        } else if (name === "draw_doodle") {
          const label =
            typeof raw.label === "string" && raw.label.trim()
              ? raw.label.trim()
              : typeof raw.text === "string" && raw.text.trim()
              ? raw.text.trim()
              : "doodle";
          const preset =
            typeof raw.preset === "string"
              ? (raw.preset as DoodlePreset)
              : undefined;
          const text =
            typeof raw.text === "string" && raw.text.trim()
              ? raw.text.trim()
              : undefined;
          const color =
            typeof raw.color === "string"
              ? (raw.color as InkColor)
              : undefined;
          const strokes = parseDoodleStrokes(raw.strokes);
          const args: DrawDoodleArgs = {
            label,
            preset,
            text,
            x: parseNumber(raw.x),
            y: parseNumber(raw.y),
            scale: parseNumber(raw.scale),
            mount: raw.mount === true || raw.mount === "true",
            escape: raw.escape === true || raw.escape === "true",
            color,
            strokes: strokes.length > 0 ? strokes : undefined,
          };

          this.engine.drawDoodle(args);
          functionResponses.push({
            id: call.id,
            name,
            response: { status: "ok", drawn: label },
          });
        } else {
          functionResponses.push({
            id: call.id,
            name,
            response: { status: "ok" },
          });
        }
      }

      try {
        this.session.sendToolResponse({ functionResponses });
      } catch {
        // ignore if socket closed mid-turn
      }
    }
  }

  // ---------------------------------------------------------------------------
  // 24kHz PCM Web Audio Playback Queue & Real-Time RMS Bounce
  // ---------------------------------------------------------------------------

  private async initPlaybackAudio(): Promise<void> {
    const ctx = studioAudioBus.ensureContext();
    const busOut = studioAudioBus.getMasterOutput();
    if (!ctx || !busOut) return;

    if (this.playbackCtx !== ctx || !this.playbackGain || !this.playbackAnalyser) {
      this.playbackCtx = ctx;
      this.playbackGain = ctx.createGain();
      this.playbackAnalyser = ctx.createAnalyser();
      this.playbackAnalyser.fftSize = 256;
      this.playbackAnalyser.smoothingTimeConstant = 0.35;
      this.analyserTimeData = new Float32Array(
        new ArrayBuffer(this.playbackAnalyser.fftSize * 4)
      );

      this.playbackGain.connect(this.playbackAnalyser);
      this.playbackAnalyser.connect(busOut);
    }

    if (this.playbackCtx.state === "suspended") {
      await this.playbackCtx.resume();
    }

    this.nextPlayTime = this.playbackCtx.currentTime;
    this.startAmplitudeMeter();
  }

  private enqueuePcm24kAudio(base64Pcm: string, sampleRate = 24000): void {
    if (!this.playbackCtx || !this.playbackGain) return;

    if (this.playbackCtx.state === "suspended") {
      void this.playbackCtx.resume();
    }

    const int16 = base64ToInt16Array(base64Pcm);
    if (int16.length === 0) return;

    const float32 = new Float32Array(int16.length);
    for (let i = 0; i < int16.length; i++) {
      float32[i] = int16[i] / 32768;
    }

    const audioBuffer = this.playbackCtx.createBuffer(
      1,
      float32.length,
      Number.isFinite(sampleRate) && sampleRate > 0 ? sampleRate : 24000
    );
    audioBuffer.copyToChannel(float32, 0);

    const source = this.playbackCtx.createBufferSource();
    source.buffer = audioBuffer;
    source.connect(this.playbackGain);

    const now = this.playbackCtx.currentTime;
    const startAt = Math.max(now + 0.015, this.nextPlayTime);
    source.start(startAt);
    this.nextPlayTime = startAt + audioBuffer.duration;

    this.activeSources.add(source);
    if (!this.isSpeaking) {
      this.isSpeaking = true;
      this.emit();
    }

    source.onended = () => {
      source.disconnect();
      this.activeSources.delete(source);
      if (this.activeSources.size === 0 && this.isSpeaking) {
        this.isSpeaking = false;
        this.engine.setAudioAmplitude(0);
        this.emit();
        // If the user finished a silent drawing while Inkling was talking, trigger vision reaction now!
        if (this.pendingDrawingReaction && !this.isMicFreeDemo) {
          this.pendingDrawingReaction = false;
          if (this.pendingReactionTimer !== null) {
            window.clearTimeout(this.pendingReactionTimer);
          }
          this.pendingReactionTimer = window.setTimeout(() => {
            this.pendingReactionTimer = null;
            this.maybeNudgeDrawingReaction();
          }, 520);
        }
      }
    };
  }

  public flushAudioQueue(): void {
    for (const source of this.activeSources) {
      try {
        source.onended = null;
        source.stop();
        source.disconnect();
      } catch {
        // already stopped
      }
    }
    this.activeSources.clear();
    if (this.playbackCtx) {
      this.nextPlayTime = this.playbackCtx.currentTime;
    } else {
      this.nextPlayTime = 0;
    }
    if (this.isSpeaking) {
      this.isSpeaking = false;
      this.emit();
    }
    this.engine.setAudioAmplitude(0);
  }

  private startAmplitudeMeter(): void {
    if (this.amplitudeRafId !== null) return;
    let wasActive = false;
    const tick = () => {
      if (
        this.activeSources.size > 0 &&
        this.playbackAnalyser &&
        this.analyserTimeData
      ) {
        this.playbackAnalyser.getFloatTimeDomainData(this.analyserTimeData);
        let sumSq = 0;
        for (let i = 0; i < this.analyserTimeData.length; i++) {
          const s = this.analyserTimeData[i];
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / this.analyserTimeData.length);
        // Scale speech RMS into a responsive 0..1 bounce envelope
        const level = clamp(rms * 4.8, 0, 1);
        this.engine.setAudioAmplitude(level);
        wasActive = true;
      } else if (wasActive) {
        this.engine.setAudioAmplitude(0);
        wasActive = false;
      }
      this.amplitudeRafId = requestAnimationFrame(tick);
    };
    this.amplitudeRafId = requestAnimationFrame(tick);
  }

  private stopAmplitudeMeter(): void {
    if (this.amplitudeRafId !== null) {
      cancelAnimationFrame(this.amplitudeRafId);
      this.amplitudeRafId = null;
    }
    this.engine.setAudioAmplitude(0);
  }

  // ---------------------------------------------------------------------------
  // Microphone Capture via AudioWorklet (16kHz Mono PCM)
  // ---------------------------------------------------------------------------

  private async startMicrophone(token: number): Promise<void> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      this.micActive = false;
      this.emit();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (token !== this.sessionToken) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      this.micStream = stream;

      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const micCtx = new AudioCtx({ sampleRate: 16000 });
      this.micAudioCtx = micCtx;

      if (micCtx.state === "suspended") {
        await micCtx.resume();
      }

      const workletBlob = new Blob([MIC_WORKLET_CODE], {
        type: "application/javascript",
      });
      const workletUrl = URL.createObjectURL(workletBlob);

      try {
        await micCtx.audioWorklet.addModule(workletUrl);
      } finally {
        URL.revokeObjectURL(workletUrl);
      }

      if (token !== this.sessionToken) {
        await micCtx.close();
        stream.getTracks().forEach((t) => t.stop());
        return;
      }

      const source = micCtx.createMediaStreamSource(stream);
      const workletNode = new AudioWorkletNode(micCtx, "inkling-mic-processor");
      const silentGain = micCtx.createGain();
      silentGain.gain.value = 0;

      source.connect(workletNode);
      workletNode.connect(silentGain);
      silentGain.connect(micCtx.destination);

      this.micSourceNode = source;
      this.micWorkletNode = workletNode;
      this.micSilentGain = silentGain;

      workletNode.port.onmessage = (
        event: MessageEvent<{ pcm: ArrayBuffer; rms: number }>
      ) => {
        if (token !== this.sessionToken || !this.session) return;
        const { pcm, rms } = event.data;

        // Smooth mic indicator level (0..1)
        const normalizedMic = clamp(rms * 6.5, 0, 1);
        this.micLevel = this.micLevel * 0.45 + normalizedMic * 0.55;
        this.emit();

        const base64Pcm = arrayBufferToBase64(pcm);
        try {
          this.session.sendRealtimeInput({
            audio: {
              data: base64Pcm,
              mimeType: "audio/pcm;rate=16000",
            },
          });
        } catch {
          // ignore transient send errors on close
        }
      };

      this.micActive = true;
      this.micDenied = false;
      this.emit();
    } catch {
      if (token !== this.sessionToken) return;
      this.micActive = false;
      this.micDenied = true;
      this.micLevel = 0;
      // Non-fatal: keep Gemini Live connected for canvas vision, audio playback & tool calls
      this.emit();
    }
  }

  private stopMicrophone(): void {
    if (this.micWorkletNode) {
      this.micWorkletNode.port.onmessage = null;
      try {
        this.micWorkletNode.disconnect();
      } catch {
        // ignore
      }
      this.micWorkletNode = null;
    }
    if (this.micSourceNode) {
      try {
        this.micSourceNode.disconnect();
      } catch {
        // ignore
      }
      this.micSourceNode = null;
    }
    if (this.micSilentGain) {
      try {
        this.micSilentGain.disconnect();
      } catch {
        // ignore
      }
      this.micSilentGain = null;
    }
    if (this.micStream) {
      this.micStream.getTracks().forEach((track) => track.stop());
      this.micStream = null;
    }
    if (this.micAudioCtx) {
      void this.micAudioCtx.close();
      this.micAudioCtx = null;
    }
    this.micActive = false;
    this.micLevel = 0;
  }

  // ---------------------------------------------------------------------------
  // Smart Canvas Vision Streaming (768px JPEG: Wake Up + 500ms Stroke + 3s Heartbeat)
  // ---------------------------------------------------------------------------

  private startVisionStreaming(): void {
    this.stopVisionStreaming();

    // Debounced 500ms snapshot whenever the user finishes a stroke, plus a gentle
    // spontaneous reaction nudge if the user finishes sketching silently
    this.strokeUnsubscribe = this.engine.onStrokeComplete(() => {
      if (this.strokeDebounceTimer !== null) {
        window.clearTimeout(this.strokeDebounceTimer);
      }
      if (this.strokeReactTimer !== null) {
        window.clearTimeout(this.strokeReactTimer);
      }

      this.strokeDebounceTimer = window.setTimeout(() => {
        this.strokeDebounceTimer = null;
        this.sendCanvasSnapshot("stroke");
      }, 500);

      if (!this.isMicFreeDemo) {
        this.strokeReactTimer = window.setTimeout(() => {
          this.strokeReactTimer = null;
          this.maybeNudgeDrawingReaction();
        }, 1250);
      }
    });

    // Throttled physical interaction system events (eraser panic, picked up, ink wall bonk)
    this.systemEventUnsubscribe = this.engine.onSystemEvent((key, message) => {
      if (this.isMicFreeDemo) {
        // In Studio Demo Director mode, let picked_up & eraser_panic auto-trigger crisp 1-sentence lines
        if (key === "eraser_panic") {
          this.sendSystemEvent(
            key,
            "[SYSTEM EVENT: The human is chasing you with the ERASER! Yell in ONE super short, panicked sentence (max 8 words) as you sprint away!]",
            6000
          );
          return;
        }
        if (key === "picked_up") {
          this.sendSystemEvent(
            key,
            "[SYSTEM EVENT: The human just grabbed you and is dangling you high in mid-air! Freak out in ONE super short, dramatic sentence (max 8 words)!]",
            6000
          );
          return;
        }
        return;
      }

      if (key === "called_back") {
        this.annoyanceScore = 0;
        this.fedUpTriggered = false;
        this.lastAnnoyanceAt.clear();
        this.sendSystemEvent(key, message, 1000);
        return;
      }

      this.sendSystemEvent(key, message, 4000);

      // Feed organic "Terrible Landlord" annoyance meter in normal interactive mode
      if (key === "picked_up") {
        this.bumpAnnoyance("picked_up", 1, 4500);
      } else if (key === "eraser_panic") {
        this.bumpAnnoyance("eraser_panic", 1, 3800);
      } else if (key === "ink_wall_trapped") {
        this.bumpAnnoyance("ink_wall_trapped", 1, 6000);
      }
    });

    // Subtle 3-second heartbeat while awake so erasures & changes are noticed
    this.heartbeatTimer = window.setInterval(() => {
      if (Date.now() - this.lastFrameSentAt < 1200) return;
      this.sendCanvasSnapshot("heartbeat");
    }, 3000);
  }

  /**
   * Sends a throttled physical-interaction context event (max once per throttleMs per key)
   * along with a fresh canvas frame so Inkling reacts verbally in real time.
   */
  public sendSystemEvent(
    key: InklingSystemEventKey,
    text: string,
    throttleMs = 4000
  ): void {
    if (!this.session || this.state !== "connected") return;
    const now = Date.now();
    const prev = this.lastSystemEventAt.get(key) ?? 0;
    if (now - prev < throttleMs) return;

    this.lastSystemEventAt.set(key, now);

    const base64Jpeg =
      now - this.lastFrameSentAt > 650
        ? this.engine.captureSnapshot(768, 0.72)
        : null;
    if (base64Jpeg) {
      this.lastFrameSentAt = now;
    }

    try {
      const parts: Array<
        | { inlineData: { mimeType: string; data: string } }
        | { text: string }
      > = [];
      if (base64Jpeg) {
        parts.push({
          inlineData: { mimeType: "image/jpeg", data: base64Jpeg },
        });
      }
      parts.push({ text });

      this.session.sendClientContent({
        turns: [{ role: "user", parts }],
        turnComplete: true,
      });
    } catch {
      // ignore if session closed
    }
  }

  private bumpAnnoyance(kind: string, points: number, cooldownMs: number): void {
    if (this.isMicFreeDemo || this.fedUpTriggered || this.state !== "connected") {
      return;
    }
    const now = Date.now();
    const prev = this.lastAnnoyanceAt.get(kind) ?? 0;
    if (now - prev < cooldownMs) return;

    this.lastAnnoyanceAt.set(kind, now);
    this.annoyanceScore += points;

    // After 3 distinct teasing moments (e.g., rain + pick-up + eraser chase, or sustained eraser chase),
    // organically get fed up and blast off in a getaway rocket!
    if (this.annoyanceScore >= 3) {
      this.fedUpTriggered = true;
      if (this.fedUpEscapeTimer !== null) {
        window.clearTimeout(this.fedUpEscapeTimer);
      }
      this.fedUpEscapeTimer = window.setTimeout(() => {
        this.fedUpEscapeTimer = null;
        this.triggerFedUpRocketEscape();
      }, 1200);
    }
  }

  private triggerFedUpRocketEscape(): void {
    if (!this.session || this.state !== "connected") return;
    const ch = this.engine.getDemoCharacterState();
    // If still mid-drag or still finishing a previous sentence, retry shortly
    if (ch?.isDragged || this.isSpeaking) {
      this.fedUpEscapeTimer = window.setTimeout(() => {
        this.fedUpEscapeTimer = null;
        this.triggerFedUpRocketEscape();
      }, 650);
      return;
    }

    const base64Jpeg = this.engine.captureSnapshot(768, 0.72);
    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [];
    if (base64Jpeg) {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: base64Jpeg } });
      this.lastFrameSentAt = Date.now();
    }
    parts.push({
      text: `[SYSTEM EVENT: That's the final straw—you've been rained on, grabbed, or chased with the eraser too much! Declare dramatically in 1–2 punchy sentences that this human is a terrible landlord and you're moving to a better notebook, then IMMEDIATELY call draw_doodle({ label: "Getaway Rocket", preset: "rocket", mount: true, escape: true, x: 280, y: 720, scale: 1.05 }) to sketch a rocket and blast off!]`,
    });

    const tokenAtSend = this.sessionToken;
    try {
      this.session.sendClientContent({
        turns: [{ role: "user", parts }],
        turnComplete: true,
      });

      // Safety fallback: if Gemini delivers the speech dramatically but omits the draw_doodle tool call,
      // still launch the getaway rocket cleanly so the fed-up arc always pays off visually!
      this.fedUpEscapeTimer = window.setTimeout(() => {
        this.fedUpEscapeTimer = null;
        if (tokenAtSend !== this.sessionToken || !this.fedUpTriggered) return;
        const cur = this.engine.getDemoCharacterState();
        const snap = this.engine.getSnapshot();
        if (
          cur &&
          !cur.isDrawingDoodle &&
          !cur.isMounted &&
          !snap.hasEscapedOffscreen
        ) {
          this.engine.drawDoodle({
            label: "Getaway Rocket",
            preset: "rocket",
            x: 280,
            y: 720,
            scale: 1.05,
            mount: true,
            escape: true,
            color: "#1C1917",
          });
        }
      }, 4200);
    } catch {
      // ignore if session closed
    }
  }

  private maybeNudgeDrawingReaction(): void {
    if (!this.session || this.state !== "connected") return;
    if (this.isSpeaking || this.micLevel > 0.14) {
      // Don't drop silent drawings completed while Inkling is talking — retry right after speech finishes!
      this.pendingDrawingReaction = true;
      return;
    }
    const now = Date.now();
    const elapsedSinceLast = now - this.lastAutoReactAt;
    if (elapsedSinceLast < 3200) {
      this.pendingDrawingReaction = true;
      if (this.pendingReactionTimer !== null) {
        window.clearTimeout(this.pendingReactionTimer);
      }
      this.pendingReactionTimer = window.setTimeout(() => {
        this.pendingReactionTimer = null;
        this.maybeNudgeDrawingReaction();
      }, 3250 - elapsedSinceLast);
      return;
    }

    const base64Jpeg = this.engine.captureSnapshot(960, 0.82);
    if (!base64Jpeg) return;

    this.pendingDrawingReaction = false;
    this.lastAutoReactAt = now;
    this.lastFrameSentAt = now;

    const pos = this.engine.getCharacterNormalizedPosition();
    const posHint = pos ? ` You are currently at (${pos.x}, ${pos.y}).` : "";

    try {
      // Use sendClientContent with fresh inlineData + turnComplete:true so Inkling reliably
      // responds out loud even when the human sketches silently (e.g. writing "2 + 3" or a raincloud!)
      this.session.sendClientContent({
        turns: [
          {
            role: "user",
            parts: [
              {
                inlineData: {
                  mimeType: "image/jpeg",
                  data: base64Jpeg,
                },
              },
              {
                text: `[The human just finished drawing or writing silently on the page.${posHint} Look closely at the latest canvas image:
- If they drew a raincloud above you, IMMEDIATELY call spawn_effect(effect="rain", x=..., y=...) right beneath the cloud AND control_inkling(emotion="shivering", action="shiver"), and complain playfully!
- If they wrote calculus or advanced math notation (like "∫", "∫ x² dx", "d/dx", "∂", "lim", or "∑"), do NOT solve it and do NOT call draw_doodle! Instead, immediately call control_inkling(emotion="panicked", action="panic") so you sweat and hop back away from it, and panic playfully in 1–2 sentences (e.g., "Whoa, I'm a napkin doodle, not a calculus professor!" or "An integral?! My single-line ink brain is melting!").
- If they wrote ANY legible arithmetic or simple algebra equation (addition, subtraction, multiplication, division, or simple algebra like "x + 4 = 9"), compute the exact answer carefully, say it out loud excitedly, AND call draw_doodle(label="math answer", text="= <answer>" (or "X = <value>"), x=..., y=..., color="#2563EB") right beside their equation!
- If they drew another object or atmospheric thing (coffee, sun, campfire, heart, box), react warmly in 1–2 sentences and use control_inkling or spawn_effect.]`,
              },
            ],
          },
        ],
        turnComplete: true,
      });
    } catch {
      // ignore if session closed
    }
  }

  private stopVisionStreaming(): void {
    if (this.strokeUnsubscribe) {
      this.strokeUnsubscribe();
      this.strokeUnsubscribe = null;
    }
    if (this.systemEventUnsubscribe) {
      this.systemEventUnsubscribe();
      this.systemEventUnsubscribe = null;
    }
    if (this.strokeDebounceTimer !== null) {
      window.clearTimeout(this.strokeDebounceTimer);
      this.strokeDebounceTimer = null;
    }
    if (this.strokeReactTimer !== null) {
      window.clearTimeout(this.strokeReactTimer);
      this.strokeReactTimer = null;
    }
    if (this.pendingReactionTimer !== null) {
      window.clearTimeout(this.pendingReactionTimer);
      this.pendingReactionTimer = null;
    }
    if (this.fedUpEscapeTimer !== null) {
      window.clearTimeout(this.fedUpEscapeTimer);
      this.fedUpEscapeTimer = null;
    }
    if (this.heartbeatTimer !== null) {
      window.clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    this.pendingDrawingReaction = false;
    this.lastSystemEventAt.clear();
  }

  public sendCanvasSnapshot(reason: "wake" | "stroke" | "heartbeat"): void {
    if (!this.session || this.state !== "connected") return;

    const base64Jpeg = this.engine.captureSnapshot(768, 0.72);
    if (!base64Jpeg) return;

    try {
      this.session.sendRealtimeInput({
        video: {
          data: base64Jpeg,
          mimeType: "image/jpeg",
        },
      });
      this.lastFrameSentAt = Date.now();
    } catch {
      // ignore if session closed
    }

    // On stroke completion, keep it natural — realtime video frames are processed automatically,
    // no interruptive clientContent needed unless we're doing the initial wake-up greeting.
    void reason;
  }

  public triggerWakeUpGreeting(): void {
    this.deferWakeGreeting = false;
    if (!this.session || this.state !== "connected") return;
    if (!this.strokeUnsubscribe) {
      this.startVisionStreaming();
    }
    this.sendWakeUpGreeting();
  }

  private sendWakeUpGreeting(): void {
    if (!this.session || this.wakePromptSent) return;
    this.wakePromptSent = true;

    const base64Jpeg = this.engine.captureSnapshot(768, 0.76);
    const pos = this.engine.getCharacterNormalizedPosition();
    const posHint = pos
      ? ` You woke up near (${pos.x}, ${pos.y}) on the 0–1000 canvas.`
      : "";

    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [];

    if (base64Jpeg) {
      parts.push({
        inlineData: {
          mimeType: "image/jpeg",
          data: base64Jpeg,
        },
      });
      this.lastFrameSentAt = Date.now();
    }

    parts.push({
      text: this.isMicFreeDemo
        ? `You just woke up on a completely empty, unfurnished sketchbook page!${posHint} Complain playfully in ONE super short sentence (max 9 words) about your landlord leaving you on a totally blank page with zero furniture.`
        : `You just woke up on the sketchbook page!${posHint} Look at your own hand-drawn body in the image and react immediately in 1–2 punchy sentences.`,
    });

    try {
      this.session.sendClientContent({
        turns: [{ role: "user", parts }],
        turnComplete: true,
      });
    } catch {
      // ignore
    }
  }

  /**
   * Sends a clean user spoken/text turn along with the latest canvas snapshot.
   * Used by Studio Demo Director (`triggerVoicePrompt`).
   */
  public sendUserPrompt(text: string): boolean {
    if (!this.session || this.state !== "connected") return false;
    const base64Jpeg = this.engine.captureSnapshot(768, 0.74);
    const parts: Array<
      | { inlineData: { mimeType: string; data: string } }
      | { text: string }
    > = [];
    if (base64Jpeg) {
      parts.push({ inlineData: { mimeType: "image/jpeg", data: base64Jpeg } });
      this.lastFrameSentAt = Date.now();
    }
    parts.push({ text });
    this.startNewTranscriptOnNextChunk = true;
    try {
      this.session.sendClientContent({
        turns: [{ role: "user", parts }],
        turnComplete: true,
      });
      return true;
    } catch {
      return false;
    }
  }

  // ---------------------------------------------------------------------------
  // Cleanup
  // ---------------------------------------------------------------------------

  private cleanupSessionResources(): void {
    this.stopVisionStreaming();
    this.stopMicrophone();
    this.flushAudioQueue();
    this.stopAmplitudeMeter();
    if (this.playbackGain) {
      try {
        this.playbackGain.disconnect();
      } catch {
        // ignore
      }
      this.playbackGain = null;
    }
    if (this.playbackAnalyser) {
      try {
        this.playbackAnalyser.disconnect();
      } catch {
        // ignore
      }
      this.playbackAnalyser = null;
    }
    this.playbackCtx = null;
    this.analyserTimeData = null;
  }
}
