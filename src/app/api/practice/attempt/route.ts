import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { practiceAttempts, practiceQuestions } from "@/db/schema";

/**
 * POST /api/practice/attempt — records a student's practice answer.
 * Body: { questionId, studentName, selectedIndex }
 * Returns whether the answer was correct so the UI can give instant feedback.
 */
export async function POST(req: Request) {
  let body: { questionId?: string; studentName?: string; selectedIndex?: number };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const questionId = (body.questionId ?? "").trim();
  const selectedIndex = Number(body.selectedIndex);
  if (!questionId || Number.isNaN(selectedIndex)) {
    return NextResponse.json({ error: "Invalid attempt." }, { status: 400 });
  }

  const [question] = await db
    .select()
    .from(practiceQuestions)
    .where(eq(practiceQuestions.id, questionId))
    .limit(1);

  if (!question) {
    return NextResponse.json({ error: "Question not found." }, { status: 404 });
  }

  const isCorrect = selectedIndex === question.correctIndex;

  const [row] = await db
    .insert(practiceAttempts)
    .values({
      questionId,
      studentName: (body.studentName ?? "").trim().slice(0, 80),
      selectedIndex,
      isCorrect,
    })
    .returning();

  return NextResponse.json({
    ok: true,
    isCorrect,
    correctIndex: question.correctIndex,
    explanation: question.explanation,
    recordedAt: row.attemptedAt.toISOString(),
  });
}
