import assert from "node:assert/strict";
import test from "node:test";
import { rankCandidates, SAMPLE_EVA_JOB, type EvaCandidate } from "./eva.ts";

const people: EvaCandidate[] = [
  {
    id: "priya",
    fullName: "Priya Nair",
    title: "Senior Java Developer",
    location: "Austin, TX",
    skills: "Java, Spring, SQL, AWS",
    notes: "",
  },
  {
    id: "elena",
    fullName: "Elena Voss",
    title: "Data Analyst",
    location: "Austin, TX",
    skills: "SQL, Excel, Tableau",
    notes: "",
  },
  {
    id: "marcus",
    fullName: "Marcus Hale",
    title: "DevOps Engineer",
    location: "Dallas, TX",
    skills: "Kubernetes, Terraform, Python",
    notes: "",
  },
  {
    id: "remote",
    fullName: "Noah Patel",
    title: "Java Engineer",
    location: "Remote — US",
    skills: "Java, SQL",
    notes: "",
  },
];

test("a Java role keeps Priya ahead of a remote Java engineer and drops the others", () => {
  const ranked = rankCandidates(people, SAMPLE_EVA_JOB);
  const kept = ranked.filter((row) => row.passed);
  assert.deepEqual(
    kept.map((row) => row.fullName),
    ["Priya Nair", "Noah Patel"],
  );
  assert.ok(kept[0].score > kept[1].score);
  const dropped = new Map(ranked.filter((row) => !row.passed).map((row) => [row.fullName, row.reason]));
  assert.match(dropped.get("Elena Voss") ?? "", /Java/);
  assert.match(dropped.get("Marcus Hale") ?? "", /Java/);
});

test("Dallas is filtered when the job is Austin and skills are open", () => {
  const ranked = rankCandidates(people, {
    title: "Engineer",
    location: "Austin, TX",
    mustHave: "",
    description: "",
  });
  const marcus = ranked.find((row) => row.fullName === "Marcus Hale");
  const priya = ranked.find((row) => row.fullName === "Priya Nair");
  assert.equal(marcus?.passed, false);
  assert.match(marcus?.reason ?? "", /Location/);
  assert.equal(priya?.passed, true);
});

test("an open role with no must-have skills scores everyone", () => {
  const ranked = rankCandidates(people, {
    title: "Engineer",
    location: "",
    mustHave: "",
    description: "",
  });
  assert.equal(ranked.every((row) => row.passed), true);
});
