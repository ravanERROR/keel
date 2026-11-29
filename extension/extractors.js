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

globalThis.KEEL_EXTRACTORS = [
  {
    id: "sample-board",
    extract(document) {
      const profile = document.querySelector("[data-keel-profile]");
      if (!profile) return null;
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
      };
    },
  },
  {
    id: "indeed",
    extract(document) {
      if (!location.hostname.includes("indeed.com")) return null;
      const container = document.querySelector("#resume-contact, [data-testid='candidate-resume'], .resume-container, main") || document.body;
      const fullName = firstText(container, [
        '[data-testid="candidate-name"]',
        '.candidate-header h1',
        '.resume-contact-name',
        '#resume-contact h1',
        'h1[class*="name"]',
        'h1'
      ]);
      if (!fullName) return null;

      const title = firstText(container, [
        '[data-testid="candidate-headline"]',
        '.headline',
        '.jobtitle',
        '[data-testid="job-title"]',
        '.current-role',
        'h2'
      ]) || "Candidate";

      const locationVal = firstText(container, [
        '[data-testid="candidate-location"]',
        '.location',
        '[data-qa="location"]',
        '[class*="location"]'
      ]);

      const skills = collectText(container, '[data-testid="skill-chip"], .skill-pill, [class*="SkillChip"], .skills-section li, .chip');
      let email = firstText(container, ['[data-testid="candidate-email"]', '.contact-email']) || extractEmail(container);
      let phone = firstText(container, ['[data-testid="candidate-phone"]', '.contact-phone']) || extractPhone(container);

      const idPart = location.pathname.split("/").filter(Boolean).pop() || hashString(fullName + locationVal);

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

      const skills = isTalentProfile
        ? collectText(container, '[data-test-profile-skills-card] [data-test-skill-entity-skill-name]', 40)
        : collectText(container, '#skills .pv-skill-category-entity__name, .pvs-list__item .t-bold span[aria-hidden=true], .pv-skill-category-entity__name, [data-field="skill_name"]', 15);
      const pathParts = location.pathname.split("/").filter(Boolean);
      const recruiterProfileIndex = pathParts.findIndex((part) => part === "profile");
      const idPart = (recruiterProfileIndex >= 0 ? pathParts[recruiterProfileIndex + 1] : "") || pathParts.at(-1) || hashString(resolvedFullName + locationVal);
      const email = extractEmail(container);
      const phone = extractPhone(container);
      const clean = (value) => value
        .replace(/(?:\s*[|·-]\s*)?Related to search terms in your query/g, "")
        .replace(/\s+/g, " ")
        .replace(/^\s*[·|]\s*/, "")
        .replace(/\s*[|·-]\s*$/, "")
        .trim();

      return {
        board: "linkedin",
        externalId: idPart,
        fullName: resolvedFullName,
        email,
        phone,
        title: clean(title),
        source: isTalentProfile ? "LinkedIn Recruiter" : "LinkedIn",
        profileUrl: `${location.origin}${location.pathname}`,
        skills,
        location: clean(locationVal),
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

      const skills = collectText(container, '.key-skills .chip, .skills-container span, .keySkill span, .chip, .tag, [class*="skill"]');
      let email = firstText(container, ['.email', '[data-qa="email"]', '.user-email']) || extractEmail(container);
      let phone = firstText(container, ['.phone', '.mobile', '[data-qa="phone"]', '.user-phone']) || extractPhone(container);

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
      };
    },
  },
];
