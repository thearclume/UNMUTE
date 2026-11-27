"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  blobToBase64,
  decodeToWav16k,
  formatSeconds,
  pickRecordingMime,
} from "@/lib/audio";

const MAX_SECONDS = 300; // 5 minutes keeps recordings well within sane limits

type Phase = "idle" | "recording" | "processing" | "error";
type Engine = "wispr" | "ondevice";

/** Minimal structural type for the (vendor-prefixed) speech recognition API. */
type SpeechRec = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: SpeechRecResults }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
};
type SpeechRecResult = {
  isFinal: boolean;
  0: { transcript: string };
};
type SpeechRecResults = ArrayLike<SpeechRecResult>;

function getSpeechRecognitionCtor(): (new () => SpeechRec) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRec;
    webkitSpeechRecognition?: new () => SpeechRec;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

export interface RecorderControl {
  /** Start recording if idle, stop if recording. Safe to call from a key handler. */
  toggle: () => void;
  getPhase: () => Phase;
}

interface RecorderProps {
  onTranscribed: (text: string) => void;
  onBusyChange: (busy: boolean) => void;
  beforeText?: string;
  dictionary?: string[];
  disabled?: boolean;
  /** External handle so the exam page can drive the mic from a keyboard shortcut. */
  control?: { current: RecorderControl | null };
}

/**
 * UNMUTE voice answer recorder — always functional:
 *
 * • With WISPR_API_KEY configured, audio is recorded, converted to the
 *   required 16 kHz mono WAV, and transcribed by the genuine Wispr Flow
 *   Voice Interface API (server-side: /api/transcribe).
 * • Without a key, it automatically uses the browser's built-in speech
 *   recognition (Chrome/Edge) so the microphone still works with zero setup.
 *   The transcript is labelled accordingly — never presented as Wispr.
 *
 * Either way, the transcript lands in the answer field, editable, autosaved.
 */
export default function Recorder({
  onTranscribed,
  onBusyChange,
  beforeText,
  dictionary = [],
  disabled = false,
  control,
}: RecorderProps) {
  const [phase, setPhase] = useState<Phase>("idle");
  const phaseRef = useRef<Phase>("idle");
  const disabledRef = useRef(disabled);
  phaseRef.current = phase;
  disabledRef.current = disabled;
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState("");
  const [canRetry, setCanRetry] = useState(false);
  const [engine, setEngine] = useState<Engine | null>(null);
  const [liveText, setLiveText] = useState("");
  const [lastMode, setLastMode] = useState<Engine | null>(null);

  const recRef = useRef<MediaRecorder | null>(null);
  const speechRef = useRef<SpeechRec | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const lastB64Ref = useRef<string | null>(null);
  const finalTextRef = useRef("");
  const recordingRef = useRef(false);
  const stopRef = useRef<() => void>(() => {});
  const busyRef = useRef(false);

  const setBusy = useCallback(
    (b: boolean) => {
      busyRef.current = b;
      onBusyChange(b);
    },
    [onBusyChange]
  );

  // Which engine to use: the server tells us whether Wispr Flow is configured.
  useEffect(() => {
    let cancelled = false;
    fetch("/api/health")
      .then((r) => r.json())
      .then((h) => {
        if (!cancelled) setEngine(h?.wisprConfigured ? "wispr" : "ondevice");
      })
      .catch(() => {
        /* default: try the server path on first recording */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const cleanupStream = useCallback(() => {
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  /* ---------------- Wispr Flow path (server-side API) ---------------- */

  const callWispr = useCallback(
    async (b64: string) => {
      setPhase("processing");
      setBusy(true);
      try {
        const res = await fetch("/api/transcribe", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            audio: b64,
            language: ["en"],
            context: {
              dictionary_context: dictionary,
              textbox_contents: { before_text: beforeText ?? "" },
            },
          }),
        });
        const data = (await res.json().catch(() => null)) as {
          ok?: boolean;
          text?: string;
          error?: string;
        } | null;
        if (res.ok && data?.ok && typeof data.text === "string") {
          onTranscribed(data.text);
          setLastMode("wispr");
          setPhase("idle");
          setCanRetry(false);
          lastB64Ref.current = null;
        } else {
          setError(
            res.status === 503
              ? "Voice transcription is unavailable right now. Please type your answer, or try again in a moment."
              : data?.error ??
                  "The voice service had a problem with that recording. Please try again, or type your answer."
          );
          setPhase("error");
        }
      } catch {
        setError(
          "Network problem while sending your recording. You can retry, or type your answer."
        );
        setPhase("error");
      } finally {
        setBusy(false);
      }
    },
    [beforeText, dictionary, onTranscribed, setBusy]
  );

  const startBlob = useCallback(async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true },
      });
      streamRef.current = stream;
      const mime = pickRecordingMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];

      rec.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        cleanupStream();
        const blob = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        chunksRef.current = [];
        if (blob.size < 2000) {
          setError("That recording was too short. Please try again — or type your answer.");
          setPhase("idle");
          return;
        }
        void (async () => {
          try {
            const wav = await decodeToWav16k(blob);
            const b64 = await blobToBase64(wav);
            lastB64Ref.current = b64;
            setCanRetry(true);
            await callWispr(b64);
          } catch (e) {
            setError(
              (e as Error).message === "recording-too-short"
                ? "That recording was too short. Please try again — or type your answer."
                : "We could not process that recording. Please try again, or type your answer."
            );
            setPhase("idle");
          }
        })();
      };

      recRef.current = rec;
      setSeconds(0);
      setPhase("recording");
      setBusy(true);
      rec.start(250);
      timerRef.current = window.setInterval(() => {
        setSeconds((s) => {
          if (s + 1 >= MAX_SECONDS) {
            stopRef.current();
            return s;
          }
          return s + 1;
        });
      }, 1000);
    } catch {
      cleanupStream();
      setError(
        "Microphone not available. Please allow microphone access and try again — or type your answer."
      );
      setPhase("idle");
    }
  }, [callWispr, cleanupStream, setBusy]);

  /* ---------------- On-device path (browser speech engine) ---------------- */

  const finishLive = useCallback(() => {
    recordingRef.current = false;
    setBusy(false);
    setLiveText("");
    const text = finalTextRef.current.trim();
    finalTextRef.current = "";
    if (!text) {
      setError("We didn't catch any words. Please try again — or type your answer.");
      setPhase("idle");
      return;
    }
    onTranscribed(text);
    setLastMode("ondevice");
    setPhase("idle");
  }, [onTranscribed, setBusy]);

  const startLive = useCallback(() => {
    setError("");
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      setError(
        "This browser does not support on-device voice input. Please use Chrome or Edge, or type your answer."
      );
      setPhase("error");
      return;
    }
    const rec = new Ctor();
    speechRef.current = rec;
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    finalTextRef.current = "";
    setLiveText("");

    rec.onresult = (e) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript.trim();
        if (e.results[i].isFinal) {
          finalTextRef.current = finalTextRef.current
            ? `${finalTextRef.current} ${t}`
            : t;
        } else {
          interim += t;
        }
      }
      setLiveText(
        finalTextRef.current
          ? `${finalTextRef.current}${interim ? " " + interim : ""}`
          : interim
      );
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        recordingRef.current = false;
        cleanupStream();
        setError(
          "Microphone access was blocked. Please allow the microphone and try again — or type your answer."
        );
        setPhase("idle");
      } else if (e.error === "network" || e.error === "audio-capture") {
        recordingRef.current = false;
        cleanupStream();
        setError("Voice input is unavailable on this device. Please type your answer.");
        setPhase("idle");
      }
      // "no-speech" and "aborted" are normal — keep listening or ignore.
    };
    rec.onend = () => {
      if (recordingRef.current) finishLive();
    };

    try {
      rec.start();
    } catch {
      setError("Could not start the microphone. Please try again — or type your answer.");
      setPhase("error");
      return;
    }
    recordingRef.current = true;
    setSeconds(0);
    setPhase("recording");
    setBusy(true);
    timerRef.current = window.setInterval(() => {
      setSeconds((s) => {
        if (s + 1 >= MAX_SECONDS) {
          stopRef.current();
          return s;
        }
        return s + 1;
      });
    }, 1000);
  }, [cleanupStream, finishLive, setBusy]);

  const stop = useCallback(() => {
    if (recordingRef.current && speechRef.current) {
      try {
        speechRef.current.stop();
      } catch {
        /* onend fires anyway */
      }
      return;
    }
    const rec = recRef.current;
    if (rec && rec.state === "recording") rec.stop();
    setBusy(false);
  }, [setBusy]);

  stopRef.current = stop;

  const start = useCallback(() => {
    if (engine === "ondevice" && getSpeechRecognitionCtor()) {
      void startLive();
    } else {
      void startBlob();
    }
  }, [engine, startBlob, startLive]);

  const toggle = useCallback(() => {
    if (disabledRef.current || busyRef.current && phaseRef.current === "processing") return;
    if (phaseRef.current === "recording") {
      stop();
    } else if (phaseRef.current === "idle" || phaseRef.current === "error") {
      void start();
    }
  }, [start, stop]);

  // Expose the toggle to the exam page (keyboard shortcut "V").
  useEffect(() => {
    if (!control) return;
    control.current = { toggle, getPhase: () => phaseRef.current };
    return () => {
      control.current = null;
    };
  }, [control, toggle]);

  useEffect(() => {
    return () => {
      recordingRef.current = false;
      try {
        speechRef.current?.abort();
      } catch {
        /* ignore */
      }
      if (recRef.current && recRef.current.state === "recording") {
        try {
          recRef.current.stop();
        } catch {
          /* ignore */
        }
      }
      cleanupStream();
    };
  }, [cleanupStream]);

  const isLive = phase === "recording" && Boolean(speechRef.current);
  const statusText =
    phase === "recording"
      ? `Listening… ${formatSeconds(seconds)} — tap to stop`
      : phase === "processing"
        ? "Turning your speech into text…"
        : phase === "error"
          ? error
          : "Tap to speak your answer";

  return (
    <div className="flex flex-wrap items-center gap-4">
      <div className="relative">
        {phase === "recording" && (
          <>
            <span className="rec-ping absolute inset-0 rounded-full bg-clay" aria-hidden />
            <span
              className="rec-ping absolute inset-0 rounded-full bg-clay"
              style={{ animationDelay: "0.45s" }}
              aria-hidden
            />
          </>
        )}
        <button
          type="button"
          onClick={() => (phase === "recording" ? stop() : start())}
          disabled={disabled || phase === "processing"}
          aria-label={phase === "recording" ? "Stop recording" : "Start recording your answer"}
          className={[
            "relative flex h-14 w-14 items-center justify-center rounded-full border-2 border-ink shadow-block transition",
            "active:translate-y-[2px] active:shadow-none",
            "disabled:opacity-50 disabled:shadow-block-sm",
            phase === "recording"
              ? "bg-clay-deep"
              : phase === "processing"
                ? "bg-sand"
                : "bg-clay",
          ].join(" ")}
        >
          {phase === "processing" ? (
            <span
              className="h-6 w-6 animate-spin rounded-full border-[3px] border-ink border-t-transparent"
              aria-hidden
            />
          ) : (
            <svg
              viewBox="0 0 24 24"
              className="h-6 w-6 text-card"
              fill="currentColor"
              aria-hidden
            >
              {phase === "recording" ? (
                <rect x="6" y="6" width="12" height="12" rx="2" />
              ) : (
                <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 1 0-6 0v6a3 3 0 0 0 3 3Zm5-3a5 5 0 0 1-10 0H5a7 7 0 0 0 6 6.92V21h2v-2.08A7 7 0 0 0 19 12h-2Z" />
              )}
            </svg>
          )}
        </button>
      </div>

      <div className="min-w-[10rem] max-w-md flex-1">
        {phase === "recording" && (
          <div className="mb-1 flex h-5 items-end gap-[3px]" aria-hidden>
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="wave-bar inline-block w-[5px] rounded-sm bg-clay"
                style={{ height: `${10 + (i % 3) * 6}px`, animationDelay: `${i * 0.12}s` }}
              />
            ))}
            <span className="ml-2 font-semibold tabular-nums text-clay-deep">
              {formatSeconds(seconds)}
            </span>
          </div>
        )}
        {isLive && liveText && (
          <p className="mb-1 line-clamp-1 text-sm italic text-moss" aria-hidden>
            “{liveText}”
          </p>
        )}
        <p
          aria-live="polite"
          className={`text-sm leading-snug ${
            phase === "error" ? "font-medium text-danger" : "text-moss"
          }`}
        >
          {statusText}
        </p>
        {phase === "error" && canRetry && (
          <button
            type="button"
            onClick={() => lastB64Ref.current && void callWispr(lastB64Ref.current)}
            className="mt-1 rounded-md border-2 border-ink bg-sun px-3 py-1.5 text-sm font-semibold shadow-block-sm transition active:translate-y-[1px] active:shadow-none"
          >
            Try sending again
          </button>
        )}
        {lastMode && phase !== "recording" && phase !== "processing" && (
          <p className="mt-0.5 text-xs font-medium text-pine-deep">
            ✓ {lastMode === "wispr" ? "Transcribed via Wispr Flow" : "Transcribed on this device"}
          </p>
        )}
      </div>
    </div>
  );
}
