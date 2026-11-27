/**
 * Idempotent schema sync — runs `drizzle-kit push` against DATABASE_URL.
 *
 * Push is diff-based: it creates everything that is missing and syncs what
 * changed, so it works against BOTH a brand-new database (Vercel/Neon first
 * deploy) and an already-populated one (re-deploys, sandbox DBs) with no
 * migration-journal state to get out of sync.
 *
 * Used by vercel.json at build time; safe to run any time, anywhere.
 */
require("dotenv").config();
const { execSync } = require("child_process");

const url = process.env.DATABASE_URL;
if (!url) {
  console.error(
    "✗ DATABASE_URL is not set — cannot apply the UNMUTE schema.\n" +
      "  On Vercel: Project → Settings → Environment Variables → add DATABASE_URL."
  );
  process.exit(1);
}

console.log("Syncing UNMUTE schema (drizzle-kit push — diff-based, idempotent)…");
try {
  execSync(
    `npx drizzle-kit push --dialect postgresql --schema ./src/db/schema.ts --url ${JSON.stringify(url)} --force`,
    { stdio: "inherit" }
  );
  console.log("✓ UNMUTE schema is up to date.");
} catch (e) {
  console.error("✗ Schema sync failed:", e.message);
  process.exit(1);
}
