export type EvaCandidate = {
  id: string;
  fullName: string;
  title: string;
  location: string;
  skills: string;
  notes: string;
};

export type EvaJob = {
  title: string;
  location: string;
  mustHave: string;
  description: string;
};

export type ScoreFactor = {
  label: string;
  points: number;
};

export type EvaMatch = {
  id: string;
  fullName: string;
  title: string;
  passed: boolean;
  reason: string | null;
  score: number;
  factors: ScoreFactor[];
  explanation: string;
};

const TITLE_WORDS = new Set(["a", "an", "the", "and", "or", "of", "for", "to", "in", "with", "senior", "junior", "lead"]);

export const SAMPLE_EVA_JOB: EvaJob = {
  title: "Senior Java Developer",
  location: "Austin, TX",
  mustHave: "Java, SQL",
  description: "Healthcare staffing client needs Java, Spring, and SQL. Austin or a remote US engineer is fine.",
};

export function splitList(value: string) {
  return value
    .split(/[,/]| and /i)
    .map((part) => part.trim())
    .filter(Boolean);
}

function skillKey(value: string) {
  return value.trim().toLowerCase();
}

function prettyToken(value: string) {
  if (value === "sql" || value === "aws") return value.toUpperCase();
  return value.charAt(0).toUpperCase() + value.slice(1);
}

function titleTokens(value: string) {
  return value
    .toLowerCase()
    .split(/[^a-z0-9+#]+/)
    .filter((token) => token.length > 1 && !TITLE_WORDS.has(token));
}

function place(value: string) {
  return value.trim().toLowerCase();
}

function locationDecision(jobLocation: string, candidateLocation: string) {
  const job = place(jobLocation);
  const candidate = place(candidateLocation);
  if (!job || job === "any") return "open" as const;
  if (job.includes("remote") || candidate.includes("remote")) return "remote" as const;
  if (!candidate) return "unknown" as const;
  if (job.includes(candidate) || candidate.includes(job)) return "match" as const;
  const jobCity = job.split(",")[0]?.trim() ?? job;
  const candidateCity = candidate.split(",")[0]?.trim() ?? candidate;
  if (jobCity && candidateCity && (jobCity.includes(candidateCity) || candidateCity.includes(jobCity))) {
    return "match" as const;
  }
  return "mismatch" as const;
}

const KNOWN_SKILLS = [
  "java",
  "spring",
  "sql",
  "aws",
  "kubernetes",
  "terraform",
  "python",
  "excel",
  "tableau",
  "react",
  "node",
];

function mentionedSkills(text: string, extra: string[]) {
  const found = new Set<string>();
  for (const skill of [...extra, ...KNOWN_SKILLS]) {
    const key = skillKey(skill);
    if (!key) continue;
    const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    if (new RegExp(`(^|[^a-z0-9+#])${escaped}([^a-z0-9+#]|$)`, "i").test(text)) {
      found.add(key);
    }
  }
  return [...found];
}

function jobSkills(job: EvaJob) {
  const required = splitList(job.mustHave).map(skillKey);
  return mentionedSkills(`${job.title} ${job.description}`, required);
}

export function rankCandidates(people: EvaCandidate[], job: EvaJob): EvaMatch[] {
  const requiredLabels = splitList(job.mustHave);
  const required = requiredLabels.map(skillKey);
  const wanted = jobSkills(job);
  const jobTitle = titleTokens(job.title);

  return people
    .map((person) => {
      const skills = splitList(person.skills).map(skillKey);
      const missing = required
        .map((skill, index) => (skills.includes(skill) ? null : requiredLabels[index] ?? skill))
        .filter((skill): skill is string => Boolean(skill));
      if (missing.length > 0) {
        return dropped(person, `Missing ${missing.join(", ")}`);
      }
      const where = locationDecision(job.location, person.location);
      if (where === "mismatch") {
        return dropped(person, `Location is ${person.location || "blank"}, not ${job.location}`);
      }

      const matchedSkills = wanted.filter((skill) => skills.includes(skill));
      const skillPoints = wanted.length === 0 ? 20 : Math.round((matchedSkills.length / wanted.length) * 50);
      const personTitle = titleTokens(person.title);
      const titleHits = jobTitle.filter((token) => personTitle.includes(token));
      const titlePoints = jobTitle.length === 0 ? 10 : Math.round((titleHits.length / jobTitle.length) * 30);
      const locationPoints = where === "match" ? 20 : where === "remote" ? 10 : 0;
      const score = Math.min(100, skillPoints + titlePoints + locationPoints);
      const factors = [
        { label: matchedSkills.length ? matchedSkills.map(prettyToken).join(", ") : "No listed skill overlap", points: skillPoints },
        { label: titleHits.length ? `Title shares ${titleHits.map(prettyToken).join(", ")}` : "Title does not overlap", points: titlePoints },
        { label: where === "match" ? "Location matches" : where === "remote" ? "Remote can cover the location" : "Location left open", points: locationPoints },
      ];
      return {
        id: person.id,
        fullName: person.fullName,
        title: person.title,
        passed: true,
        reason: null,
        score,
        factors,
        explanation: explain(person.fullName, score, factors),
      };
    })
    .sort((a, b) => Number(b.passed) - Number(a.passed) || b.score - a.score || a.fullName.localeCompare(b.fullName));
}

function dropped(person: EvaCandidate, reason: string): EvaMatch {
  return {
    id: person.id,
    fullName: person.fullName,
    title: person.title,
    passed: false,
    reason,
    score: 0,
    factors: [],
    explanation: `${person.fullName} was filtered out: ${reason}.`,
  };
}

function explain(name: string, score: number, factors: ScoreFactor[]) {
  const reasons = factors
    .filter((factor) => factor.points > 0)
    .map((factor) => factor.label)
    .join(". ");
  return `${name} scores ${score}. ${reasons}. Eva does not email the candidate.`;
}
