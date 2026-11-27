import { NextResponse } from "next/server";
import { sql } from "drizzle-orm";
import { db, resetDbClient } from "@/db";
import { configStatus, saveRuntimeConfig } from "@/lib/runtimeConfig";
import { requireAdminKey } from "@/lib/adminGuard";

/**
 * GET /api/admin/settings — current (masked) configuration for the
 * admin dashboard: Wispr Flow key + database target, with their source.
 */
export async function GET() {
  return NextResponse.json({ ok: true, status: configStatus() });
}

/**
 * POST /api/admin/settings — save configuration from the web.
 * Body: { wisprApiKey?: string | null, databaseUrl?: string | null }
 *   - a value        → sets the dashboard override (wins over .env/compose),
 *   - "" / null      → removes the dashboard override (falls back to env).
 *
 * If databaseUrl is provided the live connection is reset and tested
 * (`select 1`) so the admin sees the result immediately.
 */
export async function POST(req: Request) {
  const denied = requireAdminKey(req);
  if (denied) return denied;

  let body: { wisprApiKey?: string | null; databaseUrl?: string | null };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const patch: { wisprApiKey?: string | null; databaseUrl?: string | null } = {};
  let dbChanged = false;

  if ("wisprApiKey" in body) {
    patch.wisprApiKey =
      typeof body.wisprApiKey === "string" ? body.wisprApiKey.trim() : null;
  }
  if ("databaseUrl" in body) {
    const url =
      typeof body.databaseUrl === "string" ? body.databaseUrl.trim() : "";
    if (url && !/^postgres(ql)?:\/\//i.test(url)) {
      return NextResponse.json(
        {
          error:
            "That does not look like a PostgreSQL URL. Expected: postgresql://user:password@host:port/dbname",
        },
        { status: 400 }
      );
    }
    patch.databaseUrl = url || null;
    dbChanged = true;
  }

  const { persisted } = saveRuntimeConfig(patch);
  const warning = persisted
    ? null
    : "Saved for this running instance, but this host's file system is ephemeral (e.g. Vercel). It will not survive a cold start — set the value as an environment variable for persistence.";

  let dbTest: { ok: boolean; message: string } | null = null;
  if (dbChanged) {
    resetDbClient();
    try {
      await db.execute(sql`select 1`);
      dbTest = { ok: true, message: "Database connection established." };
    } catch (e) {
      dbTest = {
        ok: false,
        message: `Connection failed: ${(e as Error).message.slice(0, 200)}`,
      };
    }
  }

  return NextResponse.json({ ok: true, status: configStatus(), dbTest, warning });
}
