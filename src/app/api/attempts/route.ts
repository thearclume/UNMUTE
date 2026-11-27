import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams } from "@/db/schema";

/** POST /api/attempts — student starts an attempt for an active exam. */
export async function POST(req: Request) {
  let body: { examId?: string; studentName?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const examId = (body.examId ?? "").trim();
  const studentName = (body.studentName ?? "").trim();
  if (!examId || !studentName) {
    return NextResponse.json(
      { error: "An exam and your name are required." },
      { status: 400 }
    );
  }

  const [exam] = await db
    .select()
    .from(exams)
    .where(eq(exams.id, examId))
    .limit(1);

  if (!exam || exam.status !== "active") {
    return NextResponse.json(
      { error: "This exam is not open right now. Please check the code with your teacher." },
      { status: 404 }
    );
  }

  const [attempt] = await db
    .insert(attempts)
    .values({ examId: exam.id, studentName: studentName.slice(0, 80) })
    .returning();

  return NextResponse.json({ attempt }, { status: 201 });
}
