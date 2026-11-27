import { NextResponse } from "next/server";
import { desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { attempts, exams, questions } from "@/db/schema";
import { requireTeacher } from "@/lib/auth";

const CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"; // no I/L/O/0/1

function generateAccessCode(): string {
  let code = "";
  for (let i = 0; i < 6; i++) {
    code += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return code;
}

/** POST /api/exams — teacher creates a draft examination (their own). */
export async function POST(req: Request) {
  const p = await requireTeacher(req);
  if (p instanceof Response) return p;

  let body: {
    title?: string;
    subject?: string;
    instructions?: string;
    durationMinutes?: number;
    questions?: { text: string; marks: number }[];
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  const qs = (body.questions ?? [])
    .map((q) => ({
      text: (q?.text ?? "").trim(),
      marks: Math.max(1, Math.min(100, Math.round(Number(q?.marks) || 5))),
    }))
    .filter((q) => q.text.length > 0);

  if (!title || qs.length === 0) {
    return NextResponse.json(
      { error: "An exam needs a title and at least one question." },
      { status: 400 }
    );
  }

  const [exam] = await db
    .insert(exams)
    .values({
      teacherId: p.teacherId,
      title,
      subject: (body.subject ?? "General").trim() || "General",
      instructions: (body.instructions ?? "").trim(),
      durationMinutes: Math.max(0, Math.min(600, Math.round(Number(body.durationMinutes) || 0))),
      accessCode: generateAccessCode(),
      status: "draft",
    })
    .returning();

  await db.insert(questions).values(
    qs.map((q, i) => ({ examId: exam.id, orderIndex: i, text: q.text, marks: q.marks }))
  );

  return NextResponse.json({ exam }, { status: 201 });
}

/**
 * GET /api/exams — teacher lists their exams plus platform (shared) exams,
 * with question + submission counts.
 */
export async function GET(req: Request) {
  const p = await requireTeacher(req);
  if (p instanceof Response) return p;

  // Admin or shared demo workspace (teacherId null): see everything.
  const scope =
    p.kind === "admin" || p.teacherId === null
      ? undefined
      : or(eq(exams.teacherId, p.teacherId as string), isNull(exams.teacherId));

  const rows = await db
    .select()
    .from(exams)
    .where(scope) // undefined = no filter (admin / shared demo workspace sees all)
    .orderBy(desc(exams.createdAt));

  const withCounts = await Promise.all(
    rows.map(async (e) => {
      const [q, s] = await Promise.all([
        db
          .select({ marks: questions.marks })
          .from(questions)
          .where(eq(questions.examId, e.id)),
        db.select({ status: attempts.status }).from(attempts).where(eq(attempts.examId, e.id)),
      ]);
      return {
        id: e.id,
        title: e.title,
        subject: e.subject,
        durationMinutes: e.durationMinutes,
        instructions: e.instructions,
        accessCode: e.accessCode,
        status: e.status,
        createdAt: e.createdAt.toISOString(),
        isPlatform: e.teacherId === null,
        questionCount: q.length,
        totalMarks: q.reduce((sum, x) => sum + x.marks, 0),
        questions: await db
          .select()
          .from(questions)
          .where(eq(questions.examId, e.id))
          .orderBy(questions.orderIndex),
        submissions: s.length,
        inProgress: s.filter((a) => a.status === "in_progress").length,
        submitted: s.filter((a) => a.status === "submitted").length,
        graded: s.filter((a) => a.status === "graded").length,
      };
    })
  );

  return NextResponse.json({ exams: withCounts });
}
