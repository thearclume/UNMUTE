import { NextResponse } from "next/server";
import { desc, eq, isNull, or } from "drizzle-orm";
import { db } from "@/db";
import { lessons } from "@/db/schema";
import { requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/lessons
 * - Students (no token): published lessons only.
 * - Teachers (token): their lessons (incl. drafts) + platform lessons.
 */
export async function GET(req: Request) {
  const p = await requireAdminOrTeacher(req).catch(() => null);

  let rows;
  if (p && !(p instanceof Response)) {
    rows = await db
      .select()
      .from(lessons)
      .where(or(eq(lessons.teacherId, p.teacherId as string), isNull(lessons.teacherId)))
      .orderBy(desc(lessons.createdAt));
  } else {
    rows = await db
      .select()
      .from(lessons)
      .where(eq(lessons.status, "published"))
      .orderBy(desc(lessons.createdAt));
  }

  return NextResponse.json({
    lessons: rows.map((l) => ({
      id: l.id,
      title: l.title,
      subject: l.subject,
      gradeBand: l.gradeBand,
      content: l.content,
      audio: l.audio,
      status: l.status,
      isPlatform: l.teacherId === null,
      createdAt: l.createdAt.toISOString(),
    })),
  });
}

/** POST /api/lessons — teacher creates a lesson (draft or published). */
export async function POST(req: Request) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  let body: {
    title?: string;
    subject?: string;
    gradeBand?: string;
    content?: string;
    audio?: string | null;
    status?: string;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const title = (body.title ?? "").trim();
  const content = (body.content ?? "").trim();
  if (!title || content.length < 40) {
    return NextResponse.json(
      { error: "A lesson needs a title and content of at least 40 characters." },
      { status: 400 }
    );
  }
  if (body.audio && body.audio.length > 3_500_000) {
    return NextResponse.json(
      { error: "That lesson audio is too large (keep it under about one minute)." },
      { status: 400 }
    );
  }

  const [lesson] = await db
    .insert(lessons)
    .values({
      teacherId: p.kind === "teacher" ? p.teacherId : null,
      title,
      subject: (body.subject ?? "General").trim() || "General",
      gradeBand: (body.gradeBand ?? "Grades 6-8").trim() || "Grades 6-8",
      content,
      audio: body.audio || null,
      status: body.status === "published" ? "published" : "draft",
    })
    .returning();

  return NextResponse.json({ lesson }, { status: 201 });
}
