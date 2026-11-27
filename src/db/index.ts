import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";
import { applyRuntimeConfig } from "@/lib/runtimeConfig";
import { SAFE_MIGRATION_SQL } from "@/lib/schemaSync";

type Db = NodePgDatabase<typeof schema>;

let client: Db | null = null;
let pool: Pool | null = null;
let schemaSyncAttempted = false;

// Apply admin-dashboard overrides (data/config.json) before anything else.
applyRuntimeConfig();

/**
 * Errors that mean "the database was cold / just reconnected" — safe to
 * retry. Free-tier Postgres (Replit, Neon scale-to-zero) sleeps after
 * inactivity; the first query after wake-up can take seconds or fail
 * outright. We retry those transparently so students and teachers never
 * see a blank screen.
 */
const TRANSIENT_DB_ERROR =
  /timeout|ECONNREFUSED|ECONNRESET|ETIMEDOUT|EPIPE|terminated|SSL|connection|canceling statement|server closed/i;

function makeResilient(p: Pool): Pool {
  const realQuery = (
    p.query as unknown as (text: string, values?: unknown) => Promise<unknown>
  ).bind(p);
  const withRetry = (text: string, values?: unknown, attempt = 0): Promise<unknown> =>
    realQuery(text, values).catch((err: Error & { query?: string }) => {
      const msg = err?.message ?? "";

      // Schema drift (e.g. a database created from an older schema):
      // run the safe, idempotent migration ONCE, then retry the query.
      if (
        !schemaSyncAttempted &&
        /does not exist/i.test(msg) &&
        !/password|permission/i.test(msg)
      ) {
        schemaSyncAttempted = true;
        return realQuery(SAFE_MIGRATION_SQL)
          .then(() => {
            console.log("[db] schema drift detected — safe migration applied, retrying");
            return withRetry(text, values, attempt + 1);
          })
          .catch((healErr: Error) => {
            console.error("[db] self-heal migration failed:", healErr?.message);
            throw err; // surface the original error if the heal itself fails
          });
      }

      if (attempt < 2 && TRANSIENT_DB_ERROR.test(msg)) {
        return new Promise((resolve) =>
          setTimeout(resolve, 700 * (attempt + 1))
        ).then(() => withRetry(text, values, attempt + 1));
      }
      throw err;
    });
  (p as unknown as { query: unknown }).query = withRetry;
  return p;
}

function getClient(): Db {
  if (client) return client;

  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "DATABASE_URL is not set. The database-backed parts of UNMUTE are unavailable until a PostgreSQL connection is configured. (Docker Compose provides it automatically.)"
    );
  }

  const globalForDb = globalThis as typeof globalThis & {
    __unmutePool?: Pool;
  };
  // Production-tuned: bounded size, generous statement timeout (a sleeping
  // DB can take a while to wake), and automatic retries on cold-start
  // errors so a first request after idle never 500s.
  const base =
    globalForDb.__unmutePool ??
    new Pool({
      connectionString: databaseUrl,
      max: 5,
      connectionTimeoutMillis: 15000,
      idleTimeoutMillis: 30000,
      query_timeout: 30000,
      statement_timeout: 30000,
    });
  pool = makeResilient(base);
  if (process.env.NODE_ENV !== "production") {
    globalForDb.__unmutePool = base;
  }

  // Warm the connection (and wake a sleeping DB) as soon as the module
  // loads, in the background — before the user's first request arrives.
  pool.query("select 1").catch(() => {});

  client = drizzle(pool, { schema });
  return client;
}

/**
 * Drop the live pool/client so the next query connects with the
 * (possibly just-changed) DATABASE_URL. Used by the admin settings route.
 */
export function resetDbClient(): void {
  client = null;
  if (pool) {
    const old = pool;
    pool = null;
    (globalThis as { __unmutePool?: Pool }).__unmutePool = undefined;
    old.end().catch(() => {});
  }
}

// Proxy so all existing `db.xxx(...)` call sites keep working unchanged.
export const db: Db = new Proxy({} as Db, {
  get(_target, prop, receiver) {
    return Reflect.get(getClient(), prop, receiver);
  },
});
