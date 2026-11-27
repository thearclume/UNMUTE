import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { practiceQuestions } from "@/db/schema";
import { canManage, requireAdminOrTeacher } from "@/lib/auth";

/** DELETE /api/practice/[id] — owner deletes a practice question (cascades). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const [q] = await db
    .select()
    .from(practiceQuestions)
    .where(eq(practiceQuestions.id, id))
    .limit(1);
  if (!q) {
    return NextResponse.json({ error: "Practice question not found." }, { status: 404 });
  }
  if (!canManage(q.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only delete your own practice questions." },
      { status: 403 }
    );
  }

  await db.delete(practiceQuestions).where(eq(practiceQuestions.id, id));
  return NextResponse.json({ ok: true, message: "Practice question deleted." });
}
