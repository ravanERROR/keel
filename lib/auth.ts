import "server-only";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { randomUUID } from "node:crypto";
import { getMongoDb } from "./db";

const COOKIE = "keel_session";
const FOURTEEN_DAYS = 60 * 60 * 24 * 14;

export async function createSession(userId: string) {
  const id = randomUUID();
  const expiresAt = Date.now() + FOURTEEN_DAYS * 1000;
  const db = await getMongoDb();
  await db.collection("sessions").insertOne({ id, userId, expiresAt });
  const jar = await cookies();
  jar.set(COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: FOURTEEN_DAYS,
  });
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

export async function getCurrentUser() {
  const jar = await cookies();
  const id = jar.get(COOKIE)?.value;
  if (!id) return null;
  const db = await getMongoDb();
  const session = await db.collection("sessions").findOne({ id });
  if (!session || session.expiresAt < Date.now()) {
    if (session) await db.collection("sessions").deleteOne({ id });
    return null;
  }
  return db.collection("users").findOne({ id: session.userId });
}

export async function requireUser() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  return user;
}

export async function requireAdmin() {
  const user = await requireUser();
  if (user.role !== "admin") redirect("/desk");
  return user;
}
