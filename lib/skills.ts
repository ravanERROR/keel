import { isProfileMetaLine, normalizeLinkedInSkills } from "./linkedin-text";

const LINKEDIN_TITLE_PREFIX =
  /^(?:Staff|Senior|Lead|Principal|Junior|Associate|Chief|System|Systems)$/i;

const SKILL_NOISE =
  /^(?:Company name|Related to search|Contributor|Volunteer Experience|Work experience|Experience|Education)$/i;

const SKILL_HEADER = /^Skills\s*:\s*(.*)$/i;

const JOB_TITLE_LINE =
  /\b(?:Engineer|Developer|Manager|Director|Analyst|Architect|Designer|Consultant|Lead|Intern|Specialist|Coordinator|Administrator|Scientist|Technician)\b/i;

function splitSkillTokens(fragment: string) {
  return fragment
    .split(/[,;|•·]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.length <= 120);
}

function isSkillSectionStopLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (SKILL_HEADER.test(trimmed)) return true;
  if (SKILL_NOISE.test(trimmed)) return true;
  if (LINKEDIN_TITLE_PREFIX.test(trimmed)) return true;
  if (isProfileMetaLine(trimmed)) return true;
  if (
    trimmed.length >= 8 &&
    trimmed.length <= 100 &&
    JOB_TITLE_LINE.test(trimmed) &&
    !/[(),]/.test(trimmed)
  ) {
    return true;
  }
  if (/^\d+\s+yrs?(?:\s+\d+\s+mos?)?$/i.test(trimmed)) return true;
  return false;
}

function isLikelySkillLine(line: string) {
  const trimmed = line.trim();
  if (trimmed.length < 2 || trimmed.length > 120) return false;
  if (SKILL_HEADER.test(trimmed)) return false;
  if (isSkillSectionStopLine(trimmed)) return false;
  if (/^[•\-*]\s*$/.test(trimmed)) return false;
  return true;
}

/** Pull skill names from LinkedIn-style "Skills:" blocks inside profile text. */
export function extractSkillsFromProfileText(text: string) {
  if (!text.trim()) return [];
  if (!/(?:^|\n)\s*Skills\s*:/im.test(text)) return [];
  const lines = text.split("\n").map((line) => line.trim());
  const found: string[] = [];

  for (let i = 0; i < lines.length; i++) {
    const header = lines[i].match(SKILL_HEADER);
    if (!header) continue;

    const inline = header[1].trim();
    if (inline) found.push(...splitSkillTokens(inline));

    for (let j = i + 1; j < lines.length; j++) {
      const line = lines[j];
      if (!line) continue;
      if (isSkillSectionStopLine(line)) break;

      const cleaned = line.replace(/^[•\-*·]\s*/, "").trim();
      if (!isLikelySkillLine(cleaned)) continue;
      if (cleaned.includes(",")) found.push(...splitSkillTokens(cleaned));
      else found.push(cleaned);
    }
  }

  return found;
}

function splitExplicitSkills(skills: string) {
  if (!skills.trim()) return [];
  return normalizeLinkedInSkills(skills)
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
}

const STRUCTURED_SKILL_FIELDS = ["experience", "education", "certifications"] as const;

export type AggregateProfileSkillsOptions = {
  /** When true, skip scanning rawText once structured sections yield embedded skills. */
  skipRawTextIfStructuredSkillsFound?: boolean;
  /** Limit how much of rawText is scanned for embedded skill blocks (save-path guard). */
  maxRawTextScan?: number;
};

function mergeSkillsDedupe(items: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of items) {
    const skill = raw.trim();
    if (!skill) continue;
    const key = skill.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(skill);
  }
  return out;
}

export type ProfileSkillSources = {
  skills?: string;
  experience?: string;
  education?: string;
  certifications?: string;
  rawText?: string;
};

/** Combine explicit skills with skills embedded in captured profile sections. */
export function aggregateProfileSkills(
  sources: ProfileSkillSources,
  options: AggregateProfileSkillsOptions = {},
) {
  const parts: string[] = [];
  parts.push(...splitExplicitSkills(sources.skills ?? ""));

  let structuredSkillCount = 0;
  for (const key of STRUCTURED_SKILL_FIELDS) {
    const text = sources[key];
    if (!text) continue;
    const found = extractSkillsFromProfileText(text);
    structuredSkillCount += found.length;
    parts.push(...found);
  }

  const skipRaw =
    options.skipRawTextIfStructuredSkillsFound !== false && structuredSkillCount > 0;
  if (!skipRaw && sources.rawText?.trim()) {
    const maxScan = options.maxRawTextScan;
    const raw =
      maxScan != null && maxScan > 0 && sources.rawText.length > maxScan
        ? sources.rawText.slice(0, maxScan)
        : sources.rawText;
    parts.push(...extractSkillsFromProfileText(raw));
  }

  return mergeSkillsDedupe(parts).join(", ");
}

export function parseSkillsList(skills: string) {
  return mergeSkillsDedupe(splitExplicitSkills(skills));
}