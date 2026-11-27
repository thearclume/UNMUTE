import { db } from "@/db";
import { sql } from "drizzle-orm";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    await db.execute(sql`select 1`);
    return Response.json({
      ok: true,
      db: true,
      wisprConfigured: Boolean(process.env.WISPR_API_KEY),
    });
  } catch {
    return Response.json({ ok: false, db: false }, { status: 500 });
  }
}
