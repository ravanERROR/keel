// import { appendFile, mkdir } from "node:fs/promises";
// import path from "node:path";
import { NextResponse } from "next/server";
import { captureProfile, findUserByToken } from "@/lib/capture";
import { parseProfile } from "@/lib/profile-input";

// Temporary: do not write capture payloads to logs/captures.jsonl.
// const CAPTURE_LOG = path.join(process.cwd(), "logs", "captures.jsonl");
//
// async function logCapture(payload: unknown) {
//   await mkdir(path.dirname(CAPTURE_LOG), { recursive: true });
//   await appendFile(CAPTURE_LOG, `${JSON.stringify(payload, null, 2)}\n\n`, "utf8");
// }

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { ok: false, error: "invalid_profile", message: "Body must be JSON." },
      { status: 400 },
    );
  }

  // try {
  //   await logCapture(body);
  // } catch {
  //   // Saving the profile still proceeds if the log file cannot be written.
  // }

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

  const parsed = parseProfile(body);
  if (typeof parsed === "string") {
    return NextResponse.json(
      { ok: false, error: "invalid_profile", message: parsed },
      { status: 400 },
    );
  }

  const result = await captureProfile(user.id, parsed);
  if (result.outcome === "blocked") {
    const messages: Record<string, string> = {
      user: "Your account is blocked. Nothing was saved.",
      company: "Your company is blocked. Nothing was saved.",
      candidate: "This candidate is blocked. Nothing was saved.",
    };
    return NextResponse.json(
      {
        ok: false,
        error: "blocked",
        reason: result.reason,
        message: messages[result.reason ?? "candidate"] ?? messages.candidate,
      },
      { status: 403 },
    );
  }

  return NextResponse.json({
    ok: true,
    outcome: result.outcome,
    reason: result.outcome === "duplicate" ? result.reason : null,
    candidate: result.candidate,
  });
}