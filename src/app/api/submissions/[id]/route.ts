import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { answers, attempts, exams, grades, questions } from "@/db/schema";
import { canManage, canView, requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/submissions/[id] — teacher opens a submission for review:
 * questions, student answers, and any grades already given.
 * (owner or admin — platform exams visible to all teachers)
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;

  const [attempt] = await db
    .select({
      id: attempts.id,
      examId: attempts.examId,
      studentName: attempts.studentName,
      status: attempts.status,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      totalScore: attempts.totalScore,
      overallFeedback: attempts.overallFeedback,
    })
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);

  if (!attempt) {
    return NextResponse.json({ error: "Submission not found." }, { status: 404 });
  }

  const [exam] = await db
    .select()
    .from(exams)
    .where(eq(exams.id, attempt.examId))
    .limit(1);

  if (!exam || !canView(exam.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only access your own data." },
      { status: 403 }
    );
  }

  const [qs, savedAnswers, savedGrades] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(eq(questions.examId, attempt.examId))
      .orderBy(asc(questions.orderIndex)),
    db.select().from(answers).where(eq(answers.attemptId, attempt.id)),
    db.select().from(grades).where(eq(grades.attemptId, attempt.id)),
  ]);

  const answerById = new Map(savedAnswers.map((a) => [a.questionId, a.text]));
  const gradeById = new Map(savedGrades.map((g) => [g.questionId, g]));

  return NextResponse.json({
    attempt: {
      id: attempt.id,
      studentName: attempt.studentName,
      status: attempt.status,
      startedAt: attempt.startedAt.toISOString(),
      submittedAt: attempt.submittedAt ? attempt.submittedAt.toISOString() : null,
      totalScore: attempt.totalScore,
      overallFeedback: attempt.overallFeedback,
    },
    exam: exam
      ? { title: exam.title, subject: exam.subject, accessCode: exam.accessCode }
      : null,
    questions: qs.map((q) => ({
      id: q.id,
      text: q.text,
      marks: q.marks,
      orderIndex: q.orderIndex,
      answer: answerById.get(q.id) ?? "",
      grade: gradeById.get(q.id)
        ? {
            marksAwarded: gradeById.get(q.id)!.marksAwarded,
            feedback: gradeById.get(q.id)!.feedback,
          }
        : null,
    })),
  });
}

/**
 * POST /api/submissions/[id] — teacher saves grading.
 * Body: {
 *   grades: [{ questionId, marksAwarded, feedback }],
 *   overallFeedback: string
 * }
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;

  let body: {
    grades?: { questionId: string; marksAwarded: number; feedback: string }[];
    overallFeedback?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const [attempt] = await db
    .select({ id: attempts.id, examId: attempts.examId, status: attempts.status })
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);

  if (!attempt) {
    return NextResponse.json({ error: "Submission not found." }, { status: 404 });
  }

  const [examForAuth] = await db
    .select({ teacherId: exams.teacherId })
    .from(exams)
    .where(eq(exams.id, attempt.examId))
    .limit(1);
  if (!examForAuth || !canManage(examForAuth.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only grade your own exams." },
      { status: 403 }
    );
  }

  const gs = (body.grades ?? [])
    .filter((g) => g && typeof g.questionId === "string")
    .map((g) => ({
      questionId: g.questionId,
      marksAwarded: Math.max(0, Math.min(999, Math.round(Number(g.marksAwarded) || 0))),
      feedback: (g.feedback ?? "").slice(0, 2000),
    }));

  let totalScore = 0;
  for (const g of gs) {
    totalScore += g.marksAwarded;
    await db
      .insert(grades)
      .values({ attemptId: id, ...g })
      .onConflictDoUpdate({
        target: [grades.attemptId, grades.questionId],
        set: { marksAwarded: g.marksAwarded, feedback: g.feedback },
      });
  }

  const [updated] = await db
    .update(attempts)
    .set({
      status: "graded",
      totalScore,
      overallFeedback: (body.overallFeedback ?? "").slice(0, 2000),
    })
    .where(eq(attempts.id, id))
    .returning();

  return NextResponse.json({
    ok: true,
    attempt: {
      id: updated.id,
      status: updated.status,
      totalScore: updated.totalScore,
      overallFeedback: updated.overallFeedback,
    },
  });
}
