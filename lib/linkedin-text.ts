/** LinkedIn-specific text cleanup (subset of extension/extractors.js for ingest + display). */

const LINKEDIN_ACCESSIBILITY_LABELS =
  /^(?:Position title|Position employment status|Position location|Position summary|Position associated skills|Dates employed and Duration|School name|Degree details|Degree name|Field of study|Dates attended or expected graduation|Activities and societies|Degree summary|Work experience|Job title|Job type|Locations|Start date|Workplace types|Contributor|Volunteer Experience|Education|Skills|Company name)$/i;

const LINKEDIN_TITLE_PREFIX =
  /^(?:Staff|Senior|Lead|Principal|Junior|Associate|Chief|System|Systems)$/i;
const LINKEDIN_TITLE_SUFFIX = /^(?:I{1,3}|IV|V)$/i;

export function isLinkedInSource(source: string, profileUrl: string) {
  if (/linkedin/i.test(source)) return true;
  try {
    const host = new URL(profileUrl).hostname.toLowerCase();
    return host === "linkedin.com" || host.endsWith(".linkedin.com");
  } catch {
    return false;
  }
}

export function stripLeadingHeading(textValue: string, headingRegex: RegExp) {
  if (!textValue) return "";
  const lines = textValue.split("\n");
  while (lines.length && headingRegex.test(lines[0].trim())) lines.shift();
  return lines.join("\n").trim();
}

const SUMMARY_HEADING = /^(?:summary|about)$/i;

export function reflowHighlightText(textValue: string) {
  const lines = textValue.split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 3) return textValue.trim();
  const shortLines = lines.filter((line) => line.length <= 40).length;
  if (shortLines / lines.length < 0.6) return textValue.trim();
  const paragraphs: string[] = [];
  let sentence = "";
  const push = () => {
    const joined = sentence.replace(/\s+/g, " ").trim();
    if (joined) paragraphs.push(joined);
    sentence = "";
  };
  for (const line of lines) {
    if (sentence && line.length > 80) push();
    sentence = sentence ? `${sentence} ${line}` : line;
    if (line.length > 40 && /[.!?]["']?$/.test(line)) push();
  }
  push();
  return paragraphs.join("\n\n");
}

export function cleanProfileSummary(textValue: string) {
  return reflowHighlightText(stripLeadingHeading(cleanLinkedInText(textValue), SUMMARY_HEADING));
}

const JOB_DURATION_LINE = /^\d+\s+(?:yrs?|mos?)(?:\s+\d+\s+mos?)?$/i;
const JOB_TYPE_LINE = /^(?:full-time|part-time|contract|internship|freelance|self-employed|temporary|indirect contract)$/i;

function escapeRegExp(value: string) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function restoreHighlightTitle(
  job: { title: string; company: string; startDate: string; endDate: string; description: string },
  rawText: string,
) {
  const current = job.title.trim();
  if (!current || !job.startDate || !rawText.trim()) return current;
  const lines = rawText.split("\n").map((line) => line.trim()).filter(Boolean);
  const dateRe = new RegExp(
    `^${escapeRegExp(job.startDate)}\\s*[–—-]\\s*${escapeRegExp(job.endDate || "Present")}\\b`,
    "i",
  );
  const probe = job.description.split("\n").map((line) => line.trim()).find((line) => line.length > 12) || current;
  let dateAt = -1;
  for (let index = 0; index < lines.length; index += 1) {
    if (!dateRe.test(lines[index])) continue;
    const window = lines.slice(index, index + 10).join("\n");
    if (window.includes(probe.slice(0, 24))) {
      dateAt = index;
      break;
    }
  }
  if (dateAt < 0) return current;
  const parts: string[] = [];
  for (let index = dateAt - 1; index >= 0 && parts.length < 8; index -= 1) {
    const line = lines[index];
    if (JOB_DURATION_LINE.test(line) || JOB_TYPE_LINE.test(line)) continue;
    if (job.company && line === job.company.trim()) break;
    if (/[.!?]$/.test(line) || line.split(/\s+/).length > 6) break;
    parts.unshift(line);
  }
  const restored = parts.join(" ").replace(/\s+/g, " ").trim();
  if (!restored || restored.length <= current.length || !restored.endsWith(current)) return current;
  return restored;
}

export function cleanLinkedInText(textValue: string) {
  if (!textValue) return "";
  let text = String(textValue)
    .replace(/\r/g, "")
    .replace(/Related to search terms in your query/gi, "")
    .replace(/\bSee (?:more|less)(?:\s+volunteer experience)?\b/gi, "")
    .replace(/^\s*On-site:\s*$/gim, "")
    .split("\n")
    .filter((line) => !LINKEDIN_ACCESSIBILITY_LABELS.test(line.trim()))
    .join("\n");

  const openToWorkIdx = text.search(/\bOpen to work\b/i);
  if (openToWorkIdx >= 0) {
    const before = text.slice(0, openToWorkIdx).trim();
    const afterMatch = text.slice(openToWorkIdx).match(/\b(?:Work experience|Experience)\b/i);
    if (before.length >= 60 && afterMatch) {
      const afterStart = openToWorkIdx + afterMatch.index!;
      text = `${before}\n\n${text.slice(afterStart).trim()}`;
    } else if (before.length >= 60) {
      text = before;
    } else {
      text = text.replace(/\bOpen to work\b[\s\S]*?(?=\n[A-Z][^\n]{8,}|$)/i, "").trim();
    }
  }

  text = mergeFragmentedLinkedInTitles(text);
  text = dedupeLinkedInBlocks(text);

  return text
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\s*[·|•]\s*/gm, "")
    .replace(/\s*[·|]\s*$/gm, "")
    .trim();
}

function mergeFragmentedLinkedInTitles(textValue: string) {
  const lines = textValue.split("\n");
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) {
      if (out.length && out[out.length - 1] !== "") out.push("");
      continue;
    }
    if (LINKEDIN_TITLE_SUFFIX.test(line) && out.length) {
      const prev = out[out.length - 1];
      if (prev && prev.length <= 80 && !/^(?:Full-time|Apr |Mar |May |Jul |Nov )/i.test(prev)) {
        out[out.length - 1] = `${prev} ${line}`.replace(/\s+/g, " ").trim();
        continue;
      }
    }
    if (LINKEDIN_TITLE_PREFIX.test(line) && i + 1 < lines.length) {
      const next = lines[i + 1].trim();
      if (
        next &&
        next.length <= 80 &&
        !/^(?:Full-time|Part-time|Contract|Remote|Hybrid|On-site|\d)/i.test(next) &&
        !LINKEDIN_ACCESSIBILITY_LABELS.test(next)
      ) {
        out.push(`${line} ${next}`.replace(/\s+/g, " ").trim());
        i += 1;
        continue;
      }
    }
    if (line.endsWith("/") && i + 1 < lines.length) {
      const next = lines[i + 1].trim();
      if (
        next &&
        next.length <= 80 &&
        !isLinkedInPlaceholderLine(next) &&
        !LINKEDIN_ACCESSIBILITY_LABELS.test(next) &&
        !/^(?:Full-time|Part-time|Contract|Remote|Hybrid|On-site)/i.test(next) &&
        !PROFILE_DATE_FRAGMENT.test(next) &&
        !isDurationOnlyLine(next)
      ) {
        out.push(`${line} ${next}`.replace(/\s+/g, " ").trim());
        i += 1;
        continue;
      }
    }
    out.push(line);
  }
  return out.join("\n");
}

function dedupeLinkedInBlocks(textValue: string) {
  const parts = textValue.split(/\n\n+/);
  const seen = new Set<string>();
  const unique: string[] = [];
  for (const part of parts) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    const key = trimmed.replace(/\s+/g, " ").toLowerCase();
    if (key.length >= 24 && seen.has(key)) continue;
    if (key.length >= 24) seen.add(key);
    unique.push(trimmed);
  }
  return unique.join("\n\n");
}

export function normalizeLinkedInSkills(skills: string) {
  if (!skills) return "";
  const cleaned = cleanLinkedInText(skills);
  const parts = cleaned
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);
  return [...new Set(parts)].join(", ");
}

const PROFILE_EMPLOYMENT_TYPE =
  /^(?:Full-time|Part-time|Contract|Freelance|Self-employed|Internship|Apprenticeship|Seasonal|Permanent|Temporary|Volunteer)$/i;

const PROFILE_DATE_FRAGMENT =
  /(?:\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b|\b\d{4}\b).*(?:–|-|—|to\b).*(?:Present|\b(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)|\d{4}\b)/i;

const PROFILE_DURATION =
  /\b\d+\s+yrs?(?:\s+\d+\s+mos?)?\b|\b\d+\s+mos?\b/i;

export function isProfileMetaLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (PROFILE_EMPLOYMENT_TYPE.test(trimmed)) return true;
  if (PROFILE_DATE_FRAGMENT.test(trimmed)) return true;
  if (PROFILE_DURATION.test(trimmed) && trimmed.length < 80) return true;
  if (/^(?:Remote|Hybrid|On-site)(?:\s*·.*)?$/i.test(trimmed)) return true;
  if (trimmed.includes(" · ") && PROFILE_DATE_FRAGMENT.test(trimmed.split(" · ")[0] ?? "")) {
    return true;
  }
  return false;
}

function isLikelyCompanyLine(line: string, title: string) {
  const trimmed = line.trim();
  if (!trimmed || trimmed === title) return false;
  if (trimmed.length > 140 || trimmed.length < 2) return false;
  if (isLinkedInPlaceholderLine(trimmed)) return false;
  if (isProfileMetaLine(trimmed)) return false;
  if (isLikelyLocationLine(trimmed)) return false;
  if (isLikelyNewRoleLine(trimmed)) return false;
  if (/^[•\-*]/.test(trimmed)) return false;
  return true;
}

const JOB_TITLE_KEYWORD =
  /\b(?:Engineer|Engineering|Developer|Manager|Director|Analyst|Architect|Designer|Consultant|Intern|Specialist|Coordinator|Administrator|Scientist|Technician)\b/i;

function isStrongJobTitleLine(line: string) {
  const trimmed = line.trim();
  if (trimmed.length > 64) return false;
  if (/\b(?:part of|during|including|managed|developed|certified|collaborated)\b/i.test(trimmed)) {
    return false;
  }
  if (!isLikelyNewRoleLine(trimmed)) return false;
  if (LINKEDIN_TITLE_PREFIX.test(trimmed)) return true;
  return JOB_TITLE_KEYWORD.test(trimmed);
}

function isLikelyLocationLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed.includes(",") || trimmed.length > 120) return false;
  if (PROFILE_DATE_FRAGMENT.test(trimmed)) return false;
  const parts = trimmed.split(",").map((part) => part.trim());
  if (parts.length < 2) return false;
  if (
    /\b(?:United States|USA|U\.S\.|Canada|United Kingdom|UK|India|Australia)\b/i.test(trimmed) ||
    /,\s*[A-Z]{2}\b/.test(trimmed) ||
    /\b(?:Area|Metropolitan|Region)\b/i.test(trimmed)
  ) {
    return true;
  }
  return parts.length === 2 && /^[A-Za-z][A-Za-z .'-]+$/.test(parts[0]) && /^[A-Za-z][A-Za-z .'-]+$/.test(parts[1]);
}

export function isLikelyNewRoleLine(line: string) {
  const trimmed = line.trim();
  if (trimmed.length < 5 || trimmed.length > 100) return false;
  if (isProfileMetaLine(trimmed)) return false;
  if (PROFILE_EMPLOYMENT_TYPE.test(trimmed)) return false;
  if (isDurationOnlyLine(trimmed)) return false;
  if (/^(?:University|College|School)\b/i.test(trimmed)) return false;
  if (/^Skills\s*:/i.test(trimmed)) return false;
  return JOB_TITLE_KEYWORD.test(trimmed) || /\bLead\b/.test(trimmed);
}

const PROFILE_SECTION_NOISE =
  /^(?:Related to search terms in your query|•|\.|:)$/i;

const SKILL_HEADER = /^Skills\s*:?\s*(.*)$/i;

function isDurationOnlyLine(line: string) {
  const trimmed = line.trim();
  return (
    /^\d+\s+yrs?(?:\s+\d+\s+mos?)?$/i.test(trimmed) ||
    /^\d+\s+mos?$/i.test(trimmed)
  );
}

function isLinkedInPlaceholderLine(line: string) {
  return /^Company name$/i.test(line.trim());
}

function isProfileNoiseLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed) return true;
  if (PROFILE_SECTION_NOISE.test(trimmed)) return true;
  if (isLinkedInPlaceholderLine(trimmed)) return true;
  if (/^See (?:more|less)/i.test(trimmed)) return true;
  return false;
}

function canMergeTitleContinuationLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 80) return false;
  if (isLinkedInPlaceholderLine(trimmed)) return false;
  if (LINKEDIN_ACCESSIBILITY_LABELS.test(trimmed)) return false;
  if (PROFILE_EMPLOYMENT_TYPE.test(trimmed)) return false;
  if (isProfileMetaLine(trimmed) || isLikelyLocationLine(trimmed) || isDurationOnlyLine(trimmed)) {
    return false;
  }
  return isStrongJobTitleLine(trimmed) || JOB_TITLE_KEYWORD.test(trimmed) || /\//.test(trimmed);
}

function isCompanyHeaderLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120 || trimmed.length < 2) return false;
  if (isProfileMetaLine(trimmed) || isLikelyLocationLine(trimmed)) return false;
  if (isLikelyNewRoleLine(trimmed) || LINKEDIN_TITLE_PREFIX.test(trimmed)) return false;
  if (/^(?:University|College|School|Education)\b/i.test(trimmed)) return false;
  if (SKILL_HEADER.test(trimmed)) return false;
  return true;
}

function splitSkillTokens(fragment: string) {
  return fragment
    .split(/[,;|•·]/)
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && part.length <= 120);
}

function flattenLinkedInSection(text: string) {
  const lines = text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter((line) => !isProfileNoiseLine(line));
  return mergeFragmentedLinkedInTitles(lines.join("\n"));
}

function isOverSplitProfileBlocks(blocks: string[]) {
  if (blocks.length < 6) return false;
  const singles = blocks.filter((block) => block.split("\n").length === 1).length;
  return singles / blocks.length >= 0.55;
}

function looksLikeRecruiterProfileSection(text: string) {
  const lineCount = text.split(/\n+/).map((line) => line.trim()).filter(Boolean).length;
  if (lineCount < 10) return false;
  if (!/(?:^|\n)\s*Skills\s*:?/im.test(text)) return false;
  const paragraphs = text.split(/\n\n+/).map((block) => block.trim()).filter(Boolean);
  if (paragraphs.length === 1) return true;
  return isOverSplitProfileBlocks(paragraphs);
}

function isBodyLine(line: string) {
  const trimmed = line.trim();
  if (trimmed.length >= 72) return true;
  if (/^[a-z(]/.test(trimmed)) return true;
  if (/\.\s*$/.test(trimmed) && trimmed.length > 36) return true;
  return false;
}

function joinTitleParts(titleParts: string[]) {
  return titleParts.join(" ").replace(/\s+/g, " ").trim();
}

function isSkillsSectionBreak(line: string, next?: string) {
  if (LINKEDIN_TITLE_PREFIX.test(line)) return true;
  if (isCompanyHeaderLine(line) && isDurationOnlyLine(next ?? "")) return true;
  if (
    isStrongJobTitleLine(line) &&
    next &&
    (PROFILE_EMPLOYMENT_TYPE.test(next) ||
      isProfileMetaLine(next) ||
      PROFILE_DATE_FRAGMENT.test(next) ||
      isDurationOnlyLine(next))
  ) {
    return true;
  }
  return false;
}

function groupLinkedInProfileEntries(text: string) {
  const lines = flattenLinkedInSection(text).split("\n").map((line) => line.trim()).filter(Boolean);
  let company: string | undefined;
  const entries: string[][] = [];
  let detailLines: string[] = [];
  let titleParts: string[] = [];
  let phase: "seek" | "title" | "fields" | "skills" = "seek";

  const finishEntry = () => {
    const title = joinTitleParts(titleParts);
    if (!title) {
      titleParts = [];
      detailLines = [];
      phase = "seek";
      return;
    }
    const rows = [title];
    if (company && !detailLines.includes(company)) rows.push(company);
    rows.push(...detailLines);
    entries.push(rows);
    titleParts = [];
    detailLines = [];
    phase = "seek";
  };

  const startTitle = (line: string) => {
    titleParts = [line];
    phase = "title";
  };

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1];

    if (/^Education$/i.test(line)) break;
    if (
      /^(?:University|College|School|Caltech|Graduate Certificate|Bachelor|Activities and societies)\b/i.test(
        line
      )
    ) {
      finishEntry();
      break;
    }

    if (isCompanyHeaderLine(line) && isDurationOnlyLine(next ?? "")) {
      if (phase !== "seek") finishEntry();
      company = line;
      i += 1;
      continue;
    }

    if (SKILL_HEADER.test(line)) {
      if (phase === "fields") {
        detailLines.push("Skills:");
        phase = "skills";
      }
      continue;
    }

    if (phase === "skills") {
      if (isSkillsSectionBreak(line, next)) {
        finishEntry();
        if (isCompanyHeaderLine(line) && isDurationOnlyLine(next ?? "")) {
          company = line;
          i += 1;
          continue;
        }
        startTitle(line);
        continue;
      }
      detailLines.push(line);
      continue;
    }

    if (LINKEDIN_TITLE_PREFIX.test(line)) {
      if (phase !== "seek") finishEntry();
      startTitle(line);
      continue;
    }

    const step = phase as "seek" | "title" | "fields" | "skills";
    if (step === "title") {
      if (
        isProfileMetaLine(line) ||
        isDurationOnlyLine(line) ||
        PROFILE_EMPLOYMENT_TYPE.test(line) ||
        isLikelyLocationLine(line)
      ) {
        phase = "fields";
        detailLines.push(line);
        continue;
      }
      if (LINKEDIN_TITLE_SUFFIX.test(line) || isStrongJobTitleLine(line)) {
        titleParts.push(line);
        continue;
      }
      if (isBodyLine(line)) {
        phase = "fields";
        detailLines.push(line);
        continue;
      }
      phase = "fields";
      detailLines.push(line);
      continue;
    }

    if (phase === "seek" && isStrongJobTitleLine(line)) {
      startTitle(line);
      continue;
    }

    if (phase === "fields") {
      if (LINKEDIN_TITLE_PREFIX.test(line)) {
        finishEntry();
        startTitle(line);
        continue;
      }
      if (isBodyLine(line)) {
        detailLines.push(line);
        continue;
      }
      if (
        isStrongJobTitleLine(line) &&
        detailLines.some((row) => PROFILE_DATE_FRAGMENT.test(row) || isDurationOnlyLine(row))
      ) {
        finishEntry();
        startTitle(line);
        continue;
      }
      detailLines.push(line);
    }
  }

  finishEntry();
  return entries.map((entry) => entry.join("\n")).filter(Boolean);
}

function parseSkillsFromEntryLines(lines: string[]) {
  const skillsIndex = lines.findIndex((line) => SKILL_HEADER.test(line));
  if (skillsIndex < 0) return { skills: [], rest: lines };

  const rest = lines.slice(0, skillsIndex);
  const skills: string[] = [];
  for (let i = skillsIndex + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line || SKILL_HEADER.test(line)) continue;
    if (line.includes(",")) skills.push(...splitSkillTokens(line));
    else skills.push(line.replace(/^[•\-*·]\s*/, "").trim());
  }

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const skill of skills) {
    const key = skill.toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    deduped.push(skill);
  }
  return { skills: deduped, rest };
}

function normalizeEntryBody(lines: string[]) {
  const out: string[] = [];
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || SKILL_HEADER.test(trimmed)) continue;
    if (trimmed === "." && out.length) {
      out[out.length - 1] = `${out[out.length - 1]}.`.replace(/\.\.+$/, ".");
      continue;
    }
    if (
      out.length &&
      /^[A-Z]{2,12}$/.test(trimmed) &&
      /\b(?:and|using)\s*$/i.test(out[out.length - 1])
    ) {
      out[out.length - 1] = `${out[out.length - 1]} ${trimmed}`;
      continue;
    }
    out.push(trimmed.replace(/^[-•]\s*/, ""));
  }
  return out;
}

function readProfileMetaFields(meta: string[]) {
  let dates = "";
  let duration = "";
  let location = "";
  let employment = "";

  for (const raw of meta) {
    const line = raw.trim();
    if (!line) continue;
    if (PROFILE_EMPLOYMENT_TYPE.test(line)) {
      employment = line;
      continue;
    }
    if (PROFILE_DATE_FRAGMENT.test(line)) {
      dates = dates || line;
      continue;
    }
    if (isDurationOnlyLine(line)) {
      duration = line;
      continue;
    }
    if (isLikelyLocationLine(line)) {
      location = line;
      continue;
    }
    if (line.includes(" · ")) {
      for (const part of line.split("·").map((p) => p.trim()).filter(Boolean)) {
        if (!dates && PROFILE_DATE_FRAGMENT.test(part)) dates = part;
        else if (!duration && isDurationOnlyLine(part)) duration = part;
        else if (!location && isLikelyLocationLine(part)) location = part;
        else if (!employment && PROFILE_EMPLOYMENT_TYPE.test(part)) employment = part;
      }
    }
  }

  return { dates, duration, location, employment };
}

export function formatProfileEntryMeta(meta: string[]) {
  const { dates, duration, location, employment } = readProfileMetaFields(meta);
  const ordered: string[] = [];
  if (dates) ordered.push(dates);
  if (duration && !dates.includes(duration)) ordered.push(duration);
  if (location) ordered.push(location);
  if (employment) ordered.push(employment);
  return ordered.join(" · ");
}

export type ProfileEntryMetaParts = {
  employment?: string;
  datesLine?: string;
  location?: string;
};

export function parseProfileEntryMetaParts(meta: string[]): ProfileEntryMetaParts {
  const { dates, duration, location, employment } = readProfileMetaFields(meta);
  const datesLineParts = [dates, duration && !dates.includes(duration) ? duration : ""].filter(Boolean);
  return {
    employment: employment || undefined,
    datesLine: datesLineParts.length ? datesLineParts.join(" · ") : undefined,
    location: location || undefined,
  };
}

export type ProfileEntryLines = {
  title: string;
  subtitle?: string;
  meta: string[];
  metaLine: string;
  metaParts: ProfileEntryMetaParts;
  body: string[];
  skills: string[];
};

export type ProfileCompanyGroup = {
  company: string;
  companyTenure?: string;
  roles: ProfileEntryLines[];
};

function extractCompanyTenureMap(text: string) {
  const lines = flattenLinkedInSection(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const map = new Map<string, string>();
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    const next = lines[i + 1];
    if (isCompanyHeaderLine(line) && isDurationOnlyLine(next ?? "")) {
      map.set(line, next);
      i += 1;
    }
  }
  return map;
}

function normalizeExperienceRole(role: ProfileEntryLines): ProfileEntryLines {
  let { title, subtitle, body } = role;

  if (title.endsWith("/")) {
    const continuation = body.find((line) => canMergeTitleContinuationLine(line));
    if (continuation) {
      title = `${title} ${continuation}`.replace(/\s+/g, " ").trim();
      body = body.filter((line) => line !== continuation);
    }
  }

  if (isLinkedInPlaceholderLine(subtitle ?? "")) subtitle = undefined;

  const companyInBody = body.find(
    (line) => isLikelyCompanyLine(line, title) && !isLinkedInPlaceholderLine(line)
  );
  if (!subtitle && companyInBody) {
    subtitle = companyInBody;
    body = body.filter((line) => line !== companyInBody);
  }

  body = body.filter(
    (line) =>
      !isLinkedInPlaceholderLine(line) &&
      !(subtitle && line === subtitle) &&
      !canMergeTitleContinuationLine(line)
  );

  return { ...role, title, subtitle, body: normalizeEntryBody(body) };
}

function resolveRoleCompany(role: ProfileEntryLines) {
  const subtitle = role.subtitle?.trim();
  if (subtitle && !isLinkedInPlaceholderLine(subtitle)) return subtitle;
  return "Experience";
}

/** Group work-experience blocks by employer, with captured company tenure when present. */
export function groupProfileExperience(text: string): ProfileCompanyGroup[] {
  const companyTenures = extractCompanyTenureMap(text);
  const roles = splitProfileBlocks(text)
    .map((block) => parseProfileEntry(block))
    .map(normalizeExperienceRole);
  const groups: ProfileCompanyGroup[] = [];

  for (const role of roles) {
    const company = resolveRoleCompany(role);
    const last = groups[groups.length - 1];
    if (last && last.company === company) {
      last.roles.push(role);
      continue;
    }
    groups.push({
      company,
      companyTenure: companyTenures.get(company),
      roles: [role],
    });
  }

  return groups;
}

export type ProfileExperiencePresentation = {
  groups: ProfileCompanyGroup[];
  totalTenure?: string;
};

const MONTH_NAME_TO_INDEX: Record<string, number> = {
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

function parseDurationToMonths(value: string) {
  const trimmed = value.trim();
  const years = trimmed.match(/(\d+)\s*yrs?/i);
  const months = trimmed.match(/(\d+)\s*mos?/i);
  return (years ? Number(years[1]) * 12 : 0) + (months ? Number(months[1]) : 0);
}

function formatMonths(totalMonths: number) {
  if (totalMonths <= 0) return "";
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  if (years && months) return `${years} yrs ${months} mos`;
  if (years) return `${years} yrs`;
  return `${months} mos`;
}

function parseMonthYearToken(token: string, asOf: Date) {
  const trimmed = token.trim().replace(/\s*·.*$/, "");
  if (/present/i.test(trimmed)) return asOf.getFullYear() * 12 + asOf.getMonth();
  const named = trimmed.match(
    /\b(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+(\d{4})\b/i
  );
  if (named) {
    const month = MONTH_NAME_TO_INDEX[named[1].slice(0, 3).toLowerCase()];
    return Number(named[2]) * 12 + month;
  }
  const yearOnly = trimmed.match(/\b(\d{4})\b/);
  if (yearOnly) return Number(yearOnly[1]) * 12;
  return null;
}

function parseRoleDateRange(role: ProfileEntryLines, asOf: Date) {
  const rangeSource =
    role.meta.find((line) => PROFILE_DATE_FRAGMENT.test(line)) ?? role.metaParts.datesLine;
  if (!rangeSource) return null;
  const datePart = rangeSource.split("·")[0]?.trim() ?? rangeSource;
  const parts = datePart.split(/\s*[–\-—]\s*/);
  if (parts.length < 2) return null;
  const start = parseMonthYearToken(parts[0], asOf);
  const end = parseMonthYearToken(parts[parts.length - 1], asOf);
  if (start == null || end == null) return null;
  return { start, end };
}

function monthsInclusiveBetween(start: number, end: number) {
  return Math.max(0, end - start + 1);
}

function computeCareerSpanMonths(roles: ProfileEntryLines[], asOf: Date) {
  let minStart = Number.POSITIVE_INFINITY;
  let maxEnd = Number.NEGATIVE_INFINITY;
  let parsed = 0;

  for (const role of roles) {
    const range = parseRoleDateRange(role, asOf);
    if (!range) continue;
    parsed += 1;
    minStart = Math.min(minStart, range.start);
    maxEnd = Math.max(maxEnd, range.end);
  }

  if (parsed < 2) return 0;
  return monthsInclusiveBetween(minStart, maxEnd);
}

function roleDurationMonths(role: ProfileEntryLines) {
  const { duration } = readProfileMetaFields(role.meta);
  if (duration) return parseDurationToMonths(duration);
  for (const line of role.meta) {
    if (isDurationOnlyLine(line)) return parseDurationToMonths(line);
  }
  for (const part of role.metaParts.datesLine?.split("·") ?? []) {
    const trimmed = part.trim();
    if (isDurationOnlyLine(trimmed)) return parseDurationToMonths(trimmed);
  }
  return 0;
}

function sumRoleDurationsMonths(roles: ProfileEntryLines[]) {
  return roles.reduce((total, role) => total + roleDurationMonths(role), 0);
}

function extractCapturedExperienceTotalTenure(text: string) {
  const lines = flattenLinkedInSection(text)
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  const first = lines[0];
  if (!first || !isDurationOnlyLine(first)) return undefined;
  if (isEducationSchoolLine(first)) return undefined;
  if (isStrongJobTitleLine(lines[1] ?? "")) return undefined;
  return first;
}

/** Career total tenure for the whole experience section (not a single employer). */
export function computeTotalExperienceTenure(
  text: string,
  roles: ProfileEntryLines[],
  asOf: Date = new Date()
) {
  const captured = extractCapturedExperienceTotalTenure(text);
  if (captured) return captured;

  const rolesWithDuration = roles.filter((role) => roleDurationMonths(role) > 0);
  if (rolesWithDuration.length === roles.length && roles.length > 0) {
    const summed = sumRoleDurationsMonths(roles);
    if (summed > 0) return formatMonths(summed);
  }

  const span = computeCareerSpanMonths(roles, asOf);
  if (span > 0) return formatMonths(span);

  const summed = sumRoleDurationsMonths(roles);
  return summed > 0 ? formatMonths(summed) : undefined;
}

export function getProfileExperiencePresentation(
  text: string,
  asOf: Date = new Date()
): ProfileExperiencePresentation {
  const groups = groupProfileExperience(text);
  const roles = groups.flatMap((group) => group.roles);
  const totalTenure = computeTotalExperienceTenure(text, roles, asOf);
  return { groups, totalTenure };
}

function isRenderableProfileEntry(entry: ProfileEntryLines) {
  if (!entry.title) return false;
  if (entry.title.length > 80) return false;
  if (isProfileMetaLine(entry.title) || isDurationOnlyLine(entry.title)) return false;
  if (PROFILE_EMPLOYMENT_TYPE.test(entry.title)) return false;
  if (/^Skills\s*:/i.test(entry.title)) return false;
  if (isCompanyHeaderLine(entry.title) && !entry.subtitle && entry.body.length === 0) return false;
  if (/^(?:University|College|School)\b/i.test(entry.title)) return true;
  if (/\bCertificate\b/i.test(entry.title) && !/\bEngineer\b/i.test(entry.title)) return false;
  if (!isLikelyNewRoleLine(entry.title) && !LINKEDIN_TITLE_PREFIX.test(entry.title.split(" ")[0] ?? "")) {
    return false;
  }
  return true;
}

export function parseProfileEntry(block: string): ProfileEntryLines {
  const rawLines = block
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !isProfileNoiseLine(line));
  if (!rawLines.length) {
    return { title: "", meta: [], metaLine: "", metaParts: {}, body: [], skills: [] };
  }

  const { skills, rest } = parseSkillsFromEntryLines(rawLines);
  if (!rest.length) {
    return { title: "", meta: [], metaLine: "", metaParts: {}, body: [], skills };
  }

  let title = rest[0];
  let lineIndex = 1;
  if (
    title.endsWith("/") &&
    rest[1] &&
    canMergeTitleContinuationLine(rest[1])
  ) {
    title = `${title} ${rest[1]}`.replace(/\s+/g, " ").trim();
    lineIndex = 2;
  }

  const meta: string[] = [];
  const body: string[] = [];
  let subtitle: string | undefined;

  for (const line of rest.slice(lineIndex)) {
    if (isLinkedInPlaceholderLine(line)) continue;
    if (PROFILE_EMPLOYMENT_TYPE.test(line)) {
      meta.push(line);
      continue;
    }
    if (!subtitle && isLikelyCompanyLine(line, title)) {
      subtitle = line;
      continue;
    }
    if (subtitle && line === subtitle) continue;
    if (isProfileMetaLine(line) || isLikelyLocationLine(line) || isDurationOnlyLine(line)) {
      meta.push(line);
      continue;
    }
    body.push(line);
  }

  return {
    title,
    subtitle,
    meta,
    metaLine: formatProfileEntryMeta(meta),
    metaParts: parseProfileEntryMetaParts(meta),
    body: normalizeEntryBody(body),
    skills,
  };
}

function splitDenseProfileEntries(text: string) {
  const lines = text
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length < 6) return [text.trim()].filter(Boolean);

  const entries: string[] = [];
  let current: string[] = [];
  let sawDateInCurrent = false;

  for (const line of lines) {
    if (current.length > 0 && sawDateInCurrent && isLikelyNewRoleLine(line)) {
      entries.push(current.join("\n"));
      current = [line];
      sawDateInCurrent = false;
      continue;
    }
    current.push(line);
    if (isProfileMetaLine(line) && PROFILE_DATE_FRAGMENT.test(line)) {
      sawDateInCurrent = true;
    }
  }
  if (current.length) entries.push(current.join("\n"));
  return entries.length > 1 ? entries : [text.trim()].filter(Boolean);
}

export function splitProfileBlocks(text: string) {
  if (!text.trim()) return [];
  const flattened = flattenLinkedInSection(text);
  const blocks = flattened
    .split(/\n\n+/)
    .map((block) => block.trim())
    .filter((block) => block.length > 0);

  let grouped: string[];
  if (looksLikeRecruiterProfileSection(flattened)) {
    grouped = groupLinkedInProfileEntries(flattened);
  } else if (blocks.length > 1 && !isOverSplitProfileBlocks(blocks)) {
    grouped = blocks;
  } else if (blocks.length > 1) {
    grouped = groupLinkedInProfileEntries(flattened);
  } else {
    grouped = splitDenseProfileEntries(flattened);
  }

  return grouped
    .map((block) => block.trim())
    .filter((block) => isRenderableProfileEntry(parseProfileEntry(block)));
}

const EDUCATION_DEGREE_LINE =
  /\b(?:Bachelor|Master|MBA|Associate|Doctor|PhD|B\.S\.|B\.A\.|M\.S\.|M\.A\.|Graduate Certificate|Certificate|Diploma)\b/i;

export type ProfileEducationEntry = {
  school: string;
  degreeLine?: string;
  datesLine?: string;
  activitiesLine?: string;
  body: string[];
};

function isEducationSchoolLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 160) return false;
  if (
    /^(?:Education|Degree name|Field of study|School name|Degree details|Dates attended)$/i.test(
      trimmed
    )
  ) {
    return false;
  }
  if (EDUCATION_DEGREE_LINE.test(trimmed) && !/\bUniversity\b/i.test(trimmed)) return false;
  if (/^(?:University|College|School|Institute|Academy)\b/i.test(trimmed)) return true;
  if (/\bUniversity\b|\bCollege\b/i.test(trimmed) && trimmed.includes(",")) return true;
  if (
    trimmed.length <= 120 &&
    /\b(?:University|College|Institute|Academy)\b/i.test(trimmed) &&
    !EDUCATION_DEGREE_LINE.test(trimmed)
  ) {
    return true;
  }
  if (/^(?:Caltech|MIT|CMU)\b/i.test(trimmed)) return true;
  return false;
}

function isEducationDateLine(line: string) {
  const trimmed = line.trim();
  if (PROFILE_DATE_FRAGMENT.test(trimmed)) return true;
  return /^\d{4}\s*[–\-—]\s*(?:\d{4}|Present)$/i.test(trimmed);
}

function mergeEducationActivitiesLines(lines: string[]) {
  const out: string[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (/^Activities and societies:\s*$/i.test(line)) {
      const next = lines[i + 1]?.trim();
      if (next && !isEducationSchoolLine(next) && !/^Activities/i.test(next)) {
        out.push(`Activities and societies: ${next}`);
        i += 1;
        continue;
      }
      continue;
    }
    out.push(line);
  }
  return out;
}

function isEducationFieldLine(line: string) {
  const trimmed = line.trim();
  if (!trimmed || trimmed.length > 120) return false;
  if (isEducationDateLine(trimmed)) return false;
  if (/^Activities and societies:/i.test(trimmed)) return false;
  if (isEducationSchoolLine(trimmed)) return false;
  if (EDUCATION_DEGREE_LINE.test(trimmed)) return false;
  return true;
}

function groupEducationBlocks(text: string) {
  const lines = mergeEducationActivitiesLines(
    flattenLinkedInSection(text)
      .split("\n")
      .map((line) => line.trim())
      .filter((line) => line && !/^Education$/i.test(line) && !isProfileNoiseLine(line))
  );

  const blocks: string[][] = [];
  let current: string[] = [];

  for (const line of lines) {
    if (isEducationSchoolLine(line)) {
      if (current.length) blocks.push(current);
      current = [line];
    } else if (current.length) {
      current.push(line);
    }
  }

  if (current.length) blocks.push(current);
  return blocks.map((block) => block.join("\n"));
}

export function parseEducationEntry(block: string): ProfileEducationEntry {
  const lines = mergeEducationActivitiesLines(
    block
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean)
  );
  const school = lines[0] ?? "";
  let degree = "";
  let field = "";
  let datesLine = "";
  let activitiesLine = "";
  const body: string[] = [];

  for (let i = 1; i < lines.length; i++) {
    const line = lines[i];
    if (/^Activities and societies:/i.test(line)) {
      activitiesLine = line;
      continue;
    }
    if (isEducationDateLine(line)) {
      datesLine = line;
      continue;
    }
    if (!degree && EDUCATION_DEGREE_LINE.test(line)) {
      degree = line;
      continue;
    }
    if (degree && !field && isEducationFieldLine(line)) {
      field = line;
      continue;
    }
    if (/^Grade$/i.test(line)) continue;
    body.push(line);
  }

  const degreeLine = [degree, field].filter(Boolean).join(" • ");

  return {
    school,
    degreeLine: degreeLine || undefined,
    datesLine: datesLine || undefined,
    activitiesLine: activitiesLine || undefined,
    body,
  };
}

function expandCapturedEducation(text: string) {
  if (!text.includes("|") && !text.includes(";")) return text;
  return text
    .split(/\s*;\s*/)
    .map((entry) =>
      entry
        .split(/\s*\|\s*/)
        .map((part) => part.trim())
        .filter(Boolean)
        .join("\n"),
    )
    .filter(Boolean)
    .join("\n");
}

/** Split cleaned education text into one LinkedIn-style school entry per institution. */
export function parseEducationBlocks(text: string): ProfileEducationEntry[] {
  if (!text.trim()) return [];
  return groupEducationBlocks(expandCapturedEducation(text))
    .map(parseEducationEntry)
    .filter((entry) => entry.school);
}

const EXPERIENCE_SECTION_END =
  /^(?:skills\s*:.*|education|certifications|languages|accomplishments)$/i;

/** Restore a job description that was stored at the old 4,000-character cut. */
export function completeTruncatedExperience(description: string, rawText: string) {
  const trimmed = description.trim();
  if (trimmed.length < 4000 || !rawText.trim()) return trimmed;
  const anchor = trimmed.slice(0, 120);
  const start = rawText.indexOf(anchor);
  if (start < 0) return trimmed;
  const kept: string[] = [];
  for (const line of rawText.slice(start).split("\n")) {
    const value = line.trim();
    if (kept.some((item) => item.trim()) && EXPERIENCE_SECTION_END.test(value)) break;
    kept.push(line);
    if (kept.join("\n").length >= 12000) break;
  }
  const longer = kept.join("\n").trim();
  if (longer.length <= trimmed.length || !longer.startsWith(anchor)) return trimmed;
  return longer;
}