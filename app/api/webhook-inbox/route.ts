import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { getMongoDb, NORTHWIND_ID } from "@/lib/db";
import { getCompany } from "@/lib/capture";
import { signatureMatches } from "@/lib/webhook";

export async function POST(request: Request) {
  const body = await request.text();
  const header = request.headers.get("x-keel-signature") ?? "";
  const company = await getCompany(NORTHWIND_ID);
  const ok = signatureMatches(company.webhookSecret, body, header);
  let count = 0;
  try {
    const parsed = JSON.parse(body) as { candidates?: unknown };
    count = Array.isArray(parsed.candidates) ? parsed.candidates.length : 0;
  } catch {
    count = 0;
  }

  const db = await getMongoDb();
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
  return NextResponse.json({ ok: true, received: count });
}
