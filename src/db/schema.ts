import { sql } from "drizzle-orm";
import {
  pgTable,
  text,
  integer,
  boolean,
  timestamp,
  uniqueIndex,
  index,
} from "drizzle-orm/pg-core";

const uuid = () => sql`gen_random_uuid()`;

// ---------- Teachers ----------

export const teachers = pgTable("teachers", {
  id: text("id").primaryKey().default(uuid()),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  passHash: text("pass_hash").notNull(), // scrypt, salt:hash
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

export const teacherSessions = pgTable("teacher_sessions", {
  id: text("id").primaryKey().default(uuid()),
  teacherId: text("teacher_id")
    .notNull()
    .references(() => teachers.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
});

// ---------- UNMUTE (examinations) ----------

// status: draft → active (published, code shareable) → closed (no new attempts)
export const exams = pgTable(
  "exams",
  {
    id: text("id").primaryKey().default(uuid()),
    teacherId: text("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }), // null = platform content, visible to all teachers
    title: text("title").notNull(),
    subject: text("subject").notNull().default("General"),
    instructions: text("instructions").notNull().default(""),
    durationMinutes: integer("duration_minutes").notNull().default(0), // 0 = untimed
    accessCode: text("access_code").notNull().unique(),
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("exams_teacher_idx").on(t.teacherId)]
);

export const questions = pgTable(
  "questions",
  {
    id: text("id").primaryKey().default(uuid()),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    orderIndex: integer("order_index").notNull().default(0),
    text: text("text").notNull(),
    marks: integer("marks").notNull().default(5),
  },
  (t) => [index("questions_exam_idx").on(t.examId, t.orderIndex)]
);

export const attempts = pgTable(
  "attempts",
  {
    id: text("id").primaryKey().default(uuid()),
    examId: text("exam_id")
      .notNull()
      .references(() => exams.id, { onDelete: "cascade" }),
    studentName: text("student_name").notNull(),
    status: text("status", { enum: ["in_progress", "submitted", "graded"] })
      .notNull()
      .default("in_progress"),
    startedAt: timestamp("started_at", { withTimezone: true }).notNull().defaultNow(),
    submittedAt: timestamp("submitted_at", { withTimezone: true }),
    totalScore: integer("total_score"),
    overallFeedback: text("overall_feedback"),
  },
  (t) => [index("attempts_exam_idx").on(t.examId)]
);

export const answers = pgTable(
  "answers",
  {
    id: text("id").primaryKey().default(uuid()),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    text: text("text").notNull().default(""),
    lastSavedAt: timestamp("last_saved_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [uniqueIndex("answers_attempt_question_uq").on(t.attemptId, t.questionId)]
);

export const grades = pgTable(
  "grades",
  {
    id: text("id").primaryKey().default(uuid()),
    attemptId: text("attempt_id")
      .notNull()
      .references(() => attempts.id, { onDelete: "cascade" }),
    questionId: text("question_id")
      .notNull()
      .references(() => questions.id, { onDelete: "cascade" }),
    marksAwarded: integer("marks_awarded").notNull().default(0),
    feedback: text("feedback").notNull().default(""),
  },
  (t) => [uniqueIndex("grades_attempt_question_uq").on(t.attemptId, t.questionId)]
);

// ---------- UNMUTE EDU (learning) ----------

export const lessons = pgTable(
  "lessons",
  {
    id: text("id").primaryKey().default(uuid()),
    teacherId: text("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }), // null = platform content
    title: text("title").notNull(),
    subject: text("subject").notNull().default("General"),
    gradeBand: text("grade_band").notNull().default("Grades 6-8"),
    content: text("content").notNull(), // plain text, blank line = new paragraph
    audio: text("audio"), // optional data-URI recording by the teacher (consented)
    status: text("status").notNull().default("draft"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lessons_teacher_idx").on(t.teacherId)]
);

export const lessonProgress = pgTable(
  "lesson_progress",
  {
    id: text("id").primaryKey().default(uuid()),
    lessonId: text("lesson_id")
      .notNull()
      .references(() => lessons.id, { onDelete: "cascade" }),
    studentName: text("student_name").notNull(),
    completedAt: timestamp("completed_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("lesson_progress_name_idx").on(t.studentName)]
);

export const practiceQuestions = pgTable(
  "practice_questions",
  {
    id: text("id").primaryKey().default(uuid()),
    teacherId: text("teacher_id").references(() => teachers.id, {
      onDelete: "set null",
    }),
    lessonId: text("lesson_id").references(() => lessons.id, { onDelete: "cascade" }),
    text: text("text").notNull(),
    options: text("options").notNull(), // JSON array of strings
    correctIndex: integer("correct_index").notNull().default(0),
    explanation: text("explanation").notNull().default(""),
  },
  (t) => [index("practice_teacher_idx").on(t.teacherId)]
);

export const practiceAttempts = pgTable(
  "practice_attempts",
  {
    id: text("id").primaryKey().default(uuid()),
    questionId: text("question_id")
      .notNull()
      .references(() => practiceQuestions.id, { onDelete: "cascade" }),
    studentName: text("student_name").notNull().default(""),
    selectedIndex: integer("selected_index").notNull(),
    isCorrect: boolean("is_correct").notNull(),
    attemptedAt: timestamp("attempted_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index("practice_attempts_name_idx").on(t.studentName)]
);
