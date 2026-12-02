import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";
import { candidatesToCsv } from "./csv.ts";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) {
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
    summary: "Experienced distributed systems architect.",
    experience: "Principal Engineer at Acme (2022 - Present)\nSenior Engineer at Beta (2019 - 2022)",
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
  assert.match(result.experience ?? "", /Principal Engineer at Acme/);
  assert.equal(result.education, "B.S. Computer Science, UT Austin");
  assert.equal(result.certifications, "AWS Solutions Architect");
  assert.equal(result.languages, "English, Spanish");
  assert.match(result.rawText ?? "", /Full profile content here/);
  assert.equal(result.skills?.length, longSkills.length);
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
  assert.doesNotMatch(result.experience ?? "", /^Staff$/m);
  assert.match(result.experience ?? "", /Staff Engineer/);
  assert.doesNotMatch(result.rawText ?? "", /Position title/);
  assert.doesNotMatch(result.rawText ?? "", /See more/i);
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
