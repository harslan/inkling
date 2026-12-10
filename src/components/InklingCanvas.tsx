"use client";

import React, {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import {
  InklingEngine,
  type DrawingTool,
  type EffectKind,
  type InkColor,
  type InklingEmotion,
  type InklingSnapshot,
  type PaperStyle,
} from "@/lib/inkling-engine";
import {
  GeminiLiveClient,
  getEnvGeminiApiKey,
  getStoredGeminiApiKey,
  resolveGeminiApiKey,
  setStoredGeminiApiKey,
  type LiveSessionStatus,
} from "@/lib/gemini-live";
import type {
  DemoTokenResponse,
  DemoUnavailableReason,
} from "@/lib/inkling-live-config";
import { InklingSfx } from "@/lib/inkling-sfx";
import { DemoRecorder } from "@/lib/demo-recorder";
import type { StarterDoodleId } from "@/lib/starter-doodles";
import { Clock, MicOff, RotateCcw, X } from "lucide-react";
import { ApiKeyModal } from "./ApiKeyModal";
import { InkToolbar } from "./InkToolbar";
import { DevControls } from "./DevControls";

const PAPER_ORDER: PaperStyle[] = ["dots", "margin", "plain"];

const subscribeNoop = () => () => {};
const getDemoParamSnapshot = () =>
  typeof window !== "undefined" &&
  new URLSearchParams(window.location.search).get("demo") === "1";
const getDemoParamServerSnapshot = () => false;

const getDevControlsSnapshot = () =>
  process.env.NODE_ENV !== "production" ||
  (typeof window !== "undefined" &&
    new URLSearchParams(window.location.search).get("dev") === "1");
const getDevControlsServerSnapshot = () =>
  process.env.NODE_ENV !== "production";

const apiKeyListeners = new Set<() => void>();
const subscribeApiKey = (listener: () => void) => {
  apiKeyListeners.add(listener);
  return () => apiKeyListeners.delete(listener);
};
const notifyApiKeyChange = () => {
  apiKeyListeners.forEach((fn) => fn());
};
const getStoredKeyServerSnapshot = () => "";

function formatDemoCountdown(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${mins}:${secs.toString().padStart(2, "0")}`;
}

function getDemoUnavailableBanner(reason: DemoUnavailableReason): string | null {
  switch (reason) {
    case "global_cap":
    case "quota_exceeded":
      return "All free demo credits have been used — paste your own Gemini API key to wake Inkling up.";
    case "ip_cap":
      return "You've used your free demo sessions for today — paste your own key for unlimited play.";
    case "not_configured":
      return null;
    case "forbidden_origin":
    case "error":
      return "Free demo sessions are temporarily unavailable — paste your own Gemini API key to wake Inkling up.";
  }
}

export interface InklingDemoApi {
  preconnectLive: () => Promise<void>;
  clearPage: () => void;
  startRecording: () => void;
  stopRecordingAndDownload: (filename?: string) => Promise<void>;
  stopRecordingAndReturnBase64: () => Promise<{
    base64: string;
    mimeType: string;
    bytes: number;
  }>;
  spawnStarterDoodle: (
    id: StarterDoodleId,
    cxNorm?: number,
    cyNorm?: number
  ) => void;
  wakeUp: () => Promise<boolean>;
  selectTool: (tool: DrawingTool) => void;
  selectColor: (color: InkColor) => void;
  drawHumanStroke: (
    points: ReadonlyArray<readonly [number, number]>,
    durationMs?: number
  ) => Promise<void>;
  movePointer: (x: number, y: number, durationMs?: number) => Promise<void>;
  dragInkling: (
    dx: number,
    dy: number,
    durationMs?: number,
    waitForSpeechDone?: boolean
  ) => Promise<{ waitedBeforeSpeechMs: number; spoke: boolean }>;
  hidePointer: () => void;
  triggerUserTurn: (
    text: string,
    showTopCaption?: boolean,
    modelPromptOverride?: string
  ) => boolean;
  setFallbackCaption: (text: string | null) => void;
  clearTopCaption: () => void;
  clearInklingCaption: () => void;
  waitForInklingSpeechDone: (
    maxMs?: number
  ) => Promise<{ waitedBeforeSpeechMs: number; spoke: boolean }>;
  getState: () => {
    live: LiveSessionStatus;
    character: ReturnType<InklingEngine["getDemoCharacterState"]>;
    hasWorldInk: boolean;
    isAnimatingDoodle: boolean;
  };
}

declare global {
  interface Window {
    __inkling?: InklingEngine;
    __inklingLive?: GeminiLiveClient;
    __inklingDemo?: InklingDemoApi;
  }
}

export function InklingCanvas() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<InklingEngine | null>(null);
  const liveClientRef = useRef<GeminiLiveClient | null>(null);
  const sfxRef = useRef<InklingSfx | null>(null);
  const lastLiveErrorRef = useRef<string | null>(null);

  const [color, setColor] = useState<InkColor>("#1C1917");
  const [tool, setTool] = useState<DrawingTool>("pen");
  const [studioCleanMode, setStudioCleanMode] = useState(false);
  const isDemoMode = useSyncExternalStore(
    subscribeNoop,
    getDemoParamSnapshot,
    getDemoParamServerSnapshot
  );
  const showDevControls = useSyncExternalStore(
    subscribeNoop,
    getDevControlsSnapshot,
    getDevControlsServerSnapshot
  );
  const [demoCaption, setDemoCaption] = useState<string | null>(null);
  const [inklingCaption, setInklingCaption] = useState<string | null>(null);
  const [sfxMuted, setSfxMuted] = useState(false);
  const [isSimulatingAudio, setIsSimulatingAudio] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const captionFadeTimerRef = useRef<number | null>(null);

  const [liveErrorDismissed, setLiveErrorDismissed] = useState(false);
  const [awakeHintDismissed, setAwakeHintDismissed] = useState(false);
  const [apiKeyModalOpen, setApiKeyModalOpen] = useState(false);
  const [apiKeyModalBanner, setApiKeyModalBanner] = useState<string | null>(
    null
  );
  const [pendingWakeAfterKey, setPendingWakeAfterKey] = useState(false);
  const [customApiKeyVersion, setCustomApiKeyVersion] = useState(0);
  const [demoSecondsLeft, setDemoSecondsLeft] = useState<number | null>(null);
  const demoTimerRef = useRef<number | null>(null);
  const demoExpiryAtRef = useRef<number | null>(null);
  const isRequestingDemoTokenRef = useRef(false);
  const storedApiKey = useSyncExternalStore(
    subscribeApiKey,
    getStoredGeminiApiKey,
    getStoredKeyServerSnapshot
  );
  const hasCustomApiKey = storedApiKey.length > 0;
  const hasEnvApiKey = getEnvGeminiApiKey().length > 0;

  // Refs synced for 60 FPS DemoRecorder HUD reads without re-binding callbacks
  const colorRef = useRef<InkColor>("#1C1917");
  const toolRef = useRef<DrawingTool>("pen");
  const isAwakeRef = useRef(false);
  const demoCaptionRef = useRef<string | null>(null);
  const inklingCaptionRef = useRef<string | null>(null);
  const fallbackCaptionRef = useRef<string | null>(null);
  const demoPointerRef = useRef<{
    x: number;
    y: number;
    visible: boolean;
    dragging?: boolean;
  }>({
    x: 640,
    y: 360,
    visible: false,
    dragging: false,
  });
  const liveStatusRef = useRef<LiveSessionStatus>({
    state: "disconnected",
    micActive: false,
    micDenied: false,
    micLevel: 0,
    isSpeaking: false,
    turnCount: 0,
    outputTranscript: "",
    error: null,
  });

  const [liveStatus, setLiveStatus] = useState<LiveSessionStatus>({
    state: "disconnected",
    micActive: false,
    micDenied: false,
    micLevel: 0,
    isSpeaking: false,
    turnCount: 0,
    outputTranscript: "",
    error: null,
  });

  const [snapshot, setSnapshot] = useState<InklingSnapshot>({
    isAwake: false,
    hasEscapedOffscreen: false,
    emotion: "idle",
    showProceduralEyes: true,
    paperStyle: "dots",
    hasWorldInk: false,
    isAnimatingDoodle: false,
    cursorMode: "pen",
    dpr: 1,
    viewport: { width: 1280, height: 800 },
  });

  const showToast = useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, 2400);
  }, []);

  // Initialize 60 FPS HiDPI Inkling engine + Gemini Live client + Procedural SFX
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const engine = new InklingEngine(canvas);
    const sfx = new InklingSfx();
    const liveClient = new GeminiLiveClient(engine);
    engineRef.current = engine;
    sfxRef.current = sfx;
    liveClientRef.current = liveClient;
    window.__inkling = engine;
    window.__inklingLive = liveClient;

    engine.setSfxHooks({
      onScratchMove: (velocity, isEraser) => sfx.updateScratch(velocity, isEraser),
      onScratchStop: () => sfx.stopScratch(),
      onHopTakeoff: () => sfx.playHopTakeoff(),
      onHopLand: () => sfx.playHopLand(),
      onBonk: () => sfx.playBonk(),
    });

    const unsubscribeEngine = engine.subscribe((next) => {
      isAwakeRef.current = next.isAwake;
      setSnapshot(next);
    });

    const setLiveInklingCaption = (text: string | null) => {
      inklingCaptionRef.current = text;
      setInklingCaption(text);
    };

    const scheduleInklingCaptionFade = () => {
      if (captionFadeTimerRef.current !== null) {
        window.clearTimeout(captionFadeTimerRef.current);
      }
      captionFadeTimerRef.current = window.setTimeout(() => {
        captionFadeTimerRef.current = null;
        if (!liveStatusRef.current.isSpeaking) {
          setLiveInklingCaption(null);
        }
      }, 1200);
    };

    let lastRenderedTranscript = "";
    const unsubscribeLive = liveClient.subscribe((status) => {
      const prevSpeaking = liveStatusRef.current.isSpeaking;
      liveStatusRef.current = status;
      setLiveStatus(status);

      // Live burned-in warm serif Inkling caption (auto-driven by Gemini outputTranscript or fallback)
      if (isDemoMode) {
        const transcript = status.outputTranscript.trim();
        const transcriptChanged =
          transcript.length > 0 && transcript !== lastRenderedTranscript;

        if (transcriptChanged) {
          lastRenderedTranscript = transcript;
          if (captionFadeTimerRef.current !== null) {
            window.clearTimeout(captionFadeTimerRef.current);
            captionFadeTimerRef.current = null;
          }
          setLiveInklingCaption(transcript);
          if (!status.isSpeaking) {
            scheduleInklingCaptionFade();
          }
        } else if (status.isSpeaking && !prevSpeaking) {
          if (captionFadeTimerRef.current !== null) {
            window.clearTimeout(captionFadeTimerRef.current);
            captionFadeTimerRef.current = null;
          }
          if (transcript && transcript !== lastRenderedTranscript) {
            lastRenderedTranscript = transcript;
            setLiveInklingCaption(transcript);
          } else if (!inklingCaptionRef.current && fallbackCaptionRef.current) {
            setLiveInklingCaption(fallbackCaptionRef.current);
          }
        } else if (prevSpeaking && !status.isSpeaking && inklingCaptionRef.current) {
          scheduleInklingCaptionFade();
        }
      }

      if (status.error && status.error !== lastLiveErrorRef.current) {
        lastLiveErrorRef.current = status.error;
        setLiveErrorDismissed(false);
        if (status.state !== "error") {
          showToast(status.error);
        }
      } else if (!status.error) {
        lastLiveErrorRef.current = null;
      }
    });

    // Studio Demo Director Mode (?demo=1): expose 60 FPS canvas+audio recorder & choreography API
    let demoRecorder: DemoRecorder | null = null;
    if (isDemoMode) {
      demoRecorder = new DemoRecorder(canvas, () => ({
        color: colorRef.current,
        tool: toolRef.current,
        isAwake: isAwakeRef.current,
        liveStatus: liveStatusRef.current,
        humanCaption: demoCaptionRef.current,
        inklingCaption: inklingCaptionRef.current,
        pointer: demoPointerRef.current,
      }));

      const animateRaf = (
        durationMs: number,
        onStep: (t: number) => void
      ): Promise<void> =>
        new Promise((resolve) => {
          const dur = Math.max(16, durationMs);
          const start = performance.now();
          const tick = (now: number) => {
            const rawT = Math.min(1, (now - start) / dur);
            onStep(rawT);
            if (rawT < 1) {
              requestAnimationFrame(tick);
            } else {
              resolve();
            }
          };
          requestAnimationFrame(tick);
        });

      const demoPointerId = 9001;

      window.__inklingDemo = {
        preconnectLive: async () => {
          await liveClient.connect({
            micFreeDemo: true,
            deferWakeGreeting: true,
          });
        },
        clearPage: () => {
          engine.clearPage();
        },
        startRecording: () => {
          demoRecorder?.start();
        },
        stopRecordingAndDownload: async (
          filename = "inkling-launch-demo.webm"
        ) => {
          if (!demoRecorder) return;
          await demoRecorder.stopAndDownload(filename);
        },
        stopRecordingAndReturnBase64: async () => {
          if (!demoRecorder) {
            return { base64: "", mimeType: "video/webm", bytes: 0 };
          }
          return demoRecorder.stopAndReturnBase64();
        },
        spawnStarterDoodle: (
          id: StarterDoodleId,
          cxNorm?: number,
          cyNorm?: number
        ) => {
          if (liveClient.getStatus().state !== "connected") {
            liveClient.disconnect();
          }
          setIsSimulatingAudio(false);
          toolRef.current = "pen";
          setTool("pen");
          engine.animateStarterDoodle(id, cxNorm, cyNorm);
        },
        wakeUp: async () => {
          const res = engine.wakeUp();
          if (!res.ok) return false;
          sfx.playWakeUpChime();
          if (liveClient.getStatus().state === "connected") {
            liveClient.triggerWakeUpGreeting();
          } else {
            await liveClient.connect({ micFreeDemo: true });
          }
          return true;
        },
        selectTool: (nextTool: DrawingTool) => {
          toolRef.current = nextTool;
          setTool(nextTool);
          engine.setTool(nextTool);
        },
        selectColor: (nextColor: InkColor) => {
          colorRef.current = nextColor;
          toolRef.current = "pen";
          setColor(nextColor);
          setTool("pen");
          engine.setColor(nextColor);
        },
        movePointer: async (
          targetX: number,
          targetY: number,
          durationMs = 450
        ) => {
          const rect = canvas.getBoundingClientRect();
          const startX = demoPointerRef.current.visible
            ? demoPointerRef.current.x
            : targetX;
          const startY = demoPointerRef.current.visible
            ? demoPointerRef.current.y
            : targetY;
          demoPointerRef.current.visible = true;
          demoPointerRef.current.dragging = false;

          await animateRaf(durationMs, (rawT) => {
            const eased =
              rawT < 0.5
                ? 2 * rawT * rawT
                : 1 - Math.pow(-2 * rawT + 2, 2) / 2;
            const x = startX + (targetX - startX) * eased;
            const y = startY + (targetY - startY) * eased;
            demoPointerRef.current = { x, y, visible: true, dragging: false };
            engine.handlePointerMove(
              rect.left + x,
              rect.top + y,
              demoPointerId,
              0.5,
              "mouse"
            );
          });
        },
        dragInkling: async (
          dx: number,
          dy: number,
          durationMs = 1800,
          waitForSpeechDone = true
        ) => {
          const ch = engine.getDemoCharacterState();
          if (!ch) return { waitedBeforeSpeechMs: 0, spoke: false };
          const rect = canvas.getBoundingClientRect();

          // Ensure Pen tool is active so handlePointerDown grabs & lifts Inkling
          toolRef.current = "pen";
          setTool("pen");
          engine.setTool("pen");

          const grabX = ch.x;
          const grabY = ch.y - Math.max(28, ch.height * 0.56);
          const initialCrownY = ch.y - ch.height - 4;

          // 1. Glide pointer smoothly onto Inkling's top crown
          const entryX = demoPointerRef.current.visible
            ? demoPointerRef.current.x
            : grabX + 110;
          const entryY = demoPointerRef.current.visible
            ? demoPointerRef.current.y
            : initialCrownY - 50;
          await animateRaf(200, (rawT) => {
            const eased = -(Math.cos(Math.PI * rawT) - 1) / 2;
            const x = entryX + (grabX - entryX) * eased;
            const y = entryY + (initialCrownY - entryY) * eased;
            demoPointerRef.current = { x, y, visible: true, dragging: false };
            engine.handlePointerMove(
              rect.left + x,
              rect.top + y,
              demoPointerId,
              0.5,
              "mouse"
            );
          });

          // 2. Press down directly on Inkling to lift it off the paper (fires picked_up!)
          const startTurns = liveClient.getStatus().turnCount;
          const dragStartAt = performance.now();
          let sawSpeaking = liveClient.getStatus().isSpeaking;
          let speakingStartAt = sawSpeaking ? dragStartAt : 0;

          demoPointerRef.current = {
            x: grabX,
            y: initialCrownY,
            visible: true,
            dragging: true,
          };
          engine.handlePointerDown(
            rect.left + grabX,
            rect.top + grabY,
            demoPointerId,
            0.65,
            "mouse"
          );

          // 3. Lift smoothly into open space & dangle side-to-side UNTIL mid-air speech finishes
          // (so the comedic drop happens RIGHT after "Don't drop me!")
          const minHoldMs = Math.max(1500, durationMs);
          const maxHoldMs = waitForSpeechDone ? 6200 : minHoldMs;
          const liftDurationMs = 520;
          let speechDoneAt = 0;

          await new Promise<void>((resolve) => {
            const tick = (now: number) => {
              const elapsed = now - dragStartAt;
              const st = liveClient.getStatus();
              if (st.isSpeaking && !sawSpeaking) {
                sawSpeaking = true;
                speakingStartAt = now;
              }
              const turnFinished = st.turnCount > startTurns;
              if (
                waitForSpeechDone &&
                (sawSpeaking || turnFinished) &&
                !st.isSpeaking
              ) {
                if (speechDoneAt === 0) speechDoneAt = now;
              } else {
                speechDoneAt = 0;
              }

              const liftT = Math.min(1, elapsed / liftDurationMs);
              const liftEase = 1 - Math.pow(1 - liftT, 3);
              const tSec = elapsed / 1000;
              const swayEnv = Math.min(1, elapsed / 450);
              const swayX = Math.sin(tSec * 4.4) * 34 * swayEnv;
              const bobY = Math.sin(tSec * 3.1) * 9 * swayEnv;

              const x = grabX + dx * liftEase + swayX;
              const y = grabY + dy * liftEase + bobY;
              // Visually pinch directly at Inkling's top crown (never covering its eyes or smile!)
              const crownY = y - ch.height * 0.44 - 88 * liftEase - 4;
              demoPointerRef.current = {
                x,
                y: crownY,
                visible: true,
                dragging: true,
              };
              engine.handlePointerMove(
                rect.left + x,
                rect.top + y,
                demoPointerId,
                0.65,
                "mouse"
              );

              const readyToDrop =
                elapsed >= maxHoldMs ||
                (elapsed >= minHoldMs &&
                  (!waitForSpeechDone ||
                    (speechDoneAt > 0 && now - speechDoneAt >= 180)));

              if (readyToDrop) {
                resolve();
              } else {
                requestAnimationFrame(tick);
              }
            };
            requestAnimationFrame(tick);
          });

          // 4. Release Inkling RIGHT on punchline so it drops onto its grounded shadow with a huge squishy thud!
          engine.handlePointerUp(demoPointerId);
          demoPointerRef.current = {
            ...demoPointerRef.current,
            dragging: false,
          };
          return {
            waitedBeforeSpeechMs: sawSpeaking
              ? Math.max(0, speakingStartAt - dragStartAt)
              : 0,
            spoke: sawSpeaking || liveClient.getStatus().turnCount > startTurns,
          };
        },
        hidePointer: () => {
          demoPointerRef.current.visible = false;
          demoPointerRef.current.dragging = false;
          engine.handlePointerLeave();
        },
        drawHumanStroke: async (
          points: ReadonlyArray<readonly [number, number]>,
          durationMs = 420
        ) => {
          if (points.length < 2) return;
          const rect = canvas.getBoundingClientRect();

          const cum: number[] = [0];
          for (let i = 1; i < points.length; i++) {
            const d = Math.hypot(
              points[i][0] - points[i - 1][0],
              points[i][1] - points[i - 1][1]
            );
            cum.push(cum[i - 1] + d);
          }
          const total = cum[cum.length - 1] || 1;

          const sampleAt = (dist: number): [number, number] => {
            for (let i = 1; i < cum.length; i++) {
              if (dist <= cum[i] || i === cum.length - 1) {
                const span = Math.max(0.0001, cum[i] - cum[i - 1]);
                const f = Math.max(0, Math.min(1, (dist - cum[i - 1]) / span));
                return [
                  points[i - 1][0] + (points[i][0] - points[i - 1][0]) * f,
                  points[i - 1][1] + (points[i][1] - points[i - 1][1]) * f,
                ];
              }
            }
            return [points[points.length - 1][0], points[points.length - 1][1]];
          };

          const [sx, sy] = points[0];
          demoPointerRef.current = { x: sx, y: sy, visible: true };
          engine.handlePointerDown(
            rect.left + sx,
            rect.top + sy,
            demoPointerId,
            0.55,
            "pen"
          );

          await animateRaf(durationMs, (rawT) => {
            const eased = -(Math.cos(Math.PI * rawT) - 1) / 2;
            const [x, y] = sampleAt(eased * total);
            demoPointerRef.current = { x, y, visible: true };
            engine.handlePointerMove(
              rect.left + x,
              rect.top + y,
              demoPointerId,
              0.55,
              "pen"
            );
          });

          engine.handlePointerUp(demoPointerId);
        },
        triggerUserTurn: (
          text: string,
          showTopCaption = false,
          modelPromptOverride?: string
        ) => {
          if (showTopCaption) {
            const display = `You: "${text}"`;
            demoCaptionRef.current = display;
            setDemoCaption(display);
          }
          return liveClient.sendUserPrompt(modelPromptOverride ?? text);
        },
        setFallbackCaption: (text: string | null) => {
          fallbackCaptionRef.current = text;
        },
        clearTopCaption: () => {
          demoCaptionRef.current = null;
          setDemoCaption(null);
        },
        clearInklingCaption: () => {
          if (captionFadeTimerRef.current !== null) {
            window.clearTimeout(captionFadeTimerRef.current);
            captionFadeTimerRef.current = null;
          }
          setLiveInklingCaption(null);
        },
        waitForInklingSpeechDone: async (maxMs = 5500) => {
          const start = performance.now();
          const startTurns = liveClient.getStatus().turnCount;
          let sawSpeaking = liveClient.getStatus().isSpeaking;
          let speakingStartAt = sawSpeaking ? start : 0;
          const maxSpeakAfterStartMs = Math.max(4800, maxMs);

          while (true) {
            const now = performance.now();
            const st = liveClient.getStatus();
            const ch = engine.getDemoCharacterState();

            if (st.isSpeaking && !sawSpeaking) {
              sawSpeaking = true;
              speakingStartAt = now;
            }

            const turnFinished = st.turnCount > startTurns;
            const doneSpeaking =
              (sawSpeaking || turnFinished) &&
              !st.isSpeaking &&
              !ch?.isDrawingDoodle;

            if (doneSpeaking) {
              // Wait ~280ms after playback queue empties to confirm no more chunks follow
              await new Promise((r) => window.setTimeout(r, 280));
              const recheck = liveClient.getStatus();
              const recheckCh = engine.getDemoCharacterState();
              if (!recheck.isSpeaking && !recheckCh?.isDrawingDoodle) {
                return {
                  waitedBeforeSpeechMs: sawSpeaking
                    ? Math.max(0, speakingStartAt - start)
                    : 0,
                  spoke: sawSpeaking || turnFinished,
                };
              }
            }

            // Timeout before speech starts OR safety cap after speech starts
            if (!sawSpeaking && !turnFinished && now - start >= maxMs) {
              return { waitedBeforeSpeechMs: 0, spoke: false };
            }
            if (sawSpeaking && now - speakingStartAt >= maxSpeakAfterStartMs) {
              return {
                waitedBeforeSpeechMs: Math.max(0, speakingStartAt - start),
                spoke: true,
              };
            }
            await new Promise((r) => window.setTimeout(r, 70));
          }
        },
        getState: () => ({
          live: liveClient.getStatus(),
          character: engine.getDemoCharacterState(),
          hasWorldInk: engine.getSnapshot().hasWorldInk,
          isAnimatingDoodle: engine.getSnapshot().isAnimatingDoodle,
        }),
      };
    }

    engine.start();

    const handleResize = () => {
      engine.resize();
    };

    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(canvas);
    window.addEventListener("resize", handleResize);

    return () => {
      unsubscribeLive();
      unsubscribeEngine();
      resizeObserver.disconnect();
      window.removeEventListener("resize", handleResize);
      demoRecorder?.destroy();
      liveClient.destroy();
      sfx.destroy();
      engine.destroy();
      liveClientRef.current = null;
      sfxRef.current = null;
      engineRef.current = null;
      if (window.__inkling === engine) {
        delete window.__inkling;
      }
      if (window.__inklingLive === liveClient) {
        delete window.__inklingLive;
      }
      delete window.__inklingDemo;
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      if (captionFadeTimerRef.current !== null) {
        window.clearTimeout(captionFadeTimerRef.current);
      }
    };
  }, [isDemoMode, showToast]);

  // Keyboard shortcut: 'H' toggles Clean Studio Mode (smoothly hides all UI chrome for screen recordings)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }
      if (e.key === "h" || e.key === "H") {
        setStudioCleanMode((prev) => !prev);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Optional simulated talking envelope to verify setAudioAmplitude()
  useEffect(() => {
    if (!isSimulatingAudio || !snapshot.isAwake) {
      engineRef.current?.setAudioAmplitude(0);
      return;
    }

    let raf = 0;
    const start = performance.now();
    const loop = (now: number) => {
      const t = (now - start) / 1000;
      // Natural speech cadence with syllable bursts and tiny pauses
      const phrase = Math.sin(t * 2.1) > -0.45 ? 1 : 0.08;
      const syllables =
        0.5 + 0.35 * Math.sin(t * 14.5) + 0.15 * Math.sin(t * 23.2);
      const level = Math.max(0, Math.min(1, phrase * syllables));
      engineRef.current?.setAudioAmplitude(level);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(raf);
      engineRef.current?.setAudioAmplitude(0);
    };
  }, [isSimulatingAudio, snapshot.isAwake]);

  // Pointer handlers bound to the single HiDPI canvas (mouse, trackpad, and Apple Pencil)
  const handlePointerDown = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.currentTarget.setPointerCapture(e.pointerId);
      engineRef.current?.handlePointerDown(
        e.clientX,
        e.clientY,
        e.pointerId,
        e.pressure,
        e.pointerType
      );
    },
    []
  );

  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      const engine = engineRef.current;
      if (!engine) return;

      // Consume coalesced high-frequency Apple Pencil / ProMotion events when available
      const nativeEvent = e.nativeEvent;
      const coalesced =
        typeof nativeEvent.getCoalescedEvents === "function"
          ? nativeEvent.getCoalescedEvents()
          : null;

      if (coalesced && coalesced.length > 0) {
        for (const pt of coalesced) {
          engine.handlePointerMove(
            pt.clientX,
            pt.clientY,
            pt.pointerId,
            pt.pressure,
            pt.pointerType
          );
        }
      } else {
        engine.handlePointerMove(
          e.clientX,
          e.clientY,
          e.pointerId,
          e.pressure,
          e.pointerType
        );
      }
    },
    []
  );

  const handlePointerUp = useCallback(
    (e: React.PointerEvent<HTMLCanvasElement>) => {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      engineRef.current?.handlePointerUp(e.pointerId);
    },
    []
  );

  const handlePointerLeave = useCallback(() => {
    engineRef.current?.handlePointerLeave();
  }, []);

  // Toolbar callbacks
  const handleSelectColor = useCallback((nextColor: InkColor) => {
    colorRef.current = nextColor;
    toolRef.current = "pen";
    setColor(nextColor);
    setTool("pen");
    engineRef.current?.setColor(nextColor);
  }, []);

  const handleSelectTool = useCallback((nextTool: DrawingTool) => {
    toolRef.current = nextTool;
    setTool(nextTool);
    engineRef.current?.setTool(nextTool);
  }, []);

  const clearDemoCountdown = useCallback(() => {
    if (demoTimerRef.current !== null) {
      window.clearInterval(demoTimerRef.current);
      demoTimerRef.current = null;
    }
    demoExpiryAtRef.current = null;
    setDemoSecondsLeft(null);
  }, []);

  const startDemoCountdown = useCallback(
    (limitSeconds: number) => {
      clearDemoCountdown();
      const safeLimit = Math.max(10, Math.floor(limitSeconds));
      demoExpiryAtRef.current = Date.now() + safeLimit * 1000;
      setDemoSecondsLeft(safeLimit);

      demoTimerRef.current = window.setInterval(() => {
        const expiry = demoExpiryAtRef.current;
        if (expiry === null) return;
        const remaining = Math.max(0, Math.ceil((expiry - Date.now()) / 1000));
        if (remaining <= 0) {
          clearDemoCountdown();
          liveClientRef.current?.disconnect();
          setIsSimulatingAudio(false);
          if (isAwakeRef.current) {
            sfxRef.current?.playSleepChime();
            engineRef.current?.sleep();
          }
          setApiKeyModalBanner(
            "Your 2-minute free demo wrapped up — paste your own Gemini API key to keep playing."
          );
          setPendingWakeAfterKey(true);
          setApiKeyModalOpen(true);
        } else {
          setDemoSecondsLeft(remaining);
        }
      }, 500);
    },
    [clearDemoCountdown]
  );

  useEffect(() => {
    return () => {
      clearDemoCountdown();
    };
  }, [clearDemoCountdown]);

  const handleSelectStarterDoodle = useCallback(
    (id: StarterDoodleId) => {
      clearDemoCountdown();
      liveClientRef.current?.disconnect();
      setIsSimulatingAudio(false);
      toolRef.current = "pen";
      setTool("pen");
      engineRef.current?.animateStarterDoodle(id);
    },
    [clearDemoCountdown]
  );

  const handleClearPage = useCallback(() => {
    clearDemoCountdown();
    liveClientRef.current?.disconnect();
    setIsSimulatingAudio(false);
    engineRef.current?.clearPage();
  }, [clearDemoCountdown]);

  const wakeInklingNow = useCallback(
    (options?: {
      apiKey?: string;
      apiVersion?: string;
      demoLimitSeconds?: number;
    }) => {
      const engine = engineRef.current;
      if (!engine) return false;
      const res = engine.wakeUp();
      if (!res.ok) {
        showToast(
          res.reason === "too-small"
            ? "Draw your Inkling a little bigger first!"
            : "Sketch a little friend on the page first!"
        );
        return false;
      }
      sfxRef.current?.playWakeUpChime();
      void liveClientRef.current?.connect(
        options?.apiKey
          ? { apiKey: options.apiKey, apiVersion: options.apiVersion }
          : undefined
      );
      if (options?.demoLimitSeconds && options.demoLimitSeconds > 0) {
        startDemoCountdown(options.demoLimitSeconds);
      } else {
        clearDemoCountdown();
      }
      return true;
    },
    [showToast, startDemoCountdown, clearDemoCountdown]
  );

  const handleToggleWake = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;

    if (snapshot.isAwake) {
      clearDemoCountdown();
      liveClientRef.current?.disconnect();
      setIsSimulatingAudio(false);
      sfxRef.current?.playSleepChime();
      engine.sleep();
      return;
    }

    // Priority 1: User's saved localStorage key or local dev NEXT_PUBLIC key -> unlimited play
    const localKey = resolveGeminiApiKey();
    if (localKey) {
      wakeInklingNow({ apiKey: localKey });
      return;
    }

    // Don't consume a sponsored demo token if the page is blank
    if (!snapshot.hasWorldInk) {
      wakeInklingNow();
      return;
    }

    if (isRequestingDemoTokenRef.current) return;
    isRequestingDemoTokenRef.current = true;

    // Priority 2: Request a short-lived server-minted ephemeral token from /api/token
    void (async () => {
      try {
        const res = await fetch("/api/token", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
        });
        const data = (await res.json()) as DemoTokenResponse;

        if (data.demoAvailable && data.token) {
          wakeInklingNow({
            apiKey: data.token,
            apiVersion: data.apiVersion,
            demoLimitSeconds: data.sessionLimitSeconds,
          });
        } else {
          const reason: DemoUnavailableReason = data.demoAvailable
            ? "error"
            : data.reason;
          setApiKeyModalBanner(getDemoUnavailableBanner(reason));
          setPendingWakeAfterKey(true);
          setApiKeyModalOpen(true);
        }
      } catch {
        setApiKeyModalBanner(getDemoUnavailableBanner("error"));
        setPendingWakeAfterKey(true);
        setApiKeyModalOpen(true);
      } finally {
        isRequestingDemoTokenRef.current = false;
      }
    })();
  }, [
    snapshot.isAwake,
    snapshot.hasWorldInk,
    wakeInklingNow,
    clearDemoCountdown,
  ]);

  const handleOpenApiKeyModal = useCallback(() => {
    setApiKeyModalBanner(null);
    setPendingWakeAfterKey(false);
    setApiKeyModalOpen(true);
  }, []);

  const handleSaveApiKey = useCallback(
    (key: string) => {
      setStoredGeminiApiKey(key);
      notifyApiKeyChange();
      setCustomApiKeyVersion((v) => v + 1);
      setApiKeyModalOpen(false);
      setApiKeyModalBanner(null);
      setLiveErrorDismissed(false);
      clearDemoCountdown();
      if (pendingWakeAfterKey) {
        setPendingWakeAfterKey(false);
        wakeInklingNow({ apiKey: key });
      } else {
        showToast("Gemini API key saved in this browser");
      }
    },
    [pendingWakeAfterKey, wakeInklingNow, showToast, clearDemoCountdown]
  );

  const handleClearApiKey = useCallback(() => {
    setStoredGeminiApiKey("");
    notifyApiKeyChange();
    setCustomApiKeyVersion((v) => v + 1);
    setApiKeyModalOpen(false);
    setApiKeyModalBanner(null);
    setPendingWakeAfterKey(false);
    showToast("Saved Gemini API key cleared");
  }, [showToast]);

  const handleCloseApiKeyModal = useCallback(() => {
    setApiKeyModalOpen(false);
    setApiKeyModalBanner(null);
    setPendingWakeAfterKey(false);
  }, []);

  const handleCallInklingBack = useCallback(() => {
    engineRef.current?.callBackFromEscape();
  }, []);

  const handleToggleEyes = useCallback(() => {
    engineRef.current?.setShowProceduralEyes(!snapshot.showProceduralEyes);
  }, [snapshot.showProceduralEyes]);

  const handleToggleSfxMute = useCallback(() => {
    setSfxMuted((prev) => {
      const next = !prev;
      sfxRef.current?.setMuted(next);
      return next;
    });
  }, []);

  const handleCyclePaperStyle = useCallback(() => {
    const idx = PAPER_ORDER.indexOf(snapshot.paperStyle);
    const next = PAPER_ORDER[(idx + 1) % PAPER_ORDER.length];
    engineRef.current?.setPaperStyle(next);
  }, [snapshot.paperStyle]);

  // Dev control callbacks
  const handleWalkRandom = useCallback(() => {
    engineRef.current?.walkToRandom();
  }, []);

  const handleSetEmotion = useCallback((nextEmotion: InklingEmotion) => {
    engineRef.current?.setEmotion(nextEmotion);
  }, []);

  const handleToggleAudioDemo = useCallback(() => {
    setIsSimulatingAudio((prev) => !prev);
  }, []);

  const handleTestEffect = useCallback((effect: EffectKind) => {
    const engine = engineRef.current;
    if (!engine) return;
    const pos = engine.getCharacterNormalizedPosition();
    const x = pos ? Math.min(860, Math.max(140, pos.x + 120)) : 620;
    const y = pos ? Math.min(720, Math.max(180, pos.y - 160)) : 360;
    engine.spawnEffect({ effect, x, y, duration_ms: 5000 });
  }, []);

  const handleTestDrawDoodle = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    // Showcase the storybook horse + leap into saddle + gallop across the sketchbook!
    engine.drawDoodle({
      label: "horse",
      preset: "horse",
      x: 680,
      y: 520,
      scale: 1.05,
      mount: true,
      color: "#1C1917",
    });
  }, []);

  const uiVisible = !studioCleanMode;
  const cursorClass =
    snapshot.cursorMode === "grabbing"
      ? "cursor-grabbing"
      : snapshot.cursorMode === "grab"
      ? "cursor-grab"
      : snapshot.cursorMode === "eraser"
      ? "cursor-cell"
      : "cursor-crosshair";

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#FAF6F0]">
      {/* Single HiDPI 60 FPS Canvas (Paper + World Layer + Living Character Layer) */}
      <canvas
        ref={canvasRef}
        style={{ touchAction: "none" }}
        onContextMenu={(e) => e.preventDefault()}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        className={`fixed inset-0 block h-full w-full touch-none ${cursorClass}`}
        aria-label="Inkling living sketchbook canvas"
      />

      {/* Minimal unobtrusive brand mark in top-left (fades out in Clean Studio Mode) */}
      <div
        aria-hidden={!uiVisible}
        className={`pointer-events-none fixed top-4 left-5 z-10 flex items-center gap-2.5 select-none transition-all duration-300 ease-out ${
          uiVisible ? "translate-y-0 opacity-100" : "-translate-y-2 opacity-0"
        }`}
      >
        <span className="font-serif text-lg font-medium tracking-tight text-stone-800/70">
          Inkling
        </span>
        {demoSecondsLeft !== null && snapshot.isAwake && !isDemoMode && (
          <button
            type="button"
            onClick={handleOpenApiKeyModal}
            onPointerDown={(e) => e.stopPropagation()}
            title="Free sponsored demo session — click to add your own Gemini API key for unlimited play"
            className={`pointer-events-auto inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 font-mono text-[11px] font-medium shadow-xs backdrop-blur-md transition-colors ${
              demoSecondsLeft <= 20
                ? "border-amber-700/25 bg-amber-50/90 text-amber-900 hover:bg-amber-100/90"
                : "border-stone-900/10 bg-[#FAF6F0]/88 text-stone-600 hover:bg-white/95"
            }`}
          >
            <Clock className="h-3 w-3 opacity-75" />
            <span>{formatDemoCountdown(demoSecondsLeft)} left in free demo</span>
          </button>
        )}
        {liveStatus.state === "connected" &&
          liveStatus.micDenied &&
          !isDemoMode && (
            <span
              title="Microphone permission unavailable — Inkling can still see your drawings and talk back"
              className="inline-flex items-center gap-1 rounded-full border border-stone-900/10 bg-[#FAF6F0]/85 px-2.5 py-0.5 text-[11px] font-medium text-stone-500 shadow-xs backdrop-blur-md"
            >
              <MicOff className="h-3 w-3 text-stone-400" />
              <span>Mic muted — drawing only</span>
            </span>
          )}
      </div>

      {/* Gentle empty-page hint that fades out automatically once drawing starts or in Studio Mode */}
      <div
        aria-hidden={!uiVisible}
        className={`pointer-events-none fixed top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 text-center transition-opacity duration-500 select-none ${
          uiVisible && !snapshot.hasWorldInk && !snapshot.isAwake
            ? "opacity-100"
            : "opacity-0"
        }`}
      >
        <p className="font-serif text-xl tracking-tight text-stone-500/55">
          Draw a little creature on the page
        </p>
        <p className="mt-1.5 text-xs tracking-wide text-stone-400/75">
          Then press <span className="font-medium text-stone-500/80">Wake Up ✨</span> to bring it to life
        </p>
      </div>

      {/* Persistent dismissible error banner if Gemini Live fails (hidden in Clean Studio Mode) */}
      {liveStatus.state === "error" &&
        liveStatus.error &&
        !liveErrorDismissed &&
        uiVisible && (
          <div
            className="fixed bottom-22 left-1/2 z-30 max-w-md -translate-x-1/2 animate-fade-in"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 rounded-2xl border border-red-900/15 bg-red-950/90 px-4 py-2 text-xs leading-snug font-medium text-[#FAF6F0] shadow-lg backdrop-blur-md">
              <span className="h-2 w-2 shrink-0 rounded-full bg-red-400" />
              <span>{liveStatus.error}</span>
              <button
                type="button"
                aria-label="Dismiss error"
                onClick={() => setLiveErrorDismissed(true)}
                className="ml-1 rounded-full px-1.5 py-0.5 text-red-200/80 transition-colors hover:bg-white/10 hover:text-white"
              >
                ×
              </button>
            </div>
          </div>
        )}

      {/* Subtle ephemeral toast above toolbar (suppressed in Clean Studio Mode) */}
      {toast && liveStatus.state !== "error" && uiVisible && (
        <div className="pointer-events-none fixed bottom-22 left-1/2 z-30 -translate-x-1/2 animate-fade-in">
          <div className="rounded-full border border-stone-900/10 bg-[#1C1917]/90 px-4 py-1.5 text-xs font-medium text-[#FAF6F0] shadow-lg backdrop-blur-md">
            {toast}
          </div>
        </div>
      )}

      {/* Call-back banner if Inkling got fed up and blasted off in a getaway rocket */}
      {snapshot.hasEscapedOffscreen && uiVisible && !isDemoMode && (
        <div
          className="fixed bottom-22 left-1/2 z-30 -translate-x-1/2 animate-fade-in"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3 rounded-full border border-stone-900/12 bg-[#FAF6F0]/92 py-1.5 pr-2 pl-4 text-xs text-stone-700 shadow-[0_12px_32px_-10px_rgba(28,25,23,0.22)] backdrop-blur-xl">
            <span className="font-serif text-[13px] text-stone-800">
              Inkling blasted off to a better notebook!
            </span>
            <button
              type="button"
              onClick={handleCallInklingBack}
              className="inline-flex items-center gap-1 rounded-full bg-[#1C1917] px-3 py-1 text-xs font-medium text-[#FAF6F0] transition-colors hover:bg-stone-800 active:scale-[0.97]"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Call Back ✨</span>
            </button>
          </div>
        </div>
      )}

      {/* Whisper-quiet dismissible discoverability hint once awake (hidden in ?demo=1 and Clean Studio Mode) */}
      {snapshot.isAwake &&
        uiVisible &&
        !isDemoMode &&
        !awakeHintDismissed &&
        !snapshot.hasEscapedOffscreen &&
        !toast &&
        liveStatus.state !== "error" && (
          <div
            className="fixed bottom-21 left-1/2 z-10 -translate-x-1/2 animate-fade-in select-none"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 rounded-full border border-stone-900/8 bg-[#FAF6F0]/75 py-1 pr-2 pl-3.5 text-[11px] tracking-tight text-stone-500/90 backdrop-blur-md">
              <span>
                Try drawing a raincloud, a box around me, 2 + 3, or grab the
                eraser
              </span>
              <button
                type="button"
                aria-label="Dismiss hint"
                onClick={() => setAwakeHintDismissed(true)}
                className="flex h-4 w-4 items-center justify-center rounded-full text-stone-400 transition-colors hover:bg-stone-900/8 hover:text-stone-700"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          </div>
        )}

      {/* Minimal floating top-center Human Prompt Pill (Beat 5 in ?demo=1 mode) */}
      {demoCaption && uiVisible && (
        <div className="pointer-events-none fixed top-4 left-1/2 z-30 -translate-x-1/2 animate-fade-in select-none">
          <div className="rounded-full border border-stone-900/10 bg-[#1C1917]/82 px-4 py-1.5 text-sm font-medium tracking-tight text-[#FAF6F0] shadow-[0_10px_28px_-8px_rgba(28,25,23,0.28)] backdrop-blur-xl">
            {demoCaption}
          </div>
        </div>
      )}

      {/* Live warm serif Inkling voice caption just above the floating toolbar (?demo=1 preview) */}
      {inklingCaption && isDemoMode && uiVisible && (
        <div className="pointer-events-none fixed bottom-22 left-1/2 z-20 max-w-2xl -translate-x-1/2 animate-fade-in select-none">
          <div className="rounded-2xl border border-stone-900/10 bg-[#FAF6F0]/88 px-5 py-2 text-center font-serif text-[17px] leading-snug font-medium text-[#1C1917] shadow-[0_10px_28px_-10px_rgba(28,25,23,0.16)] backdrop-blur-md">
            {inklingCaption}
          </div>
        </div>
      )}

      {/* Collapsible Top-Right Dev Controls (shown in local dev or ?dev=1; hidden in production, ?demo=1, and 'H' Clean Studio Mode) */}
      <DevControls
        visible={uiVisible && !isDemoMode && showDevControls}
        isAwake={snapshot.isAwake}
        emotion={snapshot.emotion}
        dpr={snapshot.dpr}
        isSimulatingAudio={isSimulatingAudio}
        onWalkRandom={handleWalkRandom}
        onSetEmotion={handleSetEmotion}
        onToggleAudioDemo={handleToggleAudioDemo}
        onTestEffect={handleTestEffect}
        onTestDrawDoodle={handleTestDrawDoodle}
      />

      {/* Floating Bottom-Center Glassmorphic Ink Toolbar (fades out with 'H' Clean Studio Mode) */}
      <InkToolbar
        visible={uiVisible}
        color={color}
        tool={tool}
        isAwake={snapshot.isAwake}
        hasWorldInk={snapshot.hasWorldInk}
        showProceduralEyes={snapshot.showProceduralEyes}
        sfxMuted={sfxMuted}
        paperStyle={snapshot.paperStyle}
        liveStatus={liveStatus}
        showKeyButton={!isDemoMode && uiVisible}
        hasCustomApiKey={hasCustomApiKey}
        onSelectColor={handleSelectColor}
        onSelectTool={handleSelectTool}
        onSelectStarterDoodle={handleSelectStarterDoodle}
        onClearPage={handleClearPage}
        onToggleWake={handleToggleWake}
        onToggleEyes={handleToggleEyes}
        onToggleSfxMute={handleToggleSfxMute}
        onCyclePaperStyle={handleCyclePaperStyle}
        onOpenApiKeyModal={handleOpenApiKeyModal}
      />

      {/* Minimal Paper-Styled BYOK Gemini API Key Modal */}
      <ApiKeyModal
        key={apiKeyModalOpen ? `open-${customApiKeyVersion}` : "closed"}
        open={apiKeyModalOpen}
        initialKey={storedApiKey}
        hasEnvKey={hasEnvApiKey}
        wakeOnSave={pendingWakeAfterKey}
        banner={apiKeyModalBanner}
        onSave={handleSaveApiKey}
        onClear={handleClearApiKey}
        onClose={handleCloseApiKeyModal}
      />
    </main>
  );
}
