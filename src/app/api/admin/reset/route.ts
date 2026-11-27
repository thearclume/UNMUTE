import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * POST /api/admin/reset — admin database wipes.
 * Body: { scope: "responses" | "all" }
 *
 *  - "responses": removes every student attempt with its answers and grades.
 *                 Exams and UNMUTE EDU content stay untouched.
 *  - "all":       factory reset — exams, responses, lessons, practice,
 *                 progress: the platform becomes completely empty.
 *
 * TRUNCATE ... CASCADE handles foreign-key order automatically.
 */
export async function POST(req: Request) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  let body: { scope?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  try {
    if (body.scope === "responses") {
      await db.execute(sql`TRUNCATE "attempts" CASCADE`);
      return NextResponse.json({
        ok: true,
        message:
          "All student responses, answers and grades were deleted. Exams and UNMUTE EDU content remain.",
      });
    }

    if (body.scope === "all") {
      await db.execute(
        sql`TRUNCATE "attempts", "answers", "grades", "questions", "exams", "lessons", "lesson_progress", "practice_attempts", "practice_questions" CASCADE`
      );
      return NextResponse.json({
        ok: true,
        message: "Factory reset complete. The platform is completely empty.",
      });
    }

    return NextResponse.json(
      { error: 'Unknown scope. Use "responses" or "all".' },
      { status: 400 }
    );
  } catch (e) {
    return NextResponse.json(
      { error: `Reset failed: ${(e as Error).message.slice(0, 200)}` },
      { status: 500 }
    );
  }
}
