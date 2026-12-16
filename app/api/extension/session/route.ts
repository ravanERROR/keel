import { NextResponse } from "next/server";
import { createSession, dashboardPathForUser } from "@/lib/auth";
import { findUserByToken } from "@/lib/capture";
import { getMongoDb } from "@/lib/db";
import { randomBytes } from "node:crypto";

export const dynamic = "force-dynamic";

const TICKET_MS = 60_000;

function safePath(path: unknown) {
  return path === "/admin" ? "/admin" : "/desk";
}

export async function POST(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7).trim() : "";
  const user = token ? await findUserByToken(token) : null;
  if (!user) {
    return NextResponse.json(
      {
        ok: false,
        error: "invalid_token",
        message: "That token was rejected. Copy a fresh one from Keel Settings.",
      },
      { status: 401 },
    );
  }

  const code = randomBytes(24).toString("hex");
  const db = await getMongoDb();
  await db.collection("extensionLogins").insertOne({
    code,
    userId: user.id,
    path: dashboardPathForUser(user),
    expiresAt: Date.now() + TICKET_MS,
  });

  const openUrl = new URL("/api/extension/session", request.url);
  openUrl.search = "";
  openUrl.searchParams.set("code", code);

  return NextResponse.json({
    ok: true,
    name: user.name,
    url: openUrl.toString(),
  });
}

export async function GET(request: Request) {
  const code = new URL(request.url).searchParams.get("code")?.trim() ?? "";
  const db = await getMongoDb();
  const tickets = db.collection("extensionLogins");
  const ticket = code ? await tickets.findOne({ code }) : null;
  if (code) await tickets.deleteOne({ code });

  if (!ticket || typeof ticket.expiresAt !== "number" || ticket.expiresAt < Date.now()) {
    return NextResponse.redirect(new URL("/login?error=credentials", request.url));
  }

  const sessionId = await createSession(String(ticket.userId));
  const response = NextResponse.redirect(new URL(safePath(ticket.path), request.url));
  response.cookies.set("keel_session", sessionId, {
    httpOnly: true,
    sameSite: "lax",
    secure: new URL(request.url).protocol === "https:",
    path: "/",
    maxAge: 60 * 60 * 24 * 14,
  });
  return response;
}
