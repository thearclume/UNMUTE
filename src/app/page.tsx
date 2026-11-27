import Link from "next/link";
import AccessForm from "@/components/AccessForm";
import ThemeToggle from "@/components/ThemeToggle";
import {
  Badge,
  EditIcon,
  EarIcon,
  Logo,
  MicIcon,
  SendIcon,
  UnmuteMark,
} from "@/components/ui";

const STEPS = [
  {
    icon: <EarIcon className="h-5 w-5" />,
    title: "Listen to the question",
    text: "Read it on screen or press Listen and hear it spoken aloud.",
  },
  {
    icon: <MicIcon className="h-5 w-5" />,
    title: "Speak your answer",
    text: "Tap the microphone and talk. No writing, no typing — just explain what you know.",
  },
  {
    icon: <EditIcon className="h-5 w-5" />,
    title: "Watch it become text — and edit",
    text: "Wispr Flow turns your speech into clean text right in the answer box. Fix anything you like.",
  },
  {
    icon: <SendIcon className="h-5 w-5" />,
    title: "Save & submit",
    text: "Your work saves automatically as you go, so nothing is ever lost. Then submit with confidence.",
  },
];

const LANGUAGES = [
  "English",
  "हिंदी",
  "தமிழ்",
  "తెలుగు",
  "বাংলা",
  "मराठी",
  "ಕನ್ನಡ",
  "മലയാളം",
  "ગુજરાતી",
  "ਪੰਜਾਬੀ",
  "اردو",
  "অসমীয়া",
];

export default function HomePage() {
  return (
    <main>
      {/* ---------- Nav ---------- */}
      <header className="sticky top-0 z-40 border-b-2 border-ink bg-paper/90 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" aria-label="UNMUTE home">
            <Logo />
          </Link>
          <nav className="flex items-center gap-2 sm:gap-3">
            <ThemeToggle />
            <Link
              href="#start"
              className="hidden rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-sm font-semibold shadow-block-sm transition hover:bg-cream active:translate-y-[1px] active:shadow-none sm:block"
            >
              Student
            </Link>
            <Link
              href="/edu"
              className="hidden rounded-lg border-2 border-ink bg-card px-3 py-1.5 text-sm font-semibold shadow-block-sm transition hover:bg-cream active:translate-y-[1px] active:shadow-none sm:block"
            >
              UNMUTE EDU
            </Link>
            <Link
              href="/teacher"
              className="rounded-lg border-2 border-ink bg-ink px-3 py-1.5 text-sm font-bold text-card shadow-block-sm transition hover:bg-pine-deep active:translate-y-[1px] active:shadow-none"
            >
              Teacher
            </Link>
          </nav>
        </div>
      </header>

      {/* ---------- Opening: the voice, not a generic hero ---------- */}
      <section id="start" className="relative overflow-hidden border-b-2 border-ink">
        <div className="pointer-events-none absolute -right-10 top-16 hidden rotate-6 text-ink opacity-[0.07] lg:block">
          <UnmuteMark size="h-64 w-auto" animate={false} />
        </div>
        <div className="mx-auto grid max-w-6xl gap-10 px-4 py-12 sm:px-6 lg:grid-cols-[1.15fr_1fr] lg:gap-14 lg:py-20">
          <div className="rise">
            <div className="mb-5 flex items-center gap-3">
              <UnmuteMark className="text-pine" size="h-10" />
              <Badge tone="clay">Voice-first · Accessibility-first</Badge>
            </div>
            <h1 className="font-display text-[clamp(2.6rem,7vw,4.6rem)] font-extrabold leading-[1.02] tracking-tight">
              Your knowledge
              <br />
              has a{" "}
              <span className="relative inline-block text-clay">
                voice.
                <svg
                  viewBox="0 0 120 12"
                  className="absolute -bottom-2 left-0 w-full text-pine"
                  aria-hidden
                >
                  <path
                    d="M2 8c20-6 40-6 58-2 18 4 40 4 58-2"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="4"
                    strokeLinecap="round"
                  />
                </svg>
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-moss">
              UNMUTE is an examination and learning platform where students{" "}
              <strong className="text-ink">listen to questions and speak their
              answers</strong> instead of writing them. A student&apos;s
              understanding should never be limited by their ability to hold a
              pen.
            </p>
            <div className="mt-8">
              <AccessForm />
            </div>
            <div className="mt-8 flex flex-wrap gap-x-6 gap-y-2 text-sm font-semibold text-moss">
              <span>✓ No typing required</span>
              <span>✓ Saves as you go</span>
              <span>✓ Works on shared school computers</span>
            </div>
          </div>

          {/* How it works */}
          <aside className="rise" style={{ animationDelay: "0.12s" }}>
            <div className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift">
              <p className="text-sm font-bold uppercase tracking-[0.14em] text-clay-deep">
                How an UNMUTE exam works
              </p>
              <ol className="mt-5 space-y-5">
                {STEPS.map((s, i) => (
                  <li key={s.title} className="flex gap-4">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-pine text-card">
                      {s.icon}
                    </span>
                    <div>
                      <p className="font-display font-bold leading-tight">
                        <span className="mr-1.5 text-moss/70">{i + 1}.</span>
                        {s.title}
                      </p>
                      <p className="mt-1 text-sm leading-relaxed text-moss">{s.text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
            <p className="mt-4 rounded-lg border-2 border-ink bg-sun-tint px-4 py-3 text-sm leading-relaxed">
              <strong className="font-display">Powered by Wispr Flow</strong> —
              the same voice engine that turns speech into text that sounds
              like you: no filler words, correct spelling, your tone kept
              intact.
            </p>
          </aside>
        </div>

        {/* Language marquee */}
        <div className="overflow-hidden border-t-2 border-ink bg-ink py-3">
          <div className="marquee-track flex w-max items-center gap-8 whitespace-nowrap">
            {[0, 1].map((dup) => (
              <div key={dup} className="flex items-center gap-8" aria-hidden={dup === 1}>
                {LANGUAGES.map((l) => (
                  <span
                    key={`${dup}-${l}`}
                    className="font-display text-lg font-semibold text-card/90"
                  >
                    {l}
                  </span>
                ))}
                <span className="text-clay" aria-hidden>
                  ✳
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* ---------- Two directions, one platform ---------- */}
      <section className="mx-auto max-w-6xl px-4 py-14 sm:px-6">
        <div className="mb-8 max-w-2xl">
          <p className="mb-2 text-sm font-bold uppercase tracking-[0.14em] text-clay-deep">
            One platform, two directions
          </p>
          <h2 className="font-display text-3xl font-bold tracking-tight sm:text-4xl">
            Exams that listen. Learning that reaches.
          </h2>
        </div>

        <div className="grid gap-5 lg:grid-cols-5">
          {/* UNMUTE EDU tile */}
          <Link
            href="/edu"
            className="group relative overflow-hidden rounded-xl border-2 border-ink bg-pine p-6 text-card shadow-lift transition hover:-translate-y-1 lg:col-span-3"
          >
            <div className="float-slow pointer-events-none absolute -right-4 -top-4 text-card opacity-20">
              <UnmuteMark size="h-24 w-auto" animate={false} />
            </div>
            <Badge tone="sun">UNMUTE EDU</Badge>
            <h3 className="mt-4 font-display text-2xl font-bold leading-tight sm:text-3xl">
              Accessible lessons &amp; practice for government schools
            </h3>
            <p className="mt-3 max-w-lg leading-relaxed text-card/85">
              Big, simple lessons that students can <em>read or listen to</em>,
              practice questions with instant feedback, and a light footprint
              that runs on affordable Android phones and slow connections.
              Built for classrooms where resources are shared — not owned.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              {["Listen-aloud lessons", "Practice with feedback", "Progress you can see", "Zero downloads"].map(
                (t) => (
                  <span
                    key={t}
                    className="rounded-full border border-card/40 bg-card/10 px-3 py-1 text-xs font-semibold"
                  >
                    {t}
                  </span>
                )
              )}
            </div>
            <span className="mt-6 inline-flex items-center gap-2 font-display font-bold text-sun transition group-hover:gap-3">
              Open UNMUTE EDU <span aria-hidden>→</span>
            </span>
          </Link>

          {/* Teacher tile */}
          <Link
            href="/teacher"
            className="group rounded-xl border-2 border-ink bg-card p-6 shadow-lift transition hover:-translate-y-1 lg:col-span-2"
          >
            <Badge tone="clay">For teachers</Badge>
            <h3 className="mt-4 font-display text-2xl font-bold leading-tight">
              Build exams in minutes, grade in one place
            </h3>
            <p className="mt-3 leading-relaxed text-moss">
              Write questions and set marks — no formatting, no tech skills
              needed. Publish, share one simple code, then review every spoken
              answer as text and give marks and feedback.
            </p>
            <ul className="mt-5 space-y-2 text-sm font-medium">
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-pine" aria-hidden />
                Create &amp; publish exams with an access code
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-pine" aria-hidden />
                Review student answers &amp; grade them
              </li>
              <li className="flex items-center gap-2">
                <span className="h-2 w-2 rounded-full bg-pine" aria-hidden />
                Add UNMUTE EDU lessons &amp; practice questions
              </li>
            </ul>
            <span className="mt-6 inline-flex items-center gap-2 font-display font-bold text-pine transition group-hover:gap-3">
              Open teacher dashboard <span aria-hidden>→</span>
            </span>
          </Link>

          {/* Problem tile */}
          <div className="rounded-xl border-2 border-ink bg-sun-tint p-6 shadow-lift lg:col-span-3">
            <h3 className="font-display text-xl font-bold">
              The problem we keep fixing
            </h3>
            <p className="mt-2 leading-relaxed text-ink/80">
              Traditional exams measure one thing: how well a student can{" "}
              <em>write</em>. Students with physical disabilities, students who
              struggle with handwriting or typing, and students who understand
              perfectly but freeze over a blank page — all get marked down for
              something that has nothing to do with what they know.
            </p>
            <p className="mt-3 font-display text-lg font-bold text-pine-deep">
              UNMUTE separates understanding from writing.
            </p>
          </div>

          {/* Tech tile */}
          <div className="rounded-xl border-2 border-ink bg-card p-6 shadow-lift lg:col-span-2">
            <h3 className="font-display text-xl font-bold">Built for real classrooms</h3>
            <ul className="mt-3 space-y-2 text-sm leading-relaxed text-moss">
              <li>• Works on affordable Android devices and shared computers</li>
              <li>• Lightweight pages — no heavy apps to download</li>
              <li>• Voice engine kept server-side; keys never touch the browser</li>
              <li>• Designed for a pilot in a real government school</li>
            </ul>
          </div>
        </div>
      </section>

      {/* ---------- Footer ---------- */}
      <footer className="border-t-2 border-ink bg-ink text-card">
        <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:grid-cols-3 sm:px-6">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-card bg-pine">
                <svg viewBox="0 0 24 24" className="h-4 w-4 text-card" aria-hidden>
                  <rect x="4" y="9" width="3.2" height="6" rx="1.1" fill="currentColor" />
                  <rect x="10.4" y="5" width="3.2" height="14" rx="1.1" fill="currentColor" />
                  <rect x="16.8" y="8" width="3.2" height="8" rx="1.1" fill="currentColor" />
                </svg>
              </span>
              <span className="font-display text-lg font-extrabold">UNMUTE</span>
            </div>
            <p className="mt-3 max-w-xs text-sm leading-relaxed text-card/70">
              An accessible education platform so that a student&apos;s
              understanding is never limited by their ability to write, type,
              or access support.
            </p>
          </div>
          <nav className="text-sm">
            <p className="mb-3 font-bold uppercase tracking-[0.14em] text-card/60">
              Explore
            </p>
            <ul className="space-y-2">
              <li>
                <Link href="#start" className="hover:text-sun">
                  Take an exam
                </Link>
              </li>
              <li>
                <Link href="/edu" className="hover:text-sun">
                  UNMUTE EDU
                </Link>
              </li>
              <li>
                <Link href="/teacher" className="hover:text-sun">
                  Teacher dashboard
                </Link>
              </li>
            </ul>
          </nav>
          <div className="text-sm">
            <p className="mb-3 font-bold uppercase tracking-[0.14em] text-card/60">
              Voice engine
            </p>
            <p className="leading-relaxed text-card/70">
              Voice answers use{" "}
              <strong className="text-card">Wispr Flow&apos;s Voice Interface API</strong>,
              with a built-in on-device fallback so the microphone works even
              with zero setup. No audio is ever stored.
            </p>
          </div>
        </div>
        <div className="border-t border-card/15 py-4 text-center text-xs text-card/50">
          UNMUTE — a voice-first examination &amp; learning platform for every
          student.
          <span className="mx-1.5 text-card/25" aria-hidden>
            ·
          </span>
          <span className="inline-flex items-center gap-1.5 transition hover:text-sun">
            <svg
              viewBox="0 0 24 24"
              className="h-3.5 w-3.5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.5"
              strokeLinecap="round"
              aria-hidden
            >
              <path d="M4 18a8 8 0 0 1 16 0" />
            </svg>
            Built by{" "}
            <strong className="font-display font-bold tracking-wide">ArcLume</strong>
          </span>
          <Link
            href="/admin"
            aria-label="."
            title="."
            className="ml-1.5 inline-block px-1 opacity-30 transition hover:opacity-100"
          >
            ·
          </Link>
        </div>
      </footer>
    </main>
  );
}
