import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { candidatesToCsv } from "./csv.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !/\.(?:ts|js|json)$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { parseProfile } = await import("./profile-input.ts");

test("parseProfile preserves full profile details with expected caps", () => {
  const longSkills = Array.from({ length: 60 }, (_, i) => `Skill${i}`).join(", ");
  const result = parseProfile({
    fullName: "  Jane Doe  ",
    email: "jane@example.com",
    phone: "+1 512 555 0100",
    title: "Staff Engineer",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/jane-doe",
    externalId: "jane-doe",
    location: "Austin, TX",
    skills: longSkills,
    summary: "Summary\n\nExperienced distributed systems architect.",
    experience: [
      {
        title: "Principal Engineer",
        company: "Acme",
        employmentType: "Full-time",
        startDate: "Jan 2022",
        endDate: "Present",
        description: "Leads the platform team.",
        headerAt: 4,
      },
    ],
    education: "B.S. Computer Science, UT Austin",
    certifications: "AWS Solutions Architect",
    languages: "English, Spanish",
    notes: "Strong referral",
    rawText: "Jane Doe\nStaff Engineer\nFull profile content here.",
  });

  assert.equal(typeof result, "object");
  if (typeof result === "string") return;
  assert.equal(result.fullName, "Jane Doe");
  assert.equal(result.summary, "Experienced distributed systems architect.");
  assert.equal(result.experience?.length, 1);
  assert.equal(result.experience?.[0].title, "Principal Engineer");
  assert.equal(result.experience?.[0].company, "Acme");
  assert.equal(result.experience?.[0].description, "Leads the platform team.");
  assert.equal("headerAt" in (result.experience?.[0] ?? {}), false);
  assert.equal(result.skills, longSkills);
  assert.equal(result.education, "B.S. Computer Science, UT Austin");
  assert.equal(result.certifications, "AWS Solutions Architect");
  assert.equal(result.languages, "English, Spanish");
  assert.match(result.rawText ?? "", /Full profile content here/);
  assert.equal(result.skills?.length, longSkills.length);
});

test("parseProfile keeps every email and phone from the page text", () => {
  const result = parseProfile({
    fullName: "Rajani KonakanchI",
    email: "rajanioracle426@gmail.com",
    phone: "+13162474519",
    title: "Senior PostgreSQL Database Developer",
    source: "LinkedIn Recruiter",
    profileUrl: "https://www.linkedin.com/talent/hire/1/discover/recruiterSearch/profile/abc",
    rawText: [
      "Rajani KonakanchI",
      "rajanioracle426@gmail.com",
      "rajanisql426@gmail.com",
      "+13162474519",
      "(Cell)",
      "+17373219268",
      "(Cell)",
    ].join("\n"),
  });
  assert.equal(typeof result, "object");
  if (typeof result === "string") return;
  assert.equal(result.email, "rajanioracle426@gmail.com, rajanisql426@gmail.com");
  assert.equal(result.phone, "+13162474519, +17373219268");
});

test("parseProfile requires both email and phone", () => {
  const missingEmail = parseProfile({
    fullName: "Jane Doe",
    phone: "+1 512 555 0100",
    title: "Staff Engineer",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/jane-doe",
  });
  const missingPhone = parseProfile({
    fullName: "Jane Doe",
    email: "jane@example.com",
    title: "Staff Engineer",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/jane-doe",
  });
  assert.equal(missingEmail, "Email is required.");
  assert.equal(missingPhone, "Phone is required.");
});

test("parseProfile strips LinkedIn accessibility junk and duplicate education blocks", () => {
  const messyEducation = [
    "School name",
    "Stanford University",
    "Degree name",
    "B.S. Computer Science",
    "Stanford University",
    "Degree name",
    "B.S. Computer Science",
  ].join("\n");

  const result = parseProfile({
    fullName: "Jane Doe",
    email: "jane@example.com",
    phone: "+1 512 555 0100",
    title: "Staff",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/jane-doe",
    experience: "Staff\nEngineer\nAcme Corp\nFull-time",
    education: messyEducation,
    rawText: "Position title\nStaff Engineer\nSee more",
  });

  assert.equal(typeof result, "object");
  if (typeof result === "string") return;
  assert.doesNotMatch(result.education ?? "", /School name/);
  assert.deepEqual(result.experience, []);
  assert.doesNotMatch(result.rawText ?? "", /Position title/);
  assert.doesNotMatch(result.rawText ?? "", /See more/i);
});

test("parseProfile sanitizes experience jobs and does not fold them into skills", () => {
  const jobs = Array.from({ length: 31 }, (_, index) => ({
    title: index === 0 ? `  ${"T".repeat(250)}` : `Role ${index}`,
    company: "Acme",
    employmentType: "Full-time",
    startDate: "Jan 2020",
    endDate: "Present",
    description: "D".repeat(13000),
    headerAt: index,
    extra: "drop me",
  }));
  const result = parseProfile({
    fullName: "Jane Doe",
    email: "jane@example.com",
    phone: "+1 512 555 0100",
    title: "Staff Engineer",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/jane-doe",
    skills: "TypeScript",
    experience: [
      ...jobs,
      "not a job",
      { title: "   ", company: "  ", description: "orphan" },
      { company: "Beta", startDate: 2022, endDate: null },
    ],
  });

  assert.equal(typeof result, "object");
  if (typeof result === "string") return;
  assert.equal(result.experience?.length, 30);
  assert.equal(result.experience?.[0].title.length, 200);
  assert.equal(result.experience?.[0].description.length, 12000);
  assert.equal("headerAt" in (result.experience?.[0] ?? {}), false);
  assert.equal("extra" in (result.experience?.[0] ?? {}), false);
  assert.equal(result.experience?.[29].company, "Acme");
  assert.equal(result.skills, "TypeScript");

  const partial = parseProfile({
    fullName: "Jane Doe",
    email: "jane@example.com",
    phone: "+1 512 555 0100",
    title: "Staff Engineer",
    source: "Indeed",
    profileUrl: "https://www.indeed.com/resume/jane",
    experience: [{ company: "Beta", startDate: 2022, endDate: null }],
  });
  assert.equal(typeof partial, "object");
  if (typeof partial === "string") return;
  assert.deepEqual(partial.experience, [
    {
      title: "",
      company: "Beta",
      employmentType: "",
      startDate: "",
      endDate: "",
      description: "",
    },
  ]);
});

test("parseProfile recovers LinkedIn jobs from page text when experience is empty", () => {
  const result = parseProfile({
    fullName: "Jake Wik",
    email: "jake@example.com",
    phone: "+1 512 555 0199",
    title: "Technical Lead",
    source: "LinkedIn Recruiter",
    profileUrl: "https://www.linkedin.com/talent/hire/1/discover/recruiterSearch/profile/abc",
    experience: [],
    education: "University of Nevada, Reno\nBachelor of Science - BS",
    rawText: [
      "Experience",
      "Lockheed Martin",
      "5 yrs 7 mos",
      "Staff",
      "Mechanical Engineer",
      "Full-time",
      "Apr 2024 – Nov 2026",
      "2 yrs 8 mos",
      "Maintained requirements in Cameo.",
      "University of Nevada, Reno",
      "Bachelor of Science - BS",
      "Projects",
      "PeakSlant49",
      "Oct 2018 – Sep 2019",
    ].join("\n"),
  });

  assert.equal(typeof result, "object");
  if (typeof result === "string") return;
  assert.equal(result.experience?.length, 1);
  assert.equal(result.experience?.[0].title, "Staff Mechanical Engineer");
  assert.equal(result.experience?.[0].company, "Lockheed Martin");
  assert.equal(result.experience?.[0].employmentType, "Full-time");
  assert.equal(result.experience?.[0].startDate, "Apr 2024");
  assert.equal(result.experience?.[0].endDate, "Nov 2026");
  assert.match(result.experience?.[0].description ?? "", /Maintained requirements in Cameo/);
  assert.doesNotMatch(result.experience?.[0].description ?? "", /University of Nevada|PeakSlant49/);
});

test("candidatesToCsv exports full details and handles optional missing fields", () => {
  const csv = candidatesToCsv([
    {
      id: "c1",
      fullName: "Jane Doe",
      email: "jane@example.com",
      phone: "5125550100",
      title: "Staff Engineer",
      source: "LinkedIn",
      profileUrl: "https://www.linkedin.com/in/jane-doe",
      notes: "",
      skills: "Go, TypeScript",
      location: "Austin, TX",
      summary: "Builder",
      experience: "Acme\n2022-2026",
      education: "UT Austin",
      certifications: "AWS",
      languages: "English",
      externalId: "jane-doe",
      rawText: "Raw text body",
      companyId: "northwind",
      createdAt: 1700000000,
    },
    {
      id: "c2",
      fullName: "Legacy User",
      email: "legacy@example.com",
      phone: "5125550199",
      title: "Analyst",
      source: "Sample board",
      profileUrl: "http://127.0.0.1:4187/board/legacy",
      notes: "",
      skills: "SQL",
      location: "Remote",
      companyId: "northwind",
      createdAt: 1700000001,
    },
  ]);

  assert.match(csv, /summary,experience,education,certifications,languages,externalId/);
  assert.match(csv, /"Acme\n2022-2026"/);
  assert.match(csv, /Legacy User/);
});
