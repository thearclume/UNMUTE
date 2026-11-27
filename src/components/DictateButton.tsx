"use client";

import { useEffect, useRef, useState } from "react";

type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};

function getCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

/**
 * Speech-to-text helper for form authoring (lesson content, exam
 * instructions). Tap → speak → the final transcript is passed to onText so
 * the author can review and edit it. Uses the browser's on-device engine —
 * no server, no keys.
 */
export default function DictateButton({
  onText,
  label = "Dictate with voice",
}: {
  onText: (text: string) => void;
  label?: string;
}) {
  const [listening, setListening] = useState(false);
  const [error, setError] = useState("");
  const recRef = useRef<SpeechRec | null>(null);
  const finalRef = useRef("");
  const activeRef = useRef(false);

  useEffect(() => {
    return () => {
      try {
        recRef.current?.abort();
      } catch {
        /* ignore */
      }
    };
  }, []);

  if (typeof window === "undefined" || !getCtor()) return null;

  const start = () => {
    setError("");
    const Ctor = getCtor();
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    finalRef.current = "";

    rec.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        if (e.results[i].isFinal) {
          const t = e.results[i][0].transcript.trim();
          finalRef.current = finalRef.current ? `${finalRef.current} ${t}` : t;
        }
      }
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        activeRef.current = false;
        setListening(false);
        setError("Microphone blocked — please allow access and retry.");
      } else if (e.error === "no-speech" || e.error === "aborted") {
        /* normal */
      }
    };
    rec.onend = () => {
      if (activeRef.current) finish();
    };

    const finish = () => {
      activeRef.current = false;
      setListening(false);
      const text = finalRef.current.trim();
      if (text) onText(text);
    };

    try {
      rec.start();
    } catch {
      return;
    }
    recRef.current = rec;
    activeRef.current = true;
    setListening(true);
  };

  const stop = () => {
    try {
      recRef.current?.stop();
    } catch {
      /* onend fires */
    }
  };

  return (
    <span className="inline-flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={listening ? stop : start}
        className={`inline-flex items-center gap-2 rounded-full border-2 border-ink px-3.5 py-1.5 text-sm font-semibold shadow-block-sm transition active:translate-y-[1px] active:shadow-none ${
          listening ? "bg-clay-deep text-card" : "bg-card"
        }`}
      >
        {listening ? (
          <span className="flex h-4 items-end gap-[2px]" aria-hidden>
            {[0, 1, 2].map((i) => (
              <span
                key={i}
                className="wave-bar w-[3px] rounded-sm bg-card"
                style={{ height: `${8 + i * 3}px`, animationDelay: `${i * 0.12}s` }}
              />
            ))}
          </span>
        ) : (
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden>
            <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
          </svg>
        )}
        {listening ? "Stop dictation" : label}
      </button>
      {error && <span className="text-xs font-semibold text-danger">{error}</span>}
    </span>
  );
}
