import { NextResponse } from "next/server";
import { captureProfile, findUserByToken } from "@/lib/capture";
import { parseProfile } from "@/lib/profile-input";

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

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_profile", message: "Body must be JSON." },
      { status: 400 },
    );
  }

  const parsed = parseProfile(body);
  if (typeof parsed === "string") {
    return NextResponse.json(
      { ok: false, error: "invalid_profile", message: parsed },
      { status: 400 },
    );
  }

  const result = await captureProfile(user.id, parsed);
  if (result.outcome === "no_credits") {
    return NextResponse.json(
      {
        ok: false,
        error: "no_credits",
        message: "Your credit balance is empty. Nothing was saved.",
        ledger: result.ledger,
      },
      { status: 402 },
    );
  }

  return NextResponse.json({
    ok: true,
    outcome: result.outcome,
    reason: result.outcome === "duplicate" ? result.reason : null,
    candidate: result.candidate,
    ledger: result.ledger,
    alert: result.ledger.alert,
  });
}
