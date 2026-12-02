import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { aggregateProfileSkills, extractSkillsFromProfileText, parseSkillsList } = await import(
  "./skills.ts"
);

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

test("extractSkillsFromProfileText returns early without Skills headers", () => {
  const longBody = `${"summary line\n".repeat(5000)}No skill header here`;
  const start = performance.now();
  const skills = extractSkillsFromProfileText(longBody);
  const elapsed = performance.now() - start;
  assert.deepEqual(skills, []);
  assert.ok(elapsed < 50, `expected fast no-op, took ${elapsed}ms`);
});