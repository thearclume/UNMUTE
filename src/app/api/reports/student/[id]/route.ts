import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { answers, attempts, exams, grades, questions } from "@/db/schema";
import { canView, requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/reports/student/[id] — full individual student report for a
 * submission (owner or admin). Powers the printable/downloadable report.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;

  const [attempt] = await db
    .select()
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);
  if (!attempt) {
    return Response.json({ error: "Submission not found." }, { status: 404 });
  }

  const [exam] = await db
    .select()
    .from(exams)
    .where(eq(exams.id, attempt.examId))
    .limit(1);
  if (!exam || !canView(exam.teacherId, p)) {
    return Response.json(
      { error: "You can only access your own data." },
      { status: 403 }
    );
  }

  const [qs, savedAnswers, savedGrades] = await Promise.all([
    db
      .select()
      .from(questions)
      .where(eq(questions.examId, exam.id))
      .orderBy(asc(questions.orderIndex)),
    db.select().from(answers).where(eq(answers.attemptId, id)),
    db.select().from(grades).where(eq(grades.attemptId, id)),
  ]);

  const answerById = new Map(savedAnswers.map((a) => [a.questionId, a.text]));
  const gradeById = new Map(savedGrades.map((g) => [g.questionId, g]));

  const totalPossible = qs.reduce((s, q) => s + q.marks, 0);

  return Response.json({
    report: {
      type: "student",
      studentName: attempt.studentName,
      exam: {
        title: exam.title,
        subject: exam.subject,
        accessCode: exam.accessCode,
        status: exam.status,
        totalMarks: totalPossible,
      },
      attempt: {
        status: attempt.status,
        startedAt: attempt.startedAt.toISOString(),
        submittedAt: attempt.submittedAt?.toISOString() ?? null,
        totalScore: attempt.totalScore,
        overallFeedback: attempt.overallFeedback,
      },
      questions: qs.map((q, i) => ({
        number: i + 1,
        text: q.text,
        marks: q.marks,
        answer: answerById.get(q.id) ?? "",
        marksAwarded: gradeById.get(q.id)?.marksAwarded ?? null,
        feedback: gradeById.get(q.id)?.feedback ?? "",
      })),
    },
  });
}
