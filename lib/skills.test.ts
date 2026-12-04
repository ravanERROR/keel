import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !/\.(?:ts|js|json)$/.test(specifier)) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const {
  absorbSkillsFromTitles,
  aggregateProfileSkills,
  extractSkillsFromProfileText,
  filterSkillSegmentsFromTitle,
  parseSkillsList,
} = await import("./skills.ts");

const LOCKHEED_SKILLS_BLOCK = [
  "Maintained requirements in Cameo.",
  "",
  "Skills:",
  "",
  "Technical Project Leadership",
  "Computer-Aided Design (CAD)",
  "Mechanism Design",
  "Detailed Design",
  "Model-based Systems Engineering (MBSE)",
  "",
  "Senior",
  "Mechanical Engineer",
  "Full-time",
].join("\n");

test("extractSkillsFromProfileText reads Skills blocks", () => {
  const skills = extractSkillsFromProfileText(LOCKHEED_SKILLS_BLOCK);
  assert.deepEqual(skills, [
    "Technical Project Leadership",
    "Computer-Aided Design (CAD)",
    "Mechanism Design",
    "Detailed Design",
    "Model-based Systems Engineering (MBSE)",
  ]);
});

test("extractSkillsFromProfileText stops before the next role", () => {
  const skills = extractSkillsFromProfileText(LOCKHEED_SKILLS_BLOCK);
  assert.doesNotMatch(skills.join(", "), /Mechanical Engineer/);
  assert.doesNotMatch(skills.join(", "), /Senior/);
});

test("aggregateProfileSkills merges explicit and embedded skills", () => {
  const merged = aggregateProfileSkills({
    skills: "SysML, Teamwork, MATLAB",
    experience: [
      "Skills:",
      "Mechanism Design",
      "Release Engineering",
      "",
      "Skills:",
      "Mechanism Design",
      "Requirements Verification",
    ].join("\n"),
  });
  const items = parseSkillsList(merged);
  assert.ok(items.includes("SysML"));
  assert.ok(items.includes("MATLAB"));
  assert.ok(items.includes("Mechanism Design"));
  assert.ok(items.includes("Release Engineering"));
  assert.ok(items.includes("Requirements Verification"));
  assert.equal(items.filter((s) => s.toLowerCase() === "mechanism design").length, 1);
});

test("aggregateProfileSkills dedupes case-insensitively", () => {
  const merged = aggregateProfileSkills({
    skills: "matlab, MATLAB",
    experience: "Skills:\nMatlab",
  });
  assert.equal(parseSkillsList(merged).length, 1);
  assert.equal(parseSkillsList(merged)[0], "matlab");
});

test("aggregateProfileSkills skips rawText when experience already has embedded skills", () => {
  const merged = aggregateProfileSkills(
    {
      experience: "Skills:\nMechanism Design",
      rawText: ["Skills:", "Only In Raw", "Extra Skill"].join("\n"),
    },
    { skipRawTextIfStructuredSkillsFound: true },
  );
  const items = parseSkillsList(merged);
  assert.ok(items.includes("Mechanism Design"));
  assert.ok(!items.includes("Only In Raw"));
  assert.ok(!items.includes("Extra Skill"));
});

test("aggregateProfileSkills still scans rawText when structured sections have no skills", () => {
  const merged = aggregateProfileSkills(
    {
      experience: "Senior Engineer\nAcme Corp",
      rawText: "Skills:\nRelease Engineering",
    },
    { skipRawTextIfStructuredSkillsFound: true },
  );
  assert.ok(parseSkillsList(merged).includes("Release Engineering"));
});

test("aggregateProfileSkills ignores education lines after the skills row", () => {
  const merged = aggregateProfileSkills({
    skills: "SQL PL, Oracle Database Administration, oracle apex, XML, HTML, SQL, New England College, Master's Degree, COMPUTER AND INFORMATION SCIENCES AND SUPPORT SERVICES",
    rawText: [
      "Skills:",
      "SQL PL",
      "Oracle Database Administration",
      "oracle apex",
      "XML",
      "HTML",
      "SQL",
      "New England College",
      "Master's Degree",
      "COMPUTER AND INFORMATION SCIENCES AND SUPPORT SERVICES",
      "2021 – 2022",
    ].join("\n"),
  });
  const items = parseSkillsList(merged);
  assert.deepEqual(items, [
    "SQL PL",
    "Oracle Database Administration",
    "oracle apex",
    "XML",
    "HTML",
    "SQL",
  ]);
});

test("absorbSkillsFromTitles adds title skills missing from the skills set", () => {
  const title = "Oracle PL/SQL & APEX Developer | Python | JavaScript | HTML | CSS | SQL";
  const merged = absorbSkillsFromTitles("XML, HTML, oracle apex", [title]);
  const items = parseSkillsList(merged).map((skill) => skill.toLowerCase());
  assert.ok(items.includes("html"));
  assert.equal(items.filter((skill) => skill === "html").length, 1);
  assert.ok(items.includes("python"));
  assert.ok(items.includes("javascript"));
  assert.ok(items.includes("css"));
  assert.ok(items.includes("sql"));
  assert.ok(items.includes("pl/sql"));
  assert.ok(items.includes("oracle"));
  assert.ok(items.includes("apex"));
  assert.equal(items.filter((skill) => skill === "oracle apex").length, 1);
  assert.equal(filterSkillSegmentsFromTitle(title), "Oracle PL/SQL & APEX Developer");
});

test("title words are skills only when they are in the skill set", () => {
  const merged = absorbSkillsFromTitles("", [
    "Senior JavaScript Developer | Spring Boot | NotASkill",
  ]);
  const items = parseSkillsList(merged).map((skill) => skill.toLowerCase());
  assert.deepEqual(items, ["javascript", "spring"]);
});

test("extractSkillsFromProfileText returns early without Skills headers", () => {
  const longBody = `${"summary line\n".repeat(5000)}No skill header here`;
  const start = performance.now();
  const skills = extractSkillsFromProfileText(longBody);
  const elapsed = performance.now() - start;
  assert.deepEqual(skills, []);
  assert.ok(elapsed < 50, `expected fast no-op, took ${elapsed}ms`);
});