import { NextResponse } from "next/server";
import { recordInboundDelivery } from "@/lib/webhook";

export async function POST(request: Request) {
  const body = await request.text();
  const header = request.headers.get("x-keel-signature") ?? "";
  const inbound = await recordInboundDelivery(body, header);
  if (!inbound.ok) {
    return NextResponse.json(
      { ok: false, error: "bad_signature", message: "Signature did not match." },
      { status: 401 },
    );
  }
  return NextResponse.json({ ok: true, received: inbound.count });
}
