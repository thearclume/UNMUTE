"use client";

import { useEffect, useState } from "react";
import { speak, speechSupported, stopSpeaking } from "@/lib/tts";

interface TtsButtonProps {
  text: string;
  label?: string;
  className?: string;
}

/**
 * "Listen" button — reads text aloud with the device's built-in speech
 * synthesis, so students can listen to questions and lessons without any
 * server bandwidth cost.
 */
export default function TtsButton({ text, label = "Listen", className = "" }: TtsButtonProps) {
  const [speaking, setSpeaking] = useState(false);
  const supported = typeof window !== "undefined" ? speechSupported() : false;

  useEffect(() => {
    return () => {
      if (speaking) stopSpeaking();
    };
  }, [speaking]);

  if (!supported) return null;

  const toggle = () => {
    if (speaking) {
      stopSpeaking();
      setSpeaking(false);
    } else {
      setSpeaking(true);
      speak(text, {
        onEnd: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    }
  };

  return (
    <button
      type="button"
      onClick={toggle}
      aria-pressed={speaking}
      className={[
        "inline-flex items-center gap-2 rounded-full border-2 border-ink px-3.5 py-1.5 text-sm font-semibold shadow-block-sm transition",
        "active:translate-y-[1px] active:shadow-none",
        speaking ? "bg-ink text-card" : "bg-card",
        className,
      ].join(" ")}
    >
      {speaking ? (
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
          <rect x="6" y="6" width="12" height="12" rx="1.5" />
        </svg>
      ) : (
        <svg
          viewBox="0 0 24 24"
          className="h-4 w-4"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden
        >
          <path d="M11 5 6 9H3v6h3l5 4V5Z" fill="currentColor" stroke="none" />
          <path d="M15.5 8.5a5 5 0 0 1 0 7" />
          <path d="M18.5 5.5a9.5 9.5 0 0 1 0 13" />
        </svg>
      )}
      {speaking ? "Stop" : label}
    </button>
  );
}
