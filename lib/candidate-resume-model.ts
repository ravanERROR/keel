export type ResumeJob = {
  title: string;
  companyLine: string;
  dateLine: string;
  description: string;
};

export type ResumeEducation = {
  school: string;
  degreeLine: string;
  datesLine: string;
  activitiesLine: string;
  body: string;
};

/** Absolute http(s) URL. Schemeless values get a single `https://` prefix. */
export function externalProfileHref(value: string): string {
  const trimmed = value.trim();
  if (!trimmed || /^not captured$/i.test(trimmed)) return "";
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

/** Plain résumé fields passed from the server page into the download button. */
export type CandidateResume = {
  fullName: string;
  title: string;
  contact: string[];
  profileHref: string;
  profileLabel: string;
  tenure: string;
  summary: string;
  jobs: ResumeJob[];
  experienceText: string;
  education: ResumeEducation[];
  skills: string[];
  certifications: string;
  languages: string;
};

/** `Jake Wik` becomes `Jake-Wik.pdf`. Empty names become `candidate.pdf`. */
export function candidatePdfFilename(fullName: string): string {
  const ascii = fullName
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^A-Za-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/g, "");
  return `${ascii || "candidate"}.pdf`;
}
