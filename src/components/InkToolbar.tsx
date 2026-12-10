"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Eraser,
  Eye,
  EyeOff,
  File,
  Grid2x2,
  KeyRound,
  Moon,
  NotebookText,
  PenTool,
  Shapes,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import type {
  DrawingTool,
  InkColor,
  PaperStyle,
} from "@/lib/inkling-engine";
import type { LiveSessionStatus } from "@/lib/gemini-live";
import {
  STARTER_DOODLES,
  type StarterDoodle,
  type StarterDoodleId,
} from "@/lib/starter-doodles";

interface InkToolbarProps {
  visible: boolean;
  color: InkColor;
  tool: DrawingTool;
  isAwake: boolean;
  hasWorldInk: boolean;
  showProceduralEyes: boolean;
  sfxMuted: boolean;
  paperStyle: PaperStyle;
  liveStatus: LiveSessionStatus;
  showKeyButton?: boolean;
  hasCustomApiKey?: boolean;
  onSelectColor: (color: InkColor) => void;
  onSelectTool: (tool: DrawingTool) => void;
  onSelectStarterDoodle: (id: StarterDoodleId) => void;
  onClearPage: () => void;
  onToggleWake: () => void;
  onToggleEyes: () => void;
  onToggleSfxMute: () => void;
  onCyclePaperStyle: () => void;
  onOpenApiKeyModal?: () => void;
}

const INK_SWATCHES: { color: InkColor; label: string }[] = [
  { color: "#1C1917", label: "Charcoal Black" },
  { color: "#DC2626", label: "Brick Red" },
  { color: "#2563EB", label: "Cobalt Blue" },
  { color: "#D97706", label: "Sunburst Yellow" },
];

const PAPER_LABELS: Record<PaperStyle, string> = {
  dots: "Paper: Dot Grid (click to switch)",
  margin: "Paper: Notebook Margin (click to switch)",
  plain: "Paper: Blank Sketchbook (click to switch)",
};

function StarterDoodlePreview({ doodle }: { doodle: StarterDoodle }) {
  return (
    <svg
      viewBox="-1.25 -1.2 2.5 2.4"
      className="h-9 w-9 text-stone-800 transition-transform duration-150 group-hover:scale-110"
      fill="none"
      stroke="currentColor"
      strokeWidth={0.11}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {doodle.strokes.map((stroke, idx) => {
        const d = stroke.points
          .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
          .join(" ");
        return <path key={idx} d={d} />;
      })}
    </svg>
  );
}

export function InkToolbar({
  visible,
  color,
  tool,
  isAwake,
  hasWorldInk,
  showProceduralEyes,
  sfxMuted,
  paperStyle,
  liveStatus,
  showKeyButton = true,
  hasCustomApiKey = false,
  onSelectColor,
  onSelectTool,
  onSelectStarterDoodle,
  onClearPage,
  onToggleWake,
  onToggleEyes,
  onToggleSfxMute,
  onCyclePaperStyle,
  onOpenApiKeyModal,
}: InkToolbarProps) {
  const [trayOpen, setTrayOpen] = useState(false);
  const trayRef = useRef<HTMLDivElement | null>(null);

  // Close Starter Doodles popover on outside pointer down or Escape
  useEffect(() => {
    if (!trayOpen) return;
    const onOutside = (e: PointerEvent) => {
      if (trayRef.current && !trayRef.current.contains(e.target as Node)) {
        setTrayOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setTrayOpen(false);
    };
    window.addEventListener("pointerdown", onOutside);
    window.addEventListener("keydown", onEsc);
    return () => {
      window.removeEventListener("pointerdown", onOutside);
      window.removeEventListener("keydown", onEsc);
    };
  }, [trayOpen]);

  const effectiveTrayOpen = trayOpen && visible;
  const micTitle =
    liveStatus.state === "connecting"
      ? "Connecting to Gemini Live…"
      : liveStatus.state === "connected"
      ? liveStatus.micActive
        ? liveStatus.isSpeaking
          ? "Inkling is talking"
          : "Listening via microphone"
        : "Connected to Gemini Live (microphone muted/unavailable)"
      : liveStatus.state === "error"
      ? liveStatus.error || "Gemini Live error"
      : "Mic inactive (press Wake Up ✨ to talk)";

  const haloScale =
    liveStatus.state === "connected" && liveStatus.micActive
      ? 1 + liveStatus.micLevel * 1.45
      : 1;
  const haloOpacity =
    liveStatus.state === "connected" && liveStatus.micActive
      ? 0.2 + liveStatus.micLevel * 0.55
      : 0;
  return (
    <div
      aria-hidden={!visible}
      className={`fixed bottom-5 left-1/2 z-20 -translate-x-1/2 select-none transition-all duration-300 ease-out ${
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none translate-y-3 opacity-0"
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex items-center gap-1.5 rounded-full border border-stone-900/10 bg-[#FAF6F0]/82 px-2.5 py-2 shadow-[0_16px_42px_-12px_rgba(28,25,23,0.20),0_1px_3px_rgba(28,25,23,0.08),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-xl">
        {/* Ink Swatches */}
        <div
          className="flex items-center gap-1.5 pl-1 pr-0.5"
          role="radiogroup"
          aria-label="Ink color"
        >
          {INK_SWATCHES.map((swatch) => {
            const isActive = tool === "pen" && color === swatch.color;
            return (
              <button
                key={swatch.color}
                type="button"
                role="radio"
                aria-checked={isActive}
                aria-label={swatch.label}
                title={swatch.label}
                onClick={() => onSelectColor(swatch.color)}
                className={`group relative flex h-7 w-7 items-center justify-center rounded-full transition-transform duration-150 focus:outline-none ${
                  isActive
                    ? "scale-110 ring-2 ring-stone-900/75 ring-offset-2 ring-offset-[#FAF6F0]"
                    : "hover:scale-105"
                }`}
              >
                <span
                  className="h-5 w-5 rounded-full shadow-[inset_0_1px_2px_rgba(255,255,255,0.28),0_1px_2px_rgba(28,25,23,0.22)]"
                  style={{ backgroundColor: swatch.color }}
                />
              </button>
            );
          })}
        </div>

        <div className="mx-0.5 h-5 w-px bg-stone-900/10" aria-hidden="true" />

        {/* Drawing Tools + Starter Doodles Popover */}
        <div className="relative flex items-center gap-1" ref={trayRef}>
          {/* Tiny Floating Starter Doodles Popover */}
          {effectiveTrayOpen && (
            <div
              role="menu"
              aria-label="Starter Doodles"
              className="absolute bottom-13 left-1/2 z-30 w-64 -translate-x-1/2 rounded-2xl border border-stone-900/10 bg-[#FAF6F0]/92 p-2 shadow-[0_18px_44px_-12px_rgba(28,25,23,0.24),inset_0_1px_0_rgba(255,255,255,0.8)] backdrop-blur-xl animate-fade-in"
            >
              <div className="mb-1.5 flex items-center justify-between px-1.5 text-[10px] font-medium tracking-wider text-stone-500 uppercase">
                <span>Starter Doodles</span>
                <span className="font-normal normal-case text-stone-400">
                  draws itself
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {STARTER_DOODLES.map((doodle) => (
                  <button
                    key={doodle.id}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setTrayOpen(false);
                      onSelectStarterDoodle(doodle.id);
                    }}
                    className="group flex flex-col items-center gap-1 rounded-xl border border-stone-900/8 bg-white/65 px-2 py-2 text-center transition-all duration-150 hover:border-stone-900/20 hover:bg-white hover:shadow-sm active:scale-[0.97]"
                  >
                    <StarterDoodlePreview doodle={doodle} />
                    <span className="text-[11px] font-medium tracking-tight text-stone-800">
                      {doodle.name}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          <button
            type="button"
            title="Fountain Pen"
            aria-label="Fountain Pen"
            aria-pressed={tool === "pen"}
            onClick={() => onSelectTool("pen")}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 ${
              tool === "pen"
                ? "bg-stone-900 text-[#FAF6F0] shadow-sm"
                : "text-stone-700 hover:bg-stone-900/8 hover:text-stone-900"
            }`}
          >
            <PenTool className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Starter Doodles"
            aria-label="Starter Doodles"
            aria-expanded={effectiveTrayOpen}
            aria-haspopup="menu"
            onClick={() => setTrayOpen((prev) => !prev)}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 ${
              effectiveTrayOpen
                ? "bg-stone-900/12 text-stone-950"
                : "text-stone-700 hover:bg-stone-900/8 hover:text-stone-900"
            }`}
          >
            <Shapes className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Eraser"
            aria-label="Eraser"
            aria-pressed={tool === "eraser"}
            onClick={() => onSelectTool("eraser")}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 ${
              tool === "eraser"
                ? "bg-stone-900 text-[#FAF6F0] shadow-sm"
                : "text-stone-700 hover:bg-stone-900/8 hover:text-stone-900"
            }`}
          >
            <Eraser className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Clear Page"
            aria-label="Clear Page"
            onClick={onClearPage}
            disabled={!hasWorldInk && !isAwake}
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-700 transition-all duration-150 hover:bg-red-600/10 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-stone-700"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>

        <div className="mx-0.5 h-5 w-px bg-stone-900/10" aria-hidden="true" />

        {/* Subtle Paper & Procedural Eyes Toggles */}
        <div className="flex items-center gap-1">
          <button
            type="button"
            title={PAPER_LABELS[paperStyle]}
            aria-label={PAPER_LABELS[paperStyle]}
            onClick={onCyclePaperStyle}
            className="flex h-9 w-9 items-center justify-center rounded-full text-stone-600 transition-all duration-150 hover:bg-stone-900/8 hover:text-stone-900"
          >
            {paperStyle === "dots" ? (
              <Grid2x2 className="h-4 w-4" />
            ) : paperStyle === "margin" ? (
              <NotebookText className="h-4 w-4" />
            ) : (
              <File className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            title={
              showProceduralEyes
                ? "Procedural eyes: On (hide if you drew your own eyes)"
                : "Procedural eyes: Off (click to show expressive eyes)"
            }
            aria-label="Toggle procedural eyes"
            aria-pressed={showProceduralEyes}
            onClick={onToggleEyes}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 ${
              showProceduralEyes
                ? "text-stone-800 hover:bg-stone-900/8"
                : "bg-stone-900/8 text-stone-400 hover:text-stone-700"
            }`}
          >
            {showProceduralEyes ? (
              <Eye className="h-4 w-4" />
            ) : (
              <EyeOff className="h-4 w-4" />
            )}
          </button>

          <button
            type="button"
            title={
              sfxMuted
                ? "Sound effects: Muted (click to enable)"
                : "Sound effects: On (click to mute)"
            }
            aria-label={sfxMuted ? "Unmute sound effects" : "Mute sound effects"}
            aria-pressed={!sfxMuted}
            onClick={onToggleSfxMute}
            className={`flex h-9 w-9 items-center justify-center rounded-full transition-all duration-150 ${
              sfxMuted
                ? "bg-stone-900/8 text-stone-400 hover:text-stone-700"
                : "text-stone-700 hover:bg-stone-900/8 hover:text-stone-900"
            }`}
          >
            {sfxMuted ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>

          {showKeyButton && onOpenApiKeyModal && (
            <button
              type="button"
              title={
                hasCustomApiKey
                  ? "Gemini API Key saved in browser (click to update or clear)"
                  : "Set Gemini API Key (BYOK)"
              }
              aria-label="Gemini API key settings"
              onClick={onOpenApiKeyModal}
              className="relative flex h-9 w-9 items-center justify-center rounded-full text-stone-600 transition-all duration-150 hover:bg-stone-900/8 hover:text-stone-900"
            >
              <KeyRound className="h-3.5 w-3.5" />
              {hasCustomApiKey && (
                <span
                  aria-hidden="true"
                  className="absolute top-2 right-2 h-1.5 w-1.5 rounded-full bg-emerald-500 ring-1 ring-[#FAF6F0]"
                />
              )}
            </button>
          )}
        </div>

        <div className="mx-0.5 h-5 w-px bg-stone-900/10" aria-hidden="true" />

        {/* Primary Wake Up / Sleep Pill + Subtle Mic-Level Indicator Dot */}
        <div className="flex items-center gap-2 pr-0.5">
          <button
            type="button"
            onClick={onToggleWake}
            className={`flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-medium tracking-tight transition-all duration-200 active:scale-[0.97] ${
              isAwake
                ? "border border-stone-900/15 bg-stone-200/80 text-stone-900 hover:bg-stone-300/80"
                : "bg-[#1C1917] text-[#FAF6F0] shadow-[0_6px_18px_-6px_rgba(28,25,23,0.55)] hover:bg-stone-800"
            }`}
          >
            {isAwake ? (
              <>
                <Moon className="h-3.5 w-3.5" />
                <span>Sleep</span>
              </>
            ) : (
              <span>Wake Up ✨</span>
            )}
          </button>

          {/* Subtle mic-level indicator dot */}
          <div
            title={micTitle}
            aria-label={micTitle}
            className="relative flex h-5 w-5 shrink-0 items-center justify-center"
          >
            {/* Reactive outer mic-level halo */}
            <span
              className={`pointer-events-none absolute h-2.5 w-2.5 rounded-full transition-transform duration-75 ${
                liveStatus.isSpeaking ? "bg-amber-500" : "bg-emerald-500"
              }`}
              style={{
                transform: `scale(${haloScale.toFixed(3)})`,
                opacity: haloOpacity,
              }}
            />
            {/* Core status dot */}
            <span
              className={`relative h-2 w-2 rounded-full transition-colors duration-200 ${
                liveStatus.state === "connecting"
                  ? "animate-pulse bg-amber-500"
                  : liveStatus.state === "connected"
                  ? liveStatus.micActive
                    ? liveStatus.isSpeaking
                      ? "bg-amber-500"
                      : "bg-emerald-500"
                    : "bg-stone-400"
                  : liveStatus.state === "error"
                  ? "bg-red-500"
                  : "bg-stone-900/18"
              }`}
            />
          </div>
        </div>
      </div>
    </div>
  );
}
