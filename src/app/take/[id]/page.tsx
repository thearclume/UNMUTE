"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import Recorder, { type RecorderControl } from "@/components/Recorder";
import TtsButton from "@/components/TtsButton";
import { Badge, Logo, UnmuteMark } from "@/components/ui";

interface Q {
  id: string;
  text: string;
  marks: number;
  orderIndex: number;
}

interface LoadData {
  attempt: {
    id: string;
    studentName: string;
    status: "in_progress" | "submitted" | "graded";
    startedAt: string;
    submittedAt: string | null;
  };
  exam: {
    title: string;
    subject: string;
    instructions: string;
    durationMinutes: number;
  };
  questions: Q[];
  answers: { questionId: string; text: string; lastSavedAt: string }[];
}

type SaveState = "idle" | "saving" | "saved" | "error";

const RESUME_KEY = "unmute_attempt";

export default function TakeExamPage() {
  const params = useParams<{ id: string }>();
  const attemptId = params?.id as string;

  const [data, setData] = useState<LoadData | null>(null);
  const [loadError, setLoadError] = useState("");
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [saveStates, setSaveStates] = useState<Record<string, SaveState>>({});
  const [voiceBusy, setVoiceBusy] = useState<Record<string, boolean>>({});
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [view, setView] = useState<"exam" | "review" | "done">("exam");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  const [now, setNow] = useState(() => Date.now());

  const answersRef = useRef(answers);
  answersRef.current = answers;
  const dirtyRef = useRef<Set<string>>(new Set());
  const timersRef = useRef<Record<string, number>>({});
  const dataRef = useRef<LoadData | null>(null);
  dataRef.current = data;
  const viewRef = useRef(view);
  viewRef.current = view;
  const submittingRef = useRef(false);
  const controlBucketsRef = useRef<
    Record<string, { current: RecorderControl | null }>
  >({});
  const activeQRef = useRef<string>("");
  const [activeQ, setActiveQ] = useState("");

  const markActive = useCallback((qid: string) => {
    activeQRef.current = qid;
    setActiveQ(qid);
  }, []);

  // ---------- load ----------
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/attempts/${attemptId}`);
        const raw = (await res.json().catch(() => null)) as
          | (LoadData & { error?: string })
          | { error?: string }
          | null;
        if (cancelled) return;
        const errMsg = raw && typeof raw.error === "string" ? raw.error : undefined;
        if (!res.ok || !raw || !("exam" in raw)) {
          setLoadError(
            errMsg ??
              "We could not open this exam. Please check the link with your teacher."
          );
          return;
        }
        const d = raw as LoadData;
        setData(d);
        const init: Record<string, string> = {};
        for (const a of d.answers) init[a.questionId] = a.text;
        setAnswers(init);
        markActive(d.questions[0]?.id ?? "");
        setView(d.attempt.status === "in_progress" ? "exam" : "done");
      } catch {
        if (!cancelled) setLoadError("Could not reach the server. Please check your connection.");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [attemptId]);

  // ---------- autosave ----------
  const flushSave = useCallback(
    async (qid: string, value: string) => {
      try {
        const res = await fetch(`/api/attempts/${attemptId}/answers`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ questionId: qid, text: value }),
        });
        if (!res.ok) throw new Error("save failed");
        dirtyRef.current.delete(qid);
        setSaveStates((s) => ({ ...s, [qid]: "saved" }));
        setLastSavedAt(
          new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        );
      } catch {
        setSaveStates((s) => ({ ...s, [qid]: "error" }));
      }
    },
    [attemptId]
  );

  const queueSave = useCallback(
    (qid: string, value: string) => {
      if (viewRef.current === "done") return;
      dirtyRef.current.add(qid);
      setSaveStates((s) => ({ ...s, [qid]: "saving" }));
      if (timersRef.current[qid]) window.clearTimeout(timersRef.current[qid]);
      timersRef.current[qid] = window.setTimeout(
        () => void flushSave(qid, value),
        1200
      );
    },
    [flushSave]
  );

  const flushAll = useCallback(async () => {
    const pending = [...dirtyRef.current];
    await Promise.all(
      pending.map((qid) => flushSave(qid, answersRef.current[qid] ?? ""))
    );
  }, [flushSave]);

  // Best-effort save when leaving the page.
  useEffect(() => {
    const handler = () => {
      const d = dataRef.current;
      if (!d || d.attempt.status !== "in_progress") return;
      for (const [qid, value] of Object.entries(answersRef.current)) {
        if (dirtyRef.current.has(qid)) {
          navigator.sendBeacon?.(
            `/api/attempts/${d.attempt.id}/answers`,
            JSON.stringify({ questionId: qid, text: value })
          );
        }
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);

  // ---------- timer ----------
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  // ---------- keyboard: press V to talk (active question) ----------
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.key.toLowerCase() !== "v") return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "TEXTAREA" ||
          target.tagName === "INPUT" ||
          target.isContentEditable)
      ) {
        return; // never hijack typing
      }
      if (viewRef.current !== "exam" || submittingRef.current) return;
      const bucket = controlBucketsRef.current[activeQRef.current];
      if (!bucket?.current) return;
      e.preventDefault();
      bucket.current.toggle();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const remainingMs = (() => {
    const d = dataRef.current;
    if (!d || d.exam?.durationMinutes === 0) return null;
    const end =
      new Date(d.attempt.startedAt).getTime() + d.exam.durationMinutes * 60000;
    return end - Date.now();
  })();

  // ---------- submit ----------
  const doSubmit = useCallback(async (auto = false) => {
    if (submittingRef.current) return;
    const d = dataRef.current;
    if (!d || d.attempt.status !== "in_progress") return;
    submittingRef.current = true;
    setSubmitting(true);
    setSubmitError("");
    try {
      await flushAll();
      const res = await fetch(`/api/attempts/${d.attempt.id}/submit`, {
        method: "POST",
      });
      const out = (await res.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!res.ok || !out?.ok) {
        setSubmitError(
          (out?.error ?? "Submission failed. Your answers are still saved — please try again.") +
            (auto ? "" : "")
        );
      } else {
        setView("done");
        try {
          window.localStorage.removeItem(RESUME_KEY);
        } catch {
          /* ignore */
        }
        window.scrollTo({ top: 0 });
      }
    } catch {
      setSubmitError("Could not submit. Your answers are still saved — please try again.");
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  }, [flushAll]);

  // Auto-submit when the clock runs out.
  useEffect(() => {
    const d = dataRef.current;
    if (!d || viewRef.current !== "exam") return;
    if (remainingMs !== null && remainingMs <= 0) {
      void doSubmit(true);
    }
  }, [remainingMs, doSubmit]);

  const anyVoiceBusy = Object.values(voiceBusy).some(Boolean);

  const handleAnswerChange = (qid: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [qid]: value }));
    queueSave(qid, value);
  };

  const handleTranscribed = (qid: string) => (text: string) => {
    const t = text.trim();
    if (!t) return;
    const cur = (answersRef.current[qid] ?? "").trim();
    const next = cur ? `${cur} ${t}` : t;
    setAnswers((prev) => ({ ...prev, [qid]: next }));
    queueSave(qid, next);
  };

  // ---------- render states ----------
  if (loadError) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
          <p className="font-display text-2xl font-bold text-danger">{loadError}</p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-lg border-2 border-ink bg-pine px-5 py-2.5 font-semibold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none"
          >
            Back to UNMUTE
          </Link>
        </div>
      </main>
    );
  }

  if (!data || !data.exam) {
    return (
      <main className="flex min-h-screen items-center justify-center">
        <div className="flex items-center gap-4">
          <UnmuteMark className="text-clay" />
          <p className="font-semibold text-moss">Opening your exam…</p>
        </div>
      </main>
    );
  }

  const d = data;
  const totalMarks = d.questions.reduce((s, q) => s + q.marks, 0);
  const answeredCount = d.questions.filter((q) => (answers[q.id] ?? "").trim()).length;

  const timerLabel =
    remainingMs === null
      ? null
      : (() => {
          const total = Math.max(0, Math.floor(remainingMs / 1000));
          const m = Math.floor(total / 60);
          const s = total % 60;
          return `${m}:${s.toString().padStart(2, "0")}`;
        })();
  const timerDanger = remainingMs !== null && remainingMs < 5 * 60 * 1000;

  if (view === "done") {
    return (
      <main className="mx-auto max-w-2xl px-4 py-16 sm:px-6">
        <div className="rise rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift sm:p-10">
          <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink bg-pine">
            <svg
              viewBox="0 0 24 24"
              className="h-10 w-10 text-card"
              fill="none"
              stroke="currentColor"
              strokeWidth="3"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 6 9 17l-5-5" />
            </svg>
          </div>
          <h1 className="mt-6 font-display text-3xl font-extrabold sm:text-4xl">
            Exam submitted
          </h1>
          <p className="mt-3 text-lg text-moss">
            Well done, <strong className="text-ink">{d.attempt.studentName}</strong>.
            Your answers for <strong className="text-ink">{d.exam.title}</strong>{" "}
            ({answeredCount}/{d.questions.length} answered) are in. Your teacher
            will review them and give you marks and feedback.
          </p>
          <Link
            href="/"
            className="mt-8 inline-block rounded-xl border-2 border-ink bg-pine px-6 py-3 font-display font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none"
          >
            Back to UNMUTE home
          </Link>
        </div>
      </main>
    );
  }

  if (view === "review") {
    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
        <div className="rise rounded-xl border-2 border-ink bg-card p-6 shadow-lift sm:p-8">
          <Badge tone="clay">Final review</Badge>
          <h1 className="mt-3 font-display text-3xl font-extrabold">
            Read your answers one last time
          </h1>
          <p className="mt-2 text-moss">
            Check everything before submitting. You can go back and change any
            answer.
          </p>

          <ol className="mt-6 space-y-5">
            {d.questions.map((q, i) => (
              <li key={q.id} className="rounded-lg border-2 border-ink/15 bg-paper p-4">
                <p className="text-sm font-bold uppercase tracking-wide text-moss">
                  Question {i + 1} · {q.marks} marks
                </p>
                <p className="mt-1 font-semibold leading-relaxed">{q.text}</p>
                <p className="mt-3 whitespace-pre-wrap rounded-lg border-2 border-dashed border-ink/25 bg-card p-3 leading-relaxed">
                  {(answers[q.id] ?? "").trim() || (
                    <span className="italic text-moss">No answer yet.</span>
                  )}
                </p>
              </li>
            ))}
          </ol>

          {submitError && (
            <p role="alert" className="mt-5 rounded-lg border-2 border-danger bg-danger-tint px-4 py-2 font-semibold text-danger">
              {submitError}
            </p>
          )}

          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <button
              type="button"
              onClick={() => setView("exam")}
              className="h-14 flex-1 rounded-xl border-2 border-ink bg-card font-display text-lg font-bold shadow-block transition hover:bg-cream active:translate-y-[2px] active:shadow-none"
            >
              ← Back &amp; edit
            </button>
            <button
              type="button"
              onClick={() => void doSubmit(false)}
              disabled={submitting || anyVoiceBusy}
              className="h-14 flex-1 rounded-xl border-2 border-ink bg-pine font-display text-lg font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none disabled:opacity-40"
            >
              {submitting ? "Submitting…" : "Submit exam ✓"}
            </button>
          </div>
        </div>
      </main>
    );
  }

  // ---------- main exam view ----------
  return (
    <main>
      <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Logo compact />
            <div className="min-w-0">
              <p className="truncate font-display font-bold leading-tight">{d.exam.title}</p>
              <p className="truncate text-xs font-semibold text-moss">
                {d.exam.subject} · {d.attempt.studentName} · {answeredCount}/
                {d.questions.length} answered
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <span
              className={`rounded-lg border-2 border-ink px-3 py-1.5 font-mono text-sm font-bold tabular-nums ${
                timerDanger ? "bg-danger-tint text-danger" : "bg-card"
              }`}
              aria-label={timerDanger ? "Time running out" : "Time remaining"}
            >
              {timerLabel ?? "Untimed"}
            </span>
            <span
              aria-live="polite"
              className="hidden text-xs font-semibold text-moss sm:block"
            >
              {Object.values(saveStates).includes("saving")
                ? "Saving…"
                : Object.values(saveStates).includes("error")
                  ? "Not saved — check connection"
                  : lastSavedAt
                    ? `Saved · ${lastSavedAt}`
                    : "Auto-save on"}
            </span>
            <span
              className="hidden items-center gap-1 rounded-lg border-2 border-ink bg-cream px-2.5 py-1.5 text-xs font-bold text-moss md:flex"
              title="Click a question to make it active, then press V to speak your answer"
            >
              Tip: press
              <kbd className="rounded border border-ink/50 bg-card px-1.5 font-mono">V</kbd>
              to talk
            </span>
            <button
              type="button"
              onClick={() => setView("review")}
              disabled={anyVoiceBusy}
              className="rounded-lg border-2 border-ink bg-sun px-4 py-2 text-sm font-bold shadow-block-sm transition hover:brightness-95 active:translate-y-[1px] active:shadow-none disabled:opacity-40"
            >
              Review &amp; submit
            </button>
          </div>
        </div>
      </header>

      <div className="mx-auto max-w-4xl px-4 pt-5 sm:px-6">
        {d.exam.instructions && (
          <details className="rounded-lg border-2 border-ink/15 bg-cream px-4 py-3 text-sm leading-relaxed">
            <summary className="cursor-pointer font-bold">
              Instructions{" "}
              <TtsButton text={d.exam.instructions} label="Listen" className="ml-2" />
            </summary>
            <p className="mt-2">{d.exam.instructions}</p>
          </details>
        )}
        <details className="mt-3 rounded-lg border-2 border-ink/15 bg-sun-tint px-4 py-3 text-sm leading-relaxed">
          <summary className="cursor-pointer font-bold">
            How to answer by voice — four ways
          </summary>
          <ol className="mt-2 list-decimal space-y-1.5 pl-5">
            <li>
              <strong>Tap the orange mic</strong> on any question and speak — the
              words become editable text in the answer box (Wispr Flow
              transcription when configured, otherwise on this device).
            </li>
            <li>
              <strong>Press V</strong> while a question is selected to start or stop
              speaking.
            </li>
            <li>
              <strong>Windows voice typing:</strong> click inside the answer box so
              it is focused, press{" "}
              <kbd className="rounded border border-ink/40 bg-card px-1 font-mono text-xs">Win</kbd>+
              <kbd className="rounded border border-ink/40 bg-card px-1 font-mono text-xs">H</kbd>,
              and speak. The words type straight into the field and are saved
              automatically.
            </li>
            <li>
              <strong>Wispr Flow on your laptop:</strong> click inside the answer box
              so it is focused, then press <em>your</em> Wispr Flow shortcut — the
              default, or whatever you personalised in Wispr Flow&apos;s settings (for
              example <strong>Caps Lock</strong> or <strong>Ctrl + Win</strong>). The
              dictated answer types directly into the box at your cursor and is saved
              automatically — it works exactly like typing, so your normal editing
              still applies.
            </li>
          </ol>
          <p className="mt-2 text-moss">
            UNMUTE saves whatever text lands in the focused box — from any source —
            at your cursor position, without touching the rest of your answer.
          </p>
        </details>
      </div>

      <div className="mx-auto max-w-4xl space-y-6 px-4 py-6 sm:px-6">
        {d.questions.map((q, i) => {
          const st = saveStates[q.id] ?? "idle";
          const value = answers[q.id] ?? "";
          return (
            <section
              key={q.id}
              onClick={() => markActive(q.id)}
              className={`rise rounded-xl border-2 border-ink bg-card p-5 shadow-lift sm:p-6 ${
                activeQ === q.id ? "ring-2 ring-clay/60" : ""
              }`}
              style={{ animationDelay: `${Math.min(i, 6) * 0.05}s` }}
              aria-label={`Question ${i + 1}`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-ink bg-clay font-display text-lg font-extrabold text-card">
                    {i + 1}
                  </span>
                  <div>
                    <p className="font-display text-lg font-bold leading-tight">
                      Question {i + 1}
                    </p>
                    <p className="text-xs font-semibold uppercase tracking-wide text-moss">
                      {q.marks} marks
                    </p>
                  </div>
                </div>
                <TtsButton text={q.text} label="Listen to question" />
              </div>

              <p className="mt-4 text-lg font-medium leading-relaxed">{q.text}</p>

              <label htmlFor={`answer-${q.id}`} className="mt-5 block text-xs font-bold uppercase tracking-[0.12em] text-moss">
                Your answer
              </label>
              <div className="relative">
                {/*
                  Dictation-friendly target: a standard controlled textarea that
                  accepts text from ANY source — manual typing, the built-in mic,
                  or system-level dictation (Wispr Flow on Windows, Win+H, etc.)
                  which types into the focused field via the OS.
                    • onChange fires for keystrokes, insertText and paste alike
                      → React state → debounced autosave (idempotent upsert).
                    • The value is never transformed, so the OS-controlled cursor
                      is preserved and existing text is never overwritten.
                    • autoComplete off so the browser never interferes with
                      fast synthetic input.
                */}
                <textarea
                  id={`answer-${q.id}`}
                  value={value}
                  onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                  onFocus={() => markActive(q.id)}
                  autoComplete="off"
                  placeholder="Click here, then tap the mic, press V, dictate with Wispr Flow / Windows voice typing, or just type…"
                  rows={4}
                  className="mt-2 w-full resize-y rounded-xl border-2 border-ink bg-paper p-4 text-lg leading-relaxed shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
                />
              </div>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div className="flex flex-wrap items-end gap-3">
                  <Recorder
                    onTranscribed={handleTranscribed(q.id)}
                    onBusyChange={(busy) =>
                      setVoiceBusy((b) => ({ ...b, [q.id]: busy }))
                    }
                    beforeText={(answers[q.id] ?? "").slice(-400)}
                    dictionary={[d.exam.subject]}
                    control={controlBucketsRef.current[q.id] ??= { current: null }}
                  />
                  <span className="mb-1 flex items-center gap-1.5 text-xs font-bold text-moss">
                    or press
                    <kbd className="rounded border border-ink/50 bg-cream px-1.5 font-mono">V</kbd>
                  </span>
                </div>
                <span
                  className="text-xs font-semibold text-moss"
                  aria-live="polite"
                >
                  {st === "saving" && "Saving…"}
                  {st === "saved" && "✓ Saved"}
                  {st === "error" && (
                    <span className="text-danger">✗ Not saved — try again</span>
                  )}
                </span>
              </div>
            </section>
          );
        })}

        <div className="rounded-xl border-2 border-ink bg-ink p-6 text-card sm:p-7">
          <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
            <div>
              <p className="font-display text-xl font-bold">
                {answeredCount}/{d.questions.length} answers written · {totalMarks} marks total
              </p>
              <p className="mt-1 text-sm text-card/70">
                {submitError ? (
                  <span role="alert" className="font-semibold text-sun">
                    {submitError}
                  </span>
                ) : anyVoiceBusy ? (
                  "Please wait for your voice answer to finish turning into text."
                ) : (
                  "Your answers save automatically. When you are ready, review and submit."
                )}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setView("review")}
              disabled={submitting || anyVoiceBusy}
              className="h-14 rounded-xl border-2 border-card bg-clay px-7 font-display text-lg font-bold text-card shadow-[0_3px_0_0_#000] transition hover:bg-clay-deep active:translate-y-[2px] active:shadow-none disabled:opacity-40"
            >
              Review &amp; submit →
            </button>
          </div>
        </div>
      </div>
    </main>
  );
}
