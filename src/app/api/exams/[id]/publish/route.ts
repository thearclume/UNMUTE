import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exams, questions } from "@/db/schema";
import { canManage, requireAdminOrTeacher } from "@/lib/auth";

/**
 * POST /api/exams/[id]/publish — exam lifecycle (owner only).
 * Body: { action: "publish" | "close" | "draft" }
 *  - publish: draft/closed → active (code becomes valid; needs ≥1 question)
 *  - close:   active → closed (no new attempts; in-progress ones can finish)
 *  - draft:   active/closed → draft
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const [exam] = await db.select().from(exams).where(eq(exams.id, id)).limit(1);
  if (!exam) return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  if (!canManage(exam.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only manage your own exams." },
      { status: 403 }
    );
  }

  let body: { action?: string };
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const action = body.action ?? "publish";
  let status: string | null = null;
  if (action === "publish") status = "active";
  else if (action === "close") status = "closed";
  else if (action === "draft") status = "draft";
  else {
    return NextResponse.json(
      { error: 'Unknown action. Use "publish", "close" or "draft".' },
      { status: 400 }
    );
  }

  if (status === "active") {
    const [q] = await db
      .select({ id: questions.id })
      .from(questions)
      .where(eq(questions.examId, id))
      .limit(1);
    if (!q) {
      return NextResponse.json(
        { error: "Add at least one question before publishing." },
        { status: 400 }
      );
    }
  }

  const [updated] = await db
    .update(exams)
    .set({ status: status as "draft" | "active" | "closed" })
    .where(eq(exams.id, id))
    .returning();

  return NextResponse.json({
    exam: {
      id: updated.id,
      title: updated.title,
      accessCode: updated.accessCode,
      status: updated.status,
      isPlatform: updated.teacherId === null,
    },
  });
}
