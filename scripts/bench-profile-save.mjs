import { registerHooks } from "node:module";
import { performance } from "node:perf_hooks";

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("./") && !specifier.endsWith(".ts")) {
      return nextResolve(`${specifier}.ts`, context);
    }
    return nextResolve(specifier, context);
  },
});

const { parseProfile } = await import("../lib/profile-input.ts");

function buildFixture() {
  const roleBlock = [
    "Senior Mechanical Engineer",
    "Lockheed Martin",
    "Full-time",
    "Jan 2020 - Present",
    "Skills:",
    "Technical Project Leadership",
    "Computer-Aided Design (CAD)",
    "Mechanism Design",
    "Detailed Design",
    "Model-based Systems Engineering (MBSE)",
  ].join("\n");

  const experience = Array.from({ length: 12 }, () => roleBlock).join("\n\n");
  const padding = "Related to search terms in your query\n".repeat(4000);
  const rawText = `${padding}\n${experience}\n\n${padding}`;

  return {
    fullName: "Alex Sample",
    title: "Senior Mechanical Engineer",
    source: "LinkedIn",
    profileUrl: "https://www.linkedin.com/in/alex-sample",
    skills: "SysML",
    experience,
    education: "B.S. Mechanical Engineering",
    rawText,
  };
}

const body = buildFixture();
const iterations = 30;

const start = performance.now();
for (let i = 0; i < iterations; i++) {
  const result = parseProfile(body);
  if (typeof result === "string") throw new Error(result);
  if (!result.skills?.includes("Mechanism Design")) {
    throw new Error("expected embedded skills after parse");
  }
}
const elapsed = performance.now() - start;

console.log(
  JSON.stringify({
    iterations,
    totalMs: Math.round(elapsed),
    avgMs: (elapsed / iterations).toFixed(2),
    experienceChars: body.experience.length,
    rawTextChars: body.rawText.length,
  }),
);