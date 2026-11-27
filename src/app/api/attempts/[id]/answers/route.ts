import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { answers, attempts } from "@/db/schema";

/**
 * PUT /api/attempts/[id]/answers — autosave one answer (upsert).
 * Body: { questionId: string, text: string }
 *
 * Called (debounced) on every edit and immediately before submission,
 * so answers are never lost if the page closes or the network drops.
 */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: { questionId?: string; text?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const questionId = (body.questionId ?? "").trim();
  const text = typeof body.text === "string" ? body.text : "";
  if (!questionId) {
    return NextResponse.json({ error: "Missing questionId." }, { status: 400 });
  }

  // Only in-progress attempts accept saves.
  const [attempt] = await db
    .select({ status: attempts.status })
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
  const [row] = await db
    .insert(answers)
    .values({ attemptId: id, questionId, text: text.slice(0, 20000), lastSavedAt: now })
    .onConflictDoUpdate({
      target: [answers.attemptId, answers.questionId],
      set: { text: text.slice(0, 20000), lastSavedAt: now },
    })
    .returning();

  return NextResponse.json({
    ok: true,
    questionId,
    savedAt: row.lastSavedAt.toISOString(),
  });
}
