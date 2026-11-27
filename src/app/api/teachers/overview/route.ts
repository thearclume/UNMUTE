import { and, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams, lessons } from "@/db/schema";
import { requireTeacher } from "@/lib/auth";

/**
 * GET /api/teachers/overview — teacher dashboard numbers.
 * Shared demo workspace (teacherId null) sees everything.
 */
export async function GET(req: Request) {
  const p = await requireTeacher(req);
  if (p instanceof Response) return p;

  const me = p.teacherId; // null = shared demo workspace

  const examScope = me
    ? or(eq(exams.teacherId, me), isNull(exams.teacherId))
    : undefined;

  // Exams this teacher can see.
  const examRows = await db
    .select({ id: exams.id, status: exams.status })
    .from(exams)
    .where(examScope);

  const byStatus: Record<string, number> = { draft: 0, active: 0, closed: 0 };
  for (const r of examRows) byStatus[r.status] = (byStatus[r.status] ?? 0) + 1;

  const examIds = examRows.map((r) => r.id);
  const zero = Promise.resolve([{ n: 0 }]);

  const [pending, graded, students, ownLessons, platformLessons] = await Promise.all([
    examIds.length
      ? db
          .select({ n: sql<number>`count(*)` })
          .from(attempts)
          .where(and(inArray(attempts.examId, examIds), eq(attempts.status, "submitted")))
      : zero,
    examIds.length
      ? db
          .select({ n: sql<number>`count(*)` })
          .from(attempts)
          .where(and(inArray(attempts.examId, examIds), eq(attempts.status, "graded")))
      : zero,
    examIds.length
      ? db
          .select({ n: sql<number>`count(DISTINCT "attempts"."student_name")` })
          .from(attempts)
          .where(inArray(attempts.examId, examIds))
      : zero,
    me
      ? db
          .select({ n: sql<number>`count(*)` })
          .from(lessons)
          .where(eq(lessons.teacherId, me))
      : db.select({ n: sql<number>`count(*)` }).from(lessons),
    db.select({ n: sql<number>`count(*)` }).from(lessons).where(isNull(lessons.teacherId)),
  ]);

  return Response.json({
    teacher: { id: me ?? "shared", name: p.name, email: p.email },
    counts: {
      exams: {
        draft: byStatus.draft ?? 0,
        active: byStatus.active ?? 0,
        closed: byStatus.closed ?? 0,
        total: examRows.length,
      },
      pendingEvaluation: Number(pending[0].n),
      publishedResults: Number(graded[0].n),
      students: Number(students[0].n),
      ownLessons: Number(ownLessons[0].n),
      platformLessons: Number(platformLessons[0].n),
    },
  });
}
