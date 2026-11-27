import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts } from "@/db/schema";

/** POST /api/attempts/[id]/submit — student submits their exam. */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  const [attempt] = await db
    .select({ id: attempts.id, status: attempts.status })
    .from(attempts)
    .where(eq(attempts.id, id))
    .limit(1);

  if (!attempt) {
    return NextResponse.json({ error: "Attempt not found." }, { status: 404 });
  }
  if (attempt.status !== "in_progress") {
    return NextResponse.json(
      { error: "This exam has already been submitted." },
      { status: 409 }
    );
  }

  const now = new Date();
  const [updated] = await db
    .update(attempts)
    .set({ status: "submitted", submittedAt: now })
    .where(eq(attempts.id, id))
    .returning();

  return NextResponse.json({
    ok: true,
    attempt: {
      id: updated.id,
      status: updated.status,
      submittedAt: updated.submittedAt?.toISOString() ?? null,
    },
  });
}
