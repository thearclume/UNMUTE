import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { exams, questions } from "@/db/schema";

/** GET /api/exams/by-code?code=XXXXXX — student looks up a published exam. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const code = (url.searchParams.get("code") ?? "").trim().toUpperCase();
  if (!code) {
    return NextResponse.json({ error: "Missing exam code." }, { status: 400 });
  }

  const [exam] = await db
    .select()
    .from(exams)
    .where(eq(exams.accessCode, code))
    .limit(1);

  if (!exam || exam.status !== "active") {
    return NextResponse.json(
      { error: "This exam code is not valid, or the exam is not open yet." },
      { status: 404 }
    );
  }

  const qs = await db
    .select()
    .from(questions)
    .where(eq(questions.examId, exam.id))
    .orderBy(asc(questions.orderIndex));

  return NextResponse.json({
    exam: {
      id: exam.id,
      title: exam.title,
      subject: exam.subject,
      instructions: exam.instructions,
      durationMinutes: exam.durationMinutes,
      accessCode: exam.accessCode,
    },
    questions: qs.map((q) => ({
      id: q.id,
      text: q.text,
      marks: q.marks,
      orderIndex: q.orderIndex,
    })),
  });
}
