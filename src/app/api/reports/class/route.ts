import { desc, eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams } from "@/db/schema";
import { canView, requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/reports/class?examId=<id> — complete class report for one exam
 * (owner or admin): every attempt with score + summary statistics.
 */
export async function GET(req: Request) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const url = new URL(req.url);
  const examId = url.searchParams.get("examId") ?? "";

  const [exam] = await db
    .select()
    .from(exams)
    .where(eq(exams.id, examId))
    .limit(1);
  if (!exam) {
    return Response.json({ error: "Exam not found." }, { status: 404 });
  }
  if (!canView(exam.teacherId, p)) {
    return Response.json(
      { error: "You can only access your own data." },
      { status: 403 }
    );
  }

  const rows = await db
    .select()
    .from(attempts)
    .where(eq(attempts.examId, exam.id))
    .orderBy(desc(attempts.startedAt));

  const graded = rows.filter((r) => r.status === "graded" && r.totalScore !== null);
  const totalMarks = graded.length
    ? graded.reduce((s, r) => s + (r.totalScore ?? 0), 0) / graded.length
    : null;

  return Response.json({
    report: {
      type: "class",
      exam: {
        id: exam.id,
        title: exam.title,
        subject: exam.subject,
        accessCode: exam.accessCode,
        status: exam.status,
        durationMinutes: exam.durationMinutes,
      },
      rows: rows.map((r) => ({
        attemptId: r.id,
        studentName: r.studentName,
        status: r.status,
        startedAt: r.startedAt.toISOString(),
        submittedAt: r.submittedAt?.toISOString() ?? null,
        totalScore: r.totalScore,
      })),
      stats: {
        totalAttempts: rows.length,
        submitted: rows.filter((r) => r.status !== "in_progress").length,
        graded: graded.length,
        averageScore:
          totalMarks === null ? null : Math.round((totalMarks as number) * 10) / 10,
        highestScore: graded.length
          ? Math.max(...graded.map((r) => r.totalScore ?? 0))
          : null,
        lowestScore: graded.length
          ? Math.min(...graded.map((r) => r.totalScore ?? 0))
          : null,
      },
    },
  });
}
