import { emailsInText, joinEmails, joinPhones, listEmails, listPhones, phonesInText } from "./dedup";
import type { CaptureInput, ExperienceJob } from "./capture";
import {
  cleanLinkedInText,
  cleanProfileSummary,
  isLinkedInSource,
  reflowHighlightText,
  restoreHighlightTitle,
} from "./linkedin-text";
import { jobsFromLinkedInPage } from "./linkedin-experience";
import { absorbSkillsFromTitles, aggregateProfileSkills, filterSkillSegmentsFromTitle } from "./skills";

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
  let experience = experienceJobs(record.experience);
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
    summary = cleanProfileSummary(summary).slice(0, 4000);
    education = cleanLinkedInText(education).slice(0, 5000);
    certifications = cleanLinkedInText(certifications).slice(0, 3000);
    languages = cleanLinkedInText(languages).slice(0, 1000);
    rawText = cleanLinkedInText(rawText).slice(0, 60000);
    if (!experience.length) {
      experience = experienceJobs(jobsFromLinkedInPage(rawText, education));
    }
    experience = experience.map((job) => ({
      ...job,
      title: restoreHighlightTitle(job, rawText),
      description: reflowHighlightText(job.description),
    }));
    skills = aggregateProfileSkills(
      {
        skills,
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

  skills = absorbSkillsFromTitles(skills, [normalizedTitle, ...experience.map((job) => job.title)]).slice(0, 2000);
  normalizedTitle = filterSkillSegmentsFromTitle(normalizedTitle);
  const savedEmail = joinEmails(email, emailsInText(rawText).join("\n")).slice(0, 500);
  const savedPhone = joinPhones(phone, phonesInText(rawText).join("\n")).slice(0, 200);
  if (!listEmails(savedEmail).length) return "Email is required.";
  if (!listPhones(savedPhone).length) return "Phone is required.";

  return {
    fullName: normalizedName,
    email: savedEmail,
    phone: savedPhone,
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

const EXPERIENCE_JOB_LIMIT = 30;
const EXPERIENCE_LABEL_LIMIT = 200;
const EXPERIENCE_DESCRIPTION_LIMIT = 12000;
const DESCRIPTION_SECTION_END =
  /^(?:skills\s*:.*|education|certifications|languages|accomplishments)$/i;

function trimDescriptionAtNextSection(value: string) {
  const kept: string[] = [];
  for (const line of value.split("\n")) {
    const trimmed = line.trim();
    if (kept.some((item) => item.trim()) && DESCRIPTION_SECTION_END.test(trimmed)) break;
    kept.push(line);
  }
  return kept.join("\n").trim();
}

function jobString(value: unknown, max: number) {
  if (typeof value !== "string") return "";
  return trimDescriptionAtNextSection(value).slice(0, max);
}

function experienceJobs(value: unknown): ExperienceJob[] {
  if (!Array.isArray(value)) return [];
  const jobs: ExperienceJob[] = [];
  for (const item of value.slice(0, EXPERIENCE_JOB_LIMIT)) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const title = jobString(record.title, EXPERIENCE_LABEL_LIMIT);
    const company = jobString(record.company, EXPERIENCE_LABEL_LIMIT);
    if (!title && !company) continue;
    jobs.push({
      title,
      company,
      employmentType: jobString(record.employmentType, EXPERIENCE_LABEL_LIMIT),
      startDate: jobString(record.startDate, EXPERIENCE_LABEL_LIMIT),
      endDate: jobString(record.endDate, EXPERIENCE_LABEL_LIMIT),
      description: jobString(record.description, EXPERIENCE_DESCRIPTION_LIMIT),
    });
  }
  return jobs;
}

function stringField(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}
