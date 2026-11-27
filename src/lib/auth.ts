/**
 * Teacher authentication (server-only).
 *
 * - Passwords: scrypt (built-in node:crypto, no dependencies) with per-user
 *   salt and constant-time comparison.
 * - Sessions: random 256-bit tokens stored in teacher_sessions; the client
 *   sends them as `Authorization: Bearer <token>`.
 * - Ownership: exam/lesson/practice rows carry teacherId. NULL = platform
 *   content (visible to all teachers, editable by none). Teachers can manage
 *   only rows where teacherId === their id.
 */
import { randomBytes, scryptSync, timingSafeEqual } from "crypto";
import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { teacherSessions, teachers } from "@/db/schema";

export interface Principal {
  kind: "teacher" | "admin";
  teacherId: string | null; // null for admin
  name: string;
  email: string | null;
}

export const DEFAULT_ADMIN_KEY = "isometimesfeellikespidey";
export const DEFAULT_ADMIN_RIDDLE = "paneer";

export function expectedAdminKey(): string {
  return (process.env.UNMUTE_ADMIN_CODE || DEFAULT_ADMIN_KEY).trim();
}

export function expectedAdminRiddle(): string {
  return (process.env.UNMUTE_ADMIN_RIDDLE || DEFAULT_ADMIN_RIDDLE).trim().toLowerCase();
}

/* ---------------- passwords ---------------- */

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  try {
    const check = scryptSync(password, salt, 64);
    const expected = Buffer.from(hash, "hex");
    return check.length === expected.length && timingSafeEqual(check, expected);
  } catch {
    return false;
  }
}

/* ---------------- sessions ---------------- */

export function newToken(): string {
  return randomBytes(32).toString("hex");
}

export async function createSession(teacherId: string): Promise<string> {
  const token = newToken();
  await db.insert(teacherSessions).values({ teacherId, token });
  return token;
}

export async function findTeacherByToken(
  token: string
): Promise<{ id: string; name: string; email: string } | null> {
  if (!token) return null;
  const [row] = await db
    .select({
      id: teachers.id,
      name: teachers.name,
      email: teachers.email,
    })
    .from(teacherSessions)
    .innerJoin(teachers, eq(teacherSessions.teacherId, teachers.id))
    .where(eq(teacherSessions.token, token))
    .limit(1);
  return row ?? null;
}

export async function deleteSessionByToken(token: string): Promise<void> {
  if (!token) return;
  await db.delete(teacherSessions).where(eq(teacherSessions.token, token));
}

/* ---------------- guards ---------------- */

function tokenFrom(req: Request): string {
  const h = req.headers.get("authorization") ?? "";
  return h.startsWith("Bearer ") ? h.slice(7).trim() : "";
}

function unauthorized(msg = "Please log in as a teacher."): NextResponse {
  return NextResponse.json({ error: msg }, { status: 401 });
}

function forbidden(msg = "You can only access your own data."): NextResponse {
  return NextResponse.json({ error: msg }, { status: 403 });
}

/**
 * DEMO MODE — shared teacher access code.
 *
 * Teacher authentication (register/login) is disabled for the demo.
 * Anyone with the public access code (default "TEACHER", override with the
 * UNMUTE_TEACHER_CODE env var) gets the shared teacher workspace principal.
 * The code is sent as `Authorization: Bearer <code>`.
 */
export function expectedTeacherCode(): string {
  return (process.env.UNMUTE_TEACHER_CODE || "TEACHER").trim();
}

/**
 * Require the teacher access code. Returns the shared principal or a 401.
 * Every teacher API goes through this, so requests without the code can
 * never reach teacher features or student records.
 */
export async function requireTeacher(
  req: Request
): Promise<Principal | NextResponse> {
  const supplied = tokenFrom(req);
  if (!supplied || supplied !== expectedTeacherCode()) {
    return unauthorized("Teacher access code required.");
  }
  return { kind: "teacher", teacherId: null, name: "Teacher", email: null };
}

/**
 * Require either the admin key (x-admin-key header) or a teacher token.
 * Used by shared listing routes the admin dashboard also reads.
 */
export async function requireAdminOrTeacher(
  req: Request
): Promise<Principal | NextResponse> {
  const adminKey = (req.headers.get("x-admin-key") ?? "").trim();
  if (adminKey && adminKey === expectedAdminKey()) {
    return { kind: "admin", teacherId: null, name: "Admin", email: null };
  }
  return requireTeacher(req);
}

/* ---------------- ownership ---------------- */

/**
 * Manage = full CRUD.
 * - admin: everything
 * - teacher (shared demo workspace, teacherId null): everything
 */
export function canManage(ownedBy: string | null, p: Principal): boolean {
  if (p.kind === "admin") return true;
  if (p.teacherId === null) return true;
  return ownedBy === p.teacherId;
}

/**
 * View =
 * - admin: everything
 * - teacher (shared demo workspace, teacherId null): everything
 */
export function canView(ownedBy: string | null, p: Principal): boolean {
  if (p.kind === "admin") return true;
  if (p.teacherId === null) return true;
  return ownedBy === null || ownedBy === p.teacherId;
}

export { unauthorized, forbidden };
