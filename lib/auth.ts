import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { getMongoDb } from "./db";

const COOKIE = "keel_session";
const FOURTEEN_DAYS = 60 * 60 * 24 * 14;

export type UserDoc = {
  id: string;
  email: string;
  name: string;
  role: string;
  companyId?: string;
  blocked?: boolean;
  apiToken?: string;
  passwordHash: string;
};

export type RecruiterUser = UserDoc & { companyId: string; role: "recruiter" };

function asUser(row: unknown): UserDoc {
  return row as unknown as UserDoc;
}

export function dashboardPathForUser(user: Pick<UserDoc, "role">) {
  return user.role === "super_admin" ? "/admin" : "/desk";
}

export async function createSession(
  userId: string,
  cookie?: { sameSite?: "lax" | "none"; secure?: boolean },
) {
  const id = randomUUID();
  const expiresAt = Date.now() + FOURTEEN_DAYS * 1000;
  const db = await getMongoDb();
  await db.collection("sessions").insertOne({ id, userId, expiresAt });
  const sameSite = cookie?.sameSite ?? "lax";
  const jar = await cookies();
  jar.set(COOKIE, id, {
    httpOnly: true,
    sameSite,
    secure: cookie?.secure ?? sameSite === "none",
    path: "/",
    maxAge: FOURTEEN_DAYS,
  });
  return id;
}

export async function clearSession() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (id) {
    const db = await getMongoDb();
    await db.collection("sessions").deleteOne({ id });
  }
  jar.delete(COOKIE);
}

export async function isCompanyBlocked(companyId: string | undefined): Promise<boolean> {
  if (!companyId) return false;
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  return Boolean(company?.blocked);
}

export async function isUserActive(user: UserDoc | null): Promise<boolean> {
  if (!user) return false;
  if (user.blocked) return false;
  if (user.role === "super_admin") return true;
  return !(await isCompanyBlocked(user.companyId));
}

export async function getCurrentUser(): Promise<UserDoc | null> {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (!id) return null;
  const db = await getMongoDb();
  const session = await db.collection("sessions").findOne({ id });
  if (!session || session.expiresAt < Date.now()) {
    if (session) await db.collection("sessions").deleteOne({ id });
    return null;
  }
  const row = await db.collection("users").findOne({ id: session.userId });
  if (!row) return null;
  const user = asUser(row);
  if (!(await isUserActive(user))) {
    await db.collection("sessions").deleteOne({ id });
    const cookieJar = await cookies();
    cookieJar.delete(COOKIE);
    return null;
  }
  return user;
}

export async function requireUser(): Promise<RecruiterUser> {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (user.role === "super_admin") redirect("/admin");
  if (!user.companyId) redirect("/login");
  return user as RecruiterUser;
}

export async function requireSuperAdmin() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (!id) redirect("/login");
  const db = await getMongoDb();
  const session = await db.collection("sessions").findOne({ id });
  if (!session || session.expiresAt < Date.now()) {
    if (session) await db.collection("sessions").deleteOne({ id });
    redirect("/login");
  }
  const row = await db.collection("users").findOne({ id: session.userId });
  const user = row ? asUser(row) : null;
  if (!user || user.role !== "super_admin" || user.blocked) redirect("/login");
  return user;
}