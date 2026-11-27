import { NextResponse } from "next/server";
import { expectedTeacherCode } from "@/lib/auth";

/**
 * POST /api/teachers/verify — check the public demo access code.
 * Body: { code: string }
 * The expected code lives server-side (env UNMUTE_TEACHER_CODE, default
 * "TEACHER") — the client never hardcodes it.
 */
export async function POST(req: Request) {
  let body: { code?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }
  const code = (body.code ?? "").trim();
  if (code && code === expectedTeacherCode()) {
    return NextResponse.json({ ok: true });
  }
  return NextResponse.json(
    { ok: false, error: "That access code is not right. Try again." },
    { status: 401 }
  );
}
