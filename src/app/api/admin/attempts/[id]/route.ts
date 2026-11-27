import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts } from "@/db/schema";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * DELETE /api/admin/attempts/[id] — admin deletes one student response.
 * Cascades: the attempt's saved answers and teacher grades go with it.
 */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  const { id } = await params;
  const [existing] = await db
    .select({ id: attempts.id })
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);
  if (!existing) {
    return NextResponse.json({ error: "Response not found." }, { status: 404 });
  }

  await db.delete(attempts).where(eq(attempts.id, id));
  return NextResponse.json({ ok: true, message: "Response deleted." });
}
