"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import TtsButton from "@/components/TtsButton";
import { Badge, Logo, UnmuteMark } from "@/components/ui";

interface ExamInfo {
  id: string;
  title: string;
  subject: string;
  instructions: string;
  durationMinutes: number;
  accessCode: string;
  questions: { id: string; text: string; marks: number }[];
}

const NAME_KEY = "unmute_name";
const RESUME_KEY = "unmute_attempt";

export default function ExamStartPage() {
  const params = useParams<{ code: string }>();
  const code = (params?.code ?? "").toUpperCase();
  const router = useRouter();

  const [exam, setExam] = useState<ExamInfo | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [starting, setStarting] = useState(false);
  const [resumeAttemptId, setResumeAttemptId] = useState<string | null>(null);

  useEffect(() => {
    setName(window.localStorage.getItem(NAME_KEY) ?? "");
    try {
      const raw = window.localStorage.getItem(RESUME_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { code?: string; attemptId?: string };
        if (saved.code?.toUpperCase() === code && saved.attemptId) {
          setResumeAttemptId(saved.attemptId);
        }
      }
    } catch {
      /* ignore storage errors */
    }
  }, [code]);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/exams/by-code?code=${encodeURIComponent(code)}`);
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.exam) {
        setError(data?.error ?? "This exam code is not valid, or the exam is not open yet.");
        return;
      }
      setExam({ ...data.exam, questions: data.questions });
    } catch {
      setError("Could not reach the server. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, [code]);

  useEffect(() => {
    if (code) void load();
  }, [code, load]);

  const begin = async (resumeId?: string) => {
    if (resumeId) {
      router.push(`/take/${resumeId}`);
      return;
    }
    const trimmed = name.trim();
    if (!trimmed || !exam) return;
    setStarting(true);
    try {
      const res = await fetch("/api/attempts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ examId: exam.id, studentName: trimmed }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.attempt?.id) {
        setError(data?.error ?? "Could not start the exam. Please try again.");
        setStarting(false);
        return;
      }
      window.localStorage.setItem(NAME_KEY, trimmed);
      window.localStorage.setItem(
        RESUME_KEY,
        JSON.stringify({ code, attemptId: data.attempt.id })
      );
      router.push(`/take/${data.attempt.id}`);
    } catch {
      setError("Could not reach the server. Please check your connection.");
      setStarting(false);
    }
  };

  const totalMarks = exam?.questions.reduce((s, q) => s + q.marks, 0) ?? 0;

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6">
      <div className="mb-8 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-moss hover:text-ink">
          ← Back to UNMUTE
        </Link>
        <Logo compact />
      </div>

      <div className="rise rounded-xl border-2 border-ink bg-card p-6 shadow-lift sm:p-8">
        {loading ? (
          <div className="flex items-center gap-4 py-8">
            <UnmuteMark className="text-clay" />
            <p className="font-semibold text-moss">Finding your exam…</p>
          </div>
        ) : error ? (
          <div className="py-6">
            <p className="font-display text-2xl font-bold text-danger">{error}</p>
            <p className="mt-3 text-moss">
              Check the code with your teacher, or go back and try again.
            </p>
            <Link
              href="/"
              className="mt-6 inline-block rounded-lg border-2 border-ink bg-pine px-4 py-2 font-semibold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none"
            >
              Back to start
            </Link>
          </div>
        ) : exam ? (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="pine">{exam.subject}</Badge>
              <Badge tone="sand">Code {exam.accessCode}</Badge>
              {exam.durationMinutes > 0 && (
                <Badge tone="clay">{exam.durationMinutes} minutes</Badge>
              )}
            </div>
            <h1 className="mt-4 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">
              {exam.title}
            </h1>
            <p className="mt-3 text-moss">
              {exam.questions.length} questions · {totalMarks} marks ·{" "}
              {exam.durationMinutes > 0
                ? `about ${exam.durationMinutes} minutes`
                : "untimed"}
            </p>

            {exam.instructions && (
              <div className="mt-5 rounded-lg border-2 border-ink/15 bg-cream p-4">
                <div className="mb-2 flex items-center gap-3">
                  <span className="text-xs font-bold uppercase tracking-[0.14em] text-moss">
                    Instructions
                  </span>
                  <TtsButton text={exam.instructions} label="Listen to instructions" />
                </div>
                <p className="leading-relaxed">{exam.instructions}</p>
              </div>
            )}

            <div className="mt-6 rounded-lg border-2 border-dashed border-ink/25 bg-paper p-4 text-sm leading-relaxed text-moss">
              <strong className="font-display text-ink">Good to know:</strong>{" "}
              you can answer by <strong>speaking</strong> (tap the microphone) or
              by typing. Every answer is <strong>saved automatically</strong>.
              If you have to close this page, come back with the same code and
              continue right where you left off — on this device.
            </div>

            <div className="mt-6">
              <label
                htmlFor="student-name"
                className="mb-2 block text-sm font-bold uppercase tracking-[0.12em] text-moss"
              >
                Your full name
              </label>
              <input
                id="student-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ananya Sharma"
                autoComplete="name"
                className="h-14 w-full rounded-xl border-2 border-ink bg-card px-4 text-lg shadow-block focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
              />
            </div>

            {error && (
              <p role="alert" className="mt-4 rounded-lg border-2 border-danger bg-danger-tint px-4 py-2 font-semibold text-danger">
                {error}
              </p>
            )}

            <div className="mt-6 flex flex-col gap-3 sm:flex-row">
              {resumeAttemptId ? (
                <button
                  type="button"
                  onClick={() => void begin(resumeAttemptId)}
                  className="h-14 flex-1 rounded-xl border-2 border-ink bg-pine font-display text-lg font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none"
                >
                  Resume my exam →
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => void begin()}
                  disabled={!name.trim() || starting}
                  className="h-14 flex-1 rounded-xl border-2 border-ink bg-pine font-display text-lg font-bold text-card shadow-block transition hover:bg-pine-deep active:translate-y-[2px] active:shadow-none disabled:opacity-40"
                >
                  {starting ? "Starting…" : "Start exam →"}
                </button>
              )}
              {resumeAttemptId && (
                <button
                  type="button"
                  onClick={() => void begin()}
                  disabled={!name.trim() || starting}
                  className="h-14 rounded-xl border-2 border-ink bg-card px-5 font-semibold shadow-block transition hover:bg-cream active:translate-y-[2px] active:shadow-none disabled:opacity-40"
                >
                  Start fresh
                </button>
              )}
            </div>
          </>
        ) : null}
      </div>
    </main>
  );
}
