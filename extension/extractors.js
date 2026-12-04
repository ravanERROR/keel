function text(root, selector) {
  return (root.querySelector(selector)?.textContent || "").trim();
}

const HIGHLIGHT_STRUCTURAL =
  /^(?:full-time|part-time|contract|internship|freelance|self-employed|temporary|indirect contract|\d+ (?:yrs?|mos?)(?: \d+ mos?)?|(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\.?\s+\d{4}\b.*)$/i;

function isLeafChip(block) {
  if (!block || block.tagName !== "DIV") return false;
  if (block.querySelector("div, p, li, ul, ol, h1, h2, h3, h4, h5, h6, section, article, table, tr, br")) return false;
  const text = (block.textContent || "").replace(/\s+/g, " ").trim();
  return text.length > 0 && text.length <= 48 && !HIGHLIGHT_STRUCTURAL.test(text);
}

function inlineChipSet(root) {
  const chips = new Set();
  root.querySelectorAll("div").forEach((block) => {
    if (!isLeafChip(block)) return;
    const parent = block.parentElement;
    if (!parent) return;
    const divs = [...parent.children].filter((el) => el.tagName === "DIV");
    const chipDivs = divs.filter(isLeafChip);
    if (chipDivs.length >= 2 && chipDivs.length / divs.length >= 0.5) {
      chipDivs.forEach((chip) => chips.add(chip));
    }
  });
  return chips;
}

function spaceInlineHighlights(clone, doc) {
  clone.querySelectorAll("span, mark, strong, b, em, a").forEach((node) => {
    const text = (node.textContent || "").trim();
    if (!text || text.length > 48 || node.querySelector("div, p, li")) return;
    node.prepend(doc.createTextNode(" "));
    node.append(doc.createTextNode(" "));
  });
  inlineChipSet(clone).forEach((chip) => {
    chip.prepend(doc.createTextNode(" "));
    chip.append(doc.createTextNode(" "));
  });
}

function firstText(root, selectors) {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (!el) continue;
    const doc = el.ownerDocument || document;
    const clone = el.cloneNode(true);
    spaceInlineHighlights(clone, doc);
    const val = (clone.textContent || "").replace(/\s+/g, " ").trim();
    if (val) return val;
  }
  return "";
}

function collectText(root, selector, max = 15) {
  const items = Array.from(root.querySelectorAll(selector))
    .map((el) => el.textContent.trim())
    .filter(Boolean);
  return [...new Set(items)].slice(0, max).join(", ");
}

const EMAIL_LINE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function phoneKey(value) {
  const digits = value.replace(/\D/g, "");
  return digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
}

function collectEmails(root) {
  const found = [];
  const seen = new Set();
  const add = (value) => {
    for (const email of String(value || "").match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) || []) {
      const key = email.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(email);
    }
  };
  root.querySelectorAll('a[href^="mailto:"]').forEach((el) => {
    add((el.getAttribute("href") || "").replace(/^mailto:/i, "").split("?")[0]);
  });
  root.querySelectorAll(
    '[data-test-email], [data-testid="candidate-email"], .contact-email, [data-qa="email"], .user-email, .harbor-email',
  ).forEach((el) => add(el.textContent));
  for (const line of (root.innerText || root.textContent || "").split(/\n/)) {
    const trimmed = line.trim();
    if (EMAIL_LINE.test(trimmed)) add(trimmed);
  }
  return found.join(", ");
}

function collectPhones(root) {
  const found = [];
  const seen = new Set();
  const add = (value) => {
    for (const line of String(value || "").split(/\n/)) {
      const phone = line.replace(/\s*\((?:cell|mobile|home|work|phone)\)\s*/gi, " ").trim();
      if (!phone || /[a-z]/i.test(phone) || !/^\+?[\d\s().-]+$/.test(phone)) continue;
      const key = phoneKey(phone);
      if (key.length < 10 || key.length > 15 || seen.has(key)) continue;
      seen.add(key);
      found.push(phone);
    }
  };
  root.querySelectorAll('a[href^="tel:"]').forEach((el) => {
    add((el.getAttribute("href") || "").replace(/^tel:/i, "").trim());
  });
  root.querySelectorAll(
    '[data-test-phone], [data-testid="candidate-phone"], .contact-phone, [data-qa="phone"], .user-phone, .harbor-phone',
  ).forEach((el) => add(el.textContent));
  add(root.innerText || root.textContent || "");
  return found.join(", ");
}

function hashString(str) {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash).toString(36);
}

function extractCleanText(el, max = 15000) {
  if (!el) return "";
  const doc = el.ownerDocument || document;
  const clone = el.cloneNode(true);
  clone
    .querySelectorAll(".visually-hidden, .sr-only, script, style, noscript, svg")
    .forEach((node) => node.remove());
  clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  const chips = inlineChipSet(clone);
  spaceInlineHighlights(clone, doc);
  clone
    .querySelectorAll("p, div, li, h1, h2, h3, h4, h5, section, article, tr")
    .forEach((block) => {
      if (chips.has(block)) return;
      block.prepend(doc.createTextNode("\n"));
    });
  const cleaned = (clone.textContent || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleaned.slice(0, max);
}

function firstCleanText(root, selectors, max = 15000) {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (!el) continue;
    const val = extractCleanText(el, max);
    if (val) return val;
  }
  return "";
}

function collectCleanSections(root, selectors, max = 15000) {
  for (const sel of selectors) {
    const els = Array.from(root.querySelectorAll(sel));
    if (!els.length) continue;
    const parts = els.map((el) => extractCleanText(el, max)).filter(Boolean);
    const unique = [...new Set(parts)];
    if (unique.length) return unique.join("\n\n").slice(0, max);
  }
  return "";
}

function findSectionByHeading(root, anchorIds, headingRegex) {
  const doc = root.ownerDocument || document;
  for (const id of anchorIds) {
    const anchor = doc.getElementById(id);
    const section = anchor?.closest("section");
    if (section) return section;
  }
  for (const section of root.querySelectorAll("section")) {
    const heading = section.querySelector("h2, h3, [role='heading']");
    const label = (heading?.textContent || "").trim();
    if (label && headingRegex.test(label)) return section;
  }
  return null;
}

function stripLeadingHeading(textValue, headingRegex) {
  if (!textValue) return "";
  const lines = textValue.split("\n");
  while (lines.length && headingRegex.test(lines[0].trim())) {
    lines.shift();
  }
  return lines.join("\n").trim();
}

function reflowHighlightFragments(textValue) {
  const lines = String(textValue || "").split("\n").map((line) => line.trim()).filter(Boolean);
  if (lines.length < 3) return String(textValue || "").trim();
  const shortLines = lines.filter((line) => line.length <= 40).length;
  if (shortLines / lines.length < 0.6) return String(textValue || "").trim();
  const paragraphs = [];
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

function jobsFromExperienceText(textValue, pageText) {
  if (typeof parseExperience !== "function") return [];
  const jobs = parseExperience(String(textValue || ""), pageText);
  return Array.isArray(jobs) ? jobs : [];
}

function jobsFromSection(section) {
  if (!section) return [];
  return jobsFromExperienceText(section.innerText || "");
}

function experienceMonthsFor(jobs) {
  if (typeof totalMonths !== "function") return 0;
  return totalMonths(Array.isArray(jobs) ? jobs : []);
}

function jobsFromSelectors(root, selectors) {
  for (const sel of selectors) {
    const els = Array.from(root.querySelectorAll(sel));
    if (!els.length) continue;
    const text = els
      .map((el) => (el.innerText || "").trim())
      .filter(Boolean)
      .join("\n");
    const jobs = jobsFromExperienceText(text);
    if (jobs.length) return jobs;
  }
  return [];
}

const LINKEDIN_ACCESSIBILITY_LABELS =
  /^(?:Position title|Position employment status|Position location|Position summary|Position associated skills|Dates employed and Duration|School name|Degree details|Degree name|Field of study|Dates attended or expected graduation|Activities and societies|Degree summary|Work experience|Job title|Job type|Locations|Start date|Workplace types|Contributor|Volunteer Experience|Education|Skills|Company name)$/i;

function cleanLinkedInText(textValue) {
  if (!textValue) return "";
  let text = String(textValue)
    .replace(/\r/g, "")
    .replace(/Related to search terms in your query/gi, "")
    .replace(/\bSee (?:more|less)(?:\s+volunteer experience)?\b/gi, "")
    .replace(/^\s*On-site:\s*$/gim, "")
  // Drop accessibility / form labels LinkedIn exposes as plain lines
    .split("\n")
    .filter((line) => !LINKEDIN_ACCESSIBILITY_LABELS.test(line.trim()))
    .join("\n");

  const openToWorkIdx = text.search(/\bOpen to work\b/i);
  if (openToWorkIdx >= 0) {
    const before = text.slice(0, openToWorkIdx).trim();
    const afterMatch = text.slice(openToWorkIdx).match(
      /\b(?:Work experience|Experience)\b/i
    );
    if (before.length >= 60 && afterMatch) {
      const afterStart = openToWorkIdx + afterMatch.index;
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

const LINKEDIN_TITLE_PREFIX =
  /^(?:Staff|Senior|Lead|Principal|Junior|Associate|Chief|System|Systems)$/i;
const LINKEDIN_TITLE_SUFFIX = /^(?:I{1,3}|IV|V)$/i;

function mergeFragmentedLinkedInTitles(textValue) {
  const lines = textValue.split("\n");
  const out = [];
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
    out.push(line);
  }
  return out.join("\n");
}

function dedupeLinkedInBlocks(textValue) {
  const parts = textValue.split(/\n\n+/);
  const seen = new Set();
  const unique = [];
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

function extractLinkedInCleanText(el, max = 15000) {
  if (!el) return "";
  const doc = el.ownerDocument || document;
  const clone = el.cloneNode(true);
  clone
    .querySelectorAll(
      "button, .visually-hidden, .sr-only, script, style, noscript, svg, nav, footer"
    )
    .forEach((node) => node.remove());
  clone.querySelectorAll("br").forEach((br) => br.replaceWith("\n"));
  const chips = inlineChipSet(clone);
  spaceInlineHighlights(clone, doc);
  clone
    .querySelectorAll("p, div, li, h1, h2, h3, h4, h5, section, article, tr")
    .forEach((block) => {
      if (chips.has(block)) return;
      block.prepend(doc.createTextNode("\n"));
    });
  const cleaned = (clone.textContent || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleanLinkedInText(cleaned.slice(0, max));
}

function splitSkillLine(raw) {
  if (!raw) return [];
  return String(raw)
    .replace(/^skills\s*:\s*/i, "")
    .split(/\s*[•·]\s*/)
    .map((part) => part.replace(/\s+/g, " ").trim())
    .filter((part) => part && !/^skills$/i.test(part) && part.length <= 80);
}

function skillsFromNode(node) {
  const raw = (node.innerText || "").replace(/\s+/g, " ").trim();
  const fromLine = splitSkillLine(raw);
  if (fromLine.length >= 2) return fromLine;
  const chips = Array.from(node.children)
    .map((el) => (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim())
    .filter((value) => value && !/^skills:?$/i.test(value) && value !== "•" && value !== "·" && value.length <= 80);
  return chips.length >= 2 ? chips : [];
}

function collectRecruiterSkills(container) {
  const nodes = container.querySelectorAll("span, div, p, li");
  let best = [];
  let bestLength = Infinity;
  for (const node of nodes) {
    const raw = (node.innerText || "").replace(/\s+/g, " ").trim();
    if (!/^skills\s*:/i.test(raw) || raw.length > 500) continue;
    const skills = skillsFromNode(node);
    if (skills.length < 2) continue;
    if (raw.length < bestLength) {
      best = skills;
      bestLength = raw.length;
    }
  }
  if (best.length >= 2) return [...new Set(best)].join(", ");

  return collectText(
    container,
    '[data-test-profile-skills-card] [data-test-skill-entity-skill-name], [data-test-skill-entity-skill-name]',
    50
  );
}

function isRecruiterDegreeLine(line) {
  return /\b(bachelor|master|degree|diploma|ph\.?\s*d|mba|b\.?\s?tech|m\.?\s?tech|associate|doctorate|high school)\b/i.test(line);
}

function isRecruiterDateLine(line) {
  return /\b(19|20)\d{2}\b/.test(line) && line.length <= 48 && !isRecruiterDegreeLine(line);
}

function isRecruiterFieldLine(line) {
  const letters = line.replace(/[^A-Za-z]/g, "");
  return letters.length >= 8 && letters === letters.toUpperCase();
}

function educationEntriesFromText(text) {
  const lines = String(text || "")
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line && line.length > 2 && !/^education$/i.test(line));
  const entries = [];
  let current = [];
  const flush = () => {
    if (current.length) entries.push(current.join(" | "));
    current = [];
  };
  for (const line of lines) {
    const pieces = line
      .split(/\s*[•·]\s*/)
      .map((piece) => piece.replace(/\s+/g, " ").trim())
      .filter((piece) => piece && piece.length > 2 && !/^education$/i.test(piece));
    if (!pieces.length) continue;
    if (pieces.length === 1 && isRecruiterDateLine(pieces[0])) {
      current.push(pieces[0]);
      flush();
      continue;
    }
    const startsSchool = current.length > 0
      && !isRecruiterDegreeLine(pieces[0])
      && !isRecruiterFieldLine(pieces[0])
      && current.some((part) => isRecruiterDegreeLine(part) || isRecruiterFieldLine(part) || isRecruiterDateLine(part));
    if (startsSchool) flush();
    for (const piece of pieces) {
      if (!current.includes(piece)) current.push(piece);
    }
  }
  flush();
  return entries;
}

function formatRecruiterEducationItem(el) {
  const school = firstText(el, [
    '[data-test-education-entity-school-name]',
    '[data-test-school-name]',
  ]);
  const degree = firstText(el, [
    '[data-test-education-entity-degree-name]',
    '[data-test-degree-name]',
  ]);
  const field = firstText(el, [
    '[data-test-education-entity-field-of-study]',
    '[data-test-field-of-study]',
  ]);
  const dates = firstText(el, [
    '[data-test-education-entity-dates]',
    '[data-test-date-range]',
  ]);
  const fromText = educationEntriesFromText(extractLinkedInCleanText(el, 800));
  if (fromText.length > 1) return fromText.join("; ");
  const structured = [school, degree, field, dates].filter(Boolean);
  if (structured.length) return structured.join(" | ");
  return fromText.join("; ");
}

function collectRecruiterEducation(container, max = 5000) {
  const itemSelectors = [
    '[data-test-education-item]',
    '[data-test-education-entity]',
    '[data-test-profile-education-card] li',
    '[data-test-education-card] li',
  ];
  let items = [];
  for (const sel of itemSelectors) {
    items = Array.from(container.querySelectorAll(sel));
    if (items.length) break;
  }
  items = items.filter((el) => !items.some((other) => other !== el && el.contains(other)));
  if (items.length) {
    const blocks = [...new Set(items.map(formatRecruiterEducationItem).filter(Boolean))];
    if (blocks.length) return blocks.join("; ").slice(0, max);
  }
  const cardText = collectCleanSections(
    container,
    ['[data-test-education-card]', '[data-test-profile-education-card]'],
    max
  );
  const entries = educationEntriesFromText(cleanLinkedInText(cardText));
  if (entries.length) return entries.join("; ").slice(0, max);
  return cleanLinkedInText(cardText);
}

function collectLinkedInEducation(eduSection, max = 5000) {
  if (!eduSection) return "";
  const items = Array.from(
    eduSection.querySelectorAll("li.pvs-list__paged-list-item, li.artdeco-list__item")
  );
  if (items.length) {
    const blocks = items
      .map((el) => extractLinkedInCleanText(el, max))
      .filter((block) => block.length > 8);
    const unique = [...new Set(blocks)];
    if (unique.length) return dedupeLinkedInBlocks(unique.join("\n\n")).slice(0, max);
  }
  return dedupeLinkedInBlocks(extractLinkedInCleanText(eduSection, max)).slice(0, max);
}

globalThis.KEEL_EXTRACTORS = [
  {
    id: "sample-board",
    extract(document) {
      const profile = document.querySelector("[data-keel-profile]");
      if (!profile) return null;
      const experience = jobsFromExperienceText(profile.getAttribute("data-experience") || "");
      return {
        board: "sample-board",
        externalId: location.href,
        fullName: profile.getAttribute("data-name") || "",
        email: profile.getAttribute("data-email") || "",
        phone: profile.getAttribute("data-phone") || "",
        title: profile.getAttribute("data-title") || "",
        source: profile.getAttribute("data-source") || "Sample board",
        profileUrl: location.href,
        skills: profile.getAttribute("data-skills") || "",
        location: profile.getAttribute("data-location") || "",
        summary: profile.getAttribute("data-summary") || firstCleanText(profile, ["p.mt-4", "p"], 4000),
        experience,
        education: profile.getAttribute("data-education") || "",
        certifications: profile.getAttribute("data-certifications") || "",
        languages: profile.getAttribute("data-languages") || "",
        rawText: extractCleanText(profile, 60000),
      };
    },
  },
  {
    id: "harbor",
    extract(document) {
      const profile = document.querySelector(".harbor-profile");
      if (!profile) return null;
      const profileUrl = text(profile, ".harbor-url") || location.href;
      return {
        board: "harbor",
        externalId: profileUrl,
        fullName: text(profile, ".harbor-name"),
        email: text(profile, ".harbor-email"),
        phone: text(profile, ".harbor-phone"),
        title: text(profile, ".harbor-title"),
        source: "Harbor listings",
        profileUrl,
        skills: text(profile, ".harbor-skills"),
        location: text(profile, ".harbor-location"),
        summary: text(profile, ".harbor-summary"),
        experience: jobsFromSection(profile.querySelector(".harbor-experience")),
        education: text(profile, ".harbor-education"),
        certifications: text(profile, ".harbor-certifications"),
        languages: text(profile, ".harbor-languages"),
        rawText: extractCleanText(profile, 60000),
      };
    },
  },
  {
    id: "indeed",
    extract(document) {
      if (!location.hostname.includes("indeed.com")) return null;
      const container = document.querySelector("#resume-contact, [data-testid='candidate-resume'], .resume-container, main, [role='main']") || document.body;
      const fullName = firstText(container, [
        '[data-testid="candidate-name"]',
        '[data-testid="resume-name"]',
        '.candidate-header h1',
        '.resume-contact-name',
        '#resume-contact h1',
        'h1[class*="name"]',
        'h1'
      ]);
      if (!fullName) return null;

      const title = firstText(container, [
        '[data-testid="candidate-headline"]',
        '[data-testid="resume-headline"]',
        '.headline',
        '#headline',
        '.jobtitle',
        '[data-testid="job-title"]',
        '.current-role',
        'h2'
      ]) || "Candidate";

      const locationVal = firstText(container, [
        '[data-testid="candidate-location"]',
        '[data-testid="resume-location"]',
        '#headline_location',
        '.location',
        '[data-qa="location"]',
        '[class*="location"]'
      ]);

      const skills = collectText(container, '[data-testid="skill-chip"], .skill-pill, [class*="SkillChip"], .skills-section li, #skills-items li, [data-testid="resume-skills"] li, .chip', 50)
        || firstCleanText(container, ['[data-testid="resume-skills"]', '#skills-items', '.skills-content'], 2000);
      const email = collectEmails(container);
      const phone = collectPhones(container);

      const summary = firstCleanText(container, [
        '[data-testid="resume-summary"]',
        '[data-testid="candidate-summary"]',
        '#resume-summary',
        '.resume-summary',
      ], 4000);
      const experience = jobsFromSelectors(container, [
        '[data-testid="resume-work-experience"]',
        '[data-testid="work-experience"]',
        '#work-experience-items',
        '.workExperience-content',
      ]);
      const education = collectCleanSections(container, [
        '[data-testid="resume-education"]',
        '[data-testid="education"]',
        '#education-items',
        '.education-content',
      ], 5000);
      const certifications = collectCleanSections(container, [
        '[data-testid="resume-certifications"]',
        '[data-testid="assessments"]',
        '#certifications-items',
        '.certifications-content',
      ], 3000);
      const languages = collectCleanSections(container, [
        '[data-testid="resume-languages"]',
        '#languages-items',
        '.languages-content',
      ], 1000);
      const rawText = extractCleanText(container, 60000);

      const parsedUrl = new URL(location.href);
      const idPart =
        parsedUrl.searchParams.get("id") ||
        parsedUrl.searchParams.get("resumeId") ||
        parsedUrl.searchParams.get("candidateId") ||
        (parsedUrl.pathname.match(/\/(?:resume|resumes|candidate|candidates)\/(?:view\/)?([A-Za-z0-9_-]+)/i) || [])[1] ||
        location.pathname.split("/").filter(Boolean).pop() ||
        hashString(fullName + locationVal);

      return {
        board: "indeed",
        externalId: idPart,
        fullName,
        email,
        phone,
        title,
        source: "Indeed",
        profileUrl: location.href,
        skills,
        location: locationVal,
        summary,
        experience,
        education,
        certifications,
        languages,
        rawText,
      };
    },
  },
  {
    id: "linkedin",
    extract(document) {
      if (!location.hostname.endsWith("linkedin.com")) return null;
      const isPublicProfile = /^\/in\/[^/]+/i.test(location.pathname);
      const isTalentProfile = /^\/talent\/hire\/[^/]+\/discover\/recruiterSearch\/profile\/[^/]+/i.test(location.pathname);
      if (!isPublicProfile && !isTalentProfile) return null;

      const container = document.querySelector("main") || document.body;
      const fullName = firstText(container, isTalentProfile ? [
        '[data-test-row-lockup-full-name]',
        '[data-live-test-row-lockup-full-name]',
      ] : [
        "h1.text-heading-xlarge",
        "h1[class*=\"text-heading\"]",
        ".pv-text-details__left-panel h1",
        "[data-test-recruiter-profile-name]",
        "[class*=\"profile-name\"] h1",
        "[class*=\"profile-name\"]",
        "main h1"
      ]);

      let pageTitleName = "";
      let pageTitleHeadline = "";
      let pageTitleLocation = "";
      if (isTalentProfile) {
        const titleParts = String(document.title || "")
          .replace(/\s*[-|]\s*LinkedIn.*$/i, "")
          .split(/\s+-\s+/)
          .map((part) => part.trim())
          .filter(Boolean);
        pageTitleName = titleParts[0] || "";
        pageTitleHeadline = titleParts[1] || "";
        pageTitleLocation = titleParts[2] || "";
      }

      // While Recruiter is still loading, the tab title is the product name, not a person.
      if (/^(?:\(\d+\)\s*)?(?:LinkedIn\b|Talent Solutions$|Recruiter$)/i.test(pageTitleName)) pageTitleName = "";
      const resolvedFullName = fullName || pageTitleName;
      if (!resolvedFullName) return null;

      const title = firstText(container, isTalentProfile ? [
        '[data-test-row-lockup-headline]',
        '[data-live-test-row-lockup-headline]',
      ] : [
        ".text-body-medium.break-words",
        ".pv-text-details__left-panel .text-body-medium",
        ".top-card-layout__headline",
        "[data-test-recruiter-profile-headline]",
        "[class*=\"profile-headline\"]",
        "[class*=\"headline\"]"
      ]) || pageTitleHeadline || "Candidate";

      const locationVal = firstText(container, isTalentProfile ? [
        '[data-test-row-lockup-location]',
        '[data-live-test-row-lockup-location]',
      ] : [
        ".text-body-small.inline.t-black--light.break-words",
        ".pv-text-details__left-panel .text-body-small",
        ".top-card-layout__first-subline",
        "[data-test-recruiter-profile-location]",
        "[class*=\"profile-location\"]"
      ]) || pageTitleLocation;

      const skillsSection = findSectionByHeading(container, ["skills"], /^skills$/i);
      const skills = isTalentProfile
        ? collectRecruiterSkills(container)
        : collectText(skillsSection || container, '#skills .pv-skill-category-entity__name, .pvs-list__item .t-bold span[aria-hidden=true], .pv-skill-category-entity__name, [data-field="skill_name"]', 50);

      const aboutSection = findSectionByHeading(container, ["about"], /^about$/i);
      const expSection = findSectionByHeading(container, ["experience"], /^experience$/i);
      const eduSection = findSectionByHeading(container, ["education"], /^education$/i);
      const certSection = findSectionByHeading(container, ["licenses_and_certifications"], /^(licenses\s*&\s*)?certifications$/i);
      const langSection = findSectionByHeading(container, ["languages"], /^languages$/i);

      const profileMain =
        container.querySelector(".scaffold-layout__main") ||
        container.querySelector("#profile-content") ||
        container;

      const summary = reflowHighlightFragments(stripLeadingHeading(
        isTalentProfile
          ? cleanLinkedInText(
              firstCleanText(container, ['[data-test-summary-card]', '[data-test-profile-summary]', 'section[class*="summary"]'], 4000)
            )
          : extractLinkedInCleanText(aboutSection, 4000),
        /^(?:summary|about)$/i,
      ));

      let experienceText = expSection
        ? stripLeadingHeading(cleanLinkedInText(expSection.innerText || ""), /^experience$/i)
        : "";
      if (!experienceText && isTalentProfile) {
        experienceText = cleanLinkedInText(
          collectCleanSections(container, [
            '[data-test-position-card]',
            '[data-test-profile-experience-card]',
            '[data-test-experience-card]',
          ], 15000)
        );
      }
      const education = isTalentProfile
        ? collectRecruiterEducation(container, 5000)
          || stripLeadingHeading(extractLinkedInCleanText(eduSection, 5000), /^education$/i)
        : stripLeadingHeading(collectLinkedInEducation(eduSection, 5000), /^education$/i);

      const rawText = extractLinkedInCleanText(profileMain, 60000);
      let experience = jobsFromExperienceText(experienceText, rawText);
      if (!experience.length && typeof experienceSectionText === "function") {
        experience = jobsFromExperienceText(experienceSectionText(rawText, education), rawText);
      }
      const experienceMonths = experienceMonthsFor(experience);

      const certifications = isTalentProfile
        ? cleanLinkedInText(
            collectCleanSections(container, ['[data-test-certifications-card]', '[data-test-profile-certifications-card]'], 3000)
              || stripLeadingHeading(extractLinkedInCleanText(certSection, 3000), /^(licenses\s*&\s*)?certifications$/i)
          )
        : stripLeadingHeading(extractLinkedInCleanText(certSection, 3000), /^(licenses\s*&\s*)?certifications$/i);

      const languages = isTalentProfile
        ? cleanLinkedInText(
            collectCleanSections(container, ['[data-test-languages-card]', '[data-test-profile-languages-card]'], 1000)
              || stripLeadingHeading(extractLinkedInCleanText(langSection, 1000), /^languages$/i)
          )
          : stripLeadingHeading(extractLinkedInCleanText(langSection, 1000), /^languages$/i);

      const pathParts = location.pathname.split("/").filter(Boolean);
      const recruiterProfileIndex = pathParts.findIndex((part) => part === "profile");
      const idPart = (recruiterProfileIndex >= 0 ? pathParts[recruiterProfileIndex + 1] : "") || pathParts.at(-1) || hashString(resolvedFullName + locationVal);
      const email = collectEmails(container);
      const phone = collectPhones(container);
      const linkedInSkills = skills
        ? [...new Set(skills.split(",").map((s) => cleanLinkedInText(s)).filter(Boolean))].join(", ")
        : "";

      return {
        board: "linkedin",
        externalId: idPart,
        fullName: cleanLinkedInText(resolvedFullName),
        email,
        phone,
        title: cleanLinkedInText(title),
        source: isTalentProfile ? "LinkedIn Recruiter" : "LinkedIn",
        profileUrl: `${location.origin}${location.pathname}`,
        skills: linkedInSkills,
        location: cleanLinkedInText(locationVal),
        summary,
        experience,
        experienceMonths,
        education,
        certifications,
        languages,
        rawText,
      };
    },
  },
  {
    id: "naukri",
    extract(document) {
      if (!location.hostname.includes("naukri.com")) return null;
      const container = document.querySelector(".candidate-details, .profile-container, .resume-wrapper, main") || document.body;
      const fullName = firstText(container, [
        '.candidate-name',
        '[data-qa="candidate-name"]',
        '.profile-name',
        '.user-name',
        'h1.name',
        'h1[class*="name"]',
        'h1'
      ]);
      if (!fullName) return null;

      const title = firstText(container, [
        '.current-designation',
        '.designation',
        '.profile-headline',
        '.curr-desig',
        '.user-title',
        '.exp-title'
      ]) || "Candidate";

      const locationVal = firstText(container, [
        '.location',
        '.current-location',
        '.pref-loc',
        '[title="Location"]',
        '.loc'
      ]);

      const skills = collectText(container, '.key-skills .chip, .skills-container span, .keySkill span, .chip, .tag, [class*="skill"]', 50);
      const email = collectEmails(container);
      const phone = collectPhones(container);

      const summary = firstCleanText(container, [
        '.resume-headline',
        '.profile-summary',
        '[data-qa="profile-summary"]',
        '.summary',
      ], 4000);
      const experience = jobsFromSelectors(container, [
        '.work-exp',
        '.experience-section',
        '.employment-details',
        '[data-qa="experience"]',
        '.exp-section',
      ]);
      const education = collectCleanSections(container, [
        '.education-section',
        '.edu-details',
        '[data-qa="education"]',
        '.education',
      ], 5000);
      const certifications = collectCleanSections(container, [
        '.certifications',
        '.certification-section',
        '[data-qa="certifications"]',
      ], 3000);
      const languages = collectCleanSections(container, [
        '.languages',
        '.languages-section',
        '[data-qa="languages"]',
      ], 1000);
      const rawText = extractCleanText(container, 60000);

      const idPart = location.pathname.split("/").filter(Boolean).pop() || hashString(fullName + locationVal);

      return {
        board: "naukri",
        externalId: idPart,
        fullName,
        email,
        phone,
        title,
        source: "Naukri",
        profileUrl: location.href,
        skills,
        location: locationVal,
        summary,
        experience,
        education,
        certifications,
        languages,
        rawText,
      };
    },
  },
];