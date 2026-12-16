import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { listCandidates } from "@/lib/capture";
import { getMongoDb } from "@/lib/db";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }
  if (!user.companyId) {
    return NextResponse.json({ ok: false, error: "forbidden" }, { status: 403 });
  }
  return NextResponse.json({ ok: true, candidates: await listCandidates(user.companyId) });
}

export async function PATCH(request: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ ok: false, error: "unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_body", message: "Body must be JSON." },
      { status: 400 },
    );
  }

  const record = body as { id?: unknown; notes?: unknown };
  const id = typeof record.id === "string" ? record.id : "";
  const notes = typeof record.notes === "string" ? record.notes.slice(0, 4000) : null;
  if (!id || notes === null) {
    return NextResponse.json(
      { ok: false, error: "invalid_body", message: "id and notes are required." },
      { status: 400 },
    );
  }

  const db = await getMongoDb();
  const existing = await db.collection("candidates").findOne({ id });
  if (!user.companyId || !existing || existing.companyId !== user.companyId) {
    return NextResponse.json(
      { ok: false, error: "not_found", message: "No candidate with that id." },
      { status: 404 },
    );
  }

  await db.collection("candidates").updateOne(
    { id, companyId: user.companyId },
    { $set: { notes } },
  );
  const updated = await db.collection("candidates").findOne({ id });
  return NextResponse.json({ ok: true, candidate: updated });
}
