import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { practiceQuestions } from "@/db/schema";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * DELETE /api/admin/practice/[id] — admin deletes a practice question.
 * Cascades: every recorded practice attempt for it.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const { id } = await params;
  const [existing] = await db
    .select({ id: practiceQuestions.id })
    .from(practiceQuestions)
    .where(eq(practiceQuestions.id, id))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Practice question not found." }, { status: 404 });
  }

  await db.delete(practiceQuestions).where(eq(practiceQuestions.id, id));
  return NextResponse.json({ ok: true, message: "Practice question deleted." });
}
