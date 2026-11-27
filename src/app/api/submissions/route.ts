import { desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams } from "@/db/schema";
import { requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/submissions — teacher (scoped to own + platform exams) or admin
 * (all). Optional ?status= filter.
 */
export async function GET(req: Request) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const url = new URL(req.url);
  const status = url.searchParams.get("status");

  // Admin or shared demo workspace (teacherId null): see everything.
  const examScope =
    p.kind === "admin" || p.teacherId === null
      ? undefined
      : or(eq(exams.teacherId, p.teacherId as string), isNull(exams.teacherId));

  const rows = await db
    .select({
      id: attempts.id,
      examId: attempts.examId,
      studentName: attempts.studentName,
      status: attempts.status,
      startedAt: attempts.startedAt,
      submittedAt: attempts.submittedAt,
      totalScore: attempts.totalScore,
      examTitle: exams.title,
      examSubject: exams.subject,
      examStatus: exams.status,
      accessCode: exams.accessCode,
    })
    .from(attempts)
    .innerJoin(exams, eq(attempts.examId, exams.id))
    .where(examScope)
    .orderBy(desc(attempts.startedAt));

  const filtered =
    status && status !== "all" ? rows.filter((r) => r.status === status) : rows;

  return Response.json({
    submissions: filtered.map((r) => ({
      ...r,
      startedAt: r.startedAt.toISOString(),
      submittedAt: r.submittedAt ? r.submittedAt.toISOString() : null,
    })),
  });
}
