import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import test from "node:test";
import { PDFDocument, StandardFonts } from "pdf-lib";
import type { ResumeLayoutItem } from "./candidate-resume-pdf";

const nodeModule = (await import("node:module")) as unknown as {
  registerHooks: (hooks: {
    resolve: (
      specifier: string,
      context: object,
      nextResolve: (specifier: string, context: object) => unknown,
    ) => unknown;
  }) => void;
};

nodeModule.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !/\.(?:ts|js|json)$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const resumeModule = "./candidate-resume.ts";
const pdfModule = "./candidate-resume-pdf.ts";
const { buildCandidateResume, candidatePdfFilename, externalProfileHref, linkedInContactLabel } =
  (await import(resumeModule)) as typeof import("./candidate-resume");
const {
  RESUME_PAGE,
  buildCandidateResumePdf,
  layoutCandidateResume,
  sanitizeCandidateResume,
  sanitizePdfText,
} = (await import(pdfModule)) as typeof import("./candidate-resume-pdf");

const EN_DASH = "\u2013";
const MIDDLE_DOT = "\u00B7";

test("candidate pdf filename is sanitized", () => {
  assert.equal(candidatePdfFilename("Jake Wik"), "Jake-Wik.pdf");
  assert.equal(candidatePdfFilename("  Jake/Wik? "), "Jake-Wik.pdf");
  assert.equal(candidatePdfFilename("José Álvarez"), "Jose-Alvarez.pdf");
  assert.equal(candidatePdfFilename("   "), "candidate.pdf");
  assert.equal(candidatePdfFilename(""), "candidate.pdf");
});

test("resume sections follow the profile and skip empty fields", () => {
  const resume = buildCandidateResume({
    fullName: "Jake Wik",
    title: "Staff Mechanical Engineer",
    location: "Austin, TX",
    email: "jake@example.com",
    phone: "",
    profileUrl: "https://www.linkedin.com/in/jake-wik/",
    summary: "Structures lead for crewed vehicles.\n\nFocuses on loads and margins.",
    jobs: [
      {
        title: "Staff Mechanical Engineer",
        company: "Lockheed Martin",
        employmentType: "Full-time",
        startDate: "Apr 2024",
        endDate: "Nov 2026",
        description: "Led the crew-module structure.\nSkills: CATIA, NASTRAN",
      },
      {
        title: "Mechanical Engineer",
        company: "Boeing",
        employmentType: "Full-time",
        startDate: "Jan 2020",
        endDate: "Mar 2024",
        description: "Supported airframe loads.",
      },
    ],
    experienceText: "This legacy block should stay hidden when jobs exist.",
    education: [
      "University of Nevada, Reno",
      "Bachelor of Science - BS",
      "Mechanical Engineering",
      "2012 – 2016",
    ].join("\n"),
    skills: "CATIA, NASTRAN, MATLAB",
    certifications: "Professional Engineer",
    languages: "English\nSpanish",
  });

  assert.equal(resume.fullName, "Jake Wik");
  assert.equal(resume.title, "Staff Mechanical Engineer");
  assert.deepEqual(resume.contact, ["Austin, TX", "jake@example.com"]);
  assert.equal(resume.profileHref, "https://www.linkedin.com/in/jake-wik/");
  assert.equal(resume.profileLabel, "https://www.linkedin.com/in/jake-wik/");
  assert.equal(resume.tenure, "6 yrs 11 mos");
  assert.equal(resume.jobs[0]?.companyLine, `Lockheed Martin ${MIDDLE_DOT} Full-time`);
  assert.equal(
    resume.jobs[0]?.dateLine,
    `Apr 2024 ${EN_DASH} Nov 2026 (2 years 8 months)`,
  );
  assert.equal(resume.jobs[0]?.description.includes("Skills: CATIA, NASTRAN"), true);
  assert.equal(resume.jobs[1]?.dateLine, `Jan 2020 ${EN_DASH} Mar 2024 (4 years 3 months)`);
  assert.equal(resume.experienceText, "");
  assert.equal(resume.education[0]?.school, "University of Nevada, Reno");
  assert.equal(resume.education[0]?.degreeLine, "Bachelor of Science - BS • Mechanical Engineering");
  assert.equal(resume.education[0]?.datesLine, "2012 – 2016");
  assert.deepEqual(resume.skills, ["CATIA", "NASTRAN", "MATLAB"]);
  assert.equal(resume.certifications, "Professional Engineer");
  assert.equal(resume.languages, "English\nSpanish");
  assert.equal("notes" in resume, false);

  const empty = buildCandidateResume({
    fullName: "Ada Lovelace",
    email: "Not captured",
    phone: "Not captured",
    location: "Not captured",
    profileUrl: "https://example.com/jane",
    summary: "  ",
    jobs: [{ title: "", company: "" }],
    skills: "",
  });
  assert.deepEqual(empty.contact, []);
  assert.equal(empty.summary, "");
  assert.equal(empty.jobs.length, 0);
  assert.equal(empty.tenure, "");
  assert.equal(linkedInContactLabel("https://example.com/jane"), "");
  assert.equal(linkedInContactLabel("https://www.linkedin.com/in/ada/"), "linkedin.com/in/ada");

  const items = layoutCandidateResume(empty, () => 1);
  assert.equal(
    items.some((item) => item.kind === "tracked"),
    false,
  );
  assert.equal(
    items.some((item) => item.kind === "text" && item.text === "Ada Lovelace"),
    true,
  );
});

test("pdf text keeps dashes when the font can encode them", () => {
  const source = `Apr 2024 ${EN_DASH} Nov 2026 ${MIDDLE_DOT} hybrid`;
  assert.equal(
    sanitizePdfText(source, (ch) => ch === EN_DASH || ch === MIDDLE_DOT || ch.charCodeAt(0) < 128),
    source,
  );
  assert.equal(
    sanitizePdfText(source, (ch) => ch.charCodeAt(0) < 128),
    "Apr 2024 - Nov 2026 - hybrid",
  );
  assert.equal(sanitizePdfText("Go \u{1F680} now", (ch) => ch.charCodeAt(0) < 128), "Go  now");
});

function winAnsiByte(byte: number): string {
  if (byte === 0x96) return EN_DASH;
  if (byte === 0x97) return "\u2014";
  if (byte === 0x95) return "\u2022";
  if (byte === 0xb7) return MIDDLE_DOT;
  if (byte >= 0x20 && byte <= 0x7e) return String.fromCharCode(byte);
  if (byte >= 0xa0 && byte <= 0xff) return String.fromCharCode(byte);
  return "";
}

function inflatePdfObjects(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes).toString("latin1");
  const parts = [raw];
  const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
  let stream: RegExpExecArray | null;
  while ((stream = streamRe.exec(raw))) {
    const body = Buffer.from(stream[1].replace(/^\r?\n/, "").replace(/\r?\n$/, ""), "latin1");
    try {
      parts.push(inflateSync(body).toString("latin1"));
    } catch {
      // Uncompressed objects are already in `raw`.
    }
  }
  return parts.join("\n");
}

function textFromPdfBytes(bytes: Uint8Array): string {
  const raw = Buffer.from(bytes);
  const chunks: Buffer[] = [raw];
  const source = raw.toString("latin1");
  const streamRe = /stream\r?\n([\s\S]*?)endstream/g;
  let stream: RegExpExecArray | null;
  while ((stream = streamRe.exec(source))) {
    const body = Buffer.from(stream[1].replace(/^\r?\n/, "").replace(/\r?\n$/, ""), "latin1");
    try {
      chunks.push(inflateSync(body));
    } catch {
      // Content streams from pdf-lib are stored uncompressed.
    }
  }

  const lines: string[] = [];
  for (const chunk of chunks) {
    const text = chunk.toString("latin1");
    const hexRe = /<([0-9A-Fa-f\s]+)>/g;
    let hex: RegExpExecArray | null;
    while ((hex = hexRe.exec(text))) {
      const digits = hex[1].replace(/\s+/g, "");
      if (digits.length < 4 || digits.length % 2 !== 0) continue;
      let line = "";
      for (let i = 0; i < digits.length; i += 2) {
        line += winAnsiByte(parseInt(digits.slice(i, i + 2), 16));
      }
      if (/[A-Za-z]{3}/.test(line)) lines.push(line);
    }
  }
  return lines.join("\n");
}

function assertLaidOut(items: ResumeLayoutItem[], measure: (text: string, font: "regular" | "bold", size: number) => number) {
  const contentWidth = RESUME_PAGE.width - RESUME_PAGE.margin * 2;
  const byPage = new Map<number, ResumeLayoutItem[]>();
  for (const item of items) {
    assert.ok(item.top <= RESUME_PAGE.height - RESUME_PAGE.margin + 0.05);
    assert.ok(item.bottom >= RESUME_PAGE.margin - 0.05);
    assert.ok(item.top > item.bottom);
    const list = byPage.get(item.page) ?? [];
    list.push(item);
    byPage.set(item.page, list);

    if (item.kind === "rule") {
      assert.ok(item.x2 - item.x1 <= contentWidth + 0.05);
      continue;
    }
    let width = 0;
    if (item.kind === "tracked") {
      for (const ch of item.text) width += measure(ch, "bold", item.size);
      if (item.text.length > 1) width += item.tracking * (item.text.length - 1);
    } else if (item.kind === "link") {
      width = measure(item.text, "regular", item.size);
      assert.equal(item.text.includes("\n"), false);
    } else {
      width = measure(item.text, item.font, item.size);
    }
    assert.ok(width <= contentWidth + 0.6, `line wider than the page: ${item.text}`);
  }

  for (const list of byPage.values()) {
    const ordered = [...list].sort((a, b) => b.top - a.top || b.bottom - a.bottom);
    for (let i = 1; i < ordered.length; i++) {
      assert.ok(
        ordered[i].top <= ordered[i - 1].bottom + 0.05,
        `overlapping lines: ${ordered[i - 1].kind} then ${ordered[i].kind}`,
      );
    }
  }
}

test("resume pdf is a multi-page text resume", async () => {
  const description = [
    "Led the crew-module structure for a crewed vehicle.",
    "Skills: CATIA, NASTRAN, MATLAB",
    `Apr 2024 ${EN_DASH} Nov 2026 ${MIDDLE_DOT} hybrid team`,
    "Shipped the design \u{1F680} on time.",
    ...Array.from({ length: 70 }, (_, index) => `Design note ${index + 1} for the propulsion interface.`),
    "PROFILE-PDF-END-MARK",
  ].join("\n");

  const resume = buildCandidateResume({
    fullName: "Jake Wik",
    title: "Staff Mechanical Engineer",
    location: "Austin, TX",
    email: "jake@example.com",
    phone: "(512) 555-0100",
    profileUrl: "https://www.linkedin.com/in/jake-wik",
    summary: "Structures lead for crewed vehicles.",
    jobs: [
      {
        title: "Staff Mechanical Engineer",
        company: "Lockheed Martin",
        employmentType: "Full-time",
        startDate: "Apr 2024",
        endDate: "Nov 2026",
        description,
      },
    ],
    education: "University of Nevada, Reno\nBachelor of Science - BS\nMechanical Engineering",
    skills: "CATIA, NASTRAN, MATLAB",
    certifications: "Professional Engineer",
    languages: "English",
  });

  const probe = await PDFDocument.create();
  const regular = await probe.embedFont(StandardFonts.Helvetica);
  const bold = await probe.embedFont(StandardFonts.HelveticaBold);
  const canEncode = (ch: string) => {
    try {
      regular.widthOfTextAtSize(ch, 12);
      return true;
    } catch {
      return false;
    }
  };
  const measure = (text: string, font: "regular" | "bold", size: number) =>
    (font === "bold" ? bold : regular).widthOfTextAtSize(text, size);
  const safe = sanitizeCandidateResume(resume, canEncode);
  const items = layoutCandidateResume(safe, measure);
  assertLaidOut(items, measure);
  assert.ok(items.some((item) => item.kind === "text" && item.text.includes("PROFILE-PDF-END-MARK")));
  assert.ok(Math.max(...items.map((item) => item.page)) >= 1);
  assert.equal(
    safe.jobs[0]?.dateLine.includes(EN_DASH),
    true,
  );
  assert.equal(safe.jobs[0]?.companyLine.includes(MIDDLE_DOT), true);

  const bytes = await buildCandidateResumePdf(resume);
  assert.equal(Buffer.from(bytes.subarray(0, 5)).toString("latin1"), "%PDF-");
  assert.ok(bytes.byteLength > 2000);
  assert.equal(Buffer.from(bytes).toString("latin1").includes("/Subtype /Image"), false);

  const pdf = await PDFDocument.load(bytes);
  assert.ok(pdf.getPageCount() >= 2);

  const text = textFromPdfBytes(bytes);
  assert.equal(text.includes("Jake Wik"), true);
  assert.equal(text.includes("Staff Mechanical Engineer"), true);
  assert.equal(text.includes(`Lockheed Martin ${MIDDLE_DOT} Full-time`), true);
  assert.equal(text.includes(`Apr 2024 ${EN_DASH} Nov 2026 (2 years 8 months)`), true);
  assert.equal(text.includes("PROFILE-PDF-END-MARK"), true);
  assert.equal(text.includes("University of Nevada, Reno"), true);
  assert.equal(text.includes("CATIA"), true);
  assert.equal(text.includes("Shipped the design"), true);
  assert.equal(text.includes("on time."), true);
  assert.equal(text.includes("Desk notes"), false);
  assert.equal(text.includes("localhost"), false);
  const rawPdf = inflatePdfObjects(bytes);
  assert.equal(rawPdf.includes("/URI"), true);
  assert.equal(rawPdf.includes("(https://www.linkedin.com/in/jake-wik)"), true);
  assert.equal(
    items.some((item) => item.kind === "link" && item.url === "https://www.linkedin.com/in/jake-wik"),
    true,
  );
});

test("schemeless recruiter profile urls become one absolute link", () => {
  const stored =
    "linkedin.com/talent/hire/1869718172/discover/recruiterSearch/profile/AEMAAAm5-F4BXBt27N5zoIyFCAqD1RtHDIaTakk";
  const absolute = `https://${stored}`;
  assert.equal(externalProfileHref(stored), absolute);
  assert.equal(externalProfileHref(absolute), absolute);
  assert.equal(externalProfileHref(`http://${stored}`), `http://${stored}`);

  const resume = buildCandidateResume({ fullName: "Ada Lovelace", profileUrl: stored });
  assert.equal(resume.profileHref, absolute);
  assert.equal(resume.profileLabel, stored);
  assert.equal(resume.contact.includes(stored), false);

  const width = RESUME_PAGE.width - RESUME_PAGE.margin * 2;
  const items = layoutCandidateResume(resume, (text) => text.length * 6.2);
  const link = items.find((item) => item.kind === "link");
  assert.ok(link && link.kind === "link");
  assert.equal(link.url, absolute);
  assert.equal(link.text.includes("\n"), false);
  assert.ok(link.text.endsWith("..."));
  assert.ok(link.text.length * 6.2 <= width + 0.6);
});
