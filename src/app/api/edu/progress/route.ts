import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import {
  lessonProgress,
  lessons,
  practiceAttempts,
  practiceQuestions,
} from "@/db/schema";

/**
 * GET /api/edu/progress?name=Student
 * Basic progress overview for a named student:
 * lessons completed and practice accuracy.
 */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const name = (url.searchParams.get("name") ?? "").trim();
  if (!name) {
    return NextResponse.json(
      { lessons: [], practice: { total: 0, correct: 0 } },
      { status: 400 }
    );
  }

  const [completedRows, practiceRows] = await Promise.all([
    db
      .select({ title: lessons.title, subject: lessons.subject, completedAt: lessonProgress.completedAt })
      .from(lessonProgress)
      .innerJoin(lessons, eq(lessonProgress.lessonId, lessons.id))
      .where(eq(lessonProgress.studentName, name))
      .orderBy(desc(lessonProgress.completedAt)),
    db
      .select({
        isCorrect: practiceAttempts.isCorrect,
        questionText: practiceQuestions.text,
        attemptedAt: practiceAttempts.attemptedAt,
      })
      .from(practiceAttempts)
      .innerJoin(practiceQuestions, eq(practiceAttempts.questionId, practiceQuestions.id))
      .where(eq(practiceAttempts.studentName, name))
      .orderBy(desc(practiceAttempts.attemptedAt))
      .limit(200),
  ]);

  const total = practiceRows.length;
  const correct = practiceRows.filter((p) => p.isCorrect).length;

  return NextResponse.json({
    lessons: completedRows.map((l) => ({
      title: l.title,
      subject: l.subject,
      completedAt: l.completedAt.toISOString(),
    })),
    practice: {
      total,
      correct,
      recent: practiceRows.slice(0, 8).map((p) => ({
        question: p.questionText,
        isCorrect: p.isCorrect,
        attemptedAt: p.attemptedAt.toISOString(),
      })),
    },
  });
}
