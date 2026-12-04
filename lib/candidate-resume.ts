import { experienceTenureLabel, formatJobDuration } from "./linkedin-experience";
import { parseEducationBlocks } from "./linkedin-text";
import { listEmails, listPhones } from "./dedup";
import { parseSkillsList } from "./skills";
import {
  candidatePdfFilename,
  externalProfileHref,
  type CandidateResume,
  type ResumeEducation,
  type ResumeJob,
} from "./candidate-resume-model";

export { candidatePdfFilename, externalProfileHref };
export type { CandidateResume, ResumeEducation, ResumeJob };

export type CandidateResumeJobInput = {
  title?: string;
  company?: string;
  employmentType?: string;
  startDate?: string;
  endDate?: string;
  description?: string;
};

export type CandidateResumeInput = {
  fullName?: string;
  title?: string;
  location?: string;
  email?: string;
  phone?: string;
  profileUrl?: string;
  summary?: string;
  jobs?: CandidateResumeJobInput[];
  experienceText?: string;
  education?: string;
  skills?: string | string[];
  certifications?: string;
  languages?: string;
};

const MIDDLE_DOT = " \u00B7 ";
const EN_DASH = " \u2013 ";

function contactValues(value: unknown, list: (text: string) => string[]) {
  const text = presentLine(value);
  if (!text) return [];
  const parts = list(text);
  return parts.length ? parts : [text];
}

function presentLine(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\s+/g, " ").trim();
  if (!text || /^not captured$/i.test(text)) return "";
  return text;
}

function presentBlock(value: unknown): string {
  if (typeof value !== "string") return "";
  const text = value.replace(/\r\n/g, "\n").replace(/\r/g, "\n").trim();
  if (!text || /^not captured$/i.test(text)) return "";
  return text;
}

/** LinkedIn profile URL as `linkedin.com/in/slug`. Other URLs are omitted. */
export function linkedInContactLabel(profileUrl: string): string {
  const trimmed = presentLine(profileUrl);
  if (!trimmed) return "";
  const withProtocol = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const url = new URL(withProtocol);
    const host = url.hostname.replace(/^www\./i, "").toLowerCase();
    if (host !== "linkedin.com" && !host.endsWith(".linkedin.com")) return "";
    const path = url.pathname.replace(/\/+$/, "");
    return path ? `${host}${path}` : host;
  } catch {
    return "";
  }
}

function presentJobs(jobs: CandidateResumeJobInput[] | undefined): ResumeJob[] {
  const out: ResumeJob[] = [];
  for (const job of jobs ?? []) {
    if (!job) continue;
    const title = presentLine(job.title);
    const companyLine = [presentLine(job.company), presentLine(job.employmentType)]
      .filter(Boolean)
      .join(MIDDLE_DOT);
    const startDate = presentLine(job.startDate);
    const endDate = presentLine(job.endDate);
    const dates = [startDate, endDate].filter(Boolean).join(EN_DASH);
    const duration = formatJobDuration(startDate, endDate);
    const dateLine = dates ? (duration ? `${dates} ${duration}` : dates) : "";
    const description = presentBlock(job.description);
    if (!title && !companyLine && !dateLine && !description) continue;
    out.push({ title, companyLine, dateLine, description });
  }
  return out;
}

function presentEducation(value: unknown): ResumeEducation[] {
  const source = presentBlock(value);
  if (!source) return [];
  return parseEducationBlocks(source)
    .map((entry) => ({
      school: entry.school.trim(),
      degreeLine: entry.degreeLine?.trim() ?? "",
      datesLine: entry.datesLine?.trim() ?? "",
      activitiesLine: entry.activitiesLine?.trim() ?? "",
      body: entry.body.map((line) => line.trim()).filter(Boolean).join("\n"),
    }))
    .filter(
      (entry) =>
        entry.school || entry.degreeLine || entry.datesLine || entry.activitiesLine || entry.body,
    );
}

function presentSkills(skills: string | string[] | undefined): string[] {
  if (Array.isArray(skills)) {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const skill of skills) {
      const text = presentLine(skill);
      const key = text.toLowerCase();
      if (!text || seen.has(key)) continue;
      seen.add(key);
      out.push(text);
    }
    return out;
  }
  return parseSkillsList(typeof skills === "string" ? skills : "");
}

/** Résumé sections in profile order. Empty fields are omitted. Desk notes are not accepted. */
export function buildCandidateResume(input: CandidateResumeInput): CandidateResume {
  const jobs = presentJobs(input.jobs);
  const education = presentEducation(input.education);
  const profileLabel = presentLine(input.profileUrl);
  const contact = [
    presentLine(input.location),
    ...contactValues(input.email, listEmails),
    ...contactValues(input.phone, listPhones),
  ].filter(Boolean);

  return {
    fullName: presentLine(input.fullName),
    title: presentLine(input.title),
    contact,
    profileHref: externalProfileHref(profileLabel),
    profileLabel,
    tenure: experienceTenureLabel(
      (input.jobs ?? []).map((job) => ({
        startDate: presentLine(job?.startDate),
        endDate: presentLine(job?.endDate),
      })),
    ) ?? "",
    summary: presentBlock(input.summary),
    jobs,
    experienceText: jobs.length ? "" : presentBlock(input.experienceText),
    education,
    skills: presentSkills(input.skills),
    certifications: presentBlock(input.certifications),
    languages: presentBlock(input.languages),
  };
}
