function text(root, selector) {
  return (root.querySelector(selector)?.textContent || "").trim();
}

function firstText(root, selectors) {
  for (const sel of selectors) {
    const el = root.querySelector(sel);
    if (el && el.textContent) {
      const val = el.textContent.trim();
      if (val) return val;
    }
  }
  return "";
}

function collectText(root, selector, max = 15) {
  const items = Array.from(root.querySelectorAll(selector))
    .map((el) => el.textContent.trim())
    .filter(Boolean);
  return [...new Set(items)].slice(0, max).join(", ");
}

function extractEmail(root) {
  const mailto = root.querySelector('a[href^="mailto:"]');
  if (mailto) {
    const href = mailto.getAttribute("href") || "";
    const clean = href.replace(/^mailto:/i, "").split("?")[0].trim();
    if (clean.includes("@")) return clean;
  }
  const textContent = root.innerText || root.textContent || "";
  const match = textContent.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
  return match ? match[0] : "";
}

function extractPhone(root) {
  const tel = root.querySelector('a[href^="tel:"]');
  if (tel) {
    const href = tel.getAttribute("href") || "";
    const clean = href.replace(/^tel:/i, "").trim();
    if (clean.replace(/\D/g, "").length >= 7) return clean;
  }
  const textContent = root.innerText || root.textContent || "";
  const match = textContent.match(/(?:\+?\d{1,3}[-.\s]?)?\(?\d{2,4}\)?[-.\s]?\d{3,4}[-.\s]?\d{3,4}/);
  return match ? match[0].trim() : "";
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
  clone
    .querySelectorAll("p, div, li, h1, h2, h3, h4, h5, section, article, tr")
    .forEach((block) => block.prepend(doc.createTextNode("\n")));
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
  clone
    .querySelectorAll("p, div, li, h1, h2, h3, h4, h5, section, article, tr")
    .forEach((block) => block.prepend(doc.createTextNode("\n")));
  const cleaned = (clone.textContent || "")
    .replace(/\r/g, "")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n[ \t]+/g, "\n")
    .replace(/[ \t]{2,}/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return cleanLinkedInText(cleaned.slice(0, max));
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
      const email = firstText(container, ['[data-testid="candidate-email"]', '.contact-email']) || extractEmail(container);
      const phone = firstText(container, ['[data-testid="candidate-phone"]', '.contact-phone']) || extractPhone(container);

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
        ? collectText(container, '[data-test-profile-skills-card] [data-test-skill-entity-skill-name]', 50)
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

      const summary = isTalentProfile
        ? cleanLinkedInText(
            firstCleanText(container, ['[data-test-summary-card]', '[data-test-profile-summary]', 'section[class*="summary"]'], 4000)
          )
        : stripLeadingHeading(extractLinkedInCleanText(aboutSection, 4000), /^about$/i);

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
        ? cleanLinkedInText(
            collectCleanSections(container, ['[data-test-education-card]', '[data-test-profile-education-card]'], 5000)
              || stripLeadingHeading(extractLinkedInCleanText(eduSection, 5000), /^education$/i)
          )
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
      const email = firstText(container, ['[data-test-email]', '[data-test-contact-info] a[href^="mailto:"]']) || extractEmail(container);
      const phone = firstText(container, ['[data-test-phone]', '[data-test-contact-info] a[href^="tel:"]']) || extractPhone(container);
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
      const email = firstText(container, ['.email', '[data-qa="email"]', '.user-email']) || extractEmail(container);
      const phone = firstText(container, ['.phone', '.mobile', '[data-qa="phone"]', '.user-phone']) || extractPhone(container);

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
