"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { Badge, Logo } from "@/components/ui";
import ThemeToggle from "@/components/ThemeToggle";

type Tab = "overview" | "exams" | "responses" | "edu" | "teachers" | "settings";

interface Overview {
  services: { wisprConfigured: boolean; database: string };
  exams: {
    total: number;
    active: number;
    closed: number;
    draft: number;
    rows: {
      id: string;
      title: string;
      subject: string;
      accessCode: string;
      status: string;
      isPlatform: boolean;
      durationMinutes: number;
      createdAt: string;
    }[];
  };
  questions: number;
  students: number;
  attempts: { in_progress: number; submitted: number; graded: number };
  edu: {
    lessons: { id: string; title: string; subject: string; gradeBand: string; completions: number }[];
    practiceQuestions: { id: string; text: string; lessonId: string | null; attempts: number; correct: number }[];
    practiceTotals: { total: number; correct: number };
  };
}

interface SubmissionRow {
  id: string;
  studentName: string;
  status: "in_progress" | "submitted" | "graded";
  submittedAt: string | null;
  totalScore: number | null;
  examTitle: string;
  examSubject: string;
}

interface SubmissionDetail {
  attempt: { studentName: string; status: string; submittedAt: string | null; totalScore: number | null; overallFeedback: string | null };
  exam: { title: string; subject: string } | null;
  questions: {
    id: string;
    text: string;
    marks: number;
    orderIndex: number;
    answer: string;
    grade: { marksAwarded: number; feedback: string } | null;
  }[];
}

interface SettingsStatus {
  wispr: { configured: boolean; source: "dashboard" | "environment" | null; masked: string };
  database: { configured: boolean; source: "dashboard" | "environment" | null; target: string };
  adminCodeSource: "environment" | "default";
}

const inputCls =
  "w-full rounded-lg border-2 border-ink bg-card px-3 py-2.5 font-mono text-sm shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay";
const btnPrimary =
  "rounded-lg border-2 border-ink bg-pine px-4 py-2.5 font-semibold text-card shadow-block-sm transition hover:bg-pine-deep active:translate-y-[1px] active:shadow-none disabled:opacity-40";
const btnGhost =
  "rounded-lg border-2 border-ink bg-card px-4 py-2.5 text-sm font-semibold shadow-block-sm transition hover:bg-cream active:translate-y-[1px] active:shadow-none disabled:opacity-40";

const AUTH_KEY = "unmute_admin_ok";
const KEY_STORE = "unmute_admin_key";

/**
 * Admin API helper — attaches the secret key (stored when the gate was
 * passed) so destructive and mutating admin routes verify it server-side.
 */
async function adminApi(path: string, init?: RequestInit) {
  let key = "";
  try {
    key = localStorage.getItem(KEY_STORE) ?? "";
  } catch {
    /* ignore */
  }
  const res = await fetch(path, {
    ...init,
    headers: { "Content-Type": "application/json", "x-admin-key": key },
  });
  // Any 403 (missing/wrong key, e.g. after the stored key went stale) sends
  // the UI straight back to the gate instead of showing a dead-end error.
  if (res.status === 403) {
    window.dispatchEvent(new Event("unmute-admin-403"));
  }
  return res;
}

type Api = (path: string, init?: RequestInit) => Promise<Response>;

export default function AdminPage() {
  const [authed, setAuthed] = useState(false);
  const [checked, setChecked] = useState(false);

  useEffect(() => {
    try {
      // Restore the session only if BOTH the auth flag and the key survive,
      // so a stale flag can never strand the user on a 403.
      const flag = localStorage.getItem(AUTH_KEY) === "1";
      const key = (localStorage.getItem(KEY_STORE) ?? "").length > 0;
      if (flag && key) setAuthed(true);
    } catch {
      /* ignore */
    }
    setChecked(true);
  }, []);

  // Self-heal: any admin call that comes back 403 returns to the gate.
  useEffect(() => {
    const on403 = () => {
      try {
        localStorage.removeItem(AUTH_KEY);
        localStorage.removeItem(KEY_STORE);
      } catch {
        /* ignore */
      }
      setAuthed(false);
    };
    window.addEventListener("unmute-admin-403", on403);
    return () => window.removeEventListener("unmute-admin-403", on403);
  }, []);

  if (!checked) return <Shell><p className="text-moss">Loading…</p></Shell>;
  if (!authed) return <Shell><Gate onOk={() => setAuthed(true)} /></Shell>;
  return (
    <Shell
      body={
        <Dashboard
          onLogout={() => {
            try {
              localStorage.removeItem(AUTH_KEY);
              localStorage.removeItem(KEY_STORE);
            } catch {
              /* ignore */
            }
            setAuthed(false);
          }}
        />
      }
    />
  );
}

function Shell({ children, body }: { children?: ReactNode; body?: ReactNode }) {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
      {body ?? children}
    </main>
  );
}

/* ================= GATE ================= */

function Gate({ onOk }: { onOk: () => void }) {
  const [stage, setStage] = useState<1 | 2>(1);
  const [code, setCode] = useState("");
  const [answer, setAnswer] = useState("");
  const [challenge, setChallenge] = useState("Chicken or mutton?");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/admin/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(stage === 1 ? { code } : { code, answer }),
      });
      const d = (await res.json().catch(() => null)) as {
        ok?: boolean;
        error?: string;
        stage?: string;
        challenge?: string;
      } | null;
      if (d?.ok) {
        try {
          localStorage.setItem(AUTH_KEY, "1");
          localStorage.setItem(KEY_STORE, code);
        } catch {
          /* ignore */
        }
        onOk();
        return;
      }
      if (stage === 1 && d?.stage === "riddle") {
        // Key accepted — the gatekeeper asks its one true question.
        if (d.challenge) setChallenge(d.challenge);
        setStage(2);
        return;
      }
      setError(d?.error ?? "No.");
      if (stage === 2) setAnswer("");
    } catch {
      setError("Could not reach the server.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rise mx-auto mt-10 max-w-md rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-xl border-2 border-ink bg-ink text-card">
        {stage === 1 ? (
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
            <path d="M12 1 3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4Zm-2 14-4-4 1.41-1.41L10 12.17l6.59-6.59L18 7l-8 8Z" />
          </svg>
        ) : (
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="currentColor" aria-hidden>
            <path d="M12 2a7 7 0 0 0-7 7c0 2.4 1.2 4.5 3 5.7V17a1 1 0 0 0 1 1h6a1 1 0 0 0 1-1v-2.3c1.8-1.2 3-3.3 3-5.7a7 7 0 0 0-7-7Zm-3 17a1 1 0 0 0-1 1 2 2 0 0 0 2 2h4a2 2 0 0 0 2-2 1 1 0 0 0-1-1H9Z" />
          </svg>
        )}
      </div>
      {stage === 1 ? (
        <>
          <h1 className="mt-4 font-display text-2xl font-extrabold">A hidden door</h1>
          <p className="mt-2 text-sm text-moss">Enter the secret key.</p>
        </>
      ) : (
        <>
          <h1 className="mt-4 font-display text-2xl font-extrabold">{challenge}</h1>
          <p className="mt-2 text-sm text-moss">
            The gatekeeper of the control room asks its one true question. Answer truthfully.
          </p>
        </>
      )}
      <form onSubmit={submit} className="mt-5 space-y-3">
        {stage === 1 ? (
          <input
            type="password"
            value={code}
            onChange={(e) => setCode(e.target.value)}
            placeholder="The secret key"
            autoFocus
            autoComplete="off"
            className="h-12 w-full rounded-xl border-2 border-ink bg-paper px-4 font-mono tracking-widest shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
          />
        ) : (
          <input
            type="text"
            value={answer}
            onChange={(e) => setAnswer(e.target.value)}
            placeholder="Your answer…"
            autoFocus
            autoComplete="off"
            className="h-12 w-full rounded-xl border-2 border-ink bg-paper px-4 shadow-block-sm focus:outline-none focus-visible:outline-3 focus-visible:outline-clay"
          />
        )}
        {error && (
          <p role="alert" className="rounded-lg border-2 border-danger bg-danger-tint px-3 py-2 text-sm font-semibold text-danger">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || (stage === 1 ? !code.trim() : !answer.trim())}
          className={`${btnPrimary} h-12 w-full font-display text-lg`}
        >
          {busy ? "…" : stage === 1 ? "Unseal" : "Answer"}
        </button>
      </form>
      {stage === 2 && (
        <button
          type="button"
          onClick={() => {
            setStage(1);
            setAnswer("");
            setError("");
          }}
          className="mt-3 text-sm font-semibold text-moss hover:text-ink"
        >
          ← Back
        </button>
      )}
      <Link href="/" className="mt-4 inline-block text-sm font-semibold text-moss hover:text-ink">
        ← Back to UNMUTE
      </Link>
    </div>
  );
}

/* ================= DASHBOARD ================= */

function Dashboard({ onLogout }: { onLogout: () => void }) {
  const [tab, setTab] = useState<Tab>("overview");
  const api: Api = adminApi;

  return (
    <div>
      <div className="mb-8 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link href="/" aria-label="Back to UNMUTE home">
            <Logo compact />
          </Link>
          <Badge tone="clay">Admin</Badge>
          <h1 className="font-display text-2xl font-extrabold sm:text-3xl">Control room</h1>
        </div>
        <div className="flex items-center gap-3">
          <Link href="/" className="text-sm font-semibold text-moss hover:text-ink">
            ← UNMUTE home
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <button onClick={onLogout} className={btnGhost}>
              Lock
            </button>
          </div>
        </div>
      </div>

      <div className="mb-6 flex flex-wrap gap-2" role="tablist" aria-label="Admin sections">
          {(
            [
              ["overview", "Overview"],
              ["exams", "Teacher exams"],
              ["responses", "Student responses"],
              ["edu", "UNMUTE EDU"],
              ["teachers", "Teachers"],
              ["settings", "Settings"],
            ] as [Tab, string][]
          ).map(([t, label]) => (
          <button
            key={t}
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={`rounded-lg border-2 border-ink px-3.5 py-2 text-sm font-bold shadow-block-sm transition active:translate-y-[1px] active:shadow-none ${
              tab === t ? "bg-ink text-card" : "bg-card hover:bg-cream"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

        {tab === "overview" && <OverviewTab api={api} />}
        {tab === "exams" && <ExamsTab />}
        {tab === "responses" && <ResponsesTab />}
        {tab === "edu" && <EduTab />}
        {tab === "teachers" && <TeachersTab api={api} />}
        {tab === "settings" && <SettingsTab />}
    </div>
  );
}

function useOverview() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/overview");
      const d = await res.json();
      if (!res.ok) setError(d?.error ?? "Could not load data.");
      else setData(d);
    } catch {
      setError("Could not reach the server.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, reload: load };
}

/* ================= OVERVIEW ================= */

interface TeacherAdmin {
  id: string;
  name: string;
  email: string;
  createdAt: string;
  exams: { total: number; active: number; closed: number; draft: number };
  submissions: { total: number; inProgress: number; awaitingMarks: number; graded: number };
  lessons: number;
  practiceQuestions: number;
}
interface TeachersData {
  teachers: TeacherAdmin[];
  platform: { exams: number; lessons: number };
}

function useTeachers(api: Api) {
  const [data, setData] = useState<TeachersData | null>(null);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try {
      const res = await api("/api/admin/teachers");
      const d = await res.json();
      if (!res.ok) setError(d?.error ?? "Could not load teachers.");
      else setData(d);
    } catch {
      setError("Could not reach the server.");
    }
  }, [api]);
  useEffect(() => {
    void load();
  }, [load]);
  return { data, error, reload: load };
}

function OverviewTab({ api }: { api: Api }) {
  const { data, error } = useOverview();
  const teachers = useTeachers(api);
  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading platform data…</p>;

  const tiles: [string, string, string][] = [
    ["Exams", `${data.exams.total}`, `${data.exams.active} active · ${data.exams.closed} closed · ${data.exams.draft} draft`],
    ["Questions", `${data.questions}`, "across all exams"],
    ["Students", `${data.students}`, "distinct names recorded"],
    ["In progress", `${data.attempts.in_progress}`, "attempts underway"],
    ["Awaiting marks", `${data.attempts.submitted}`, "submitted, not graded"],
    ["Graded", `${data.attempts.graded}`, "with marks & feedback"],
    [
      "Teachers",
      `${teachers.data?.teachers.length ?? "…"}`,
      teachers.data
        ? `${teachers.data.platform.exams} platform exams · ${teachers.data.platform.lessons} platform lessons`
        : "registered on the platform",
    ],
  ];

  return (
    <div className="space-y-6">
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

      <div className="grid gap-4 sm:grid-cols-3">
        <ServiceCard
          title="Voice engine"
          ok={data.services.wisprConfigured}
          okText="Wispr Flow API key active — server transcription."
          offText="On-device browser transcription. Add the Wispr key in Settings."
        />
        <ServiceCard
          title="Database"
          ok={data.services.database === "connected"}
          okText="PostgreSQL connected — all data is live."
          offText="Not connected."
        />
        <div className="rounded-xl border-2 border-ink bg-card p-4 shadow-block">
          <p className="text-xs font-bold uppercase tracking-wide text-moss">UNMUTE EDU</p>
          <p className="mt-2 font-display text-xl font-bold">
            {data.edu.lessons.length} lessons · {data.edu.practiceQuestions.length} practice Qs
          </p>
          <p className="mt-1 text-sm text-moss">
            {data.edu.practiceTotals.total} practice attempts ({data.edu.practiceTotals.correct} correct)
          </p>
        </div>
      </div>

      <div className="rounded-xl border-2 border-ink bg-ink p-5 text-card">
        <p className="font-display font-bold">Live snapshot</p>
        <ul className="mt-2 grid gap-x-8 gap-y-1 text-sm text-card/80 sm:grid-cols-2">
          <li>• {data.exams.rows.length} exam{data.exams.rows.length === 1 ? "" : "s"} on the platform</li>
          <li>• {data.attempts.in_progress + data.attempts.submitted + data.attempts.graded} total attempt{data.attempts.in_progress + data.attempts.submitted + data.attempts.graded === 1 ? "" : "s"}</li>
          <li>• Open the <strong>Student responses</strong> tab to read every answer</li>
          <li>• Open <strong>Settings</strong> to configure Wispr Flow &amp; the database from the web</li>
        </ul>
      </div>
    </div>
  );
}

function ServiceCard({ title, ok, okText, offText }: { title: string; ok: boolean; okText: string; offText: string }) {
  return (
    <div className={`rounded-xl border-2 border-ink p-4 shadow-block ${ok ? "bg-pine-tint" : "bg-sun-tint"}`}>
      <div className="flex items-center gap-2">
        <span className={`h-3 w-3 rounded-full ${ok ? "bg-pine" : "bg-sun"}`} aria-hidden />
        <p className="text-xs font-bold uppercase tracking-wide">{title}</p>
      </div>
      <p className="mt-2 text-sm font-medium leading-snug">{ok ? okText : offText}</p>
    </div>
  );
}

/* ================= EXAMS ================= */

function ExamsTab() {
  const { data, error, reload } = useOverview();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const deleteExam = async (id: string) => {
    setBusy(true);
    setNote(null);
    const res = await adminApi(`/api/admin/exams/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => null);
    setBusy(false);
    setConfirmId(null);
    if (!res.ok) {
      setNote({ ok: false, text: d?.error ?? "Delete failed." });
      return;
    }
    setNote({ ok: true, text: d?.message ?? "Exam deleted." });
    void reload();
  };

  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading exams…</p>;
  if (data.exams.rows.length === 0)
    return (
      <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
        <p className="font-display text-lg font-bold">No exams yet</p>
        <p className="mt-1 text-sm text-moss">Teachers create exams in the teacher dashboard.</p>
      </div>
    );
  return (
    <div className="space-y-4">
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
      <div className="overflow-x-auto rounded-xl border-2 border-ink bg-card shadow-lift">
        <table className="w-full min-w-[46rem] text-left text-sm">
          <thead className="border-b-2 border-ink bg-cream text-xs font-bold uppercase tracking-wide text-moss">
            <tr>
              <th className="px-4 py-3">Exam</th>
              <th className="px-4 py-3">Subject</th>
              <th className="px-4 py-3">Code</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Duration</th>
              <th className="px-4 py-3">Created</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data.exams.rows.map((e) => (
              <tr key={e.id} className="border-b border-ink/10 last:border-0 hover:bg-cream/50">
                <td className="px-4 py-3 font-semibold">{e.title}</td>
                <td className="px-4 py-3 text-moss">{e.subject}</td>
                <td className="px-4 py-3 font-mono font-bold">{e.accessCode}</td>
                <td className="px-4 py-3">
                  <span className="flex flex-wrap gap-1">
                    <Badge tone={e.status === "active" ? "pine" : e.status === "closed" ? "clay" : "sand"}>
                      {e.status === "active" ? "Active" : e.status === "closed" ? "Closed" : "Draft"}
                    </Badge>
                    {e.isPlatform && <Badge tone="clay">Platform</Badge>}
                  </span>
                </td>
                <td className="px-4 py-3 text-moss">{e.durationMinutes > 0 ? `${e.durationMinutes} min` : "untimed"}</td>
                <td className="px-4 py-3 text-moss">{new Date(e.createdAt).toLocaleDateString()}</td>
                <td className="px-4 py-3">
                  {confirmId === e.id ? (
                    <span className="flex items-center gap-1">
                      <button
                        disabled={busy}
                        onClick={() => void deleteExam(e.id)}
                        className="rounded-md border-2 border-ink bg-danger px-2.5 py-1 text-xs font-bold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none disabled:opacity-40"
                      >
                        Confirm
                      </button>
                      <button
                        onClick={() => setConfirmId(null)}
                        className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold shadow-block-sm active:translate-y-[1px] active:shadow-none"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={() => setConfirmId(e.id)}
                      className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none"
                    >
                      Delete exam
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-moss">
        Deleting an exam permanently removes it with all its questions and student responses.
      </p>
    </div>
  );
}

/* ================= RESPONSES ================= */

function ResponsesTab() {
  const [rows, setRows] = useState<SubmissionRow[] | null>(null);
  const [error, setError] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [confirmAll, setConfirmAll] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/submissions");
      const d = await res.json();
      setRows(d.submissions);
    } catch {
      setError("Could not load submissions.");
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const deleteOne = async (id: string) => {
    setBusy(true);
    setNote(null);
    const res = await adminApi(`/api/admin/attempts/${id}`, { method: "DELETE" });
    const d = await res.json().catch(() => null);
    setBusy(false);
    setConfirmId(null);
    if (!res.ok) {
      setNote({ ok: false, text: d?.error ?? "Delete failed." });
      return;
    }
    setNote({ ok: true, text: "Response deleted." });
    void load();
  };

  const deleteAll = async () => {
    setBusy(true);
    setNote(null);
    const res = await adminApi("/api/admin/reset", {
      method: "POST",
      body: JSON.stringify({ scope: "responses" }),
    });
    const d = await res.json().catch(() => null);
    setBusy(false);
    setConfirmAll(false);
    if (!res.ok) {
      setNote({ ok: false, text: d?.error ?? "Reset failed." });
      return;
    }
    setNote({ ok: true, text: d?.message ?? "All responses deleted." });
    void load();
  };

  if (openId) return <ResponseDetail attemptId={openId} onBack={() => { setOpenId(null); void load(); }} />;
  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!rows) return <p className="text-moss">Loading responses…</p>;

  const tone = (s: string) => (s === "graded" ? "pine" : s === "submitted" ? "sun" : "clay") as "pine" | "sun" | "clay";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm font-semibold text-moss">
          {rows.length} response{rows.length === 1 ? "" : "s"} · click to read, or delete
        </p>
        {rows.length > 0 &&
          (confirmAll ? (
            <span className="flex items-center gap-2">
              <span className="text-sm font-bold text-danger">Delete ALL responses?</span>
              <button
                disabled={busy}
                onClick={() => void deleteAll()}
                className="rounded-lg border-2 border-ink bg-danger px-3 py-1.5 text-sm font-bold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none disabled:opacity-40"
              >
                {busy ? "…" : "Yes, delete all"}
              </button>
              <button
                onClick={() => setConfirmAll(false)}
                className="rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-sm font-semibold shadow-block-sm active:translate-y-[1px] active:shadow-none"
              >
                No
              </button>
            </span>
          ) : (
            <button
              onClick={() => setConfirmAll(true)}
              className="rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-sm font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none"
            >
              Delete all responses
            </button>
          ))}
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

      {rows.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
          <p className="font-display text-lg font-bold">No responses yet</p>
          <p className="mt-1 text-sm text-moss">Every student attempt appears here as it comes in.</p>
        </div>
      ) : (
        <ul className="grid gap-3">
          {rows.map((r) => (
            <li key={r.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => setOpenId(r.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") setOpenId(r.id);
                }}
                className="flex w-full flex-wrap items-center justify-between gap-3 rounded-xl border-2 border-ink bg-card p-4 text-left shadow-block transition hover:-translate-y-0.5 hover:shadow-lift"
              >
                <div className="min-w-0">
                  <p className="font-display text-lg font-bold">{r.studentName}</p>
                  <p className="truncate text-sm text-moss">
                    {r.examTitle}
                    {r.submittedAt ? ` · submitted ${new Date(r.submittedAt).toLocaleString()}` : " · in progress"}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {r.status === "graded" && r.totalScore !== null && (
                    <span className="font-display text-lg font-extrabold text-pine-deep">{r.totalScore} marks</span>
                  )}
                  <Badge tone={tone(r.status)}>
                    {r.status === "in_progress" ? "In progress" : r.status === "submitted" ? "Awaiting marks" : "Graded"}
                  </Badge>
                  {confirmId === r.id ? (
                    <span className="flex items-center gap-1">
                      <button
                        disabled={busy}
                        onClick={(e) => {
                          e.stopPropagation();
                          void deleteOne(r.id);
                        }}
                        className="rounded-md border-2 border-ink bg-danger px-2.5 py-1 text-xs font-bold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none disabled:opacity-40"
                      >
                        Confirm delete
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setConfirmId(null);
                        }}
                        className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold shadow-block-sm active:translate-y-[1px] active:shadow-none"
                      >
                        No
                      </button>
                    </span>
                  ) : (
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setConfirmId(r.id);
                      }}
                      aria-label={`Delete ${r.studentName}'s response`}
                      className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none"
                    >
                      Delete
                    </button>
                  )}
                  <span aria-hidden>→</span>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ResponseDetail({ attemptId, onBack }: { attemptId: string; onBack: () => void }) {
  const [data, setData] = useState<SubmissionDetail | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    (async () => {
      try {
        const res = await fetch(`/api/submissions/${attemptId}`);
        const d = await res.json();
        if (!res.ok) setError(d?.error ?? "Could not load this response.");
        else setData(d);
      } catch {
        setError("Could not reach the server.");
      }
    })();
  }, [attemptId]);

  if (error)
    return (
      <div className="rounded-xl border-2 border-ink bg-card p-8 text-center shadow-lift">
        <p className="font-display text-xl font-bold text-danger">{error}</p>
        <button onClick={onBack} className={`${btnGhost} mt-5`}>← Back</button>
      </div>
    );
  if (!data) return <p className="text-moss">Loading response…</p>;

  return (
    <div className="space-y-5">
      <div>
        <button onClick={onBack} className="text-sm font-semibold text-moss hover:text-ink">
          ← All responses
        </button>
        <h2 className="mt-1 font-display text-3xl font-extrabold">{data.attempt.studentName}</h2>
        <p className="text-moss">
          {data.exam?.title}
          {data.attempt.submittedAt && ` · submitted ${new Date(data.attempt.submittedAt).toLocaleString()}`}
          {data.attempt.status === "graded" && data.attempt.totalScore !== null && (
            <> · <strong className="text-pine-deep">{data.attempt.totalScore} marks awarded</strong></>
          )}
        </p>
      </div>

      {data.attempt.overallFeedback && (
        <div className="rounded-xl border-2 border-ink bg-pine-tint p-4">
          <p className="text-xs font-bold uppercase tracking-wide text-pine-deep">Overall feedback</p>
          <p className="mt-1 leading-relaxed">{data.attempt.overallFeedback}</p>
        </div>
      )}

      <ol className="space-y-4">
        {data.questions.map((q, i) => (
          <li key={q.id} className="rounded-xl border-2 border-ink bg-card p-5 shadow-block">
            <p className="font-semibold">
              <span className="mr-2 font-display font-extrabold text-clay-deep">Q{i + 1}</span>
              {q.text}
              <span className="ml-2 text-xs font-bold uppercase text-moss">max {q.marks}</span>
              {q.grade && (
                <span className="ml-2 rounded-full bg-pine-tint px-2 py-0.5 text-xs font-bold text-pine-deep">
                  awarded {q.grade.marksAwarded}
                </span>
              )}
            </p>
            <div className="mt-3 rounded-lg border-2 border-dashed border-ink/25 bg-paper p-4">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-moss">Student&apos;s answer</p>
              <p className="whitespace-pre-wrap leading-relaxed">
                {q.answer.trim() || <span className="italic text-moss">No answer given.</span>}
              </p>
            </div>
            {q.grade?.feedback && (
              <p className="mt-3 text-sm italic text-moss">Teacher: “{q.grade.feedback}”</p>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/* ================= UNMUTE EDU ================= */

function EduTab() {
  const { data, error, reload } = useOverview();
  const [confirmId, setConfirmId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const deleteItem = async (kind: "lesson" | "practice", id: string) => {
    setBusy(true);
    setNote(null);
    const res = await adminApi(
      kind === "lesson" ? `/api/admin/lessons/${id}` : `/api/admin/practice/${id}`,
      { method: "DELETE" }
    );
    const d = await res.json().catch(() => null);
    setBusy(false);
    setConfirmId(null);
    if (!res.ok) {
      setNote({ ok: false, text: d?.error ?? "Delete failed." });
      return;
    }
    setNote({ ok: true, text: d?.message ?? "Deleted." });
    void reload();
  };

  const confirmBtn = (kind: "lesson" | "practice", id: string, label: string) =>
    confirmId === id ? (
      <span className="flex items-center gap-1">
        <button
          disabled={busy}
          onClick={() => void deleteItem(kind, id)}
          className="rounded-md border-2 border-ink bg-danger px-2.5 py-1 text-xs font-bold text-card shadow-block-sm active:translate-y-[1px] active:shadow-none disabled:opacity-40"
        >
          Confirm
        </button>
        <button
          onClick={() => setConfirmId(null)}
          className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold shadow-block-sm active:translate-y-[1px] active:shadow-none"
        >
          No
        </button>
      </span>
    ) : (
      <button
        onClick={() => setConfirmId(id)}
        className="rounded-md border-2 border-ink bg-card px-2.5 py-1 text-xs font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none"
      >
        {label}
      </button>
    );

  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading UNMUTE EDU data…</p>;

  return (
    <div className="space-y-5">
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
      <div className="grid gap-6 lg:grid-cols-2">
      <section>
        <h2 className="mb-3 font-display text-2xl font-bold">Lessons</h2>
        {data.edu.lessons.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-6 text-center text-sm text-moss">
            No lessons yet — teachers add them in the UNMUTE EDU tab.
          </p>
        ) : (
          <ul className="grid gap-3">
            {data.edu.lessons.map((l) => (
              <li key={l.id} className="rounded-xl border-2 border-ink bg-card p-4 shadow-block">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone="pine">{l.subject}</Badge>
                  <Badge tone="sand">{l.gradeBand}</Badge>
                </div>
                <div className="mt-2 flex items-start justify-between gap-3">
                  <div>
                    <p className="font-display text-lg font-bold">{l.title}</p>
                    <p className="mt-1 text-sm font-semibold text-pine-deep">
                      ✓ {l.completions} student{l.completions === 1 ? "" : "s"} completed
                    </p>
                  </div>
                  {confirmBtn("lesson", l.id, "Delete")}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section>
        <h2 className="mb-3 font-display text-2xl font-bold">Practice activity</h2>
        <div className="mb-4 rounded-xl border-2 border-ink bg-sun-tint p-4">
          <p className="text-xs font-bold uppercase tracking-wide">Total practice volume</p>
          <p className="mt-1 font-display text-2xl font-extrabold">
            {data.edu.practiceTotals.correct}/{data.edu.practiceTotals.total} correct
          </p>
        </div>
        {data.edu.practiceQuestions.length === 0 ? (
          <p className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-6 text-center text-sm text-moss">
            No practice questions yet.
          </p>
        ) : (
          <ul className="grid gap-3">
            {data.edu.practiceQuestions.map((q) => {
              const pct = q.attempts > 0 ? Math.round((q.correct / q.attempts) * 100) : null;
              return (
                <li key={q.id} className="rounded-xl border-2 border-ink bg-card p-4 shadow-block">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="line-clamp-2 font-medium">{q.text}</p>
                      <p className="mt-2 text-sm text-moss">
                        {q.attempts} attempt{q.attempts === 1 ? "" : "s"}
                        {pct !== null && (
                          <>
                            {" · "}
                            <span className={pct >= 60 ? "font-bold text-pine-deep" : "font-bold text-clay-deep"}>
                              {pct}% correct
                            </span>
                          </>
                        )}
                      </p>
                    </div>
                    {confirmBtn("practice", q.id, "Delete")}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </div>
    </div>
  );
}

/* ================= TEACHERS ================= */

function TeachersTab({ api }: { api: Api }) {
  const { data, error } = useTeachers(api);
  if (error) return <p role="alert" className="font-semibold text-danger">{error}</p>;
  if (!data) return <p className="text-moss">Loading teachers…</p>;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="font-display text-3xl font-extrabold">Teachers</h1>
        <p className="mt-1 text-sm text-moss">
          {data.teachers.length} registered teacher{data.teachers.length === 1 ? "" : "s"} — each
          sees only their own exams, lessons and student records.
        </p>
      </div>

      {data.teachers.length === 0 ? (
        <div className="rounded-xl border-2 border-dashed border-ink/30 bg-card p-10 text-center">
          <p className="font-display text-lg font-bold">No teachers registered yet</p>
          <p className="mt-1 text-sm text-moss">
            Teachers create accounts from the Teacher dashboard.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border-2 border-ink bg-card shadow-lift">
          <table className="w-full min-w-[52rem] text-left text-sm">
            <thead className="border-b-2 border-ink bg-cream text-xs font-bold uppercase tracking-wide text-moss">
              <tr>
                <th className="px-4 py-3">Teacher</th>
                <th className="px-4 py-3">Joined</th>
                <th className="px-4 py-3">Exams</th>
                <th className="px-4 py-3">Lessons</th>
                <th className="px-4 py-3">Practice Qs</th>
                <th className="px-4 py-3">Submissions</th>
                <th className="px-4 py-3">Graded</th>
              </tr>
            </thead>
            <tbody>
              {data.teachers.map((t) => (
                <tr key={t.id} className="border-b border-ink/10 last:border-0 hover:bg-cream/50">
                  <td className="px-4 py-3">
                    <p className="font-semibold">{t.name}</p>
                    <p className="text-xs text-moss">{t.email}</p>
                  </td>
                  <td className="px-4 py-3 text-moss">
                    {new Date(t.createdAt).toLocaleDateString()}
                  </td>
                  <td className="px-4 py-3">
                    <span className="font-bold">{t.exams.total}</span>{" "}
                    <span className="text-xs text-moss">
                      ({t.exams.active} active · {t.exams.draft} draft · {t.exams.closed} closed)
                    </span>
                  </td>
                  <td className="px-4 py-3 font-bold">{t.lessons}</td>
                  <td className="px-4 py-3 font-bold">{t.practiceQuestions}</td>
                  <td className="px-4 py-3">
                    <span className="font-bold">{t.submissions.total}</span>{" "}
                    <span className="text-xs text-moss">
                      ({t.submissions.awaitingMarks} awaiting marks · {t.submissions.inProgress} in progress)
                    </span>
                  </td>
                  <td className="px-4 py-3 font-bold text-pine-deep">{t.submissions.graded}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <p className="rounded-xl border-2 border-ink bg-cream p-3 text-xs text-moss">
        <strong>Platform content</strong> (shared with all teachers, no single owner):{" "}
        {data.platform.exams} exam{data.platform.exams === 1 ? "" : "s"} ·{" "}
        {data.platform.lessons} lesson{data.platform.lessons === 1 ? "" : "s"}.
      </p>
    </div>
  );
}

/* ================= SETTINGS ================= */

function SettingsTab() {
  const [status, setStatus] = useState<SettingsStatus | null>(null);
  const [key, setKey] = useState("");
  const [dbUrl, setDbUrl] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [wipeConfirm, setWipeConfirm] = useState<"responses" | "all" | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await fetch("/api/admin/settings");
      const d = await res.json();
      setStatus(d.status);
    } catch {
      setMsg({ ok: false, text: "Could not load settings." });
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const save = async (what: "wispr" | "database" | "clear") => {
    setBusy(true);
    setMsg(null);
    try {
      const body: Record<string, string> = {};
      if (what === "wispr") body.wisprApiKey = key.trim();
      if (what === "database") body.databaseUrl = dbUrl.trim();
      if (what === "clear") {
        body.wisprApiKey = "";
        body.databaseUrl = "";
      }
      const res = await adminApi("/api/admin/settings", {
        method: "POST",
        body: JSON.stringify(body),
      });
      const d = await res.json().catch(() => null);
      if (!res.ok) {
        setMsg({ ok: false, text: d?.error ?? "Save failed." });
        return;
      }
      if (d.warning) {
        setStatus(d.status);
        setMsg({ ok: false, text: d.warning });
        return;
      }
      setStatus(d.status);
      if (what === "database") {
        setMsg(
          d.dbTest?.ok
            ? { ok: true, text: `Saved. ${d.dbTest.message} The database switched over live — no restart needed.` }
            : { ok: false, text: `Saved, but ${d.dbTest?.message}. Previous configuration is now overridden — fix the URL or clear the override.` }
        );
      } else if (what === "clear") {
        setMsg({ ok: true, text: "Dashboard overrides cleared — the app falls back to environment values." });
      } else {
        setMsg({ ok: true, text: "Wispr Flow key saved — voice answers now use server transcription." });
      }
      setKey("");
      setDbUrl("");
      void load();
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  };

  const wipe = async (scope: "responses" | "all") => {
    setBusy(true);
    setMsg(null);
    try {
      const res = await adminApi("/api/admin/reset", {
        method: "POST",
        body: JSON.stringify({ scope }),
      });
      const d = await res.json().catch(() => null);
      setWipeConfirm(null);
      if (!res.ok) {
        setMsg({ ok: false, text: d?.error ?? "Reset failed." });
        return;
      }
      setMsg({ ok: true, text: d?.message ?? "Done." });
    } catch {
      setMsg({ ok: false, text: "Could not reach the server." });
    } finally {
      setBusy(false);
    }
  };

  if (!status) return <p className="text-moss">Loading settings…</p>;

  return (
    <div className="max-w-2xl space-y-6">
      {msg && (
        <p
          role="status"
          className={`rounded-lg border-2 px-4 py-3 text-sm font-semibold ${
            msg.ok ? "border-pine bg-pine-tint text-pine-deep" : "border-danger bg-danger-tint text-danger"
          }`}
        >
          {msg.text}
        </p>
      )}

      <section className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Wispr Flow API key</h2>
          <Badge tone={status.wispr.configured ? "pine" : "sand"}>
            {status.wispr.configured
              ? `Configured · via ${status.wispr.source} ${status.wispr.masked ? `· ${status.wispr.masked}` : ""}`
              : "On-device mode"}
          </Badge>
        </div>
        <p className="mt-2 text-sm text-moss">
          Paste the key from your Wispr Flow developer dashboard. It is stored on the
          server (never sent to browsers), applies instantly, and survives restarts.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Paste WISPR_API_KEY…"
            autoComplete="off"
            className={`${inputCls} h-12 flex-1`}
          />
          <button disabled={busy} onClick={() => void save("wispr")} className={`${btnPrimary} h-12`}>
            {key.trim() ? "Save key" : "Remove override"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-xl font-bold">Database connection</h2>
          <Badge tone={status.database.configured ? "pine" : "danger"}>
            {status.database.configured
              ? `Connected · via ${status.database.source} · ${status.database.target}`
              : "Not configured"}
          </Badge>
        </div>
        <p className="mt-2 text-sm text-moss">
          Point UNMUTE at any PostgreSQL database. Saving tests the connection and
          switches over <em>live</em> — no code, no restart.
        </p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row">
          <input
            type="text"
            value={dbUrl}
            onChange={(e) => setDbUrl(e.target.value)}
            placeholder="postgresql://user:password@host:5432/dbname"
            autoComplete="off"
            spellCheck={false}
            className={`${inputCls} h-12 flex-1`}
          />
          <button disabled={busy} onClick={() => void save("database")} className={`${btnPrimary} h-12`}>
            {dbUrl.trim() ? "Save & test" : "Revert to env"}
          </button>
        </div>
      </section>

      <section className="rounded-xl border-2 border-ink bg-danger-tint p-6">
        <h2 className="font-display text-xl font-bold text-danger">Danger zone — database controls</h2>
        <p className="mt-1 text-sm text-ink/70">
          These actions write to the database directly. Deletions are permanent
          and cannot be undone.
        </p>

        <div className="mt-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-ink/30 bg-card/60 p-4">
            <div>
              <p className="font-semibold">Delete all student responses</p>
              <p className="text-sm text-ink/70">
                Removes every attempt, saved answer and grade. Exams and UNMUTE EDU content stay.
              </p>
            </div>
            {wipeConfirm === "responses" ? (
              <span className="flex items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => void wipe("responses")}
                  className="rounded-lg border-2 border-ink bg-danger px-4 py-2.5 font-semibold text-card shadow-block-sm transition active:translate-y-[1px] active:shadow-none disabled:opacity-40"
                >
                  {busy ? "…" : "Yes — delete all responses"}
                </button>
                <button
                  onClick={() => setWipeConfirm(null)}
                  className={btnGhost}
                >
                  No
                </button>
              </span>
            ) : (
              <button
                onClick={() => setWipeConfirm("responses")}
                className="rounded-lg border-2 border-ink bg-card px-4 py-2.5 font-semibold text-danger shadow-block-sm transition hover:bg-danger-tint active:translate-y-[1px] active:shadow-none"
              >
                Delete all responses
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-ink/30 bg-card/60 p-4">
            <div>
              <p className="font-semibold">Factory reset — wipe the entire platform</p>
              <p className="text-sm text-ink/70">
                Everything: exams, responses, lessons, practice questions, progress.
              </p>
            </div>
            {wipeConfirm === "all" ? (
              <span className="flex items-center gap-2">
                <button
                  disabled={busy}
                  onClick={() => void wipe("all")}
                  className="rounded-lg border-2 border-ink bg-danger px-4 py-2.5 font-bold text-card shadow-block-sm transition active:translate-y-[1px] active:shadow-none disabled:opacity-40"
                >
                  {busy ? "…" : "Yes — wipe everything"}
                </button>
                <button
                  onClick={() => setWipeConfirm(null)}
                  className={btnGhost}
                >
                  No
                </button>
              </span>
            ) : (
              <button
                onClick={() => setWipeConfirm("all")}
                className="rounded-lg border-2 border-ink bg-danger px-4 py-2.5 font-semibold text-card shadow-block-sm transition hover:brightness-90 active:translate-y-[1px] active:shadow-none"
              >
                Factory reset
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border-2 border-ink/30 bg-card/60 p-4">
            <div>
              <p className="font-semibold">Clear dashboard overrides</p>
              <p className="text-sm text-ink/70">
                Removes web-saved values (Wispr key / database URL) and falls back to
                environment values (docker-compose / .env).
              </p>
            </div>
            <button
              disabled={busy}
              onClick={() => void save("clear")}
              className={btnGhost}
            >
              Clear overrides
            </button>
          </div>
        </div>
      </section>

      <p className="text-xs text-moss">
        Admin key &amp; riddle: {status.adminCodeSource === "environment" ? "customised via environment" : "built-in defaults"}.
        Override either with the <code className="rounded bg-cream px-1 py-0.5 font-mono">UNMUTE_ADMIN_CODE</code> /{" "}
        <code className="rounded bg-cream px-1 py-0.5 font-mono">UNMUTE_ADMIN_RIDDLE</code> environment variables.
      </p>
    </div>
  );
}
