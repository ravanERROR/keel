import type { CandidateRecord } from "./capture";

const columns = [
  "fullName",
  "email",
  "phone",
  "title",
  "location",
  "skills",
  "summary",
  "experience",
  "education",
  "certifications",
  "languages",
  "externalId",
  "source",
  "profileUrl",
  "notes",
  "rawText",
  "createdAt",
] as const;

function cell(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

export function candidatesToCsv(rows: CandidateRecord[]) {
  const header = columns.join(",");
  const body = rows.map((row) =>
    columns
      .map((column) => cell(column === "createdAt" ? String(row.createdAt) : String(row[column] ?? "")))
      .join(","),
  );
  return [header, ...body].join("\n");
}
