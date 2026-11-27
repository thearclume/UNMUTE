import { NextResponse } from "next/server";

/**
 * Shared admin secrets + guard for destructive admin routes.
 *
 * The admin dashboard is a two-stage secret gate (key + riddle). Destructive
 * API calls additionally require the same secret key in the `x-admin-key`
 * request header, so the delete/reset endpoints cannot be invoked even if
 * someone never passed the browser gate.
 */

export const DEFAULT_ADMIN_KEY = "isometimesfeellikespidey";
export const DEFAULT_ADMIN_RIDDLE = "paneer";

export function expectedAdminKey(): string {
  return (process.env.UNMUTE_ADMIN_CODE || DEFAULT_ADMIN_KEY).trim();
}

export function expectedAdminRiddle(): string {
  return (process.env.UNMUTE_ADMIN_RIDDLE || DEFAULT_ADMIN_RIDDLE).trim().toLowerCase();
}

/** Returns a 403 response when the request lacks a valid admin key. */
export function requireAdminKey(req: Request): NextResponse | null {
  const got = (req.headers.get("x-admin-key") ?? "").trim();
  if (!got || got !== expectedAdminKey()) {
    return NextResponse.json(
      { ok: false, error: "Admin key required." },
      { status: 403 }
    );
  }
  return null;
}
