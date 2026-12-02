import { PDFDocument, PDFString, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";
import {
  candidatePdfFilename,
  externalProfileHref,
  type CandidateResume,
  type ResumeEducation,
  type ResumeJob,
} from "./candidate-resume-model";

export { candidatePdfFilename };
export type { CandidateResume };

/** US Letter with about 0.7in margins. Helvetica ascent/descent are 0.718 / 0.207. */
export const RESUME_PAGE = {
  width: 612,
  height: 792,
  margin: 50.4,
} as const;

const ASCENT = 0.718;
const DESCENT = 0.207;

const NAME_SIZE = 19;
const NAME_LEADING = 24;
const TITLE_SIZE = 11;
const TITLE_LEADING = 15;
const CONTACT_SIZE = 9.5;
const CONTACT_LEADING = 13;
const TENURE_SIZE = 10;
const TENURE_LEADING = 13.5;
const SECTION_SIZE = 8.5;
const SECTION_LEADING = 11;
const SECTION_TRACKING = 0.85;
const SECTION_BEFORE = 13;
const SECTION_TO_RULE = 3.5;
const SECTION_AFTER = 8;
const BODY_SIZE = 10.5;
const BODY_LEADING = 14.4;
const ROLE_TITLE_SIZE = 11;
const ROLE_TITLE_LEADING = 14.5;
const ROLE_META_SIZE = 10;
const ROLE_META_LEADING = 13.2;
const ROLE_GAP = 11;
const SKILL_SIZE = 10;
const SKILL_LEADING = 13.6;
const JOINER = " \u00B7 ";

const INK = {
  ink: rgb(0.12, 0.13, 0.15),
  muted: rgb(0.38, 0.4, 0.43),
  label: rgb(0.27, 0.29, 0.32),
  rule: rgb(0.76, 0.77, 0.78),
  link: rgb(0.1, 0.29, 0.55),
} as const;

type Ink = "ink" | "muted" | "label";
type FontWeight = "regular" | "bold";
type Measure = (text: string, font: FontWeight, size: number) => number;

export type ResumeTextItem = {
  kind: "text";
  page: number;
  text: string;
  x: number;
  baseline: number;
  size: number;
  font: FontWeight;
  color: Ink;
  top: number;
  bottom: number;
};

export type ResumeTrackedItem = {
  kind: "tracked";
  page: number;
  text: string;
  x: number;
  baseline: number;
  size: number;
  tracking: number;
  top: number;
  bottom: number;
};

export type ResumeRuleItem = {
  kind: "rule";
  page: number;
  x1: number;
  x2: number;
  y: number;
  top: number;
  bottom: number;
};

export type ResumeLinkItem = {
  kind: "link";
  page: number;
  text: string;
  url: string;
  x: number;
  baseline: number;
  size: number;
  width: number;
  top: number;
  bottom: number;
};

export type ResumeLayoutItem = ResumeTextItem | ResumeTrackedItem | ResumeRuleItem | ResumeLinkItem;

const PDF_CHAR_FALLBACK: Record<string, string> = {
  "\u2010": "-",
  "\u2011": "-",
  "\u2012": "-",
  "\u2013": "-",
  "\u2014": "-",
  "\u2015": "-",
  "\u2212": "-",
  "\u00B7": "-",
  "\u2022": "-",
  "\u2024": "-",
  "\u2043": "-",
  "\u2018": "'",
  "\u2019": "'",
  "\u201A": "'",
  "\u201C": '"',
  "\u201D": '"',
  "\u201E": '"',
  "\u2026": "...",
  "\u00AD": "",
  "\uFB01": "fi",
  "\uFB02": "fl",
};

/**
 * Keep characters the embedded font can draw. En dashes and middle dots stay
 * when WinAnsi can encode them; otherwise they become ASCII.
 */
export function sanitizePdfText(text: string, canEncode: (char: string) => boolean): string {
  const spaced = text
    .replace(/\r\n/g, "\n")
    .replace(/\r/g, "\n")
    .replace(/[\u00A0\u1680\u2000-\u200A\u202F\u205F\u3000\uFEFF]/g, " ")
    .replace(/[\u200B\u200C\u200D\u2060]/g, "")
    .replace(/\t/g, " ")
    .replace(/\u000B/g, " ")
    .replace(/[\u000C\u0085\u2028\u2029]/g, "\n");

  let out = "";
  for (const ch of spaced) {
    if (ch === "\n") {
      out += "\n";
      continue;
    }
    if (canEncode(ch)) {
      out += ch;
      continue;
    }
    const fallback = PDF_CHAR_FALLBACK[ch];
    if (!fallback) continue;
    for (const piece of fallback) {
      if (canEncode(piece)) out += piece;
    }
  }
  return out;
}

function cleanEdges(text: string): string {
  return text.trim();
}

export function sanitizeCandidateResume(
  resume: CandidateResume,
  canEncode: (char: string) => boolean,
): CandidateResume {
  const line = (value: string) => cleanEdges(sanitizePdfText(value, canEncode));
  const block = (value: string) => cleanEdges(sanitizePdfText(value, canEncode));
  const education = resume.education
    .map((entry) => ({
      school: line(entry.school),
      degreeLine: line(entry.degreeLine),
      datesLine: line(entry.datesLine),
      activitiesLine: line(entry.activitiesLine),
      body: block(entry.body),
    }))
    .filter((entry) => Object.values(entry).some(Boolean));

  return {
    fullName: line(resume.fullName),
    title: line(resume.title),
    contact: resume.contact.map(line).filter(Boolean),
    tenure: line(resume.tenure),
    summary: block(resume.summary),
    jobs: resume.jobs
      .map((job) => ({
        title: line(job.title),
        companyLine: line(job.companyLine),
        dateLine: line(job.dateLine),
        description: block(job.description),
      }))
      .filter((job) => job.title || job.companyLine || job.dateLine || job.description),
    experienceText: block(resume.experienceText),
    education,
    profileHref: externalProfileHref(resume.profileHref),
    profileLabel: line(resume.profileLabel),
    skills: resume.skills.map(line).filter(Boolean),
    certifications: block(resume.certifications),
    languages: block(resume.languages),
  };
}

function contentWidth() {
  return RESUME_PAGE.width - RESUME_PAGE.margin * 2;
}

export function layoutCandidateResume(resume: CandidateResume, measure: Measure): ResumeLayoutItem[] {
  const items: ResumeLayoutItem[] = [];
  const width = contentWidth();
  let page = 0;
  let top = RESUME_PAGE.height - RESUME_PAGE.margin;

  function atTop() {
    return top >= RESUME_PAGE.height - RESUME_PAGE.margin - 0.1;
  }

  function newPage() {
    page += 1;
    top = RESUME_PAGE.height - RESUME_PAGE.margin;
  }

  function fits(height: number) {
    return top - height >= RESUME_PAGE.margin;
  }

  function ensureRoom(height: number) {
    if (fits(height) || atTop()) return;
    newPage();
  }

  function widthOf(text: string, font: FontWeight, size: number) {
    return measure(text, font, size);
  }

  function wrapLine(text: string, font: FontWeight, size: number): string[] {
    const words = text.trim().split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const lines: string[] = [];
    let current = "";

    const pushLongWord = (word: string) => {
      let chunk = "";
      for (const ch of word) {
        const next = chunk + ch;
        if (widthOf(next, font, size) <= width) {
          chunk = next;
          continue;
        }
        if (chunk) lines.push(chunk);
        chunk = ch;
      }
      return chunk;
    };

    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (widthOf(candidate, font, size) <= width) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      current = widthOf(word, font, size) <= width ? word : pushLongWord(word);
    }
    if (current) lines.push(current);
    return lines;
  }

  function wrapJoined(parts: string[], font: FontWeight, size: number): string[] {
    const lines: string[] = [];
    let current = "";
    for (const part of parts) {
      const piece = part.trim();
      if (!piece) continue;
      const candidate = current ? `${current}${JOINER}${piece}` : piece;
      if (widthOf(candidate, font, size) <= width) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      if (widthOf(piece, font, size) <= width) {
        current = piece;
        continue;
      }
      const broken = wrapLine(piece, font, size);
      if (broken.length > 1) lines.push(...broken.slice(0, -1));
      current = broken[broken.length - 1] ?? "";
    }
    if (current) lines.push(current);
    return lines;
  }

  function fitOneLine(text: string, font: FontWeight, size: number): string {
    const clean = text.trim();
    if (!clean || widthOf(clean, font, size) <= width) return clean;
    const ellipsis = "...";
    let end = clean.length;
    while (end > 0 && widthOf(`${clean.slice(0, end)}${ellipsis}`, font, size) > width) end -= 1;
    return end > 0 ? `${clean.slice(0, end)}${ellipsis}` : ellipsis;
  }

  function placeProfileLink(label: string, url: string) {
    const text = fitOneLine(label, "regular", CONTACT_SIZE);
    if (!text || !url) return;
    ensureRoom(CONTACT_LEADING);
    const baseline = top - CONTACT_SIZE * ASCENT;
    items.push({
      kind: "link",
      page,
      text,
      url,
      x: RESUME_PAGE.margin,
      baseline,
      size: CONTACT_SIZE,
      width: widthOf(text, "regular", CONTACT_SIZE),
      top,
      bottom: top - CONTACT_LEADING,
    });
    top -= CONTACT_LEADING;
  }

  function placeText(text: string, size: number, leading: number, font: FontWeight, color: Ink) {
    if (!text) return;
    ensureRoom(leading);
    const baseline = top - size * ASCENT;
    items.push({
      kind: "text",
      page,
      text,
      x: RESUME_PAGE.margin,
      baseline,
      size,
      font,
      color,
      top,
      bottom: top - leading,
    });
    top -= leading;
  }

  function placeLines(lines: string[], size: number, leading: number, font: FontWeight, color: Ink) {
    for (const line of lines) placeText(line, size, leading, font, color);
  }

  function placeProse(text: string, size: number, leading: number, color: Ink) {
    const rows = text.replace(/\r\n/g, "\n").split("\n");
    let pendingBlank = false;
    let started = false;
    for (const row of rows) {
      if (!row.trim()) {
        if (started) pendingBlank = true;
        continue;
      }
      if (pendingBlank) {
        if (fits(4)) top -= 4;
        pendingBlank = false;
      }
      placeLines(wrapLine(row, "regular", size), size, leading, "regular", color);
      started = true;
    }
  }

  function placeSection(title: string) {
    const before = atTop() ? 0 : SECTION_BEFORE;
    const block = before + SECTION_LEADING + SECTION_TO_RULE + SECTION_AFTER + BODY_LEADING * 2;
    ensureRoom(block);
    if (!atTop()) top -= SECTION_BEFORE;
    const baseline = top - SECTION_SIZE * ASCENT;
    items.push({
      kind: "tracked",
      page,
      text: title,
      x: RESUME_PAGE.margin,
      baseline,
      size: SECTION_SIZE,
      tracking: SECTION_TRACKING,
      top,
      bottom: top - SECTION_LEADING,
    });
    top -= SECTION_LEADING;
    top -= SECTION_TO_RULE;
    const ruleY = top;
    items.push({
      kind: "rule",
      page,
      x1: RESUME_PAGE.margin,
      x2: RESUME_PAGE.width - RESUME_PAGE.margin,
      y: ruleY,
      top: ruleY + 0.35,
      bottom: ruleY - 0.35,
    });
    top -= SECTION_AFTER;
  }

  function keepBlock(height: number, gap: number) {
    const room = RESUME_PAGE.height - RESUME_PAGE.margin * 2;
    const capped = Math.min(Math.max(height, 0), room);
    const needed = gap + capped;
    if (needed <= 0) return;
    if (!atTop() && top - needed < RESUME_PAGE.margin) {
      newPage();
      return;
    }
    if (gap && !atTop() && fits(gap)) top -= gap;
  }

  function placeRole(job: ResumeJob, index: number) {
    const titleLines = job.title ? wrapLine(job.title, "bold", ROLE_TITLE_SIZE) : [];
    const companyLines = job.companyLine ? wrapLine(job.companyLine, "regular", ROLE_META_SIZE) : [];
    const dateLines = job.dateLine ? wrapLine(job.dateLine, "regular", ROLE_META_SIZE) : [];
    const head =
      titleLines.length * ROLE_TITLE_LEADING +
      companyLines.length * ROLE_META_LEADING +
      dateLines.length * ROLE_META_LEADING;
    keepBlock(head, index === 0 ? 0 : ROLE_GAP);
    placeLines(titleLines, ROLE_TITLE_SIZE, ROLE_TITLE_LEADING, "bold", "ink");
    placeLines(companyLines, ROLE_META_SIZE, ROLE_META_LEADING, "regular", "muted");
    placeLines(dateLines, ROLE_META_SIZE, ROLE_META_LEADING, "regular", "muted");
    if (job.description) {
      if (head > 0 && fits(3)) top -= 3;
      placeProse(job.description, BODY_SIZE, BODY_LEADING, "ink");
    }
  }

  function placeSchool(entry: ResumeEducation, index: number) {
    const schoolLines = entry.school ? wrapLine(entry.school, "bold", ROLE_TITLE_SIZE) : [];
    const degreeLines = entry.degreeLine ? wrapLine(entry.degreeLine, "regular", BODY_SIZE) : [];
    const dateLines = entry.datesLine ? wrapLine(entry.datesLine, "regular", ROLE_META_SIZE) : [];
    const head =
      schoolLines.length * ROLE_TITLE_LEADING +
      degreeLines.length * BODY_LEADING +
      dateLines.length * ROLE_META_LEADING;
    keepBlock(head, index === 0 ? 0 : ROLE_GAP);
    placeLines(schoolLines, ROLE_TITLE_SIZE, ROLE_TITLE_LEADING, "bold", "ink");
    placeLines(degreeLines, BODY_SIZE, BODY_LEADING, "regular", "ink");
    placeLines(dateLines, ROLE_META_SIZE, ROLE_META_LEADING, "regular", "muted");
    if (entry.activitiesLine) placeProse(entry.activitiesLine, BODY_SIZE, BODY_LEADING, "ink");
    if (entry.body) {
      if ((schoolLines.length || degreeLines.length || dateLines.length) && fits(2)) top -= 2;
      placeProse(entry.body, BODY_SIZE, BODY_LEADING, "ink");
    }
  }

  if (resume.fullName) {
    placeLines(wrapLine(resume.fullName, "bold", NAME_SIZE), NAME_SIZE, NAME_LEADING, "bold", "ink");
  }
  if (resume.title) {
    placeLines(wrapLine(resume.title, "regular", TITLE_SIZE), TITLE_SIZE, TITLE_LEADING, "regular", "ink");
  }
  if (resume.contact.length) {
    placeLines(
      wrapJoined(resume.contact, "regular", CONTACT_SIZE),
      CONTACT_SIZE,
      CONTACT_LEADING,
      "regular",
      "muted",
    );
  }
  if (resume.profileHref) {
    placeProfileLink(resume.profileLabel || resume.profileHref, resume.profileHref);
  }
  if (resume.tenure) {
    if (fits(4)) top -= 4;
    placeLines(
      wrapLine(`Total experience${JOINER}${resume.tenure}`, "regular", TENURE_SIZE),
      TENURE_SIZE,
      TENURE_LEADING,
      "regular",
      "muted",
    );
  }

  if (resume.summary) {
    placeSection("SUMMARY");
    placeProse(resume.summary, BODY_SIZE, BODY_LEADING, "ink");
  }

  if (resume.jobs.length) {
    placeSection("EXPERIENCE");
    resume.jobs.forEach(placeRole);
  } else if (resume.experienceText) {
    placeSection("EXPERIENCE");
    placeProse(resume.experienceText, BODY_SIZE, BODY_LEADING, "ink");
  }

  if (resume.education.length) {
    placeSection("EDUCATION");
    resume.education.forEach(placeSchool);
  }

  if (resume.skills.length) {
    placeSection("SKILLS");
    placeLines(wrapJoined(resume.skills, "regular", SKILL_SIZE), SKILL_SIZE, SKILL_LEADING, "regular", "ink");
  }

  if (resume.certifications) {
    placeSection("CERTIFICATIONS");
    placeProse(resume.certifications, BODY_SIZE, BODY_LEADING, "ink");
  }

  if (resume.languages) {
    placeSection("LANGUAGES");
    placeProse(resume.languages, BODY_SIZE, BODY_LEADING, "ink");
  }

  return items;
}

function drawItems(
  doc: PDFDocument,
  pages: PDFPage[],
  items: ResumeLayoutItem[],
  regular: PDFFont,
  bold: PDFFont,
) {
  for (const item of items) {
    const page = pages[item.page];
    if (!page) continue;
    if (item.kind === "link") {
      page.drawText(item.text, {
        x: item.x,
        y: item.baseline,
        size: item.size,
        font: regular,
        color: INK.link,
      });
      page.drawLine({
        start: { x: item.x, y: item.baseline - 1.2 },
        end: { x: item.x + item.width, y: item.baseline - 1.2 },
        thickness: 0.5,
        color: INK.link,
      });
      const annot = doc.context.register(
        doc.context.obj({
          Type: "Annot",
          Subtype: "Link",
          Rect: [
            item.x,
            item.baseline - item.size * DESCENT,
            item.x + item.width,
            item.baseline + item.size * ASCENT,
          ],
          Border: [0, 0, 0],
          A: {
            Type: "Action",
            S: "URI",
            URI: PDFString.of(item.url),
          },
        }),
      );
      page.node.addAnnot(annot);
      continue;
    }
    if (item.kind === "rule") {
      page.drawLine({
        start: { x: item.x1, y: item.y },
        end: { x: item.x2, y: item.y },
        thickness: 0.6,
        color: INK.rule,
      });
      continue;
    }
    const font = item.kind === "tracked" || item.font === "bold" ? bold : regular;
    const color = item.kind === "tracked" ? INK.label : INK[item.color];
    if (item.kind === "tracked") {
      let x = item.x;
      for (const ch of item.text) {
        page.drawText(ch, { x, y: item.baseline, size: item.size, font, color });
        x += font.widthOfTextAtSize(ch, item.size) + item.tracking;
      }
      continue;
    }
    page.drawText(item.text, {
      x: item.x,
      y: item.baseline,
      size: item.size,
      font,
      color,
    });
  }
}

export async function buildCandidateResumePdf(resume: CandidateResume): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const cache = new Map<string, boolean>();
  const canEncode = (ch: string) => {
    const cached = cache.get(ch);
    if (cached != null) return cached;
    let ok = false;
    try {
      regular.widthOfTextAtSize(ch, 12);
      ok = true;
    } catch {
      ok = false;
    }
    cache.set(ch, ok);
    return ok;
  };

  const safe = sanitizeCandidateResume(resume, canEncode);
  const items = layoutCandidateResume(safe, (text, font, size) =>
    (font === "bold" ? bold : regular).widthOfTextAtSize(text, size),
  );
  const pageCount = items.reduce((max, item) => Math.max(max, item.page), 0) + 1;
  const pages = Array.from({ length: pageCount }, () =>
    doc.addPage([RESUME_PAGE.width, RESUME_PAGE.height]),
  );
  drawItems(doc, pages, items, regular, bold);

  if (pages.length > 1) {
    pages.forEach((page, index) => {
      const label = String(index + 1);
      const size = 8;
      const labelWidth = regular.widthOfTextAtSize(label, size);
      page.drawText(label, {
        x: (RESUME_PAGE.width - labelWidth) / 2,
        y: 28,
        size,
        font: regular,
        color: INK.muted,
      });
    });
  }

  const title = safe.fullName || "Candidate";
  doc.setTitle(title);
  return doc.save({ useObjectStreams: false });
}
