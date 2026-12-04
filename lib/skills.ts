import skillSet from "./skill-set.json" with { type: "json" };
import { isProfileMetaLine, normalizeLinkedInSkills } from "./linkedin-text";

const LINKEDIN_TITLE_PREFIX =
  /^(?:Staff|Senior|Lead|Principal|Junior|Associate|Chief|System|Systems)$/i;

const SKILL_NOISE =
  /^(?:Company name|Related to search|Contributor|Volunteer Experience|Work experience|Experience|Education)$/i;

const SKILL_DEGREE = /\b(?:bachelor|master(?:'s)?|degree|diploma|ph\.?\s*d|mba|doctorate)\b/i;
const SKILL_SCHOOL = /\b(?:university|college|institute|academy)\b/i;

function isNonSkillToken(token: string) {
  const trimmed = token.trim();
  if (!trimmed) return true;
  if (SKILL_DEGREE.test(trimmed) || SKILL_SCHOOL.test(trimmed)) return true;
  const letters = trimmed.replace(/[^A-Za-z]/g, "");
  return letters.length >= 12 && letters === letters.toUpperCase();
}

const SKILL_HEADER = /^Skills\s*:\s*(.*)$/i;

const JOB_TITLE_LINE =
  /\b(?:Engineer|Developer|Manager|Director|Analyst|Architect|Designer|Consultant|Lead|Intern|Specialist|Coordinator|Administrator|Scientist|Technician)\b/i;

function splitSkillTokens(fragment: string) {
  return fragment
    .split(/[,;|•·]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.length <= 120 && !isNonSkillToken(part));
}

function isSkillSectionStopLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (SKILL_HEADER.test(trimmed)) return true;
  if (SKILL_NOISE.test(trimmed)) return true;
  if (isNonSkillToken(trimmed)) return true;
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
    .filter((part) => part && !isNonSkillToken(part));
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

/** One skill set. Title words are looked up in this array. */
export const SKILL_SET: readonly string[] = skillSet;

const SKILL_LOOKUP = new Map<string, string>();
for (const skill of SKILL_SET) {
  const key = skill.trim().toLowerCase().replace(/\s+/g, " ");
  if (key) SKILL_LOOKUP.set(key, skill);
}

const MAX_SKILL_WORDS = Math.max(1, ...SKILL_SET.map((skill) => skill.trim().split(/\s+/).length));

function skillLookupKey(value: string) {
  return value.trim().toLowerCase().replace(/\s+/g, " ");
}

/** Split a title into words. PL/SQL, C#, C++, .NET, and Node.js stay one word. */
function titleWords(text: string) {
  return text
    .split(/[^A-Za-z0-9.+#/]+/)
    .map((token) => {
      let word = token;
      while (word.endsWith(".") && !SKILL_LOOKUP.has(skillLookupKey(word))) word = word.slice(0, -1);
      while (word.startsWith(".") && !SKILL_LOOKUP.has(skillLookupKey(word))) word = word.slice(1);
      return word;
    })
    .filter((word) => word.length > 0);
}

/** Skills from the set whose words appear in the text. */
export function skillsMentionedInText(text: string) {
  const words = titleWords(text);
  const found: string[] = [];
  const seen = new Set<string>();
  let index = 0;

  while (index < words.length) {
    let matchedLength = 0;
    let matchedSkill = "";
    const limit = Math.min(MAX_SKILL_WORDS, words.length - index);
    for (let length = limit; length >= 1; length--) {
      const phrase = words.slice(index, index + length).join(" ");
      const skill = SKILL_LOOKUP.get(skillLookupKey(phrase));
      if (!skill) continue;
      matchedLength = length;
      matchedSkill = skill;
      break;
    }
    if (!matchedLength) {
      index += 1;
      continue;
    }
    const key = skillLookupKey(matchedSkill);
    if (!seen.has(key)) {
      seen.add(key);
      found.push(matchedSkill);
    }
    index += matchedLength;
  }

  return found;
}

function isSkillOnlySegment(segment: string) {
  const found = skillsMentionedInText(segment);
  if (!found.length) return false;
  let rest = segment;
  for (const skill of found) {
    rest = rest.replace(new RegExp(skill.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "ig"), " ");
  }
  rest = rest.replace(/\b\d+[a-z]?\b/gi, " ").replace(/[^a-z0-9]+/gi, " ").trim();
  return rest.length === 0;
}

/** Drop headline segments that are only skills. Keep the job-title segments. */
export function filterSkillSegmentsFromTitle(title: string) {
  const segments = title.split("|").map((part) => part.trim()).filter(Boolean);
  if (segments.length < 2) return title.trim();
  const kept = segments.filter((segment) => !isSkillOnlySegment(segment));
  return (kept.length ? kept : segments.slice(0, 1)).join(" | ");
}

/** Add catalog skills found in titles when that skill is not already in the skills set. */
export function absorbSkillsFromTitles(skills: string, titles: string[]) {
  const existing = new Set(parseSkillsList(skills).map((skill) => skill.toLowerCase()));
  const added: string[] = [];
  for (const title of titles) {
    for (const skill of skillsMentionedInText(title)) {
      const key = skill.toLowerCase();
      if (existing.has(key)) continue;
      existing.add(key);
      added.push(skill);
    }
  }
  return mergeSkillsDedupe([...parseSkillsList(skills), ...added]).join(", ");
}