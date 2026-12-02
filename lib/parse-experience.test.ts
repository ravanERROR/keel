import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";

type ParsedJob = {
  title: string;
  company: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  description: string;
};

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), "../extension/parse-experience.js");
const context = createContext({});
runInContext(readFileSync(scriptPath, "utf8"), context, { filename: scriptPath });
const parseExperienceInVm = runInContext("parseExperience", context) as (
  text: string,
  pageText?: string,
) => ParsedJob[];
const experienceSectionText = runInContext("experienceSectionText", context) as (
  pageText: string,
  educationText?: string,
) => string;

function parseExperience(text: string, pageText?: string): ParsedJob[] {
  return JSON.parse(JSON.stringify(parseExperienceInVm(text, pageText))) as ParsedJob[];
}

const LOCKHEED_GROUPED = [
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
  "•",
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
  "•",
  "",
  "2 yrs 2 mos",
  "",
  "Served as CPE/RSE during ATLO.",
].join("\n");

test("parseExperience reuses a grouped company header for each role", () => {
  const jobs = parseExperience(LOCKHEED_GROUPED);
  assert.equal(jobs.length, 2);
  assert.deepEqual(
    jobs.map((job) => job.company),
    ["Lockheed Martin", "Lockheed Martin"],
  );
  assert.deepEqual(
    jobs.map((job) => job.title),
    ["Staff Mechanical Engineer", "Senior Mechanical Engineer"],
  );
  assert.equal(jobs[0].employmentType, "Full-time");
  assert.equal(jobs[0].startDate, "Apr 2024");
  assert.equal(jobs[0].endDate, "Nov 2026");
  assert.match(jobs[0].description, /Maintained requirements in Cameo/);
  assert.doesNotMatch(jobs[0].description, /^•/m);
  assert.doesNotMatch(jobs[0].description, /2 yrs 8 mos/);
  assert.doesNotMatch(jobs[0].title, /5 yrs 7 mos/);
  assert.equal(jobs[1].startDate, "Mar 2022");
  assert.equal(jobs[1].endDate, "Apr 2024");
  assert.match(jobs[1].description, /Served as CPE\/RSE during ATLO/);
  assert.doesNotMatch(jobs[1].description, /2 yrs 2 mos/);
  assert.equal(jobs[0].company, "Lockheed Martin");
  assert.notEqual(jobs[0].company, jobs[0].title);
});

test("parseExperience keeps a flat title, company, and optional type", () => {
  const jobs = parseExperience(
    [
      "Engineer",
      "Acme · Full-time",
      "Jan 2020 – Present · 4 yrs",
      "Built the platform.",
      "Designer",
      "Beta",
      "Contract",
      "Mar 2018 – Dec 2019",
      "1 yr 9 mos",
      "Drew the system.",
      "Analyst",
      "Gamma · Part-time",
      "May 2016 – Feb 2018",
      "Counted the results.",
      "Intern",
      "Delta",
      "Internship",
      "Jun 2015 – Aug 2015",
      "Learned the tools.",
    ].join("\n"),
  );

  assert.equal(jobs.length, 4);
  assert.deepEqual(
    jobs.map((job) => [job.title, job.company, job.employmentType]),
    [
      ["Engineer", "Acme", "Full-time"],
      ["Designer", "Beta", "Contract"],
      ["Analyst", "Gamma", "Part-time"],
      ["Intern", "Delta", "Internship"],
    ],
  );
  assert.equal(jobs[0].endDate, "Present");
  assert.match(jobs[0].description, /Built the platform/);
  assert.match(jobs[1].description, /Drew the system/);
  assert.doesNotMatch(jobs[1].description, /1 yr 9 mos/);
  assert.match(jobs[3].description, /Learned the tools/);
});

const RECRUITER_PAGE = [
  "Summary",
  "Supported National Security Space programs.",
  "Experience",
  "Lockheed Martin",
  "5 yrs 7 mos",
  "Staff",
  "Mechanical Engineer",
  "Full-time",
  "Apr 2024 – Nov 2026",
  "2 yrs 8 mos",
  "Littleton, Colorado, United States",
  "Maintained requirements in Cameo.",
  "Senior",
  "Mechanical Engineer",
  "Full-time",
  "Mar 2022 – Apr 2024",
  "2 yrs 2 mos",
  "Served as CPE/RSE during ATLO.",
  "Systems Engineer",
  "Full-time",
  "May 2021 – Mar 2022",
  "11 mos",
  "Boulder, Colorado, United States",
  "Provisioned GEO SBIRS ground systems.",
  "IGT",
  "5 yrs 5 mos",
  "Mechanical Engineer",
  "II",
  "Full-time",
  "Nov 2019 – Jul 2020",
  "9 mos",
  "Reno, Nevada",
  "Led mechanical hardware design.",
  "Mechanical Engineer",
  "I",
  "Full-time",
  "Jul 2016 – Nov 2019",
  "3 yrs 5 mos",
  "Reno, Nevada, United States",
  "Mechanical Engineering Intern",
  "Mar 2015 – Jul 2016",
  "1 yr 5 mos",
  "Reno, Nevada Area",
  "University of Nevada, Reno",
  "Bachelor of Science - BS",
  "Mechanical Engineering",
  "Accomplishments",
  "Projects",
  "PeakSlant49",
  "Oct 2018 – Sep 2019",
].join("\n");

test("parseExperience keeps roman numeral suffixes on the job title", () => {
  const section = experienceSectionText(RECRUITER_PAGE, "University of Nevada, Reno\nBachelor of Science - BS");
  const jobs = parseExperience(section);
  assert.deepEqual(
    jobs.map((job) => [job.title, job.company, job.startDate, job.endDate]),
    [
      ["Staff Mechanical Engineer", "Lockheed Martin", "Apr 2024", "Nov 2026"],
      ["Senior Mechanical Engineer", "Lockheed Martin", "Mar 2022", "Apr 2024"],
      ["Systems Engineer", "Lockheed Martin", "May 2021", "Mar 2022"],
      ["Mechanical Engineer II", "IGT", "Nov 2019", "Jul 2020"],
      ["Mechanical Engineer I", "IGT", "Jul 2016", "Nov 2019"],
      ["Mechanical Engineering Intern", "IGT", "Mar 2015", "Jul 2016"],
    ],
  );
  assert.equal(jobs[0].employmentType, "Full-time");
  assert.match(jobs[0].description, /Maintained requirements in Cameo/);
  assert.doesNotMatch(jobs[0].description, /5 yrs 7 mos/);
  assert.doesNotMatch(jobs[3].description, /University of Nevada/);
  assert.doesNotMatch(jobs.map((job) => job.title).join("\n"), /PeakSlant49|5 yrs/);
});

// Stored experience lines for the Fexco profile. "Site Reliability Engineer" is the
// highlighted wrap between "DevOps /" and "(contract)"; that line was not kept in the
// captured block, so the fixture restores it. Company and type stay on adjacent lines.
const FEXCO_WRAPPED_TITLE = [
  "Fexco",
  "",
  "3 yrs 6 mos",
  "",
  "DevSecOps Engineer",
  "",
  "Full-time",
  "",
  "Jul 2023 – Mar 2026",
  "2 yrs 9 mos",
  "",
  "County Kerry, Ireland",
  "",
  "Skills:",
  "",
  "Cloud Security",
  "Microsoft",
  "",
  "Azure",
  "Gitlab",
  "Cloud Infrastructure",
  "Terraform",
  "Kubernetes",
  "",
  "DevOps /",
  "",
  "Site Reliability Engineer",
  "",
  "(contract)",
  "",
  "GOTB Professional Services",
  "Self-employed",
  "",
  "Mar 2021 – Dec 2025",
  "4 yrs 10 mos",
  "",
  "County Kerry, Ireland",
  "",
  "Providing remote DevOps/",
  "",
  "SRE",
  "",
  "support to clients via a Limited Company. Open to discuss both short-term project oriented contracts and long-term positions within product development teams.",
  "",
  "DevOps Engineer",
  "",
  "Primephonic",
  "Contract",
  "",
  "Jun 2019 – Sep 2020",
  "1 yr 4 mos",
  "",
  "Amsterdam Area, Netherlands",
  "",
  "Company acquired by Apple Music Classical",
].join("\n");

test("parseExperience joins a wrapped contract title and keeps its own company", () => {
  const jobs = parseExperience(FEXCO_WRAPPED_TITLE);
  assert.equal(jobs.length, 3);
  assert.deepEqual(
    jobs.map((job) => [job.title, job.company, job.employmentType, job.startDate, job.endDate]),
    [
      ["DevSecOps Engineer", "Fexco", "Full-time", "Jul 2023", "Mar 2026"],
      [
        "DevOps / Site Reliability Engineer (contract)",
        "GOTB Professional Services",
        "Self-employed",
        "Mar 2021",
        "Dec 2025",
      ],
      ["DevOps Engineer", "Primephonic", "Contract", "Jun 2019", "Sep 2020"],
    ],
  );
  assert.match(jobs[0].description, /Cloud Security/);
  assert.match(jobs[0].description, /Kubernetes/);
  assert.doesNotMatch(jobs[0].description, /DevOps \//);
  assert.doesNotMatch(jobs[0].description, /\(contract\)/i);
  assert.match(jobs[1].description, /Providing remote DevOps/);
  assert.doesNotMatch(jobs[1].description, /^DevOps \/$/m);
  assert.doesNotMatch(jobs[1].description, /^\(contract\)$/m);
  assert.doesNotMatch(jobs[1].description, /^DevOps Engineer$/m);
  assert.match(jobs[2].description, /Company acquired by Apple Music Classical/);

  const dotted = parseExperience(
    [
      "Fexco",
      "3 yrs 6 mos",
      "DevSecOps Engineer",
      "Full-time",
      "Jul 2023 – Mar 2026",
      "Kubernetes",
      "DevOps /",
      "Site Reliability Engineer",
      "(contract)",
      "GOTB Professional Services · Self-employed",
      "Mar 2021 – Dec 2025 · 4 yrs 10 mos",
      "Providing remote DevOps/ SRE support.",
    ].join("\n"),
  );
  assert.equal(dotted[1].title, "DevOps / Site Reliability Engineer (contract)");
  assert.equal(dotted[1].company, "GOTB Professional Services");
  assert.equal(dotted[1].employmentType, "Self-employed");
  assert.doesNotMatch(dotted[0].description, /DevOps \//);
  assert.doesNotMatch(dotted[0].description, /\(contract\)/i);
});

const GOTB_CAPTURED_SECTION = [
  "Fexco",
  "",
  "3 yrs 6 mos",
  "",
  "DevSecOps Engineer",
  "",
  "Full-time",
  "",
  "Jul 2023 – Mar 2026",
  "2 yrs 9 mos",
  "",
  "County Kerry, Ireland",
  "",
  "Skills:",
  "",
  "Cloud Security",
  "Microsoft",
  "",
  "Azure",
  "Gitlab",
  "Cloud Infrastructure",
  "Terraform",
  "Kubernetes",
  "",
  "DevOps /",
  "",
  "(contract)",
  "",
  "GOTB Professional Services",
  "Self-employed",
  "",
  "Mar 2021 – Dec 2025",
  "4 yrs 10 mos",
  "",
  "County Kerry, Ireland",
  "",
  "Providing remote DevOps/",
  "",
  "SRE",
  "",
  "support to clients via a Limited Company. Open to discuss both short-term project oriented contracts and long-term positions within product development teams.",
  "",
  "DevOps Engineer",
  "",
  "Primephonic",
  "Contract",
  "",
  "Jun 2019 – Sep 2020",
  "1 yr 4 mos",
  "",
  "Amsterdam Area, Netherlands",
  "",
  "Company acquired by Apple Music Classical",
].join("\n");

const GOTB_AT_LINE = "DevOps / Site Reliability Engineer (contract) at GOTB Professional Services";

test("parseExperience fills a slash title from the captured at-company line", () => {
  const page = ["Experience", GOTB_CAPTURED_SECTION, "Peter Symmonds, Winchester, UK", GOTB_AT_LINE].join("\n");
  const section = experienceSectionText(page, "Peter Symmonds, Winchester, UK\nA-Levels");
  assert.doesNotMatch(section, /Site Reliability Engineer \(contract\) at GOTB/);
  assert.match(section, /DevOps \/\n\n\(contract\)/);

  const unfinished = parseExperience(section);
  assert.equal(unfinished[1].title, "DevOps / (contract)");

  const jobs = parseExperience(section, page);
  assert.equal(jobs[1].title, "DevOps / Site Reliability Engineer (contract)");
  assert.equal(jobs[1].company, "GOTB Professional Services");
  assert.equal(jobs[1].employmentType, "Self-employed");
  assert.equal(jobs[1].startDate, "Mar 2021");
  assert.equal(jobs[1].endDate, "Dec 2025");
  assert.match(jobs[0].description, /Kubernetes/);
  assert.doesNotMatch(jobs[0].description, /DevOps \//);
  assert.doesNotMatch(jobs[0].description, /\(contract\)/i);
  assert.equal(jobs[2].title, "DevOps Engineer");
  assert.equal(jobs[2].company, "Primephonic");
  assert.equal(jobs[2].employmentType, "Contract");
  assert.match(jobs[2].description, /Company acquired by Apple Music Classical/);
});
