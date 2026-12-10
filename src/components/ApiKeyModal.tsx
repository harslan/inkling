"use client";

import React, { useEffect, useState } from "react";
import { ExternalLink, Eye, EyeOff, KeyRound, Trash2, X } from "lucide-react";

interface ApiKeyModalProps {
  open: boolean;
  initialKey: string;
  hasEnvKey: boolean;
  wakeOnSave: boolean;
  banner?: string | null;
  onSave: (key: string) => void;
  onClear: () => void;
  onClose: () => void;
}

export function ApiKeyModal({
  open,
  initialKey,
  hasEnvKey,
  wakeOnSave,
  banner = null,
  onSave,
  onClear,
  onClose,
}: ApiKeyModalProps) {
  const [value, setValue] = useState(initialKey);
  const [revealed, setRevealed] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const trimmed = value.trim();
  const hasSavedKey = initialKey.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed) return;
    onSave(trimmed);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="byok-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-stone-950/30 p-4 backdrop-blur-xs animate-fade-in"
      onPointerDown={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="w-full max-w-md rounded-3xl border border-stone-900/12 bg-[#FAF6F0] p-6 text-stone-900 shadow-[0_24px_64px_-16px_rgba(28,25,23,0.35),inset_0_1px_0_rgba(255,255,255,0.85)]"
        onPointerDown={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-2xl bg-stone-900 text-[#FAF6F0] shadow-xs">
              <KeyRound className="h-4 w-4" />
            </div>
            <div>
              <h2
                id="byok-modal-title"
                className="font-serif text-xl font-medium tracking-tight text-stone-900"
              >
                Bring Your Gemini API Key
              </h2>
              <p className="text-xs text-stone-500">
                Powers Inkling&apos;s real-time voice &amp; canvas vision
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close API key dialog"
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/8 hover:text-stone-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {banner && (
          <p className="mt-4 rounded-2xl border border-amber-900/15 bg-amber-50/85 px-3.5 py-2.5 text-xs leading-relaxed font-medium text-amber-950">
            {banner}
          </p>
        )}

        <p className="mt-4 text-sm leading-relaxed text-stone-600">
          Paste your Gemini API key below. It is saved strictly in your
          browser&apos;s{" "}
          <code className="rounded bg-stone-900/6 px-1.5 py-0.5 text-xs text-stone-800">
            localStorage
          </code>{" "}
          and connects directly to Google&apos;s Gemini Live API — never sent to
          any third-party backend.
        </p>

        {hasEnvKey && !hasSavedKey && (
          <p className="mt-2.5 rounded-xl border border-emerald-900/10 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-900">
            A local environment key is already configured. Saving a key here
            overrides it in this browser.
          </p>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
          <div className="relative">
            <input
              type={revealed ? "text" : "password"}
              value={value}
              onChange={(e) => setValue(e.target.value)}
              placeholder="AIza..."
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="w-full rounded-2xl border border-stone-900/15 bg-white/80 py-2.5 pr-11 pl-3.5 font-mono text-sm text-stone-900 placeholder:text-stone-400 focus:border-stone-900/45 focus:outline-none focus:ring-2 focus:ring-stone-900/10"
            />
            <button
              type="button"
              onClick={() => setRevealed((prev) => !prev)}
              aria-label={revealed ? "Hide API key" : "Show API key"}
              className="absolute top-1/2 right-2.5 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-stone-500 transition-colors hover:bg-stone-900/8 hover:text-stone-800"
            >
              {revealed ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>

          <div className="flex items-center justify-between text-xs">
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-stone-700 underline decoration-stone-400/70 underline-offset-3 transition-colors hover:text-stone-950"
            >
              <span>Get a free key in Google AI Studio</span>
              <ExternalLink className="h-3 w-3" />
            </a>

            {hasSavedKey && (
              <button
                type="button"
                onClick={onClear}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 font-medium text-red-700 transition-colors hover:bg-red-600/10"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Clear key</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-full px-4 py-2 text-sm font-medium text-stone-600 transition-colors hover:bg-stone-900/8 hover:text-stone-900"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!trimmed}
              className="rounded-full bg-[#1C1917] px-5 py-2 text-sm font-medium text-[#FAF6F0] shadow-[0_6px_18px_-6px_rgba(28,25,23,0.5)] transition-all hover:bg-stone-800 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {wakeOnSave ? "Save & Wake Up ✨" : "Save Key"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
