import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { createContext, runInContext } from "node:vm";
import {
  experienceTenureLabel,
  formatExperienceMonths,
  formatJobDuration,
  totalExperienceMonths,
  type ExperienceDateRange,
} from "./linkedin-experience.ts";

const scriptPath = join(dirname(fileURLToPath(import.meta.url)), "../extension/parse-experience.js");
const context = createContext({});
runInContext(readFileSync(scriptPath, "utf8"), context, { filename: scriptPath });
const extensionTotalMonths = runInContext("totalMonths", context) as (
  jobs: ExperienceDateRange[],
  now?: Date,
) => number;

test("formatExperienceMonths matches LinkedIn singular and plural tenure", () => {
  assert.equal(formatExperienceMonths(0), "");
  assert.equal(formatExperienceMonths(1), "1 mo");
  assert.equal(formatExperienceMonths(8), "8 mos");
  assert.equal(formatExperienceMonths(12), "1 yr");
  assert.equal(formatExperienceMonths(13), "1 yr 1 mo");
  assert.equal(formatExperienceMonths(14), "1 yr 2 mos");
  assert.equal(formatExperienceMonths(24), "2 yrs");
  assert.equal(formatExperienceMonths(37), "3 yrs 1 mo");
  assert.equal(formatExperienceMonths(58), "4 yrs 10 mos");
  assert.equal(formatExperienceMonths(14 * 12 + 5), "14 yrs 5 mos");
});

test("overlapping jobs count each calendar month once", () => {
  const jobs = [
    { startDate: "Jan 2020", endDate: "Jan 2022" },
    { startDate: "Jan 2021", endDate: "Jan 2023" },
  ];
  assert.equal(totalExperienceMonths(jobs), 37);
  assert.equal(extensionTotalMonths(jobs), 37);
  assert.equal(experienceTenureLabel(jobs), "3 yrs 1 mo");
});

test("tenure comes from date ranges, not duration strings in descriptions", () => {
  const jobs = [
    {
      title: "DevOps / Site Reliability Engineer (contract)",
      company: "GOTB Professional Services",
      employmentType: "Self-employed",
      startDate: "Mar 2021",
      endDate: "Dec 2025",
      description: "4 yrs 10 mos\nProviding remote DevOps support.",
    },
    {
      title: "DevSecOps Engineer",
      company: "Fexco",
      employmentType: "Full-time",
      startDate: "Jul 2023",
      endDate: "Mar 2026",
      description: "2 yrs 9 mos\n3 yrs 6 mos",
    },
    {
      title: "DevOps Engineer",
      company: "Primephonic",
      employmentType: "Contract",
      startDate: "Jun 2019",
      endDate: "Sep 2020",
      description: "1 yr 4 mos",
    },
  ];
  assert.equal(totalExperienceMonths(jobs), 77);
  assert.equal(extensionTotalMonths(jobs), 77);
  assert.equal(experienceTenureLabel(jobs), "6 yrs 5 mos");
  assert.equal(
    totalExperienceMonths([
      { startDate: "Jan 2020 · 4 yrs", endDate: "Jan 2020 · 10 mos", description: "8 yrs" },
    ]),
    1,
  );
  assert.equal(
    experienceTenureLabel([{ startDate: "May 2020", endDate: "Dec 2020" }]),
    "8 mos",
  );
  assert.equal(
    experienceTenureLabel([{ startDate: "Jan 2020", endDate: "Dec 2020" }]),
    "1 yr",
  );
  assert.equal(
    experienceTenureLabel([{ startDate: "Jan 2020", endDate: "Feb 2021" }]),
    "1 yr 2 mos",
  );
  assert.equal(
    experienceTenureLabel([{ startDate: "Jan 2020", endDate: "Dec 2021" }]),
    "2 yrs",
  );
  assert.equal(
    experienceTenureLabel([{ startDate: "Jan. 2020", endDate: "Jan 2020" }]),
    "1 mo",
  );
});

test("Present is today and a total is omitted when no date parses", () => {
  const now = new Date(2026, 11, 2);
  const jobs = [{ startDate: "Jan 2024", endDate: "Present" }];
  assert.equal(totalExperienceMonths(jobs, now), 36);
  assert.equal(extensionTotalMonths(jobs, now), 36);
  assert.equal(experienceTenureLabel(jobs, now), "3 yrs");
  assert.equal(experienceTenureLabel([{ startDate: "", endDate: "" }]), undefined);
  assert.equal(experienceTenureLabel([{ startDate: "Soon", endDate: "Later" }]), undefined);
  assert.equal(
    experienceTenureLabel([
      { startDate: "n/a", endDate: "4 yrs 10 mos" },
      { startDate: "Mar 2021", endDate: "Dec 2025" },
    ]),
    "4 yrs 10 mos",
  );
  assert.equal(experienceTenureLabel([]), undefined);
  assert.notEqual(experienceTenureLabel([]), "undefined");
});

test("formatJobDuration spells one job's inclusive months in words", () => {
  assert.equal(formatJobDuration("Jan 2020", "Jan 2020"), "(1 month)");
  assert.equal(formatJobDuration("May 2020", "Dec 2020"), "(8 months)");
  assert.equal(formatJobDuration("Jan 2020", "Dec 2020"), "(1 year)");
  assert.equal(formatJobDuration("Jan 2020", "Jan 2021"), "(1 year 1 month)");
  assert.equal(formatJobDuration("Jan 2020", "Feb 2021"), "(1 year 2 months)");
  assert.equal(formatJobDuration("Jan 2020", "Dec 2021"), "(2 years)");
  assert.equal(formatJobDuration("Apr 2024", "Nov 2026"), "(2 years 8 months)");
  assert.equal(formatJobDuration("Jan. 2020", "Jan 2020"), "(1 month)");
});

test("formatJobDuration treats Present as today and omits unparseable dates", () => {
  const now = new Date(2026, 11, 2);
  assert.equal(formatJobDuration("Jan 2024", "Present", now), "(3 years)");
  assert.equal(formatJobDuration("Apr 2024", "Present", now), "(2 years 9 months)");
  assert.doesNotThrow(() => formatJobDuration("Apr 2024", "Present"));
  assert.equal(formatJobDuration("", ""), undefined);
  assert.equal(formatJobDuration("Soon", "Later"), undefined);
  assert.equal(formatJobDuration(undefined, undefined), undefined);
  assert.equal(formatJobDuration(null, null), undefined);
  assert.equal(formatJobDuration("Apr 2024", ""), undefined);
  assert.equal(formatJobDuration("Nov 2026", "Apr 2024"), undefined);
  assert.notEqual(formatJobDuration("", ""), "undefined");
  assert.notEqual(formatJobDuration("Soon", "Later"), "undefined");
  assert.notEqual(formatJobDuration("Apr 2024", "Present"), "undefined");
});
