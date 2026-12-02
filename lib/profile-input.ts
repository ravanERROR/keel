import { normalizePhone } from "./dedup";
import type { CaptureInput } from "./capture";
import {
  cleanLinkedInText,
  isLinkedInSource,
} from "./linkedin-text";
import { aggregateProfileSkills } from "./skills";

export function parseProfile(body: unknown): CaptureInput | string {
  if (!body || typeof body !== "object") return "Send a profile object.";
  const record = body as Record<string, unknown>;
  const fullName = stringField(record.fullName);
  const email = stringField(record.email);
  const phone = stringField(record.phone);
  const title = stringField(record.title);
  const source = stringField(record.source);
  const profileUrl = stringField(record.profileUrl);
  const externalId = stringField(record.externalId);

  if (!fullName || !title || !source || !profileUrl) {
    return "Name, title, source, and profile URL are required.";
  }
  if (email && !email.includes("@")) return "Email needs an @.";
  if (phone && normalizePhone(phone).length < 7) return "Phone needs at least 7 digits.";
  try {
    const url = new URL(profileUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      return "Profile URL must be http or https.";
    }
  } catch {
    return "Profile URL is not a valid URL.";
  }

  const notes = stringField(record.notes).slice(0, 4000);
  let skills = stringField(record.skills).slice(0, 2000);
  let location = stringField(record.location).slice(0, 120);
  let summary = stringField(record.summary).slice(0, 4000);
  let experience = stringField(record.experience).slice(0, 15000);
  let education = stringField(record.education).slice(0, 5000);
  let certifications = stringField(record.certifications).slice(0, 3000);
  let languages = stringField(record.languages).slice(0, 1000);
  let rawText = stringField(record.rawText).slice(0, 60000);

  let normalizedTitle = title;
  let normalizedName = fullName;
  if (isLinkedInSource(source, profileUrl)) {
    normalizedName = cleanLinkedInText(fullName);
    normalizedTitle = cleanLinkedInText(title);
    location = cleanLinkedInText(location).slice(0, 120);
    summary = cleanLinkedInText(summary).slice(0, 4000);
    experience = cleanLinkedInText(experience).slice(0, 15000);
    education = cleanLinkedInText(education).slice(0, 5000);
    certifications = cleanLinkedInText(certifications).slice(0, 3000);
    languages = cleanLinkedInText(languages).slice(0, 1000);
    rawText = cleanLinkedInText(rawText).slice(0, 60000);
    skills = aggregateProfileSkills(
      {
        skills,
        experience,
        education,
        certifications,
        rawText,
      },
      {
        skipRawTextIfStructuredSkillsFound: true,
        maxRawTextScan: 20_000,
      },
    ).slice(0, 2000);
  }

  return {
    fullName: normalizedName,
    email,
    phone,
    title: normalizedTitle,
    source,
    profileUrl,
    externalId,
    notes,
    skills,
    location,
    summary,
    experience,
    education,
    certifications,
    languages,
    rawText,
  };
}

function stringField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
