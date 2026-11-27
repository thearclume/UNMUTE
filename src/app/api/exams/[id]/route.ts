import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams, questions } from "@/db/schema";
import { canManage, canView, requireAdminOrTeacher } from "@/lib/auth";

async function loadExam(id: string) {
  const [exam] = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
  if (!exam) return null;
  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.examId, id))
    .orderBy(questions.orderIndex);
  const [attemptCount] = await db
    .select({ n: attempts.id })
    .from(attempts)
    .where(eq(attempts.examId, id));
  void attemptCount;
  const attemptsRows = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(eq(attempts.examId, id));
  return { exam, questions: qs, attemptCount: attemptsRows.length };
}

/** GET /api/exams/[id] — full exam detail (owner, platform, or admin). */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const data = await loadExam(id);
  if (!data) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  if (!canView(data.exam.teacherId, p)) {
    return NextResponse.json({ error: "You can only access your own data." }, { status: 403 });
  }

  return NextResponse.json({
    exam: {
      id: data.exam.id,
      title: data.exam.title,
      subject: data.exam.subject,
      instructions: data.exam.instructions,
      durationMinutes: data.exam.durationMinutes,
      accessCode: data.exam.accessCode,
      status: data.exam.status,
      isPlatform: data.exam.teacherId === null,
      createdAt: data.exam.createdAt.toISOString(),
      questionCount: data.questions.length,
      totalMarks: data.questions.reduce((s, q) => s + q.marks, 0),
      questions: data.questions,
      attemptCount: data.attemptCount,
    },
  });
}

/**
 * PUT /api/exams/[id] — owner edits their exam.
 * Metadata (title/subject/duration/instructions) is always editable.
 * Questions can be changed only while the exam has no attempts yet
 * (protects already-graded answers).
 */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const data = await loadExam(id);
  if (!data) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  if (!canManage(data.exam.teacherId, p)) {
    return NextResponse.json({ error: "You can only edit your own exams." }, { status: 403 });
  }

  let body: {
    title?: string;
    subject?: string;
    instructions?: string;
    durationMinutes?: number;
    questions?: { text: string; marks: number }[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) patch.title = body.title.trim().slice(0, 200);
  if (typeof body.subject === "string" && body.subject.trim()) patch.subject = body.subject.trim().slice(0, 80);
  if (typeof body.instructions === "string") patch.instructions = body.instructions.trim().slice(0, 2000);
  if (typeof body.durationMinutes === "number")
    patch.durationMinutes = Math.max(0, Math.min(600, Math.round(body.durationMinutes)));

  let questionError: string | null = null;
  if (body.questions) {
    if (data.attemptCount > 0) {
      questionError =
        "This exam already has student attempts — question changes are locked to protect saved answers.";
    } else {
      const qs = (body.questions ?? [])
        .map((q) => ({
          text: (q?.text ?? "").trim(),
          marks: Math.max(1, Math.min(100, Math.round(Number(q?.marks) || 5))),
        }))
        .filter((q) => q.text.length > 0);
      if (qs.length === 0) {
        questionError = "An exam needs at least one question.";
      } else {
        await db.delete(questions).where(eq(questions.examId, id));
        await db.insert(questions).values(
          qs.map((q, i) => ({ examId: id, orderIndex: i, text: q.text, marks: q.marks }))
        );
      }
    }
  }

  if (questionError) {
    return NextResponse.json({ error: questionError }, { status: 409 });
  }

  const [updated] = await db.update(exams).set(patch).where(eq(exams.id, id)).returning();
  return NextResponse.json({ exam: updated });
}

/** DELETE /api/exams/[id] — owner deletes their exam (cascades). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const data = await loadExam(id);
  if (!data) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  if (!canManage(data.exam.teacherId, p)) {
    return NextResponse.json({ error: "You can only delete your own exams." }, { status: 403 });
  }

  await db.delete(exams).where(eq(exams.id, id));
  return NextResponse.json({ ok: true, message: "Exam and its responses deleted." });
}
