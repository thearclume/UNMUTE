import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import {
  attempts,
  exams,
  lessonProgress,
  lessons,
  practiceAttempts,
  practiceQuestions,
  questions,
} from "@/db/schema";

/**
 * GET /api/admin/overview — aggregate platform data for the admin dashboard:
 * exams, students, attempt pipeline, UNMUTE EDU content and activity,
 * plus live service status (Wispr Flow + database).
 */
export async function GET() {
  try {
    const [
      examRows,
      qCount,
      attemptCounts,
      studentCount,
      lessonRows,
      lessonDoneRows,
      practiceRows,
      practiceStatRows,
    ] = await Promise.all([
      db
        .select()
        .from(exams)
        .orderBy(sql`"exams"."created_at" DESC`),
      db.select({ n: sql<number>`count(*)` }).from(questions),
      db
        .select({ status: attempts.status, n: sql<number>`count(*)` })
        .from(attempts)
        .groupBy(attempts.status),
      db.select({ n: sql<number>`count(DISTINCT "attempts"."student_name")` }).from(attempts),
      db.select().from(lessons).orderBy(sql`"lessons"."created_at" DESC`),
      db
        .select({ lessonId: lessonProgress.lessonId, n: sql<number>`count(*)` })
        .from(lessonProgress)
        .groupBy(lessonProgress.lessonId),
      db.select().from(practiceQuestions),
      db
        .select({
          questionId: practiceAttempts.questionId,
          n: sql<number>`count(*)`,
          correct: sql<number>`coalesce(sum(("practice_attempts"."is_correct")::int), 0)::int`,
        })
        .from(practiceAttempts)
        .groupBy(practiceAttempts.questionId),
    ]);

    const doneByLesson = new Map(
      lessonDoneRows.map((r) => [r.lessonId, Number(r.n)])
    );
    const statsByQuestion = new Map(
      practiceStatRows.map((r) => [
        r.questionId,
        { n: Number(r.n), correct: Number(r.correct) },
      ])
    );
    const practiceTotal = practiceStatRows.reduce((s, r) => s + Number(r.n), 0);
    const practiceCorrect = practiceStatRows.reduce(
      (s, r) => s + Number(r.correct),
      0
    );

    // count()/sum() come back as strings from node-pg — normalize to numbers.
    const attemptStatus: Record<string, number> = {
      in_progress: 0,
      submitted: 0,
      graded: 0,
    };
    for (const r of attemptCounts) attemptStatus[r.status] = Number(r.n);

    return NextResponse.json({
      services: {
        wisprConfigured: Boolean(process.env.WISPR_API_KEY),
        database: "connected",
      },
      exams: {
        total: examRows.length,
        active: examRows.filter((e) => e.status === "active").length,
        closed: examRows.filter((e) => e.status === "closed").length,
        draft: examRows.filter((e) => e.status === "draft").length,
        rows: examRows.map((e) => ({
          id: e.id,
          title: e.title,
          subject: e.subject,
          accessCode: e.accessCode,
          status: e.status,
          isPlatform: e.teacherId === null,
          durationMinutes: e.durationMinutes,
          createdAt: e.createdAt.toISOString(),
        })),
      },
      questions: Number(qCount[0].n),
      students: Number(studentCount[0].n),
      attempts: attemptStatus,
      edu: {
        lessons: lessonRows.map((l) => ({
          id: l.id,
          title: l.title,
          subject: l.subject,
          gradeBand: l.gradeBand,
          completions: doneByLesson.get(l.id) ?? 0,
        })),
        practiceQuestions: practiceRows.map((q) => ({
          id: q.id,
          text: q.text,
          lessonId: q.lessonId,
          attempts: statsByQuestion.get(q.id)?.n ?? 0,
          correct: statsByQuestion.get(q.id)?.correct ?? 0,
        })),
        practiceTotals: { total: practiceTotal, correct: practiceCorrect },
      },
    });
  } catch (e) {
    return NextResponse.json(
      { error: (e as Error).message },
      { status: 500 }
    );
  }
}
