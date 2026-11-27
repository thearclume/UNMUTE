"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import DictateButton from "@/components/DictateButton";
import ThemeToggle from "@/components/ThemeToggle";
import { pickRecordingMime } from "@/lib/audio";
import { Badge, Logo } from "@/components/ui";

/* ---------------- types ---------------- */

interface ExamQuestion {
  id: string;
  text: string;
  marks: number;
  orderIndex: number;
}

interface Exam {
  id: string;
  title: string;
  subject: string;
  durationMinutes: number;
  instructions: string;
  accessCode: string;
  status: "draft" | "active" | "closed";
  createdAt: string;
  isPlatform: boolean;
  questionCount: number;
  totalMarks: number;
  questions: ExamQuestion[];
  submissions: number;
  inProgress: number;
  submitted: number;
  graded: number;
}

interface SubmissionRow {
  id: string;
  examId: string;
  studentName: string;
  status: "in_progress" | "submitted" | "graded";
  startedAt: string;
  submittedAt: string | null;
  totalScore: number | null;
  examTitle: string;
  examSubject: string;
}

interface SubmissionDetail {
  attempt: {
    studentName: string;
    status: string;
    submittedAt: string | null;
    totalScore: number | null;
    overallFeedback: string | null;
  };
  exam: { title: string; subject: string; accessCode: string } | null;
  questions: {
    id: string;
    text: string;
    marks: number;
    orderIndex: number;
    answer: string;
    grade: { marksAwarded: number; feedback: string } | null;
  }[];
}

interface Lesson {
  id: string;
  title: string;
  subject: string;
  gradeBand: string;
  content: string;
  audio: string | null;
  status: "draft" | "published";
  isPlatform: boolean;
  createdAt: string;
}

interface PracticeRow {
  id: string;
  text: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  lessonTitle: string | null;
  isPlatform: boolean;
}

interface OverviewData {
  teacher: { id: string; name: string; email: string | null };
  counts: {
    exams: { draft: number; active: number; closed: number; total: number };
    pendingEvaluation: number;
    publishedResults: number;
    students: number;
    ownLessons: number;
    platformLessons: number;
  };
}

interface ClassReport {
  exam: { id: string; title: string; subject: string; accessCode: string; status: string; durationMinutes: number };
  rows: { attemptId: string; studentName: string; status: string; submittedAt: string | null; totalScore: number | null }[];
  stats: { totalAttempts: number; submitted: number; graded: number; averageScore: number | null; highestScore: number | null; lowestScore: number | null };
}

interface StudentReport {
  studentName: string;
  exam: { title: string; subject: string; accessCode: string; status: string; totalMarks: number };
  attempt: { status: string; submittedAt: string | null; totalScore: number | null; overallFeedback: string | null };
  questions: { number: number; text: string; marks: number; answer: string; marksAwarded: number | null; feedback: string }[];
}

type Tab = "overview" | "exams" | "submissions" | "reports" | "edu";

/* ---------------- auth helpers ---------------- */

const TOKEN_KEY = "unmute_teacher_token";

function getToken(): string {
  try {
    return localStorage.getItem(TOKEN_KEY) ?? "";
  } catch {
    return "";
  }
}
function setToken(t: string) {
  try {
    localStorage.setItem(TOKEN_KEY, t);
  } catch {
    /* ignore */
  }
}
function clearToken() {
  try {
    localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* ignore */
  }
}

/** API helper that attaches the teacher session token; 401 → expire session. */
function useApi(onExpired: () => void) {
  return useCallback(
    async (path: string, init?: RequestInit) => {
      const token = getToken();
      const res = await fetch(path, {
        ...init,
        headers: {
          "Content-Type": "application/json",
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
          ...(init?.headers ?? {}),
        },
      });
      if (res.status === 401) onExpired();
      return res;
    },
    [onExpired]
  );
}

function download(filename: string, text: string, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

const inputCls =
  "w-full rounded-lg border-2 border-ink bg-card px-3 py-2.5 shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay";
const btnPrimary =
  "rounded-lg border-2 border-ink bg-pine px-4 py-2.5 font-semibold text-card shadow-block-sm transition hover:bg-pine-deep active:translate-y-[1px] active:shadow-none disabled:opacity-40";
const btnGhost =
  "rounded-lg border-2 border-ink bg-card px-4 py-2.5 font-semibold shadow-block-sm transition hover:bg-cream active:translate-y-[1px] active:shadow-none disabled:opacity-40";
const btnDanger =
  "rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none";

const statusBadge = (s: string) =>
  s === "active" || s === "published" ? (
    <Badge tone="pine">{s === "active" ? "Active" : "Published"}</Badge>
  ) : s === "closed" ? (
    <Badge tone="clay">Closed</Badge>
  ) : (
    <Badge tone="sand">{s === "draft" ? "Draft" : s}</Badge>
  );

/* ---------------- page shell ---------------- */

export default function TeacherPage() {
  const [ready, setReady] = useState(false);
  const [authed, setAuthed] = useState(false);

  const verifyCode = useCallback(async (code: string) => {
    try {
      const res = await fetch("/api/teachers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code }),
      });
      const d = await res.json().catch(() => null);
      return !!(res.ok && d?.ok);
    } catch {
      // Offline: let the dashboard APIs (401 -> expire) handle it.
      return true;
    }
  }, []);

  useEffect(() => {
    (async () => {
      const stored = getToken();
      if (stored && (await verifyCode(stored))) setAuthed(true);
      setReady(true);
    })();
  }, [verifyCode]);

  if (!ready)
    return (
      <main className="flex min-h-screen items-center justify-center">
        <p className="font-semibold text-moss">Loading…</p>
      </main>
    );

  if (!authed) return <CodeGate onAuth={() => setAuthed(true)} />;
  return (
    <Dashboard
      onLock={() => {
        clearToken();
        setAuthed(false);
      }}
    />
  );
}

/* ---------------- demo code gate ---------------- */

function CodeGate({ onAuth }: { onAuth: () => void }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/teachers/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: code.trim() }),
      });
      const d = await res.json().catch(() => null);
      if (res.ok && d?.ok) {
        setToken(code.trim());
        onAuth();
        return;
      }
      setError(d?.error ?? "That access code is not right. Try again.");
    } catch {
      setError(
        "Could not reach the server. If you just opened UNMUTE, it may still be waking up — wait a few seconds and try again."
      );
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="mx-auto max-w-md px-4 py-12 sm:px-6">
      <div className="mb-8 flex items-center justify-between">
        <Link href="/" className="inline-flex items-center gap-2 text-sm font-semibold text-moss hover:text-ink">
          ← Back to UNMUTE
        </Link>
        <Logo compact />
      </div>
      <div className="rise rounded-xl border-2 border-ink bg-card p-7 shadow-lift">
        <h1 className="font-display text-2xl font-extrabold">Teacher dashboard</h1>
        <p className="mt-1 text-sm text-moss">
          Enter the access code to open the shared teacher workspace — exams,
          submissions, grading and UNMUTE EDU.
        </p>
        <form onSubmit={submit} className="mt-5 space-y-3">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
              Access code
            </label>
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="Access code"
              autoComplete="off"
              autoFocus
              className={`${inputCls} h-12 font-mono tracking-[0.2em]`}
            />
          </div>
          {error && (
            <p role="alert" className="rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={busy || !code.trim()} className={`${btnPrimary} h-12 w-full font-display text-lg`}>
            {busy ? "…" : "Open dashboard"}
          </button>
        </form>
        <p className="mt-4 text-xs text-moss">
          Public demo code:{" "}
          <button
            type="button"
            onClick={() => setCode("TEACHER")}
            className="rounded border border-ink/40 bg-cream px-1.5 py-0.5 font-mono font-bold text-ink"
            title="Click to fill the code"
          >
            TEACHER
          </button>{" "}
          — tap it to fill, then open the dashboard.
        </p>
      </div>
    </main>
  );
}

function Dashboard({ onLock }: { onLock: () => void }) {
  const [tab, setTab] = useState<Tab>("overview");

  return (
    <main>
      <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper/95 backdrop-blur-sm">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link href="/" aria-label="Back to UNMUTE home">
              <Logo compact />
            </Link>
            <div>
              <p className="font-display font-bold leading-tight">Teacher dashboard</p>
              <p className="text-xs font-semibold text-moss">Demo access · shared workspace</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={onLock} className={btnGhost} title="Forget the code on this device">
              Lock
            </button>
          </div>
        </div>
        <div className="mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 pb-3 sm:px-6">
          {(
            [
              ["overview", "Overview"],
              ["exams", "Exams"],
              ["submissions", "Submissions"],
              ["reports", "Reports"],
              ["edu", "UNMUTE EDU"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
            <button
              key={t}
              onClick={() => setTab(t)}
              aria-pressed={tab === t}
              className={`shrink-0 rounded-lg border-2 border-ink px-3.5 py-1.5 text-sm font-bold shadow-block-sm transition active:translate-y-[1px] active:shadow-none ${
                tab === t ? "bg-ink text-card" : "bg-card hover:bg-cream"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      <div className="mx-auto max-w-5xl px-4 py-8 sm:px-6">
        {tab === "overview" && <OverviewTab api={useApi(onLock)} />}
        {tab === "exams" && <ExamsTab api={useApi(onLock)} />}
        {tab === "submissions" && <SubmissionsTab api={useApi(onLock)} />}
        {tab === "reports" && <ReportsTab api={useApi(onLock)} />}
        {tab === "edu" && <EduTab api={useApi(onLock)} />}
      </div>
    </main>
  );
}

type Api = (path: string, init?: RequestInit) => Promise<Response>;

/* ---------------- overview ---------------- */

function OverviewTab({ api }: { api: Api }) {
  const [data, setData] = useState<OverviewData | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await api("/api/teachers/overview");
        if (!res.ok) throw new Error();
        setData(await res.json());
      } catch {
        setError("Could not load your overview.");
      }
    })();
  }, [api]);

  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading…</p>;

  const c = data.counts;
  const tiles: [string, string, string][] = [
    ["Exams", `${c.exams.total}`, `${c.exams.active} active · ${c.exams.draft} draft · ${c.exams.closed} closed`],
    ["Pending evaluation", `${c.pendingEvaluation}`, "submitted, awaiting marks"],
    ["Published results", `${c.publishedResults}`, "graded with feedback"],
    ["Students", `${c.students}`, "across your exams"],
    ["Your lessons", `${c.ownLessons}`, `+ ${c.platformLessons} platform lessons`],
  ];

  return (
    <div className="space-y-6">
      <h1 className="font-display text-3xl font-extrabold">
        Welcome, {data.teacher.name.split(" ")[0]}
      </h1>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
        {tiles.map(([label, value, sub], i) => (
          <div
            key={label}
            className="rise rounded-xl border-2 border-ink bg-card p-4 shadow-block"
            style={{ animationDelay: `${i * 0.04}s` }}
          >
            <p className="text-xs font-bold uppercase tracking-wide text-moss">{label}</p>
            <p className="mt-1 font-display text-4xl font-extrabold">{value}</p>
            <p className="mt-1 text-xs text-moss">{sub}</p>
          </div>
        ))}
      </div>
      <p className="rounded-xl border-2 border-ink bg-pine-tint p-4 text-sm leading-relaxed">
        <strong className="font-display">Your data is private:</strong> you see and
        manage only your own exams, lessons and student records. Content created
        before accounts existed is marked <Badge tone="clay">Platform</Badge> and is
        visible to all teachers, but only its creator (or admin) can change it.
      </p>
    </div>
  );
}

/* ---------------- exams ---------------- */

function ExamsTab({ api }: { api: Api }) {
  const [exams, setExams] = useState<Exam[] | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [editing, setEditing] = useState<Exam | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api("/api/exams");
      if (res.ok) setExams((await res.json()).exams);
    } catch {
      setExams([]);
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  const setAction = async (id: string, action: string) => {
    setNote(null);
    const res = await api(`/api/exams/${id}/publish`, {
      method: "POST",
      body: JSON.stringify({ action }),
    });
    const d = await res.json().catch(() => null);
    if (!res.ok) setNote({ ok: false, text: d?.error ?? "Action failed." });
    else setNote({ ok: true, text: d?.exam?.status === "active" ? `Published — share code ${d.exam.accessCode}` : `Exam is now ${d?.exam?.status}.` });
    void load();
  };

  const del = async (id: string) => {
    setNote(null);
    const res = await api(`/api/exams/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => null);
    setConfirmDelete(null);
    if (!res.ok) setNote({ ok: false, text: d?.error ?? "Delete failed." });
    else setNote({ ok: true, text: d?.message ?? "Exam deleted." });
    void load();
  };

  const copyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      /* clipboard unavailable */
    }
  };

  if (!exams) return <p className="text-moss">Loading exams…</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-display text-3xl font-extrabold">Examinations</h1>
        <button className={btnPrimary} onClick={() => setShowCreate((s) => !s)}>
          {showCreate ? "Close form" : "+ New exam"}
        </button>
      </div>

      {note && (
        <p
          role="status"
          className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold ${
            note.ok ? "border-pine bg-pine-tint text-pine-deep" : "border-danger bg-danger-tint text-danger"
          }`}
        >
          {note.text}
        </p>
      )}

      {showCreate && (
        <CreateExamForm
          onDone={() => {
            setShowCreate(false);
            void load();
          }}
        />
      )}
      {editing && (
        <EditExamForm
          exam={editing}
          onDone={() => {
            setEditing(null);
            void load();
          }}
        />
      )}

      {exams.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
          <p className="font-display text-xl font-bold">No exams yet</p>
          <p className="mt-2 text-sm text-moss">
            Create your first exam — it takes about a minute.
          </p>
        </div>
      ) : (
        <ul className="grid gap-4">
          {exams.map((e) => (
            <li key={e.id} className="rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="font-display text-xl font-bold">{e.title}</h3>
                    {statusBadge(e.status)}
                    {e.isPlatform && <Badge tone="sand">Platform</Badge>}
                  </div>
                  <p className="mt-1 text-sm text-moss">
                    {e.subject} · {e.questionCount} questions · {e.totalMarks} marks ·{" "}
                    {e.durationMinutes > 0 ? `${e.durationMinutes} min` : "untimed"} · created{" "}
                    {new Date(e.createdAt).toLocaleDateString()}
                  </p>
                  <p className="mt-1 text-sm text-moss">
                    {e.submissions} submission{e.submissions === 1 ? "" : "s"}
                    {e.inProgress > 0 && ` (${e.inProgress} in progress)`} · {e.submitted} awaiting marks ·{" "}
                    {e.graded} graded
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {e.status === "active" && (
                    <button
                      onClick={() => void copyCode(e.accessCode)}
                      title="Copy access code"
                      className="rounded-lg border-2 border-ink bg-sun px-3 py-1.5 font-mono text-sm font-bold shadow-block-sm active:translate-y-[1px] active:shadow-none"
                    >
                      {e.accessCode} ⧉
                    </button>
                  )}
                </div>
              </div>

              {!e.isPlatform && (
                <div className="mt-4 flex flex-wrap gap-2 border-t border-ink/10 pt-4">
                  <button className={btnGhost} onClick={() => setEditing(e)}>
                    Edit
                  </button>
                  {e.status !== "active" ? (
                    <button className={btnPrimary} onClick={() => void setAction(e.id, "publish")}>
                      {e.status === "closed" ? "Reopen (publish)" : "Publish"}
                    </button>
                  ) : (
                    <button className={btnGhost} onClick={() => void setAction(e.id, "close")}>
                      Close exam
                    </button>
                  )}
                  {e.status === "active" && (
                    <button className={btnGhost} onClick={() => void setAction(e.id, "draft")}>
                      Unpublish
                    </button>
                  )}
                  {confirmDelete === e.id ? (
                    <span className="flex items-center gap-2">
                      <span className="text-sm font-bold text-danger">Delete exam + responses?</span>
                      <button
                        onClick={() => void del(e.id)}
                        className="rounded-md border-2 border-ink bg-danger px-3 py-1.5 text-xs font-bold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none"
                      >
                        Confirm delete
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className={btnGhost}>
                        No
                      </button>
                    </span>
                  ) : (
                    <button className={btnDanger} onClick={() => setConfirmDelete(e.id)}>
                      Delete
                    </button>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
      <p className="text-xs text-moss">
        Every published exam gets its own 6-character access code. Closing an exam
        stops new attempts — students already in progress can still finish.
      </p>
    </div>
  );
}

function QuestionEditor({
  qs,
  setQs,
}: {
  qs: { text: string; marks: number }[];
  setQs: (fn: (prev: { text: string; marks: number }[]) => { text: string; marks: number }[]) => void;
}) {
  const setQ = (i: number, patch: Partial<{ text: string; marks: number }>) =>
    setQs((prev) => prev.map((q, j) => (j === i ? { ...q, ...patch } : q)));
  return (
    <div className="space-y-3">
      {qs.map((q, i) => (
        <div key={i} className="flex items-start gap-3">
          <span className="mt-2.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md border-2 border-ink bg-clay font-display text-sm font-bold text-card">
            {i + 1}
          </span>
          <textarea
            rows={2}
            className={inputCls}
            value={q.text}
            onChange={(e) => setQ(i, { text: e.target.value })}
            placeholder="Type the question…"
          />
          <div className="flex flex-col items-center gap-1">
            <label className="text-[11px] font-bold uppercase text-moss" htmlFor={`em-${i}`}>
              Marks
            </label>
            <input
              id={`em-${i}`}
              type="number"
              min={1}
              max={100}
              className="w-20 rounded-lg border-2 border-ink bg-card px-2 py-1.5 text-center shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
              value={q.marks}
              onChange={(e) => setQ(i, { marks: Number(e.target.value) || 1 })}
            />
            {qs.length > 1 && (
              <button
                type="button"
                onClick={() => setQs((prev) => prev.filter((_, j) => j !== i))}
                className="text-xs font-semibold text-danger hover:underline"
              >
                Remove
              </button>
            )}
          </div>
        </div>
      ))}
      <button
        type="button"
        onClick={() => setQs((prev) => [...prev, { text: "", marks: 5 }])}
        className={btnGhost}
      >
        + Add question
      </button>
    </div>
  );
}

function CreateExamForm({ onDone }: { onDone: () => void }) {
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("General");
  const [durationMinutes, setDuration] = useState(0);
  const [instructions, setInstructions] = useState(
    "Listen to each question carefully. Tap the orange microphone and speak your answer, or type it. You can edit your answer before submitting. Your work is saved automatically."
  );
  const [qs, setQs] = useState<{ text: string; marks: number }[]>([{ text: "", marks: 5 }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    const clean = qs.map((q) => ({ text: q.text.trim(), marks: q.marks })).filter((q) => q.text);
    if (!title.trim() || clean.length === 0) {
      setError("Please add a title and at least one question.");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/exams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim() || "General",
          durationMinutes,
          instructions,
          questions: clean,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not create the exam.");
        return;
      }
      onDone();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rise rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
      <h2 className="font-display text-xl font-bold">Create a new exam</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Title *</label>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Science — Light and Sound" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Subject</label>
          <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
            Time limit (minutes, 0 = untimed)
          </label>
          <input type="number" min={0} max={600} className={inputCls} value={durationMinutes} onChange={(e) => setDuration(Number(e.target.value) || 0)} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
            Details shown to students before the exam
          </label>
          <div className="flex flex-wrap items-start gap-3">
            <textarea rows={2} className={inputCls} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            <DictateButton
              onText={(t) => setInstructions((prev) => (prev ? `${prev} ${t}` : t))}
              label="Dictate"
            />
          </div>
        </div>
      </div>
      <div className="mt-5">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-moss">Questions *</p>
        <QuestionEditor qs={qs} setQs={setQs} />
      </div>
      {error && (
        <p role="alert" className="mt-4 rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="mt-5">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Creating…" : "Create exam (draft)"}
        </button>
      </div>
      <p className="mt-3 text-xs text-moss">
        New exams start as drafts. Publish one to activate its unique access code.
      </p>
    </form>
  );
}

function EditExamForm({ exam, onDone }: { exam: Exam; onDone: () => void }) {
  const [title, setTitle] = useState(exam.title);
  const [subject, setSubject] = useState(exam.subject);
  const [durationMinutes, setDuration] = useState(exam.durationMinutes);
  const [instructions, setInstructions] = useState(exam.instructions);
  const [qs, setQs] = useState<{ text: string; marks: number }[]>(
    exam.questions.map((q) => ({ text: q.text, marks: q.marks }))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const locked = exam.submissions > 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(`/api/exams/${exam.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          subject: subject.trim() || "General",
          durationMinutes,
          instructions,
          ...(locked ? {} : { questions: qs.map((q) => ({ text: q.text.trim(), marks: q.marks })).filter((q) => q.text) }),
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not save changes.");
        return;
      }
      onDone();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rise rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
      <h2 className="font-display text-xl font-bold">Edit: {exam.title}</h2>
      {locked && (
        <p className="mt-3 rounded-lg border-2 border-ink bg-sun-tint px-3 py-2 text-sm">
          This exam already has {exam.submissions} student attempt{exam.submissions === 1 ? "" : "s"} —
          questions are locked to protect saved answers. You can still edit the title,
          subject, time limit and details.
        </p>
      )}
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Title</label>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Subject</label>
          <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} />
        </div>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Time limit</label>
          <input type="number" min={0} max={600} className={inputCls} value={durationMinutes} onChange={(e) => setDuration(Number(e.target.value) || 0)} />
        </div>
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Details / instructions</label>
          <div className="flex flex-wrap items-start gap-3">
            <textarea rows={2} className={inputCls} value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            <DictateButton onText={(t) => setInstructions((prev) => (prev ? `${prev} ${t}` : t))} label="Dictate" />
          </div>
        </div>
      </div>
      {!locked && (
        <div className="mt-5">
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-moss">Questions</p>
          <QuestionEditor qs={qs} setQs={setQs} />
        </div>
      )}
      {error && (
        <p role="alert" className="mt-4 rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="mt-5 flex gap-3">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save changes"}
        </button>
        <button type="button" onClick={onDone} className={btnGhost}>
          Cancel
        </button>
      </div>
    </form>
  );
}

/* ---------------- submissions & grading ---------------- */

function SubmissionsTab({ api }: { api: Api }) {
  const [rows, setRows] = useState<SubmissionRow[] | null>(null);
  const [filter, setFilter] = useState<"all" | "in_progress" | "submitted" | "graded">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api("/api/submissions");
      if (res.ok) setRows((await res.json()).submissions);
    } catch {
      setRows([]);
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  if (openId)
    return (
      <ReviewPanel
        attemptId={openId}
        api={api}
        onBack={() => {
          setOpenId(null);
          void load();
        }}
      />
    );

  if (!rows) return <p className="text-moss">Loading submissions…</p>;
  const filtered = rows.filter((r) => filter === "all" || r.status === filter);

  return (
    <div className="space-y-5">
      <h1 className="font-display text-3xl font-extrabold">Student submissions</h1>
      <div className="flex flex-wrap gap-2">
        {(
          [
            ["all", "All"],
            ["in_progress", "In progress"],
            ["submitted", "Awaiting marks"],
            ["graded", "Graded"],
          ] as const
        ).map(([f, label]) => (
          <button
            key={f}
            onClick={() => setFilter(f)}
            className={`rounded-full border-2 border-ink px-3.5 py-1.5 text-sm font-bold shadow-block-sm transition active:translate-y-[1px] active:shadow-none ${
              filter === f ? "bg-ink text-card" : "bg-card hover:bg-cream"
            }`}
          >
            {label}
          </button>
        ))}
      </div>
      {filtered.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
          <p className="font-display text-lg font-bold">Nothing here yet</p>
          <p className="mt-1 text-sm text-moss">
            Share your exam code with students — attempts appear here in real time.
          </p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {filtered.map((r) => (
            <li key={r.id}>
              <button
                onClick={() => setOpenId(r.id)}
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ink bg-card p-4 text-left shadow-block transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold">{r.studentName}</p>
                  <p className="truncate text-sm text-moss">
                    {r.examTitle}
                    {r.submittedAt
                      ? ` · submitted ${new Date(r.submittedAt).toLocaleString()}`
                      : " · in progress"}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  {r.status === "graded" && r.totalScore !== null && (
                    <span className="font-display text-lg font-extrabold text-pine-deep">{r.totalScore} marks</span>
                  )}
                  {r.status === "in_progress" ? (
                    <Badge tone="clay">In progress</Badge>
                  ) : r.status === "submitted" ? (
                    <Badge tone="sun">Needs marks</Badge>
                  ) : (
                    <Badge tone="pine">Graded</Badge>
                  )}
                  <span aria-hidden>→</span>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="rounded-xl border-2 border-ink bg-cream p-3 text-xs leading-relaxed">
        <strong>Note on recorded answers:</strong> student audio is never stored —
        only the transcribed text is kept (privacy by design). You review the
        transcript exactly as the student edited and submitted it.
      </p>
    </div>
  );
}

function ReviewPanel({
  attemptId,
  api,
  onBack,
}: {
  attemptId: string;
  api: Api;
  onBack: () => void;
}) {
  const [data, setData] = useState<SubmissionDetail | null>(null);
  const [error, setError] = useState("");
  const [marks, setMarks] = useState<Record<string, number>>({});
  const [feedbacks, setFeedbacks] = useState<Record<string, string>>({});
  const [overall, setOverall] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    (async () => {
      try {
        const res = await api(`/api/submissions/${attemptId}`);
        const d = (await res.json().catch(() => null)) as SubmissionDetail | { error?: string } | null;
        if (!res.ok || !d || !("questions" in d)) {
          setError((d as { error?: string })?.error ?? "Could not load this submission.");
          return;
        }
        setData(d);
        const m: Record<string, number> = {};
        const f: Record<string, string> = {};
        for (const q of d.questions) {
          m[q.id] = q.grade?.marksAwarded ?? 0;
          f[q.id] = q.grade?.feedback ?? "";
        }
        setMarks(m);
        setFeedbacks(f);
        setOverall(d.attempt.overallFeedback ?? "");
      } catch {
        setError("Could not reach the server.");
      }
    })();
  }, [attemptId, api]);

  const save = async () => {
    if (!data) return;
    setSaving(true);
    setError("");
    try {
      const res = await api(`/api/submissions/${attemptId}`, {
        method: "POST",
        body: JSON.stringify({
          grades: data.questions.map((q) => ({
            questionId: q.id,
            marksAwarded: Math.min(q.marks, Math.max(0, marks[q.id] ?? 0)),
            feedback: feedbacks[q.id] ?? "",
          })),
          overallFeedback: overall,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not save the evaluation.");
      } else {
        setSaved(true);
        window.setTimeout(onBack, 900);
      }
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  if (error)
    return (
      <div className="rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
        <p className="font-display text-xl font-bold text-danger">{error}</p>
        <button onClick={onBack} className={`${btnGhost} mt-5`}>
          ← Back to submissions
        </button>
      </div>
    );
  if (!data) return <p className="text-moss">Loading submission…</p>;

  const totalAwarded = data.questions.reduce(
    (s, q) => s + Math.min(q.marks, Math.max(0, marks[q.id] ?? 0)),
    0
  );
  const totalPossible = data.questions.reduce((s, q) => s + q.marks, 0);
  const isGraded = data.attempt.status === "graded";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-sm font-semibold text-moss hover:text-ink">
            ← All submissions
          </button>
          <h1 className="mt-1 font-display text-3xl font-extrabold">{data.attempt.studentName}</h1>
          <p className="text-moss">
            {data.exam?.title}
            {data.attempt.submittedAt && ` · submitted ${new Date(data.attempt.submittedAt).toLocaleString()}`}
            {" · "}
            {isGraded ? <Badge tone="pine">Graded</Badge> : <Badge tone="sun">Awaiting marks</Badge>}
          </p>
        </div>
        <div className="rounded-xl border-2 border-ink bg-pine-tint px-5 py-3 text-center">
          <p className="text-xs font-bold uppercase tracking-wide text-pine-deep">Total</p>
          <p className="font-display text-3xl font-extrabold text-pine-deep">
            {totalAwarded}
            <span className="text-lg">/{totalPossible}</span>
          </p>
        </div>
      </div>

      <ol className="space-y-4">
        {data.questions.map((q, i) => (
          <li key={q.id} className="rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold leading-relaxed">
                <span className="mr-2 font-display font-extrabold text-clay-deep">Q{i + 1}</span>
                {q.text}
              </p>
              <Badge tone="sand">Max {q.marks}</Badge>
            </div>
            <div className="mt-3 rounded-lg border-2 border-dashed border-ink/25 bg-paper p-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-moss">
                Student&apos;s answer (transcript)
              </p>
              <p className="whitespace-pre-wrap leading-relaxed">
                {q.answer.trim() || <span className="italic text-moss">No answer was given.</span>}
              </p>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-[8rem_1fr]">
              <div>
                <label htmlFor={`gm-${q.id}`} className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
                  Marks
                </label>
                <input
                  id={`gm-${q.id}`}
                  type="number"
                  min={0}
                  max={q.marks}
                  value={marks[q.id] ?? 0}
                  onChange={(e) => setMarks((m) => ({ ...m, [q.id]: Number(e.target.value) || 0 }))}
                  className="w-full rounded-lg border-2 border-ink bg-card px-3 py-2 text-center font-display text-lg font-bold shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
                />
              </div>
              <div>
                <label htmlFor={`gf-${q.id}`} className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
                  Feedback on this answer
                </label>
                <input
                  id={`gf-${q.id}`}
                  value={feedbacks[q.id] ?? ""}
                  onChange={(e) => setFeedbacks((f) => ({ ...f, [q.id]: e.target.value }))}
                  placeholder="e.g. Good — mention that sound needs a medium."
                  className={inputCls}
                />
              </div>
            </div>
          </li>
        ))}
      </ol>

      <div className="rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
        <label htmlFor="overall" className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
          Overall feedback for the student
        </label>
        <textarea
          id="overall"
          rows={3}
          value={overall}
          onChange={(e) => setOverall(e.target.value)}
          className={inputCls}
        />
        {error && (
          <p role="alert" className="mt-3 rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <div className="mt-4">
          <button onClick={() => void save()} disabled={saving} className={btnPrimary}>
            {saving ? "Saving…" : saved ? "Saved ✓" : isGraded ? "Update & republish grades" : "Save & publish grades"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- reports ---------------- */

function ReportsTab({ api }: { api: Api }) {
  const [exams, setExams] = useState<Exam[]>([]);
  const [examId, setExamId] = useState("");
  const [report, setReport] = useState<ClassReport | null>(null);
  const [studentId, setStudentId] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const res = await api("/api/exams");
      if (res.ok) {
        const d = await res.json();
        setExams(d.exams);
        const first = d.exams.find((e: Exam) => e.submissions > 0) ?? d.exams[0];
        if (first) setExamId(first.id);
      }
    })();
  }, [api]);

  useEffect(() => {
    if (!examId) return;
    (async () => {
      const res = await api(`/api/reports/class?examId=${examId}`);
      if (res.ok) setReport((await res.json()).report);
      else setReport(null);
    })();
  }, [examId, api]);

  if (studentId)
    return (
      <StudentReportView
        attemptId={studentId}
        api={api}
        onBack={() => setStudentId(null)}
      />
    );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Reports</h1>
        <p className="mt-1 text-moss">
          Download individual student reports or the complete class report.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <label htmlFor="report-exam" className="text-sm font-bold uppercase tracking-wide text-moss">
          Exam
        </label>
        <select
          id="report-exam"
          value={examId}
          onChange={(e) => {
            setExamId(e.target.value);
            setReport(null);
          }}
          className="rounded-lg border-2 border-ink bg-card px-3 py-2 font-semibold shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
        >
          {exams.map((e) => (
            <option key={e.id} value={e.id}>
              {e.title} ({e.submissions} submissions)
            </option>
          ))}
        </select>
        {report && report.rows.length > 0 && (
          <button
            className={btnPrimary}
            onClick={() =>
              download(
                `UNMUTE-class-report-${report.exam.accessCode}.csv`,
                classReportCsv(report),
                "text/csv"
              )
            }
          >
            ⬇ Download class report (CSV)
          </button>
        )}
      </div>

      {report && (
        <>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ["Attempts", report.stats.totalAttempts],
              ["Submitted", report.stats.submitted],
              ["Graded", report.stats.graded],
              ["Average", report.stats.averageScore ?? "—"],
            ].map(([label, value]) => (
              <div key={String(label)} className="rounded-xl border-2 border-ink bg-card p-3 shadow-block">
                <p className="text-xs font-bold uppercase tracking-wide text-moss">{label}</p>
                <p className="font-display text-2xl font-extrabold">{value}</p>
              </div>
            ))}
          </div>
          {report.rows.length === 0 ? (
            <p className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-8 text-center text-sm text-moss">
              No submissions for this exam yet.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border-2 border-ink bg-card shadow-lift">
              <table className="w-full min-w-[36rem] text-left text-sm">
                <thead className="border-b-2 border-ink bg-cream text-xs font-bold uppercase tracking-wide text-moss">
                  <tr>
                    <th className="px-4 py-3">Student</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Score</th>
                    <th className="px-4 py-3">Submitted</th>
                    <th className="px-4 py-3">Report</th>
                  </tr>
                </thead>
                <tbody>
                  {report.rows.map((r) => (
                    <tr key={r.attemptId} className="border-b border-ink/10 last:border-0">
                      <td className="px-4 py-3 font-semibold">{r.studentName}</td>
                      <td className="px-4 py-3">
                        {r.status === "graded" ? (
                          <Badge tone="pine">Graded</Badge>
                        ) : r.status === "submitted" ? (
                          <Badge tone="sun">Awaiting marks</Badge>
                        ) : (
                          <Badge tone="clay">In progress</Badge>
                        )}
                      </td>
                      <td className="px-4 py-3 font-bold">{r.totalScore ?? "—"}</td>
                      <td className="px-4 py-3 text-moss">
                        {r.submittedAt ? new Date(r.submittedAt).toLocaleDateString() : "—"}
                      </td>
                      <td className="px-4 py-3">
                        <button className={btnDanger} onClick={() => setStudentId(r.attemptId)}>
                          View
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

function StudentReportView({
  attemptId,
  api,
  onBack,
}: {
  attemptId: string;
  api: Api;
  onBack: () => void;
}) {
  const [report, setReport] = useState<StudentReport | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      const res = await api(`/api/reports/student/${attemptId}`);
      if (res.ok) setReport((await res.json()).report);
      else {
        const d = await res.json().catch(() => null);
        setError(d?.error ?? "Could not load the report.");
      }
    })();
  }, [attemptId, api]);

  if (error)
    return (
      <div className="rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
        <p className="font-display text-xl font-bold text-danger">{error}</p>
        <button onClick={onBack} className={`${btnGhost} mt-5`}>← Back</button>
      </div>
    );
  if (!report) return <p className="text-moss">Loading report…</p>;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <button onClick={onBack} className="text-sm font-semibold text-moss hover:text-ink">
            ← Back
          </button>
          <h1 className="mt-1 font-display text-3xl font-extrabold">{report.studentName}</h1>
          <p className="text-moss">
            {report.exam.title} · {report.exam.subject} · code {report.exam.accessCode}
          </p>
        </div>
        <button
          className={btnPrimary}
          onClick={() =>
            download(
              `UNMUTE-report-${report.studentName.replace(/\s+/g, "-")}.txt`,
              studentReportText(report)
            )
          }
        >
          ⬇ Download report
        </button>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Status", report.attempt.status],
          ["Score", report.attempt.totalScore !== null ? `${report.attempt.totalScore}/${report.exam.totalMarks}` : "—"],
          [
            "Submitted",
            report.attempt.submittedAt ? new Date(report.attempt.submittedAt).toLocaleDateString() : "—",
          ],
          ["Questions", report.questions.length],
        ].map(([label, value]) => (
          <div key={String(label)} className="rounded-xl border-2 border-ink bg-card p-3 shadow-block">
            <p className="text-xs font-bold uppercase tracking-wide text-moss">{label}</p>
            <p className="font-display text-xl font-extrabold">{value}</p>
          </div>
        ))}
      </div>

      <ol className="space-y-4">
        {report.questions.map((q) => (
          <li key={q.number} className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
            <p className="font-semibold">
              <span className="mr-2 font-display font-extrabold text-clay-deep">Q{q.number}</span>
              {q.text}
              <span className="ml-2 text-xs font-bold text-moss">
                {q.marks} marks{q.marksAwarded !== null && ` — awarded ${q.marksAwarded}`}
              </span>
            </p>
            <div className="mt-3 rounded-lg border-2 border-dashed border-ink/25 bg-paper p-4">
              <p className="whitespace-pre-wrap leading-relaxed">
                {q.answer.trim() || <span className="italic text-moss">No answer given.</span>}
              </p>
            </div>
            {q.feedback && <p className="mt-2 text-sm italic text-moss">Feedback: “{q.feedback}”</p>}
          </li>
        ))}
      </ol>
      {report.attempt.overallFeedback && (
        <div className="rounded-xl border-2 border-ink bg-pine-tint p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-pine-deep">Overall feedback</p>
          <p className="mt-1 leading-relaxed">{report.attempt.overallFeedback}</p>
        </div>
      )}
    </div>
  );
}

function studentReportText(r: StudentReport): string {
  const lines: string[] = [
    "UNMUTE — Student Report",
    "=======================",
    `Student: ${r.studentName}`,
    `Exam: ${r.exam.title} (${r.exam.subject})`,
    `Exam code: ${r.exam.accessCode}`,
    `Status: ${r.attempt.status}`,
    r.attempt.submittedAt ? `Submitted: ${new Date(r.attempt.submittedAt).toLocaleString()}` : "Submitted: —",
    r.attempt.totalScore !== null
      ? `Score: ${r.attempt.totalScore} / ${r.exam.totalMarks}`
      : "Score: awaiting marks",
    "",
    "QUESTIONS & ANSWERS",
    "-------------------",
  ];
  for (const q of r.questions) {
    lines.push(
      `${q.number}. ${q.text} [${q.marks} marks${q.marksAwarded !== null ? ` — awarded ${q.marksAwarded}` : ""}]`
    );
    lines.push(`   Answer: ${q.answer.trim() || "(no answer)"}`);
    if (q.feedback) lines.push(`   Feedback: ${q.feedback}`);
    lines.push("");
  }
  if (r.attempt.overallFeedback) lines.push(`Overall feedback: ${r.attempt.overallFeedback}`);
  lines.push("", "Generated by UNMUTE — voice-first examination platform.");
  return lines.join("\n");
}

function classReportCsv(r: ClassReport): string {
  const rows = [
    ["Exam", "Code", "Student", "Status", "Score", "Submitted"],
    ...r.rows.map((x) => [
      r.exam.title,
      r.exam.accessCode,
      x.studentName,
      x.status,
      x.totalScore === null ? "" : String(x.totalScore),
      x.submittedAt ? new Date(x.submittedAt).toLocaleString() : "",
    ]),
    [],
    ["Stats", "", "", "", "", ""],
    ["Total attempts", String(r.stats.totalAttempts)],
    ["Submitted", String(r.stats.submitted)],
    ["Graded", String(r.stats.graded)],
    ["Average score", r.stats.averageScore === null ? "" : String(r.stats.averageScore)],
    ["Highest score", r.stats.highestScore === null ? "" : String(r.stats.highestScore)],
    ["Lowest score", r.stats.lowestScore === null ? "" : String(r.stats.lowestScore)],
  ];
  return rows
    .map((row) => row.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
    .join("\n");
}

/* ---------------- UNMUTE EDU (teacher) ---------------- */

function EduTab({ api }: { api: Api }) {
  const [lessons, setLessons] = useState<Lesson[] | null>(null);
  const [practice, setPractice] = useState<PracticeRow[] | null>(null);
  const [editingLesson, setEditingLesson] = useState<Lesson | "new" | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [showPracticeForm, setShowPracticeForm] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const [l, p] = await Promise.all([api("/api/lessons"), api("/api/practice")]);
      if (l.ok) setLessons((await l.json()).lessons);
      if (p.ok) setPractice((await p.json()).questions);
    } catch {
      setLessons([]);
      setPractice([]);
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);

  const toggleLesson = async (id: string, status: "draft" | "published") => {
    const res = await api(`/api/lessons/${id}`, {
      method: "PUT",
      body: JSON.stringify({ status }),
    });
    const d = await res.json().catch(() => null);
    if (!res.ok) setNote({ ok: false, text: d?.error ?? "Update failed." });
    else setNote({ ok: true, text: status === "published" ? "Lesson published — students can see it now." : "Lesson moved to draft." });
    void load();
  };

  const deleteLesson = async (id: string) => {
    const res = await api(`/api/lessons/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => null);
    setConfirmDelete(null);
    if (!res.ok) setNote({ ok: false, text: d?.error ?? "Delete failed." });
    else setNote({ ok: true, text: d?.message ?? "Lesson deleted." });
    void load();
  };

  const deletePractice = async (id: string) => {
    const res = await api(`/api/practice/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => null);
    setConfirmDelete(null);
    if (!res.ok) setNote({ ok: false, text: d?.error ?? "Delete failed." });
    else setNote({ ok: true, text: d?.message ?? "Practice question deleted." });
    void load();
  };

  if (!lessons || !practice) return <p className="text-moss">Loading UNMUTE EDU…</p>;

  return (
    <div className="space-y-10">
      <div>
        <h1 className="font-display text-3xl font-extrabold">UNMUTE EDU</h1>
        <p className="mt-1 max-w-2xl text-sm text-moss">
          Accessible lessons and practice for your students. Write by typing or{" "}
          <strong>dictating with your voice</strong>; optionally attach a short
          voice recording of yourself.
        </p>
      </div>

      {note && (
        <p
          role="status"
          className={`rounded-lg border-2 px-4 py-2 text-sm font-semibold ${
            note.ok ? "border-pine bg-pine-tint text-pine-deep" : "border-danger bg-danger-tint text-danger"
          }`}
        >
          {note.text}
        </p>
      )}

      {/* Lessons */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">Lessons</h2>
          <button className={btnPrimary} onClick={() => setEditingLesson("new")}>
            + New lesson
          </button>
        </div>
        {editingLesson && (
          <LessonForm
            lesson={editingLesson === "new" ? null : editingLesson}
            onDone={() => {
              setEditingLesson(null);
              void load();
            }}
          />
        )}
        {lessons.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-8 text-center text-sm text-moss">
            No lessons yet — create your first accessible lesson.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {lessons.map((l) => (
              <li key={l.id} className="rounded-xl border-2 border-ink bg-card p-4 shadow-block">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="pine">{l.subject}</Badge>
                  <Badge tone="sand">{l.gradeBand}</Badge>
                  {statusBadge(l.status)}
                  {l.isPlatform && <Badge tone="clay">Platform</Badge>}
                  {l.audio && <Badge tone="sun">Has audio</Badge>}
                </div>
                <h3 className="mt-2 font-display text-lg font-bold">{l.title}</h3>
                <p className="mt-1 line-clamp-2 text-sm text-moss">
                  {l.content.replace(/\n+/g, " ")}
                </p>
                {!l.isPlatform && (
                  <div className="mt-3 flex flex-wrap gap-2 border-t border-ink/10 pt-3">
                    <button className={btnGhost} onClick={() => setEditingLesson(l)}>
                      Edit
                    </button>
                    <button className={btnGhost} onClick={() => void toggleLesson(l.id, l.status === "published" ? "draft" : "published")}>
                      {l.status === "published" ? "Unpublish" : "Publish"}
                    </button>
                    {confirmDelete === l.id ? (
                      <span className="flex items-center gap-2">
                        <span className="text-xs font-bold text-danger">Delete?</span>
                        <button
                          onClick={() => void deleteLesson(l.id)}
                          className="rounded-md border-2 border-ink bg-danger px-2.5 py-1 text-xs font-bold text-card shadow-block-sm"
                        >
                          Confirm
                        </button>
                        <button onClick={() => setConfirmDelete(null)} className={btnDanger}>
                          No
                        </button>
                      </span>
                    ) : (
                      <button className={btnDanger} onClick={() => setConfirmDelete(l.id)}>
                        Delete
                      </button>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Practice */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-bold">Practice questions</h2>
          <button className={btnPrimary} onClick={() => setShowPracticeForm((s) => !s)}>
            {showPracticeForm ? "Close form" : "+ New practice question"}
          </button>
        </div>
        {showPracticeForm && (
          <CreatePracticeForm
            lessons={lessons}
            onDone={() => {
              setShowPracticeForm(false);
              void load();
            }}
          />
        )}
        {practice.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-8 text-center text-sm text-moss">
            No practice questions yet.
          </p>
        ) : (
          <ul className="grid gap-3">
            {practice.map((q) => (
              <li key={q.id} className="rounded-xl border-2 border-ink bg-card p-4 shadow-block">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="clay">{q.lessonTitle ?? "General"}</Badge>
                  {q.isPlatform ? <Badge tone="sand">Platform</Badge> : <Badge tone="pine">Yours</Badge>}
                </div>
                <p className="mt-2 font-semibold">{q.text}</p>
                <ul className="mt-2 grid gap-1 text-sm text-moss sm:grid-cols-2">
                  {q.options.map((o, j) => (
                    <li key={j} className={j === q.correctIndex ? "font-bold text-pine-deep" : ""}>
                      {String.fromCharCode(65 + j)}. {o}
                      {j === q.correctIndex && " ✓"}
                    </li>
                  ))}
                </ul>
                {!q.isPlatform &&
                  (confirmDelete === q.id ? (
                    <span className="mt-2 flex items-center gap-2">
                      <span className="text-xs font-bold text-danger">Delete?</span>
                      <button
                        onClick={() => void deletePractice(q.id)}
                        className="rounded-md border-2 border-ink bg-danger px-2.5 py-1 text-xs font-bold text-card shadow-block-sm"
                      >
                        Confirm
                      </button>
                      <button onClick={() => setConfirmDelete(null)} className={btnDanger}>
                        No
                      </button>
                    </span>
                  ) : (
                    <button className={`${btnDanger} mt-2`} onClick={() => setConfirmDelete(q.id)}>
                      Delete
                    </button>
                  ))}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function LessonForm({ lesson, onDone }: { lesson: Lesson | null; onDone: () => void }) {
  const [title, setTitle] = useState(lesson?.title ?? "");
  const [subject, setSubject] = useState(lesson?.subject ?? "General");
  const [gradeBand, setGradeBand] = useState(lesson?.gradeBand ?? "Grades 6-8");
  const [content, setContent] = useState(lesson?.content ?? "");
  const [audio, setAudio] = useState<string | null>(lesson?.audio ?? null);
  const [status, setStatus] = useState<"draft" | "published">(lesson?.status ?? "draft");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch(lesson ? `/api/lessons/${lesson.id}` : "/api/lessons", {
        method: lesson ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          subject,
          gradeBand,
          content,
          audio: audio ?? "",
          status,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not save the lesson.");
        return;
      }
      onDone();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rise rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
      <h3 className="font-display text-xl font-bold">{lesson ? "Edit lesson" : "New lesson"}</h3>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Title *</label>
          <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Why Plants Need Water" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Subject</label>
            <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Grade band</label>
            <input className={inputCls} value={gradeBand} onChange={(e) => setGradeBand(e.target.value)} />
          </div>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs font-bold uppercase tracking-wide text-moss">
            Lesson content * — blank line = new paragraph
          </label>
          <DictateButton onText={(t) => setContent((prev) => (prev ? `${prev}\n\n${t}` : t))} label="Dictate content" />
        </div>
        <textarea
          rows={6}
          className={inputCls}
          value={content}
          onChange={(e) => setContent(e.target.value)}
          placeholder={"Start with the most important idea.\n\nThen explain how it works.\n\nFinish with a question to think about."}
        />
      </div>

      <div className="mt-4">
        <AudioRecorder value={audio} onChange={setAudio} />
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={status === "published"}
            onChange={(e) => setStatus(e.target.checked ? "published" : "draft")}
            className="h-5 w-5 accent-pine"
          />
          Publish immediately (students can see it)
        </label>
      </div>

      {error && (
        <p role="alert" className="mt-3 rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="mt-4 flex gap-3">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : lesson ? "Save changes" : "Create lesson"}
        </button>
        <button type="button" onClick={onDone} className={btnGhost}>
          Cancel
        </button>
      </div>
    </form>
  );
}

function AudioRecorder({ value, onChange }: { value: string | null; onChange: (v: string | null) => void }) {
  const [consent, setConsent] = useState(false);
  const [recording, setRecording] = useState(false);
  const [error, setError] = useState("");
  const recRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stop = useCallback(() => {
    try {
      recRef.current?.stop();
    } catch {
      /* onstop fires */
    }
  }, []);

  const start = async () => {
    setError("");
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const mime = pickRecordingMime();
      const rec = new MediaRecorder(stream, mime ? { mimeType: mime } : undefined);
      chunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunksRef.current.push(e.data);
      };
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        setRecording(false);
        const blob = new Blob(chunksRef.current, { type: mime || "audio/webm" });
        if (blob.size > 2_600_000) {
          setError("That recording is over one minute — please keep it short.");
          return;
        }
        const reader = new FileReader();
        reader.onloadend = () => {
          if (typeof reader.result === "string") onChange(reader.result);
        };
        reader.readAsDataURL(blob);
      };
      recRef.current = rec;
      rec.start(250);
      setRecording(true);
      window.setTimeout(() => {
        if (rec.state === "recording") stop();
      }, 60_000);
    } catch {
      setError("Microphone not available. Please allow access and try again.");
    }
  };

  return (
    <div className="rounded-xl border-2 border-ink bg-paper p-4">
      <p className="text-xs font-bold uppercase tracking-wide text-moss">
        Optional: teacher voice recording
      </p>
      {value ? (
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <audio controls src={value} className="h-10 max-w-md flex-1" />
          <button type="button" onClick={() => onChange(null)} className={btnDanger}>
            Remove recording
          </button>
        </div>
      ) : (
        <div className="mt-2 space-y-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={(e) => setConsent(e.target.checked)}
              className="mt-0.5 h-5 w-5 accent-pine"
            />
            <span>
              I consent to this audio being saved as part of the lesson. Students
              will hear it when they open the lesson. Nothing is uploaded to any
              third party.
            </span>
          </label>
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              disabled={!consent || recording}
              onClick={() => (recording ? stop() : void start())}
              className={`${recording ? "bg-clay-deep text-card" : btnPrimary} disabled:opacity-40`}
            >
              {recording ? "■ Stop recording" : "● Record (up to 1 min)"}
            </button>
            {recording && (
              <span className="text-sm font-semibold text-clay-deep">
                Recording — say your lesson intro or a key point…
              </span>
            )}
          </div>
          {error && <p role="alert" className="text-sm font-semibold text-danger">{error}</p>}
        </div>
      )}
    </div>
  );
}

function CreatePracticeForm({
  lessons,
  onDone,
}: {
  lessons: Lesson[];
  onDone: () => void;
}) {
  const [text, setText] = useState("");
  const [lessonId, setLessonId] = useState("");
  const [options, setOptions] = useState(["", "", "", ""]);
  const [correctIndex, setCorrectIndex] = useState(0);
  const [explanation, setExplanation] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/practice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text,
          lessonId: lessonId || null,
          options,
          correctIndex,
          explanation,
        }),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setError(d?.error ?? "Could not create the practice question.");
        return;
      }
      onDone();
    } catch {
      setError("Could not reach the server.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="rise rounded-xl border-2 border-ink bg-card p-5 shadow-lift">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Question *</label>
          <input className={inputCls} value={text} onChange={(e) => setText(e.target.value)} placeholder="e.g. Which part of a plant makes its food?" />
        </div>
        <div>
          <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">Related lesson</label>
          <select className={inputCls} value={lessonId} onChange={(e) => setLessonId(e.target.value)}>
            <option value="">General (no lesson)</option>
            {lessons.map((l) => (
              <option key={l.id} value={l.id}>
                {l.title}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="mt-4">
        <p className="mb-2 text-xs font-bold uppercase tracking-wide text-moss">
          Options — tick the correct one *
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          {options.map((o, i) => (
            <label key={i} className="flex items-center gap-3 rounded-lg border-2 border-ink/20 bg-paper px-3 py-2">
              <input
                type="radio"
                name="correct-opt"
                checked={correctIndex === i}
                onChange={() => setCorrectIndex(i)}
                className="h-5 w-5 accent-pine"
              />
              <input
                value={o}
                onChange={(e) => setOptions((prev) => prev.map((p, j) => (j === i ? e.target.value : p)))}
                placeholder={`Option ${String.fromCharCode(65 + i)}`}
                className="w-full bg-transparent focus:outline-none"
              />
            </label>
          ))}
        </div>
      </div>
      <div className="mt-4">
        <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-moss">
          Explanation (shown after answering)
        </label>
        <textarea rows={2} className={inputCls} value={explanation} onChange={(e) => setExplanation(e.target.value)} />
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
          {error}
        </p>
      )}
      <div className="mt-4">
        <button type="submit" disabled={saving} className={btnPrimary}>
          {saving ? "Saving…" : "Save practice question"}
        </button>
      </div>
    </form>
  );
}
