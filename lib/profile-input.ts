import { normalizePhone } from "./dedup";
import type { CaptureInput } from "./capture";

export function parseProfile(body: unknown): CaptureInput | string {
  if (!body || typeof body !== "object") return "Send a profile object.";
  const record = body as Record<string, unknown>;
  const fullName = stringField(record.fullName);
  const email = stringField(record.email);
  const phone = stringField(record.phone);
  const title = stringField(record.title);
  const source = stringField(record.source);
  const profileUrl = stringField(record.profileUrl);

  if (!fullName || !email || !phone || !title || !source || !profileUrl) {
    return "Name, email, phone, title, source, and profile URL are required.";
  }
  if (!email.includes("@")) return "Email needs an @.";
  if (normalizePhone(phone).length < 7) return "Phone needs at least 7 digits.";
  try {
    const url = new URL(profileUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "Profile URL must be http or https.";
    }
  } catch {
    return "Profile URL is not a valid URL.";
  }

  const notes = stringField(record.notes).slice(0, 4000);
  const skills = stringField(record.skills).slice(0, 500);
  const location = stringField(record.location).slice(0, 120);
  return { fullName, email, phone, title, source, profileUrl, notes, skills, location };
}

function stringField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
