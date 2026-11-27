import { NextResponse } from "next/server";
import { db } from "@/db";
import { lessons, practiceQuestions } from "@/db/schema";
import { requireTeacher } from "@/lib/auth";

/** GET /api/practice?lessonId=<id> — student fetches practice questions. */
export async function GET(req: Request) {
  const url = new URL(req.url);
  const lessonId = url.searchParams.get("lessonId");

  const [qs, lessonRows] = await Promise.all([
    db.select().from(practiceQuestions),
    db.select({ id: lessons.id, title: lessons.title }).from(lessons),
  ]);

  const lessonTitles = new Map(lessonRows.map((l) => [l.id, l.title]));
  const filtered = lessonId ? qs.filter((q) => q.lessonId === lessonId) : qs;

  return NextResponse.json({
    questions: filtered.map((q) => ({
      id: q.id,
      text: q.text,
      options: safeParseOptions(q.options),
      correctIndex: q.correctIndex,
      explanation: q.explanation,
      lessonTitle: q.lessonId ? (lessonTitles.get(q.lessonId) ?? null) : null,
      isPlatform: q.teacherId === null,
    })),
  });
}

/** POST /api/practice — teacher creates a practice question (logged in). */
export async function POST(req: Request) {
  const p = await requireTeacher(req);
  if (p instanceof Response) return p;

  let body: {
    lessonId?: string | null;
    text?: string;
    options?: string[];
    correctIndex?: number;
    explanation?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const text = (body.text ?? "").trim();
  const options = (body.options ?? []).map((o) => (o ?? "").trim()).filter(Boolean);
  if (options.length < 2) {
    return NextResponse.json(
      { error: "A practice question needs a prompt and at least two options." },
      { status: 400 }
    );
  }
  const correctIndex = Math.max(0, Math.min(options.length - 1, Number(body.correctIndex) || 0));

  const [q] = await db
    .insert(practiceQuestions)
    .values({
      teacherId: p.kind === "teacher" ? p.teacherId : null,
      lessonId: body.lessonId ?? null,
      text,
      options: JSON.stringify(options),
      correctIndex,
      explanation: (body.explanation ?? "").trim(),
    })
    .returning();

  return NextResponse.json(
    { question: { ...q, options: safeParseOptions(q.options) } },
    { status: 201 }
  );
}

export function safeParseOptions(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return [];
  }
}
