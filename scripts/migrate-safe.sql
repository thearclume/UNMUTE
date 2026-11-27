-- ============================================================
-- UNMUTE — SAFE SCHEMA SYNC (manual application)
-- Brings an older database to the current schema WITHOUT
-- losing data. Idempotent: safe to run multiple times.
--
-- How to apply to your hosted database:
--   psql "$DATABASE_URL" -f scripts/migrate-safe.sql
-- (or paste the file contents into your SQL console)
-- After this, no further action is needed — the app also
-- self-heals at runtime with the same SQL.
-- ============================================================


BEGIN;

-- 1) Teachers + sessions (added with the teacher features)
CREATE TABLE IF NOT EXISTS teachers (
  id text PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  email text NOT NULL UNIQUE,
  pass_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS teacher_sessions (
  id text PRIMARY KEY DEFAULT gen_random_uuid(),
  teacher_id text NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
  token text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- 2) Exams: ownership + 3-state status (draft / active / closed)
ALTER TABLE exams ADD COLUMN IF NOT EXISTS teacher_id text REFERENCES teachers(id) ON DELETE SET NULL;
ALTER TABLE exams ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'draft';

DO $$
BEGIN
  -- Preserve the legacy published flag as the new status, then retire it.
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'exams' AND column_name = 'is_published'
  ) THEN
    UPDATE exams SET status = 'active' WHERE is_published;
    ALTER TABLE exams DROP COLUMN is_published;
  END IF;
END $$;

-- 3) Lessons: ownership, optional teacher audio, draft/published status
--    (pre-existing lessons become 'published' — they were live content)
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS teacher_id text REFERENCES teachers(id) ON DELETE SET NULL;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS audio text;
ALTER TABLE lessons ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'published';

-- 4) Practice questions: ownership
ALTER TABLE practice_questions ADD COLUMN IF NOT EXISTS teacher_id text REFERENCES teachers(id) ON DELETE SET NULL;

-- 5) Indexes (all IF NOT EXISTS — no duplicates; secondary-table indexes
--    are created only when that table exists, so partial databases still heal)
CREATE INDEX IF NOT EXISTS exams_teacher_idx ON exams(teacher_id);
CREATE INDEX IF NOT EXISTS lessons_teacher_idx ON lessons(teacher_id);
CREATE INDEX IF NOT EXISTS practice_teacher_idx ON practice_questions(teacher_id);

DO $$ BEGIN
  IF to_regclass('public.questions') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS questions_exam_idx ON questions(exam_id, order_index);
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public.attempts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS attempts_exam_idx ON attempts(exam_id);
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public.lesson_progress') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS lesson_progress_name_idx ON lesson_progress(student_name);
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public.practice_attempts') IS NOT NULL THEN
    CREATE INDEX IF NOT EXISTS practice_attempts_name_idx ON practice_attempts(student_name);
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public.answers') IS NOT NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS answers_attempt_question_uq ON answers(attempt_id, question_id);
  END IF;
END $$;

DO $$ BEGIN
  IF to_regclass('public.grades') IS NOT NULL THEN
    CREATE UNIQUE INDEX IF NOT EXISTS grades_attempt_question_uq ON grades(attempt_id, question_id);
  END IF;
END $$;

COMMIT;
