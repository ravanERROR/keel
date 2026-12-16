import { randomBytes } from "node:crypto";
import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { getMongoDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }

  let token = user.apiToken?.trim() ?? "";
  if (!token) {
    token = randomBytes(24).toString("hex");
    const db = await getMongoDb();
    await db.collection("users").updateOne({ id: user.id }, { $set: { apiToken: token } });
  }

  return NextResponse.json({ ok: true, token, name: user.name });
}
