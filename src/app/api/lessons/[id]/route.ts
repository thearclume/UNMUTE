import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { lessonProgress, lessons } from "@/db/schema";
import { canManage, canView, requireAdminOrTeacher } from "@/lib/auth";

/**
 * GET /api/lessons/[id] — teacher opens one of their (or platform) lessons
 * for editing. Students read lessons from the list view.
 */
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const [lesson] = await db.select().from(lessons).where(eq(lessons.id, id)).limit(1);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  if (!canView(lesson.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only access your own data." },
      { status: 403 }
    );
  }
  return NextResponse.json({ lesson });
}

/**
 * PUT /api/lessons/[id] — owner edits a lesson (metadata, content, audio).
 * `audio: ""` removes a stored recording.
 */
export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const [lesson] = await db.select().from(lessons).where(eq(lessons.id, id)).limit(1);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  if (!canManage(lesson.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only edit your own lessons." },
      { status: 403 }
    );
  }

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

  if (body.audio && body.audio.length > 3_500_000) {
    return NextResponse.json(
      { error: "That lesson audio is too large (keep it under about one minute)." },
      { status: 400 }
    );
  }

  const patch: Record<string, unknown> = {};
  if (typeof body.title === "string" && body.title.trim()) patch.title = body.title.trim().slice(0, 200);
  if (typeof body.subject === "string" && body.subject.trim()) patch.subject = body.subject.trim().slice(0, 80);
  if (typeof body.gradeBand === "string" && body.gradeBand.trim()) patch.gradeBand = body.gradeBand.trim().slice(0, 40);
  if (typeof body.content === "string" && body.content.trim().length >= 40) patch.content = body.content.trim();
  if (body.audio !== undefined) patch.audio = body.audio || null;
  if (body.status === "published" || body.status === "draft") patch.status = body.status;

  const [updated] = await db.update(lessons).set(patch).where(eq(lessons.id, id)).returning();
  return NextResponse.json({ lesson: updated });
}

/** DELETE /api/lessons/[id] — owner deletes a lesson (cascades). */
export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const p = await requireAdminOrTeacher(req);
  if (p instanceof Response) return p;

  const { id } = await params;
  const [lesson] = await db.select().from(lessons).where(eq(lessons.id, id)).limit(1);
  if (!lesson) return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  if (!canManage(lesson.teacherId, p)) {
    return NextResponse.json(
      { error: "You can only delete your own lessons." },
      { status: 403 }
    );
  }

  await db.delete(lessons).where(eq(lessons.id, id));
  return NextResponse.json({ ok: true, message: "Lesson and linked data deleted." });
}

/**
 * POST /api/lessons/[id] — student marks a lesson read/complete (public,
 * published lessons only).
 */
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;

  let body: { studentName?: string; action?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const studentName = (body.studentName ?? "").trim();
  const action = body.action === "read" ? "read" : "complete";
  if (!studentName) {
    return NextResponse.json(
      { error: "Please enter your name first." },
      { status: 400 }
    );
  }

  const [lesson] = await db
    .select()
    .from(lessons)
    .where(eq(lessons.id, id))
    .limit(1);

  if (!lesson || lesson.status !== "published") {
    return NextResponse.json({ error: "Lesson not found." }, { status: 404 });
  }

  if (action === "complete") {
    const [existing] = await db
      .select({ id: lessonProgress.id })
      .from(lessonProgress)
      .where(
        and(
          eq(lessonProgress.lessonId, id),
          eq(lessonProgress.studentName, studentName)
        )
      )
      .limit(1);

    if (!existing) {
      await db
        .insert(lessonProgress)
        .values({ lessonId: id, studentName: studentName.slice(0, 80) });
    }
    return NextResponse.json({ ok: true, status: "completed" });
  }

  await db
    .insert(lessonProgress)
    .values({ lessonId: id, studentName: studentName.slice(0, 80) })
    .onConflictDoNothing();

  return NextResponse.json({ ok: true, status: "read" });
}
