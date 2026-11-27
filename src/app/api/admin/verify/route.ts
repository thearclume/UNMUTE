import { NextResponse } from "next/server";
import { expectedAdminKey, expectedAdminRiddle } from "@/lib/adminGuard";

/**
 * POST /api/admin/verify — two-stage secret gate for the admin dashboard.
 *
 * Stage 1: the secret key   (env UNMUTE_ADMIN_CODE,  built-in default otherwise)
 * Stage 2: the gatekeeper's riddle — "chicken or mutton?"
 *         (env UNMUTE_ADMIN_RIDDLE, built-in default otherwise)
 *
 * Both values live only in this server route — they are never sent to the
 * browser or hinted in the UI.
 */

export async function POST(req: Request) {
  let body: { code?: string; answer?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Invalid request." }, { status: 400 });
  }

  const code = typeof body.code === "string" ? body.code.trim() : "";
  if (!code || code !== expectedAdminKey()) {
    return NextResponse.json(
      { ok: false, error: "That's not the key." },
      { status: 401 }
    );
  }

  // Key accepted — now the riddle.
  if (typeof body.answer !== "string") {
    return NextResponse.json({
      ok: false,
      stage: "riddle",
      challenge: "Chicken or mutton?",
    });
  }

  if (body.answer.trim().toLowerCase() !== expectedAdminRiddle()) {
    return NextResponse.json(
      {
        ok: false,
        stage: "riddle",
        error: "The gatekeeper shakes its head. Try again.",
      },
      { status: 401 }
    );
  }

  return NextResponse.json({ ok: true });
}
