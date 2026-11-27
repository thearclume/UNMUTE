import { NextResponse } from "next/server";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { answers, attempts, exams, questions } from "@/db/schema";

/**
 * GET /api/attempts/[id]
 * Returns everything the exam interface needs to resume work:
 * exam details, ordered questions, and the student's saved answers.
 */
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const [attempt] = await db
    .select({
      id: attempts.id,
      examId: attempts.examId,
      studentName: attempts.studentName,
      status: attempts.status,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
    })
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }

  const [exam] = await db
    .select()
    .from(exams)
    .where(and(eq(exams.id, attempt.examId)))
    .limit(1);

  const [qs, savedAnswers] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(eq(questions.examId, attempt.examId))
      .orderBy(asc(questions.orderIndex)),
    db
      .select()
      .from(answers)
      .where(eq(answers.attemptId, attempt.id)),
  ]);

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      studentName: attempt.studentName,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
    },
    exam: exam
      ? {
          title: exam.title,
          subject: exam.subject,
          instructions: exam.instructions,
          durationMinutes: exam.durationMinutes,
        }
      : null,
    questions: qs.map((q) => ({
      id: q.id,
      text: q.text,
      marks: q.marks,
      orderIndex: q.orderIndex,
    })),
    answers: savedAnswers.map((a) => ({
      questionId: a.questionId,
      text: a.text,
      lastSavedAt: a.lastSavedAt.toISOString(),
    })),
  });
}
