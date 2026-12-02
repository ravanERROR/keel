import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createContext, runInContext } from "node:vm";

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

export type ExperienceDateRange = {
  startDate?: string;
  endDate?: string;
};

/** Calendar month index. `Present` is `now`. Same inclusive month math as extension `totalMonths`. */
function experienceMonthIndex(value: string, now: Date): number | null {
  const text = value.trim().split("·")[0]?.trim().replace(/\./g, "") ?? "";
  if (!text) return null;
  if (/^present$/i.test(text)) return now.getFullYear() * 12 + now.getMonth();
  const named = text.match(/^(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s+(\d{4})$/i);
  if (!named) return null;
  const month = MONTH_INDEX[named[1].toLowerCase()];
  if (month == null) return null;
  return Number(named[2]) * 12 + month;
}

/** Each calendar month counts once, even when jobs overlap. Inclusive of start and end months. */
export function totalExperienceMonths(
  jobs: readonly ExperienceDateRange[] | null | undefined,
  now: Date = new Date(),
): number {
  const months = new Set<number>();
  for (const job of jobs ?? []) {
    const start = experienceMonthIndex(job?.startDate ?? "", now);
    const end = experienceMonthIndex(job?.endDate ?? "", now);
    if (start == null || end == null) continue;
    for (let month = start; month <= end; month++) months.add(month);
  }
  return months.size;
}

/** LinkedIn tenure: `1 yr`, `2 yrs`, `1 mo`, `2 mos`. Empty when there is nothing to show. */
export function formatExperienceMonths(totalMonths: number): string {
  if (!Number.isInteger(totalMonths) || totalMonths <= 0) return "";
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years === 1) parts.push("1 yr");
  else if (years > 1) parts.push(`${years} yrs`);
  if (months === 1) parts.push("1 mo");
  else if (months > 1) parts.push(`${months} mos`);
  return parts.join(" ");
}

/** Tenure label for a saved job list. Undefined when no job has parseable dates. */
export function experienceTenureLabel(
  jobs: readonly ExperienceDateRange[] | null | undefined,
  now: Date = new Date(),
): string | undefined {
  const label = formatExperienceMonths(totalExperienceMonths(jobs, now));
  return label || undefined;
}

/** Inclusive months for one job. Overlap deduping is only for the heading total. */
function jobMonthSpan(startDate: string, endDate: string, now: Date): number | null {
  const start = experienceMonthIndex(startDate, now);
  const end = experienceMonthIndex(endDate, now);
  if (start == null || end == null || end < start) return null;
  return end - start + 1;
}

/**
 * One job's duration in words, e.g. `(2 years 8 months)`.
 * Undefined when either date is missing or unparseable. `Present` is `now`.
 */
export function formatJobDuration(
  startDate?: string | null,
  endDate?: string | null,
  now: Date = new Date(),
): string | undefined {
  const totalMonths = jobMonthSpan(startDate ?? "", endDate ?? "", now);
  if (totalMonths == null || totalMonths <= 0) return undefined;
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years === 1) parts.push("1 year");
  else if (years > 1) parts.push(`${years} years`);
  if (months === 1) parts.push("1 month");
  else if (months > 1) parts.push(`${months} months`);
  if (!parts.length) return undefined;
  return `(${parts.join(" ")})`;
}

type PageExperienceFns = {
  parseExperience: (text: string, pageText?: string) => unknown;
  experienceSectionText: (pageText: string, educationText?: string) => string;
};

let fns: PageExperienceFns | null = null;

function pageExperienceFns() {
  if (fns) return fns;
  const scriptPath = join(process.cwd(), "extension", "parse-experience.js");
  const context = createContext({});
  runInContext(readFileSync(scriptPath, "utf8"), context, { filename: scriptPath });
  fns = {
    parseExperience: runInContext("parseExperience", context) as PageExperienceFns["parseExperience"],
    experienceSectionText: runInContext(
      "experienceSectionText",
      context,
    ) as PageExperienceFns["experienceSectionText"],
  };
  return fns;
}

export function jobsFromLinkedInPage(pageText: string, educationText = "") {
  const { parseExperience, experienceSectionText } = pageExperienceFns();
  const section = experienceSectionText(pageText, educationText);
  const jobs = parseExperience(section, pageText);
  return Array.isArray(jobs) ? jobs : [];
}
