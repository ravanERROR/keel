const MONTH = "(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\\.?";
const DATES = new RegExp(`^(${MONTH} \\d{4})\\s*[–—-]\\s*(Present|${MONTH} \\d{4})(?:\\s*·.*)?$`, "i");
const DURATION = /^\d+ (yrs?|mos?)( \d+ mos?)?$/i;
const TYPE = /^(Full-time|Part-time|Contract|Internship|Freelance|Self-employed|Temporary|Indirect Contract)$/i;
const BULLET = /^[•·]$/;
const TITLE_PREFIX = /^(?:Staff|Senior|Lead|Principal|Junior|Associate|Chief|System|Systems)$/i;
const ROMAN = /^(?:I{1,3}|IV|V)$/i;
const PAREN_TITLE = /^\((?:contract|full-time|part-time|freelance|self-employed|temporary|internship|permanent)\)$/i;
const JOB_TITLE_KEYWORD =
  /\b(?:Engineer|Engineering|Developer|Manager|Director|Analyst|Architect|Designer|Consultant|Intern|Specialist|Coordinator|Administrator|Scientist|Technician)\b/;
const SECTION_END =
  /^(?:education|accomplishments|interests|personal information|recommendations|volunteer experience|licenses(?:\s*(?:&|and)\s*certifications)?|certifications|projects|courses|honors(?:\s*(?:&|and)\s*awards)?|patents|publications|skills\s*\(\d+\)|experience)$/i;

function canBeTitleLine(line) {
  return Boolean(
    line &&
      !DURATION.test(line) &&
      !TYPE.test(line) &&
      !BULLET.test(line) &&
      !DATES.test(line),
  );
}

function companyFromLine(line) {
  const idx = String(line || "").lastIndexOf(" · ");
  if (idx <= 0) return null;
  const name = line.slice(0, idx).trim();
  const employmentType = line.slice(idx + 3).trim();
  if (!name || !TYPE.test(employmentType) || DATES.test(line)) return null;
  return { company: name, employmentType };
}

function isTitleFragment(line) {
  if (!canBeTitleLine(line) || line.length > 80 || /[.!?]/.test(line)) return false;
  if (PAREN_TITLE.test(line) || /\/$/.test(line) || TITLE_PREFIX.test(line) || ROMAN.test(line)) return true;
  return JOB_TITLE_KEYWORD.test(line) && line.split(/\s+/).length <= 8;
}

function looksLikeLocation(line) {
  return /,/.test(line) && line.length < 120;
}

function splitExperienceLines(text) {
  const raw = text.replace(/&amp;/g, "&").split("\n").map((line) => line.trim());
  const lines = [];
  const gapBefore = [];
  let gap = true;
  for (const line of raw) {
    if (!line) {
      gap = true;
      continue;
    }
    gapBefore.push(gap);
    lines.push(line);
    gap = false;
  }
  return { lines, gapBefore, separated: gapBefore.slice(1).some(Boolean) };
}

function joinTitleFragments(lines, start, gapBefore, separated) {
  const parts = [];
  let at = start;
  while (at >= 0 && isTitleFragment(lines[at])) {
    parts.unshift(lines[at]);
    at -= 1;
  }
  const gluedToBody = separated && parts.length > 0 && at >= 0 && !gapBefore[at + 1];
  if (gluedToBody) return { title: "", titleAt: start + 1 };
  return {
    title: parts.join(" ").replace(/\s+/g, " ").trim(),
    titleAt: parts.length ? at + 1 : start + 1,
  };
}

function isOwnCompanyLine(lines, top, employmentType, header) {
  const line = lines[top] || "";
  if (!employmentType || !header) return false;
  if (!canBeTitleLine(line) || line.length > 80 || line === header.company) return false;
  if (isTitleFragment(line) || looksLikeLocation(line)) return false;
  return true;
}

function roleTitle(lines, top, header) {
  let titleAt = top;
  let title = lines[titleAt] || "";
  if (ROMAN.test(title) && header?.at !== titleAt - 1 && canBeTitleLine(lines[titleAt - 1])) {
    title = `${lines[titleAt - 1]} ${title}`.replace(/\s+/g, " ").trim();
    titleAt -= 1;
  }
  const prefix = lines[titleAt - 1] || "";
  if (
    header?.at !== titleAt - 1 &&
    TITLE_PREFIX.test(prefix) &&
    canBeTitleLine(title) &&
    !ROMAN.test(title)
  ) {
    title = `${prefix} ${title}`.replace(/\s+/g, " ").trim();
    titleAt -= 1;
  }
  if (!canBeTitleLine(title) || ROMAN.test(title)) title = "";
  return { title, titleAt };
}

function companyHeaders(lines) {
  const headers = [];
  for (let n = 0; n < lines.length - 1; n++) {
    const line = lines[n];
    if (DATES.test(line) || DURATION.test(line) || TYPE.test(line) || BULLET.test(line)) continue;
    if (!DURATION.test(lines[n + 1])) continue;
    headers.push({ at: n, company: line.split(" · ")[0] });
  }
  return headers;
}

function headerBefore(headers, index) {
  let found = null;
  for (const header of headers) {
    if (header.at < index) found = header;
  }
  return found;
}

function bodyStart(lines, dateIndex) {
  let bodyAt = dateIndex + 1;
  if (BULLET.test(lines[bodyAt] || "") && DURATION.test(lines[bodyAt + 1] || "")) return bodyAt + 2;
  if (DURATION.test(lines[bodyAt] || "")) return bodyAt + 1;
  return bodyAt;
}

function fragmentTitle(title) {
  const match = String(title || "").match(/^(.+?\/)\s*(\([^)]+\))$/);
  if (!match) return null;
  return { slash: match[1], paren: match[2] };
}

function completeFragmentTitles(jobs, sourceText) {
  const lines = String(sourceText || "")
    .replace(/&amp;/g, "&")
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);
  return jobs.map((job) => {
    const fragment = fragmentTitle(job.title);
    if (!fragment || !job.company) return job;
    const found = [];
    for (const line of lines) {
      const at = line.lastIndexOf(" at ");
      if (at <= 0) continue;
      const fullTitle = line.slice(0, at).trim();
      const company = line.slice(at + 4).trim();
      if (company !== job.company) continue;
      if (!fullTitle.startsWith(fragment.slash) || !fullTitle.endsWith(fragment.paren)) continue;
      if (fullTitle === job.title) continue;
      found.push(fullTitle);
    }
    const unique = [...new Set(found)];
    if (unique.length !== 1) return job;
    return { ...job, title: unique[0] };
  });
}

function parseExperience(text, pageText) {
  const { lines, gapBefore, separated } = splitExperienceLines(text);
  const headers = companyHeaders(lines);
  const jobs = [];
  for (let i = 0; i < lines.length; i++) {
    const dates = lines[i].match(DATES);
    if (!dates) continue;
    let top = i - 1;
    let employmentType = "";
    if (TYPE.test(lines[top] || "")) employmentType = lines[top--];
    if (DURATION.test(lines[top] || "")) top--;
    if (BULLET.test(lines[top] || "")) top--;

    const header = headerBefore(headers, i);
    let title = "";
    let company = "";
    let headerAt = Math.max(top, 0);
    const inline = companyFromLine(lines[top] || "");

    if (inline || isOwnCompanyLine(lines, top, employmentType, header)) {
      if (inline) {
        company = inline.company;
        if (!employmentType) employmentType = inline.employmentType;
      } else {
        company = lines[top];
      }
      const titled = joinTitleFragments(lines, top - 1, gapBefore, separated);
      title = titled.title;
      headerAt = Math.max(title ? titled.titleAt : top, 0);
    } else if (header) {
      if (header.at === top) {
        company = header.company;
        headerAt = header.at;
      } else {
        const titled = roleTitle(lines, top, header);
        title = titled.title;
        const titleAt = titled.titleAt;
        company = header.company;
        headerAt = Math.max(titleAt, 0);
        const previousBody = jobs.length ? jobs[jobs.length - 1].bodyAt : -1;
        if (header.at > previousBody) headerAt = header.at;
      }
    } else {
      const [inlineCompany = "", inlineType = ""] = (lines[top] || "").split(" · ");
      company = inlineCompany;
      if (!employmentType) employmentType = inlineType;
      title = lines[top - 1] || "";
      if (DURATION.test(title) || TYPE.test(title) || BULLET.test(title)) title = "";
      headerAt = Math.max(top - 1, 0);
    }

    jobs.push({
      title,
      company,
      employmentType,
      startDate: dates[1],
      endDate: dates[2],
      headerAt,
      bodyAt: bodyStart(lines, i),
    });
  }
  return completeFragmentTitles(
    jobs.map(({ headerAt, bodyAt, ...job }, n) => ({
      ...job,
      description: lines.slice(bodyAt, jobs[n + 1]?.headerAt ?? lines.length).join("\n"),
    })),
    pageText == null ? text : pageText,
  );
}

function experienceSectionText(pageText, educationText) {
  const lines = String(pageText || "").replace(/&amp;/g, "&").split("\n");
  let start = -1;
  for (let i = 0; i < lines.length; i++) {
    if (/^experience$/i.test(lines[i].trim())) {
      start = i + 1;
      break;
    }
  }
  if (start < 0) return "";
  const eduLine =
    String(educationText || "")
      .split("\n")
      .map((line) => line.trim())
      .find((line) => line.length >= 4 && !/^education$/i.test(line)) || "";
  let end = lines.length;
  for (let i = start; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line) continue;
    if (SECTION_END.test(line) || (eduLine && line.toLowerCase() === eduLine.toLowerCase())) {
      end = i;
      break;
    }
  }
  return lines.slice(start, end).join("\n").trim();
}

function totalMonths(jobs, now = new Date()) {
  const index = (s) => {
    const d = /present/i.test(s) ? now : new Date(`1 ${s.replace(".", "")}`);
    return d.getFullYear() * 12 + d.getMonth();
  };
  const months = new Set();
  for (const job of jobs) {
    for (let m = index(job.startDate); m <= index(job.endDate); m++) months.add(m);
  }
  return months.size;
}
globalThis.parseExperience = parseExperience;
globalThis.completeFragmentTitles = completeFragmentTitles;
globalThis.experienceSectionText = experienceSectionText;
globalThis.totalMonths = totalMonths;
