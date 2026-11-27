/**
 * Server-only runtime configuration for UNMUTE.
 *
 * Lets an admin set the Wispr Flow API key and the PostgreSQL connection
 * string from the admin dashboard (no code or env-file editing). Values are
 * persisted in `data/config.json` (gitignored), applied to process.env at
 * boot and on save, and therefore survive restarts of the app instance.
 *
 * Precedence: dashboard-saved values win over .env / docker-compose values.
 * This module must only ever be imported from server code.
 */
import fs from "fs";
import path from "path";

const DATA_DIR = path.join(process.cwd(), "data");
const FILE = path.join(DATA_DIR, "config.json");

export interface RuntimeConfig {
  wisprApiKey?: string;
  databaseUrl?: string;
}

let cached: RuntimeConfig | null = null;
// Ephemeral-host fallback (e.g. Vercel serverless): when the file system is
// read-only/unavailable, saves live in this process instance instead.
let memory: RuntimeConfig = {};
let fsUsable: boolean | null = null;

export function loadRuntimeConfig(): RuntimeConfig {
  if (cached) return cached;
  let file: RuntimeConfig = {};
  try {
    file = JSON.parse(fs.readFileSync(FILE, "utf8")) as RuntimeConfig;
  } catch {
    file = {};
  }
  cached = { ...file, ...memory };
  return cached;
}

/**
 * Apply dashboard-saved values to the live process environment.
 * Called once when the DB module loads (before the pool is created) and
 * again after every save.
 */
export function applyRuntimeConfig(): void {
  const cfg = loadRuntimeConfig();
  if (cfg.wisprApiKey) process.env.WISPR_API_KEY = cfg.wisprApiKey;
  if (cfg.databaseUrl) process.env.DATABASE_URL = cfg.databaseUrl;
}

/**
 * Save (or clear, with empty string/null) dashboard overrides.
 * Returns the saved config plus whether it was durably persisted to disk
 * (false on ephemeral file systems such as Vercel — the value then applies
 * to the current instance only).
 */
export function saveRuntimeConfig(
  patch: { wisprApiKey?: string | null; databaseUrl?: string | null }
): { config: RuntimeConfig; persisted: boolean } {
  const next: RuntimeConfig = { ...loadRuntimeConfig() };
  if ("wisprApiKey" in patch) {
    if (patch.wisprApiKey) next.wisprApiKey = patch.wisprApiKey;
    else delete next.wisprApiKey;
  }
  if ("databaseUrl" in patch) {
    if (patch.databaseUrl) next.databaseUrl = patch.databaseUrl;
    else delete next.databaseUrl;
  }

  let persisted = true;
  try {
    if (fsUsable !== false) {
      fs.mkdirSync(DATA_DIR, { recursive: true });
      fs.writeFileSync(FILE, JSON.stringify(next, null, 2));
      // Verify it's really durable (some hosts allow write but not readback).
      fs.readFileSync(FILE, "utf8");
      fsUsable = true;
    } else {
      persisted = false;
    }
  } catch {
    persisted = false;
    fsUsable = false;
  }

  if (!persisted) {
    // Ephemeral filesystem (e.g. Vercel): keep it in this instance.
    memory = { ...next };
  }
  cached = next;
  applyRuntimeConfig();
  return { config: next, persisted };
}

function maskKey(value: string): string {
  if (!value) return "";
  const last4 = value.slice(-4);
  return `••••${last4}`;
}

function maskDbUrl(url: string): string {
  if (!url) return "";
  try {
    const u = new URL(url);
    const port = u.port || "5432";
    return `${u.protocol}//${u.hostname}:${port}${u.pathname}`;
  } catch {
    return "(unparseable URL)";
  }
}

export type ConfigSource = "dashboard" | "environment" | null;

function source(fileValue: string | undefined, envValue: string | undefined): ConfigSource {
  if (fileValue) return "dashboard";
  if (envValue) return "environment";
  return null;
}

export function configStatus() {
  const file = loadRuntimeConfig();
  const wispr = process.env.WISPR_API_KEY ?? "";
  const dbUrl = process.env.DATABASE_URL ?? "";
  return {
    wispr: {
      configured: Boolean(wispr),
      source: source(file.wisprApiKey, wispr),
      masked: maskKey(wispr),
    },
    database: {
      configured: Boolean(dbUrl),
      source: source(file.databaseUrl, dbUrl),
      target: maskDbUrl(dbUrl),
    },
    adminCodeSource: (process.env.UNMUTE_ADMIN_CODE ? "environment" : "default") as
      | "environment"
      | "default",
  };
}
