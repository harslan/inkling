"use client";

import React, { useState } from "react";
import {
  ChevronDown,
  ChevronUp,
  Footprints,
  Pencil,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { EffectKind, InklingEmotion } from "@/lib/inkling-engine";

interface DevControlsProps {
  visible: boolean;
  isAwake: boolean;
  emotion: InklingEmotion;
  dpr: number;
  isSimulatingAudio: boolean;
  onWalkRandom: () => void;
  onSetEmotion: (emotion: InklingEmotion) => void;
  onToggleAudioDemo: () => void;
  onTestEffect: (effect: EffectKind) => void;
  onTestDrawDoodle: () => void;
}

const PRIMARY_EMOTIONS: { id: InklingEmotion; label: string }[] = [
  { id: "happy", label: "happy" },
  { id: "panicked", label: "panicked" },
  { id: "shivering", label: "shivering" },
  { id: "curious", label: "curious" },
];

const EXTRA_EMOTIONS: { id: InklingEmotion; label: string }[] = [
  { id: "idle", label: "idle" },
  { id: "grumpy", label: "grumpy" },
  { id: "proud", label: "proud" },
  { id: "sleepy", label: "sleepy" },
];

const DEMO_EFFECTS: EffectKind[] = [
  "rain",
  "steam",
  "sparkles",
  "hearts",
  "fire",
  "zzz",
];

export function DevControls({
  visible,
  isAwake,
  emotion,
  dpr,
  isSimulatingAudio,
  onWalkRandom,
  onSetEmotion,
  onToggleAudioDemo,
  onTestEffect,
  onTestDrawDoodle,
}: DevControlsProps) {
  const [expanded, setExpanded] = useState(false);
  const [effectIdx, setEffectIdx] = useState(0);

  return (
    <div
      aria-hidden={!visible}
      className={`fixed top-4 right-4 z-20 select-none transition-all duration-300 ease-out ${
        visible
          ? "translate-y-0 opacity-100"
          : "pointer-events-none -translate-y-2 opacity-0"
      }`}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="flex flex-col items-end gap-2">
        {/* Compact collapsible pill header */}
        <button
          type="button"
          tabIndex={visible ? 0 : -1}
          onClick={() => setExpanded((prev) => !prev)}
          className="flex items-center gap-1.5 rounded-full border border-stone-900/10 bg-[#FAF6F0]/80 px-3 py-1.5 text-xs font-medium text-stone-700 shadow-[0_6px_20px_-6px_rgba(28,25,23,0.14)] backdrop-blur-xl transition-colors hover:bg-[#FAF6F0]/95 hover:text-stone-950"
          title="Press H for Clean Studio Mode (hides all UI)"
        >
          <SlidersHorizontal className="h-3 w-3 text-stone-500" />
          <span>Dev</span>
          <span className="rounded bg-stone-900/8 px-1 py-0.5 font-mono text-[10px] text-stone-500">
            H
          </span>
          {expanded ? (
            <ChevronUp className="h-3 w-3 text-stone-400" />
          ) : (
            <ChevronDown className="h-3 w-3 text-stone-400" />
          )}
        </button>

        {/* Expanded controls */}
        {expanded && (
          <div className="w-56 rounded-2xl border border-stone-900/10 bg-[#FAF6F0]/86 p-2.5 shadow-[0_14px_34px_-10px_rgba(28,25,23,0.18)] backdrop-blur-xl">
            <div className="mb-2 flex items-center justify-between px-0.5 text-[10px] font-medium tracking-wider text-stone-500 uppercase">
              <span>Physics &amp; Moods</span>
              <span className="font-mono text-stone-400">
                {dpr.toFixed(dpr % 1 === 0 ? 0 : 1)}x DPR
              </span>
            </div>

            {!isAwake && (
              <p className="mb-2 rounded-lg bg-stone-900/5 px-2 py-1.5 text-[11px] leading-snug text-stone-500">
                Draw a doodle &amp; click <strong>Wake Up ✨</strong> to test animations.
              </p>
            )}

            {/* Primary walk_to(random) test button */}
            <button
              type="button"
              disabled={!isAwake}
              onClick={onWalkRandom}
              className="mb-2 flex w-full items-center justify-center gap-1.5 rounded-xl bg-stone-900 px-2.5 py-1.5 font-mono text-xs font-medium text-[#FAF6F0] transition-all hover:bg-stone-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-35"
            >
              <Footprints className="h-3.5 w-3.5" />
              <span>walk_to(random)</span>
            </button>

            {/* Primary requested emotions */}
            <div className="grid grid-cols-2 gap-1.5">
              {PRIMARY_EMOTIONS.map((item) => {
                const active = isAwake && emotion === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!isAwake}
                    onClick={() => onSetEmotion(item.id)}
                    className={`rounded-lg px-2 py-1.5 font-mono text-[11px] font-medium transition-all active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35 ${
                      active
                        ? "bg-amber-600 text-white shadow-sm"
                        : "border border-stone-900/10 bg-white/65 text-stone-800 hover:bg-white"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* Secondary emotions */}
            <div className="mt-1.5 grid grid-cols-4 gap-1">
              {EXTRA_EMOTIONS.map((item) => {
                const active = isAwake && emotion === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    disabled={!isAwake}
                    onClick={() => onSetEmotion(item.id)}
                    className={`rounded-md px-1 py-1 font-mono text-[10px] transition-all disabled:cursor-not-allowed disabled:opacity-35 ${
                      active
                        ? "bg-stone-900 text-[#FAF6F0]"
                        : "bg-stone-900/5 text-stone-600 hover:bg-stone-900/10 hover:text-stone-900"
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </div>

            {/* New tool demos: spawn_effect & draw_doodle */}
            <div className="mt-2 grid grid-cols-2 gap-1.5 border-t border-stone-900/8 pt-2">
              <button
                type="button"
                disabled={!isAwake}
                onClick={() => {
                  const nextEffect = DEMO_EFFECTS[effectIdx % DEMO_EFFECTS.length];
                  onTestEffect(nextEffect);
                  setEffectIdx((i) => (i + 1) % DEMO_EFFECTS.length);
                }}
                className="flex items-center justify-center gap-1 rounded-lg border border-stone-900/10 bg-white/65 px-2 py-1.5 font-mono text-[10px] font-medium text-stone-800 transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Sparkles className="h-3 w-3 text-amber-600" />
                <span>fx:{DEMO_EFFECTS[effectIdx]}</span>
              </button>

              <button
                type="button"
                disabled={!isAwake}
                onClick={onTestDrawDoodle}
                className="flex items-center justify-center gap-1 rounded-lg border border-stone-900/10 bg-white/65 px-2 py-1.5 font-mono text-[10px] font-medium text-stone-800 transition-all hover:bg-white active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-35"
              >
                <Pencil className="h-3 w-3 text-stone-600" />
                <span>draw_doodle</span>
              </button>
            </div>

            {/* Audio-reactive bounce test */}
            <div className="mt-1.5">
              <button
                type="button"
                disabled={!isAwake}
                onClick={onToggleAudioDemo}
                className={`flex w-full items-center justify-center gap-1.5 rounded-lg px-2 py-1.5 text-[11px] font-medium transition-all disabled:cursor-not-allowed disabled:opacity-35 ${
                  isSimulatingAudio
                    ? "bg-blue-600 text-white"
                    : "border border-stone-900/10 bg-white/60 text-stone-700 hover:bg-white"
                }`}
              >
                {isSimulatingAudio ? (
                  <>
                    <Volume2 className="h-3.5 w-3.5" />
                    <span>Stop Talk Bounce</span>
                  </>
                ) : (
                  <>
                    <VolumeX className="h-3.5 w-3.5" />
                    <span>Test Audio Bounce</span>
                  </>
                )}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
