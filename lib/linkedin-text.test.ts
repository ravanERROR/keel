import assert from "node:assert/strict";
import test from "node:test";
import {
  cleanLinkedInText,
  cleanProfileSummary,
  getProfileExperiencePresentation,
  reflowHighlightText,
  restoreHighlightTitle,
  groupProfileExperience,
  isLinkedInSource,
  normalizeLinkedInSkills,
  completeTruncatedExperience,
  parseEducationBlocks,
  parseProfileEntry,
  splitProfileBlocks,
} from "./linkedin-text.ts";

test("isLinkedInSource detects LinkedIn URLs and sources", () => {
  assert.equal(isLinkedInSource("LinkedIn Recruiter", "https://example.com"), true);
  assert.equal(isLinkedInSource("Indeed", "https://www.linkedin.com/in/foo"), true);
  assert.equal(isLinkedInSource("Indeed", "https://indeed.com/resume"), false);
});

test("cleanLinkedInText removes labels and dedupes blocks", () => {
  const input = [
    "Position title",
    "Staff Engineer",
    "Acme",
    "",
    "Acme",
    "See more",
  ].join("\n");
  const out = cleanLinkedInText(input);
  assert.doesNotMatch(out, /Position title/);
  assert.doesNotMatch(out, /See more/i);
  assert.match(out, /Staff Engineer/);
});

test("cleanProfileSummary drops the LinkedIn section heading", () => {
  const out = cleanProfileSummary("Summary\n\nI am an Oracle APEX developer.");
  assert.equal(out, "I am an Oracle APEX developer.");
  assert.equal(cleanProfileSummary("About\nBuilds data systems."), "Builds data systems.");
});

test("cleanProfileSummary joins search-highlight fragments", () => {
  const broken = [
    "Develop and enhance",
    "",
    "Oracle",
    "",
    "Application Express",
    "",
    "(",
    "",
    "APEX",
    "",
    ") applications.",
  ].join("\n");
  assert.equal(
    cleanProfileSummary(broken),
    "Develop and enhance Oracle Application Express ( APEX ) applications.",
  );
});

test("reflowHighlightText joins highlighted words inside a job description", () => {
  const broken = [
    "Work in small team of developers converting",
    "Oracle",
    "Forms & Reports and Web DB code into",
    "Oracle",
    "APEX",
    "pages. Develop custom",
    "APEX",
    "Office Print templates for usage in",
    "Interactive Report",
    "printing.",
  ].join("\n");
  assert.equal(
    reflowHighlightText(broken),
    "Work in small team of developers converting Oracle Forms & Reports and Web DB code into Oracle APEX pages. Develop custom APEX Office Print templates for usage in Interactive Report printing.",
  );
});

test("restoreHighlightTitle rebuilds a title split by search highlights", () => {
  const rawText = [
    "Peraton",
    "1 yr 3 mos",
    "Senior",
    "Oracle",
    "APEX",
    "Developer",
    "Full-time",
    "Dec 2024 – Feb 2026",
    "Work in small team of developers converting",
    "Oracle",
    "Senior Developer",
    "Dec 2024 – Feb 2026",
    "Rewrote",
    "Oracle",
    "Forms & Reports based applications to support DOD clients.",
  ].join("\n");
  assert.equal(
    restoreHighlightTitle(
      {
        title: "Developer",
        company: "Peraton",
        startDate: "Dec 2024",
        endDate: "Feb 2026",
        description: "Work in small team of developers converting\nOracle",
      },
      rawText,
    ),
    "Senior Oracle APEX Developer",
  );
  assert.equal(
    restoreHighlightTitle(
      {
        title: "Senior Developer",
        company: "Peraton",
        startDate: "Dec 2024",
        endDate: "Feb 2026",
        description: "Rewrote\nOracle\nForms & Reports based applications to support DOD clients.",
      },
      rawText,
    ),
    "Senior Developer",
  );
});

test("normalizeLinkedInSkills dedupes skills", () => {
  assert.equal(normalizeLinkedInSkills("TypeScript, TypeScript, Go"), "TypeScript, Go");
});

test("splitProfileBlocks splits on blank lines", () => {
  const blocks = splitProfileBlocks(
    [
      "Staff Engineer",
      "Acme Corp",
      "Jan 2020 – Present",
      "",
      "Senior Engineer",
      "Beta Inc",
      "Jan 2018 – Dec 2019",
    ].join("\n")
  );
  assert.equal(blocks.length, 2);
  assert.match(blocks[0], /Staff Engineer/);
});

test("parseProfileEntry structures title, company, dates, and body", () => {
  const entry = parseProfileEntry(
    [
      "Staff Mechanical Engineer",
      "Lockheed Martin",
      "Apr 2024 - Present",
      "1 yr 9 mos",
      "Littleton, Colorado, United States",
      "Full-time",
      "Designed spacecraft mechanisms for National Security Space programs.",
    ].join("\n")
  );
  assert.equal(entry.title, "Staff Mechanical Engineer");
  assert.equal(entry.subtitle, "Lockheed Martin");
  assert.match(entry.metaLine, /Apr 2024/);
  assert.match(entry.metaLine, /Full-time/);
  assert.match(entry.metaLine, /Littleton/);
  assert.equal(entry.body.length, 1);
});

test("splitProfileBlocks groups LinkedIn Recruiter double-newline experience", () => {
  const text = cleanLinkedInText(
    [
      "Lockheed Martin",
      "",
      "5 yrs 7 mos",
      "",
      "Position title",
      "",
      "Staff",
      "",
      "Mechanical Engineer",
      "",
      "Position employment status",
      "",
      "Full-time",
      "",
      "Dates employed and Duration",
      "",
      "Apr 2024 – Nov 2026",
      "",
      "•",
      "",
      "2 yrs 8 mos",
      "",
      "Position location",
      "",
      "Littleton, Colorado, United States",
      "",
      "Position summary",
      "",
      "Maintained and managed requirements in Cameo.",
      "",
      "Position associated skills",
      "",
      "Skills:",
      "",
      "Technical Project Leadership",
      "",
      "Mechanism Design",
    ].join("\n")
  );

  const blocks = splitProfileBlocks(text);
  assert.equal(blocks.length, 1);
  const entry = parseProfileEntry(blocks[0]);
  assert.equal(entry.title, "Staff Mechanical Engineer");
  assert.equal(entry.subtitle, "Lockheed Martin");
  assert.match(entry.metaLine, /Apr 2024/);
  assert.match(entry.metaLine, /Full-time/);
  assert.equal(entry.body.length, 1);
  assert.ok(entry.skills.includes("Technical Project Leadership"));
  assert.ok(entry.skills.includes("Mechanism Design"));
});

test("groupProfileExperience shows company tenure and groups roles", () => {
  const text = cleanLinkedInText(
    [
      "Lockheed Martin",
      "",
      "5 yrs 7 mos",
      "",
      "Staff",
      "",
      "Mechanical Engineer",
      "",
      "Full-time",
      "",
      "Apr 2024 – Nov 2026",
      "",
      "2 yrs 8 mos",
      "",
      "Littleton, Colorado, United States",
      "",
      "Maintained requirements in Cameo.",
      "",
      "Skills:",
      "",
      "Mechanism Design",
      "",
      "Senior",
      "",
      "Mechanical Engineer",
      "",
      "Full-time",
      "",
      "Mar 2022 – Apr 2024",
      "",
      "2 yrs 2 mos",
      "",
      "Served as CPE/RSE during ATLO.",
    ].join("\n")
  );

  const groups = groupProfileExperience(text);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].company, "Lockheed Martin");
  assert.equal(groups[0].companyTenure, "5 yrs 7 mos");
  assert.equal(groups[0].roles.length, 2);
  assert.equal(groups[0].roles[0].title, "Staff Mechanical Engineer");
  assert.equal(groups[0].roles[1].title, "Senior Mechanical Engineer");
});

test("parseEducationBlocks splits recruiter education into schools", () => {
  const text = cleanLinkedInText(
    [
      "Education",
      "",
      "School name",
      "",
      "University of Nevada, Reno",
      "",
      "Degree name",
      "",
      "Bachelor of Science - BS",
      "",
      "Field of study",
      "",
      "Mechanical Engineering",
      "",
      "Activities and societies:",
      "",
      "Wolf Pack Racing-SAE, ASME, AIAA",
      "",
      "School name",
      "",
      "Caltech",
      "",
      "Degree name",
      "",
      "Graduate Certificate",
      "",
      "Field of study",
      "",
      "Model-Based Systems Engineering",
      "",
      "Dates attended or expected graduation",
      "",
      "2020 – 2020",
      "",
      "Degree summary",
      "",
      "Caltech's CTME Model-Based Systems Engineering Certificate Program",
    ].join("\n")
  );

  const schools = parseEducationBlocks(text);
  assert.equal(schools.length, 2);
  assert.equal(schools[0].school, "University of Nevada, Reno");
  assert.equal(schools[0].degreeLine, "Bachelor of Science - BS • Mechanical Engineering");
  assert.match(schools[0].activitiesLine ?? "", /Wolf Pack Racing-SAE/);
  assert.equal(schools[0].datesLine, undefined);

  assert.equal(schools[1].school, "Caltech");
  assert.equal(
    schools[1].degreeLine,
    "Graduate Certificate • Model-Based Systems Engineering"
  );
  assert.equal(schools[1].datesLine, "2020 – 2020");
  assert.equal(schools[1].body[0], "Caltech's CTME Model-Based Systems Engineering Certificate Program");
});

test("parseEducationBlocks reads pipe-separated recruiter schools", () => {
  const schools = parseEducationBlocks(
    "New England College | Master's Degree | COMPUTER AND INFORMATION SCIENCES AND SUPPORT SERVICES | 2021 – 2022; Vignan's LARA Institute of Technology & Science",
  );
  assert.equal(schools.length, 2);
  assert.equal(schools[0].school, "New England College");
  assert.equal(
    schools[0].degreeLine,
    "Master's Degree • COMPUTER AND INFORMATION SCIENCES AND SUPPORT SERVICES",
  );
  assert.equal(schools[0].datesLine, "2021 – 2022");
  assert.equal(schools[1].school, "Vignan's LARA Institute of Technology & Science");
  assert.equal(schools[1].degreeLine, undefined);
});

test("parseEducationBlocks keeps highlight words inside the degree", () => {
  const schools = parseEducationBlocks(
    "University of Maryland Baltimore County | Oracle Related to search terms in your query Certified Associates - 9i | Oracle Related to search terms in your query DBA/Developer Track | 2003 – 2005; American Institute of COSC | Master's degree; Information Technology | Grade | 3.26 GPA | 2001 – 2003",
  );
  assert.deepEqual(
    schools.map((school) => school.school),
    ["University of Maryland Baltimore County", "American Institute of COSC"],
  );
  assert.equal(schools[1].degreeLine, "Master's degree • Information Technology");
  assert.equal(schools[1].datesLine, "2001 – 2003");
  assert.deepEqual(schools[1].body, ["3.26 GPA"]);
});

test("completeTruncatedExperience finishes a description cut at 4000 characters", () => {
  const body = `${"Led the data warehouse. ".repeat(180)}Participated in code reviews.`;
  const raw = `${body}\n\nSkills:\nSQL`;
  const cut = body.slice(0, 4000);
  const restored = completeTruncatedExperience(cut, raw);
  assert.match(restored, /Participated in code reviews/);
  assert.doesNotMatch(restored, /Skills:/);
  assert.equal(completeTruncatedExperience("Short role.", raw), "Short role.");
});

test("groupProfileExperience splits public profile employers", () => {
  const text = cleanLinkedInText(
    [
      "Senior Cloud/",
      "",
      "DevOps Engineer",
      "",
      "Company name",
      "",
      "Enterprise Products",
      "",
      "Contract",
      "",
      "Sep 2024 – Present",
      "",
      "2 yrs 4 mos",
      "",
      "United States",
      "",
      "DevOps/Platform Engineer",
      "",
      "Company name",
      "",
      "Goldman Sachs",
      "",
      "Contract",
      "",
      "Mar 2017 – Jun 2020",
      "",
      "3 yrs 4 mos",
      "",
      "Georgia, United States",
    ].join("\n")
  );

  const groups = groupProfileExperience(text);
  assert.equal(groups.length, 2);
  assert.equal(groups[0].company, "Enterprise Products");
  assert.equal(groups[0].roles.length, 1);
  assert.equal(groups[0].roles[0].title, "Senior Cloud/ DevOps Engineer");
  assert.equal(groups[0].companyTenure, undefined);
  assert.equal(groups[0].roles[0].subtitle, "Enterprise Products");
  assert.match(groups[0].roles[0].metaLine, /Sep 2024/);
  assert.match(groups[0].roles[0].metaParts.employment ?? "", /Contract/);

  assert.equal(groups[1].company, "Goldman Sachs");
  assert.equal(groups[1].roles[0].title, "DevOps/Platform Engineer");
  assert.equal(groups[1].companyTenure, undefined);
});

test("getProfileExperiencePresentation shows career total for public roles", () => {
  const text = cleanLinkedInText(
    [
      "Senior Cloud/",
      "",
      "DevOps Engineer",
      "",
      "Company name",
      "",
      "Enterprise Products",
      "",
      "Contract",
      "",
      "Sep 2024 – Present",
      "",
      "2 yrs 4 mos",
      "",
      "United States",
      "",
      "Senior",
      "",
      "Site Reliability Engineer",
      "",
      "Company name",
      "",
      "Michael's",
      "",
      "Contract",
      "",
      "Jul 2020 – Aug 2024",
      "",
      "4 yrs 2 mos",
      "",
      "Texas, United States",
      "",
      "DevOps/Platform Engineer",
      "",
      "Company name",
      "",
      "Goldman Sachs",
      "",
      "Contract",
      "",
      "Mar 2017 – Jun 2020",
      "",
      "3 yrs 4 mos",
      "",
      "Georgia, United States",
      "",
      "Build And Release Engineer",
      "",
      "Company name",
      "",
      "Walgreens",
      "",
      "Contract",
      "",
      "Oct 2013 – Feb 2017",
      "",
      "3 yrs 5 mos",
      "",
      "Chicago, United States",
      "",
      "Linux Administrator",
      "",
      "Company name",
      "",
      "Incresol",
      "",
      "Contract",
      "",
      "Aug 2012 – Sep 2013",
      "",
      "1 yr 2 mos",
      "",
      "Hyderabad, Telangana, India",
    ].join("\n")
  );

  const presentation = getProfileExperiencePresentation(text, new Date("2026-12-02"));
  assert.equal(presentation.groups.length, 5);
  assert.equal(presentation.totalTenure, "14 yrs 5 mos");
});

test("splitProfileBlocks splits dense single-newline experience", () => {
  const text = [
    "Staff Mechanical Engineer",
    "Lockheed Martin",
    "Apr 2024 - Present",
    "Senior Mechanical Engineer",
    "Lockheed Martin",
    "Mar 2022 - Apr 2024",
  ].join("\n");
  const blocks = splitProfileBlocks(text);
  assert.equal(blocks.length, 2);
  assert.match(blocks[0], /Staff Mechanical Engineer/);
  assert.match(blocks[1], /Senior Mechanical Engineer/);
});