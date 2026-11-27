import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { exams } from "@/db/schema";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * DELETE /api/admin/exams/[id] — admin deletes an exam.
 * Cascades: its questions, and every attempt/answer/grade made on it.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const { id } = await params;
  const [existing] = await db
    .select({ id: exams.id })
    .from(exams)
    .where(eq(exams.id, id))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Exam not found." }, { status: 404 });
  }

  await db.delete(exams).where(eq(exams.id, id));
  return NextResponse.json({ ok: true, message: "Exam and its responses deleted." });
}
