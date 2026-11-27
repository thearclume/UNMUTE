import { asc, eq, isNull } from "drizzle-orm";
import { db } from "@/db";
import {
  attempts,
  exams,
  lessons,
  practiceQuestions,
  teachers,
} from "@/db/schema";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * GET /api/admin/teachers — teacher directory with per-teacher platform
 * stats for the admin dashboard. Key-protected (contains teacher emails).
 */
export async function GET(req: Request) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const teacherRows = await db
    .select()
    .from(teachers)
    .orderBy(asc(teachers.createdAt));

  const teachersWithStats = await Promise.all(
    teacherRows.map(async (t) => {
      const [examsOf, attemptsOf, lessonsOf, practiceOf] = await Promise.all([
        db
          .select({ status: exams.status })
          .from(exams)
          .where(eq(exams.teacherId, t.id)),
        db
          .select({ status: attempts.status })
          .from(attempts)
          .innerJoin(exams, eq(attempts.examId, exams.id))
          .where(eq(exams.teacherId, t.id)),
        db.select({ id: lessons.id }).from(lessons).where(eq(lessons.teacherId, t.id)),
        db
          .select({ id: practiceQuestions.id })
          .from(practiceQuestions)
          .where(eq(practiceQuestions.teacherId, t.id)),
      ]);
      return {
        id: t.id,
        name: t.name,
        email: t.email,
        createdAt: t.createdAt.toISOString(),
        exams: {
          total: examsOf.length,
          active: examsOf.filter((e) => e.status === "active").length,
          closed: examsOf.filter((e) => e.status === "closed").length,
          draft: examsOf.filter((e) => e.status === "draft").length,
        },
        submissions: {
          total: attemptsOf.length,
          inProgress: attemptsOf.filter((a) => a.status === "in_progress").length,
          awaitingMarks: attemptsOf.filter((a) => a.status === "submitted").length,
          graded: attemptsOf.filter((a) => a.status === "graded").length,
        },
        lessons: lessonsOf.length,
        practiceQuestions: practiceOf.length,
      };
    })
  );

  const [platformExams, platformLessons] = await Promise.all([
    db.select({ id: exams.id }).from(exams).where(isNull(exams.teacherId)),
    db.select({ id: lessons.id }).from(lessons).where(isNull(lessons.teacherId)),
  ]);

  return Response.json({
    teachers: teachersWithStats,
    platform: {
      exams: platformExams.length,
      lessons: platformLessons.length,
    },
  });
}
