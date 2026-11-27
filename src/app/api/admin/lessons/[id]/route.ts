import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { lessons } from "@/db/schema";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * DELETE /api/admin/lessons/[id] — admin deletes a UNMUTE EDU lesson.
 * Cascades: its student progress and any practice questions linked to it.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const { id } = await params;
  const [existing] = await db
    .select({ id: lessons.id })
    .from(lessons)
    .where(eq(lessons.id, id))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  await db.delete(lessons).where(eq(lessons.id, id));
  return NextResponse.json({ ok: true, message: "Lesson and linked data deleted." });
}
