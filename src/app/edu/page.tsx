"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import TtsButton from "@/components/TtsButton";
import ThemeToggle from "@/components/ThemeToggle";
import { Badge, Logo, UnmuteMark } from "@/components/ui";

type Tab = "lessons" | "practice" | "progress";

interface Lesson {
  id: string;
  title: string;
  subject: string;
  gradeBand: string;
  content: string;
  audio?: string | null;
  createdAt: string;
}

interface Pq {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  lessonTitle: string | null;
}

interface Progress {
  lessons: { title: string; subject: string; completedAt: string }[];
  practice: {
    total: number;
    correct: number;
    recent: { question: string; isCorrect: boolean; attemptedAt: string }[];
  };
}

const NAME_KEY = "unmute_name";
const btnPrimary =
  "rounded-lg border-2 border-ink bg-pine px-5 py-3 font-display font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none disabled:opacity-40";

export default function EduPage() {
  const [tab, setTab] = useState<Tab>("lessons");
  const [name, setName] = useState("Student");

  useEffect(() => {
    setName(window.localStorage.getItem(NAME_KEY) ?? "Student");
  }, []);

  const setNameSafe = (v: string) => {
    const clean = v.trim() || "Student";
    setName(clean);
    window.localStorage.setItem(NAME_KEY, clean);
  };

  return (
    <main>
      <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Back to UNMUTE home">
              <Logo compact />
            </Link>
            <Badge tone="pine">UNMUTE EDU</Badge>
          </div>
          <div className="flex items-center gap-2">
            <label htmlFor="edu-name" className="text-xs font-bold uppercase tracking-wide text-moss">
              I am
            </label>
            <input
              id="edu-name"
              value={name}
              onChange={(e) => setNameSafe(e.target.value)}
              className="h-10 w-40 rounded-lg border-2 border-ink bg-card px-3 font-semibold shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
            />
            <ThemeToggle />
          </div>
        </div>
      </header>

      <section className="border-b-2 border-ink bg-pine-tint">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-4 px-4 py-6 sm:px-6">
          <div>
            <h1 className="font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              Learn your way.
            </h1>
            <p className="mt-1 max-w-xl text-moss">
              Lessons you can <strong>read or listen to</strong>, practice
              questions with instant feedback, and your progress saved.
            </p>
          </div>
          <UnmuteMark className="hidden sm:inline-flex text-pine" />
        </div>
      </section>

      <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6">
        <div className="mb-6 flex gap-2" role="tablist" aria-label="UNMUTE EDU sections">
          {(
            [
              ["lessons", "Lessons"],
              ["practice", "Practice"],
              ["progress", "My progress"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={`rounded-lg border-2 border-ink px-4 py-2 font-bold shadow-block-sm transition active:translate-y-[1px] active:shadow-none ${
                tab === t ? "bg-ink text-card" : "bg-card hover:bg-cream"
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {tab === "lessons" && <LessonsTab name={name} />}
        {tab === "practice" && <PracticeTab name={name} />}
        {tab === "progress" && <ProgressTab name={name} />}
      </div>
    </main>
  );
}

/* ================= LESSONS ================= */

function LessonsTab({ name }: { name: string }) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/lessons");
      const d = await res.json();
      setLessons(d.lessons);
    } catch {
      setError("Could not reach the server.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const open = lessons?.find((l) => l.id === openId) ?? null;

  if (open) {
    return <LessonView lesson={open} name={name} onBack={() => setOpenId(null)} />;
  }

  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!lessons) return <p className="text-moss">Loading lessons…</p>;

  if (lessons.length === 0) {
    return (
      <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
        <p className="font-display text-xl font-bold">No lessons yet</p>
        <p className="mt-2 text-moss">
          Your teacher will add accessible lessons here soon. Meanwhile, try the
          practice questions!
        </p>
      </div>
    );
  }

  return (
    <ul className="grid gap-4 sm:grid-cols-2">
      {lessons.map((l, i) => (
        <li key={l.id} className="rise" style={{ animationDelay: `${i * 0.05}s` }}>
          <button
            onClick={() => setOpenId(l.id)}
            className="group h-full w-full rounded-xl border-2 border-ink bg-card p-5 text-left shadow-block transition hover:-translate-y-1 hover:shadow-lift"
          >
            <div className="flex flex-wrap gap-2">
              <Badge tone="pine">{l.subject}</Badge>
              <Badge tone="sand">{l.gradeBand}</Badge>
            </div>
            <h2 className="mt-3 font-display text-xl font-bold leading-snug">
              {l.title}
            </h2>
            <p className="mt-2 line-clamp-3 text-sm leading-relaxed text-moss">
              {l.content.replace(/\n+/g, " ")}
            </p>
            <span className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-pine transition group-hover:gap-3">
              Read &amp; listen <span aria-hidden>→</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

function LessonView({
  lesson,
  name,
  onBack,
}: {
  lesson: Lesson;
  name: string;
  onBack: () => void;
}) {
  const [completed, setCompleted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const paragraphs = useMemo(
    () =>
      lesson.content
        .split(/\n\s*\n/)
        .map((p) => p.trim())
        .filter(Boolean),
    [lesson.content]
  );

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/lessons/${lesson.id}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ studentName: name, action: "read" }),
    }).catch(() => {
      if (!cancelled) setError("Progress could not be recorded right now.");
    });
    return () => {
      cancelled = true;
    };
  }, [lesson.id, name]);

  const complete = async () => {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/lessons/${lesson.id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ studentName: name, action: "complete" }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not record your progress.");
        return;
      }
      setCompleted(true);
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rise space-y-5">
      <button onClick={onBack} className="text-sm font-semibold text-moss hover:text-ink">
        ← All lessons
      </button>
      <article className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift sm:p-8">
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone="pine">{lesson.subject}</Badge>
          <Badge tone="sand">{lesson.gradeBand}</Badge>
        </div>
        <h1 className="mt-3 font-display text-3xl font-extrabold leading-tight sm:text-4xl">
          {lesson.title}
        </h1>
        <div className="mt-4 flex flex-wrap items-center gap-3">
          <TtsButton text={lesson.content} label="▶ Listen to this lesson" />
          <span className="text-sm text-moss">
            or read it below — whichever is easier for you
          </span>
        </div>
        {lesson.audio && (
          <div className="mt-4 rounded-xl border-2 border-ink bg-sun-tint p-4">
            <p className="text-xs font-bold uppercase tracking-wide">
              Teacher&apos;s voice recording
            </p>
            <audio controls src={lesson.audio} className="mt-2 w-full" />
          </div>
        )}
        <div className="mt-6 space-y-4 text-lg leading-relaxed">
          {paragraphs.map((p, i) => (
            <p key={i} className={i === 0 ? "font-medium" : ""}>
              {p}
            </p>
          ))}
        </div>
        <div className="mt-8 rounded-xl border-2 border-ink bg-pine-tint p-5">
          {completed ? (
            <p className="font-display text-xl font-bold text-pine-deep">
              ✓ Lesson completed — great work! It is saved in your progress.
            </p>
          ) : (
            <>
              <p className="font-semibold">Finished reading or listening?</p>
              {error && (
                <p role="alert" className="mt-2 text-sm font-semibold text-danger">
                  {error}
                </p>
              )}
              <button
                onClick={() => void complete()}
                disabled={busy}
                className={`${btnPrimary} mt-3`}
              >
                {busy ? "Saving…" : "Mark lesson complete ✓"}
              </button>
            </>
          )}
        </div>
      </article>
    </div>
  );
}

/* ================= PRACTICE ================= */

function PracticeTab({ name }: { name: string }) {
  const [questions, setQuestions] = useState<Pq[] | null>(null);
  const [filter, setFilter] = useState("all");
  const [session, setSession] = useState<{
    items: Pq[];
    idx: number;
    picked: number | null;
    results: boolean[];
  } | null>(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/practice");
      const d = await res.json();
      setQuestions(d.questions);
    } catch {
      setError("Could not reach the server.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const lessonTitles = useMemo(() => {
    const set = new Set<string>();
    for (const q of questions ?? []) if (q.lessonTitle) set.add(q.lessonTitle);
    return [...set];
  }, [questions]);

  if (!session) {
    const filtered = (questions ?? []).filter(
      (q) => filter === "all" || q.lessonTitle === filter
    );
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="pq-filter" className="text-sm font-bold uppercase tracking-wide text-moss">
            Practice from
          </label>
          <select
            id="pq-filter"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-lg border-2 border-ink bg-card px-3 py-2 font-semibold shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
          >
            <option value="all">Everything</option>
            {lessonTitles.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </select>
        </div>

        {error && <p role="alert" className="font-semibold text-danger">{error}</p>}
        {questions === null ? (
          <p className="text-moss">Loading questions…</p>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
            <p className="font-display text-xl font-bold">
              No practice questions here yet
            </p>
            <p className="mt-2 text-moss">
              Your teacher is adding them. Check back soon!
            </p>
          </div>
        ) : (
          <div className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift">
            <h2 className="font-display text-2xl font-bold">
              {filtered.length} question{filtered.length === 1 ? "" : "s"} ready
            </h2>
            <p className="mt-2 max-w-xl leading-relaxed text-moss">
              Answer with your finger or voice. You get the right answer and an
              explanation right after each question — no waiting, no penalty.
            </p>
            <button
              className={`${btnPrimary} mt-5`}
              onClick={() =>
                setSession({ items: filtered, idx: 0, picked: null, results: [] })
              }
            >
              Start practicing →
            </button>
          </div>
        )}
      </div>
    );
  }

  const q = session.items[session.idx];
  const answered = session.picked !== null;
  const wasCorrect = answered ? session.picked === q.correctIndex : false;
  const done = session.idx >= session.items.length;
  const score = session.results.filter(Boolean).length;

  if (done) {
    const pct = Math.round((score / session.items.length) * 100);
    return (
      <div className="rise rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
        <div className="mx-auto flex h-20 w-20 items-center justify-center rounded-full border-2 border-ink bg-sun">
          <span className="font-display text-2xl font-extrabold">
            {score}/{session.items.length}
          </span>
        </div>
        <h2 className="mt-5 font-display text-3xl font-extrabold">
          {pct === 100
            ? "Perfect score!"
            : pct >= 60
              ? "Well done!"
              : "Good effort — practice makes progress!"}
        </h2>
        <p className="mt-2 text-moss">
          You got {score} out of {session.items.length} right
          {name.trim() !== "Student" ? ` — saved for ${name}` : ""}.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <button
            className={btnPrimary}
            onClick={() =>
              setSession({ items: session.items, idx: 0, picked: null, results: [] })
            }
          >
            Practice again
          </button>
          <button
            className="rounded-lg border-2 border-ink bg-card px-5 py-3 font-semibold shadow-block-sm active:translate-y-[1px] active:shadow-none"
            onClick={() => setSession(null)}
          >
            Choose another set
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="rise space-y-4" key={q.id}>
      <div className="flex items-center justify-between text-sm font-semibold text-moss">
        <span>
          Question {session.idx + 1} of {session.items.length}
          {q.lessonTitle ? ` · ${q.lessonTitle}` : ""}
        </span>
        <span>
          Score: <strong className="text-ink">{score}</strong>
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full border border-ink/30 bg-cream">
        <div
          className="h-full bg-pine transition-all duration-300"
          style={{ width: `${(session.idx / session.items.length) * 100}%` }}
        />
      </div>

      <div className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h2 className="max-w-2xl font-display text-2xl font-bold leading-snug">
            {q.text}
          </h2>
          <TtsButton text={q.text} label="Listen" />
        </div>
        <div className="mt-5 grid gap-3">
          {q.options.map((opt, i) => {
            const isPicked = session.picked === i;
            const isCorrect = i === q.correctIndex;
            let cls = "border-ink/30 bg-card hover:bg-cream";
            if (answered) {
              if (isCorrect) cls = "border-pine bg-pine-tint";
              else if (isPicked) cls = "border-danger bg-danger-tint";
              else cls = "border-ink/20 bg-card opacity-70";
            }
            return (
              <button
                key={i}
                disabled={answered}
                onClick={() => void pick(i)}
                className={`flex items-center gap-3 rounded-xl border-2 px-4 py-3.5 text-left text-lg font-medium shadow-block-sm transition active:translate-y-[1px] active:shadow-none disabled:cursor-default ${cls}`}
              >
                <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-paper font-display font-bold">
                  {String.fromCharCode(65 + i)}
                </span>
                {opt}
                {answered && isCorrect && (
                  <span className="ml-auto font-bold text-pine-deep" aria-label="correct answer">
                    ✓
                  </span>
                )}
                {answered && isPicked && !isCorrect && (
                  <span className="ml-auto font-bold text-danger" aria-label="your answer">
                    ✗
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {answered && (
          <div
            role="status"
            className={`rise mt-5 rounded-xl border-2 border-ink p-4 ${
              wasCorrect ? "bg-pine-tint" : "bg-sun-tint"
            }`}
          >
            <p className="font-display text-lg font-bold">
              {wasCorrect
                ? "Correct — well done!"
                : `Not quite. The answer is ${String.fromCharCode(65 + q.correctIndex)}.`}
            </p>
            {q.explanation && (
              <p className="mt-1 leading-relaxed">{q.explanation}</p>
            )}
            <button
              className={`${btnPrimary} mt-4`}
              onClick={() =>
                setSession((s) =>
                  s
                    ? {
                        ...s,
                        idx: s.idx + 1,
                        picked: null,
                        results: [...s.results, wasCorrect],
                      }
                    : s
                )
              }
            >
              {session.idx + 1 === session.items.length
                ? "See my score →"
                : "Next question →"}
            </button>
          </div>
        )}
      </div>
    </div>
  );

  async function pick(i: number) {
    if (session?.picked !== null) return;
    const res = await fetch("/api/practice/attempt", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        questionId: q.id,
        studentName: name,
        selectedIndex: i,
      }),
    }).catch(() => null);
    // Record optimistically; server result only used for logging.
    if (res) void res.json().catch(() => null);
    setSession((s) => (s ? { ...s, picked: i } : s));
  }
}

/* ================= PROGRESS ================= */

function ProgressTab({ name }: { name: string }) {
  const [data, setData] = useState<Progress | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(
          `/api/edu/progress?name=${encodeURIComponent(name)}`
        );
        if (!res.ok) throw new Error("bad");
        setData(await res.json());
      } catch {
        setError("Could not load your progress.");
      }
    })();
  }, [name]);

  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading your progress…</p>;

  const pct =
    data.practice.total > 0
      ? Math.round((data.practice.correct / data.practice.total) * 100)
      : 0;

  return (
    <div className="space-y-5">
      <h2 className="font-display text-2xl font-bold">
        My progress, {name}
      </h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
          <p className="text-xs font-bold uppercase tracking-wide text-moss">
            Lessons completed
          </p>
          <p className="mt-1 font-display text-4xl font-extrabold">
            {data.lessons.length}
          </p>
        </div>
        <div className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
          <div className="flex items-baseline justify-between">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">
              Practice accuracy
            </p>
            <p className="text-sm font-semibold text-moss">
              {data.practice.correct}/{data.practice.total}
            </p>
          </div>
          <p className="mt-1 font-display text-4xl font-extrabold">{pct}%</p>
          <div className="mt-3 h-3 overflow-hidden rounded-full border border-ink/40 bg-cream">
            <div
              className="h-full bg-pine transition-all duration-500"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {data.lessons.length > 0 && (
        <div className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-moss">
            Completed lessons
          </p>
          <ul className="space-y-2">
            {data.lessons.map((l) => (
              <li key={l.title} className="flex items-center justify-between gap-3">
                <span className="font-medium">
                  ✓ {l.title}{" "}
                  <span className="text-sm text-moss">· {l.subject}</span>
                </span>
                <span className="text-xs text-moss">
                  {new Date(l.completedAt).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {data.practice.recent.length > 0 ? (
        <div className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-moss">
            Recent practice
          </p>
          <ul className="space-y-2">
            {data.practice.recent.map((p, i) => (
              <li key={i} className="flex items-start gap-2 text-sm">
                <span
                  className={`mt-0.5 font-bold ${p.isCorrect ? "text-pine-deep" : "text-danger"}`}
                >
                  {p.isCorrect ? "✓" : "✗"}
                </span>
                <span className="line-clamp-1">{p.question}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : (
        data.lessons.length === 0 && (
          <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-8 text-center">
            <p className="font-display text-lg font-bold">
              Nothing here yet, {name}
            </p>
            <p className="mt-1 text-sm text-moss">
              Complete a lesson or try some practice questions — your progress
              will appear here.
            </p>
          </div>
        )
      )}
    </div>
  );
}
