# UNMUTE — Speak Your Knowledge

An **accessibility-first, voice-enabled education platform**. Students listen to
questions, **speak their answers instead of writing them**, watch the speech
become editable text, and submit — while teachers build exams, review answers
and grade them. **UNMUTE EDU** adds accessible lessons, practice questions and
basic progress tracking, designed for government schools in India (shared
computers, affordable phones, low bandwidth).

A student's knowledge should not be limited by their ability to write, type, or
access conventional educational support.

## Quick start (Docker — one command, no API keys required)

```bash
docker compose up --build
```

Then open **http://localhost:3000**.

On startup the container:

1. pushes the Drizzle schema to the bundled PostgreSQL 16 (idempotent),
2. seeds demo content if the database is empty (sample exam, lessons, practice),
3. starts the production server on port 3000.

No environment variables are needed for basic startup. The app fully works
without any AI key — voice answers show a clear "type your answer instead"
message until a key is configured.

### Voice input

The microphone works out of the box — no keys required:

- **By default**, the browser's built-in speech engine (Chrome/Edge)
  transcribes the student's answer on the device. The transcript lands in the
  answer field, is fully editable, and is labelled "Transcribed on this device".
- **With Wispr Flow**, set the key and transcription is routed through Wispr
  Flow's official Voice Interface REST API (server-side only — the key is never
  sent to the browser):

  ```bash
  WISPR_API_KEY=your_key docker compose up --build
  ```

  `src/app/api/transcribe/route.ts` calls
  `https://platform-api.wisprflow.ai/api/v1/dash/api`; audio is recorded in the
  browser, converted to the required 16 kHz mono WAV, transcribed by Wispr,
  and inserted into the answer field where the student can edit it.
- In browsers without on-device speech support (e.g. Firefox), the UI offers
  typing instead — the rest of the exam flow is identical.

> **Note on `https://api.wisprflow.ai/connect/mcp`:** that URL is Wispr Flow's
> **MCP server for AI coding assistants** (Claude, Cursor, ChatGPT…) to read
> your Wispr meetings/transcripts — it is not a runtime endpoint for web apps.
> You can connect it to your development assistant, e.g.:
> `claude mcp add --transport http wispr-flow https://api.wisprflow.ai/connect/mcp`
> UNMUTE's in-app dictation uses the documented Voice Interface REST API above.

## Demo walkthrough (≈3 minutes)

**Student — voice exam**
1. Open http://localhost:3000 and enter exam code `SPEAK1` (or click it).
2. Enter a name → **Start exam**.
3. On any question: press **Listen** to hear it, then either **type** or tap
   the orange microphone and speak — the transcript lands in the answer box
   and is editable.
4. Answers autosave (watch "Saved · hh:mm"). **Review & submit** → confirmation.
5. Close the browser and re-enter the code — the exam **resumes** where it left off.

**Teacher**
1. Open `/teacher` → **Exams** tab: create an exam (title, subject, duration,
   questions with marks) → **Publish** → copy the access code.
2. **Submissions** tab: open the student's attempt, award marks per question
   (clamped to the question max), add per-question and overall feedback →
   **Save & mark graded**.

**UNMUTE EDU**
1. Open `/edu` → **Lessons**: open a lesson, press **Listen to this lesson**,
   then **Mark lesson complete**.
2. **Practice**: start a set, answer — instant right/wrong feedback with an
   explanation, final score.
3. **My progress**: completed lessons + practice accuracy.

## Teacher access (demo mode)

For the demo, teacher login/registration is **disabled**. `/teacher` opens a
single **public access code** gate:

- Demo code: **`TEACHER`** (shown on the gate, tap to fill). Override it with
  the `UNMUTE_TEACHER_CODE` environment variable.
- The code is verified server-side (`/api/teachers/verify`) and sent with every
  teacher API call — no code, no access (401).
- It opens a **shared teacher workspace**: everyone with the code sees and
  manages the same exams, submissions, reports, and UNMUTE EDU content.
- **Lock** on the dashboard forgets the code on that device.
- **Students need no code of their own** — they enter the exam access code and
  their identity details, then take and submit the exam.
- **Exam lifecycle:** create → edit → **publish** (generates a unique 6-char
  access code) → **close** (stops new attempts; in-progress ones can finish) →
  unpublish / delete (two-step confirm). Question edits lock once attempts
  exist, protecting saved answers.
- **Submissions:** live list (in progress / awaiting marks / graded),
  question-wise grading with marks (clamped to max) and feedback, save &
  publish grades. Student audio is never stored — only the transcript.
- **Reports:** individual student reports (view + download as .txt) and a
  complete class report per exam (stats + download as CSV).
- **UNMUTE EDU:** create / edit / publish / delete lessons and practice
  questions. Lesson content supports **typing and voice dictation**
  (on-device speech-to-text), plus an **optional teacher voice recording**
  with explicit consent and remove control (plays back in the student lesson).
- **Overview dashboard:** exams by status, pending evaluations, published
  results, students, and lessons at a glance.

## Admin dashboard

The admin area is intentionally hidden: at the very bottom of the home-page
footer there is a small, faint dot (**·**) that leads to **/admin**. Access is
two-stage — first the secret key, then the gatekeeper's riddle. There are no
hints in the UI and no visible Admin link anywhere.

Both the key and the riddle answer are built-in by default and can be
overridden (without code changes) via the `UNMUTE_ADMIN_CODE` and
`UNMUTE_ADMIN_RIDDLE` environment variables / Replit Secrets.

The admin control room shows:

- **Overview** — live platform stats: exams (published/draft), questions,
  students, attempts in progress / awaiting marks / graded, lessons, practice
  activity, and the status of the voice engine and database.
- **Teacher exams** — every exam created in the teacher dashboard with its
  access code and status.
- **Student responses** — read every student's answers, the marks awarded, and
  the teacher's feedback.
- **UNMUTE EDU** — lessons with completion counts, and per-question practice
  accuracy.
- **Settings** — configure the platform **from the web, without touching code**:
  - *Wispr Flow API key*: paste the key → applies instantly, stored server-side
    in `data/config.json` (gitignored), never sent to browsers.
  - *Database URL*: paste any PostgreSQL connection string → the connection is
    tested and switched over **live**, no restart required.
  - A danger zone clears dashboard overrides and falls back to environment
    values (docker-compose / `.env`). Dashboard values take precedence at boot.

The admin also **controls the database**: delete individual student
responses, exams, lessons or practice questions (row-level Delete buttons,
two-step confirmation), **Delete all responses**, or a full **factory
reset** that wipes the platform. All destructive endpoints additionally
verify the admin key server-side via a request header — they cannot be
called without it.

## System-level dictation (Wispr Flow on Windows)

No integration code is needed for this — and none is claimed. Wispr Flow
dictates by **typing into whatever field is focused**, exactly like a
keyboard. UNMUTE's answer boxes are plain, dictation-ready textareas:

- click the answer box → it is focused (and marked as the active question);
- activate your dictation: Wispr Flow with **your personalised shortcut**
  (the default, or e.g. **Caps Lock** / **Ctrl + Win** as set in Wispr Flow's
  settings) — or Windows voice typing (`Win`+`H`);
- the dictated words arrive as normal text input, at the cursor position,
  never overwriting what is already there;
- every change updates React state and flows into the existing debounced
  autosave (an idempotent upsert — no duplicate rows, no duplicate
  submissions; a second submit is rejected with a 409).

UNMUTE cannot (and does not claim to) detect whether Wispr Flow is installed
or running — it simply accepts text from any source. If dictation software is
unavailable, students still have the built-in microphone, the `V` shortcut,
and plain typing.

## Deploy to Vercel

Yes — the app deploys to Vercel as-is (Node.js runtime, no native deps):

1. **Database first** — create a managed Postgres (Neon, Supabase, or
   Vercel Postgres). The build applies the schema automatically
   (`vercel.json` runs `scripts/ensure-schema.js` after `next build`) and
   seeds the demo content (idempotent).
2. **Push to GitHub** — `git init && git add . && git commit && push`
   (`.gitignore` already keeps `.env`, `data/`, `node_modules`, `.next` out).
3. **Import in Vercel** — New Project → import the repo → framework
   auto-detects Next.js. The build then syncs the schema with a diff-based,
   idempotent `drizzle-kit push` (works on a fresh **or existing** database)
   and seeds demo content. Re-deploys are safe.
4. **Environment variables** (Project → Settings → Environment Variables):
   - `DATABASE_URL` — **required** (your Postgres connection string)
   - `WISPR_API_KEY` — optional (server transcription; without it the
     on-device browser engine handles voice in Chrome/Edge)
   - `UNMUTE_ADMIN_CODE`, `UNMUTE_ADMIN_RIDDLE` — optional overrides
5. Deploy. Done.

> **Note:** on Vercel the file system is ephemeral, so the Admin → Settings
> web-config (Wispr key / database URL) applies to the current instance only
> and shows a warning. For Vercel, prefer the env variables above. On Replit
> or Docker the web-config persists normally.

## Local development (without Docker)

Requires Node 20+ and a local PostgreSQL.

```bash
cp .env.example .env            # set DATABASE_URL to your local Postgres
npm install
npx drizzle-kit push            # create the schema
npm run build
npm start                       # or: npm run dev
```

Optionally seed the demo content: `node scripts/seed.js`

## Project layout

| Path | Purpose |
| --- | --- |
| `src/app/page.tsx` | Home — exam code entry, platform overview |
| `src/app/exam/[code]/page.tsx` | Student pre-start (exam info, name, resume) |
| `src/app/take/[id]/page.tsx` | The examination interface (listen, speak, autosave, timer, review, submit) |
| `src/app/teacher/page.tsx` | Teacher dashboard (exams, submissions & grading, UNMUTE EDU) |
| `src/app/edu/page.tsx` | UNMUTE EDU (lessons, practice, progress) |
| `src/app/api/transcribe/route.ts` | Wispr Flow server-side proxy (key stays on server) |
| `src/app/api/*` | Exams, attempts, autosave, submissions, grading, lessons, practice, progress |
| `src/components/Recorder.tsx` | Mic → 16 kHz WAV → Wispr → answer field |
| `src/lib/audio.ts` | Recording + WAV resampling (official Wispr quickstart approach) |
| `src/lib/tts.ts` | Listen-aloud (browser TTS — zero server bandwidth) |
| `src/db/schema.ts` | Drizzle schema (exams, questions, attempts, answers, grades, lessons, practice) |
| `scripts/seed.js` | Idempotent demo seed (runs on container start) |
| `docker-compose.yml`, `Dockerfile`, `docker/entrypoint.sh` | One-command startup |

## Configuration

| Variable | Required | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes (provided by compose) | PostgreSQL connection string |
| `WISPR_API_KEY` | **no** | Enables spoken answers; server-side only |

See `.env.example` for a placeholder template. Never commit real values.

---

**Built by ArcLume** — voice-first education for every student.
