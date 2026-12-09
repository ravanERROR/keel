import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getMongoDb } from "@/lib/db";
import { signatureMatches } from "@/lib/webhook";

export async function POST(
  request: Request,
  context: { params: Promise<{ companyId: string }> },
) {
  const { companyId } = await context.params;
  const body = await request.text();
  const header = request.headers.get("x-keel-signature") ?? "";
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) {
    return NextResponse.json(
      { ok: false, error: "unknown_company", message: "No company with that id." },
      { status: 404 },
    );
  }

  const ok = signatureMatches(String(company.webhookSecret), body, header);
  let count = 0;
  try {
    const parsed = JSON.parse(body) as { candidates?: unknown };
    count = Array.isArray(parsed.candidates) ? parsed.candidates.length : 0;
  } catch {
    count = 0;
  }

  await db.collection("webhookDeliveries").insertOne({
    id: randomUUID(),
    companyId: company.id,
    statusCode: ok ? 200 : 401,
    signatureOk: ok,
    candidateCount: count,
    detail: ok ? "Signature matched." : "Signature did not match.",
    createdAt: Date.now(),
  });

  if (!ok) {
    return NextResponse.json(
      { ok: false, error: "bad_signature", message: "Signature did not match." },
      { status: 401 },
    );
  }
  return NextResponse.json({ ok: true, received: count, companyId: company.id });
}
