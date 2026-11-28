import type { CandidateRecord } from "./capture";

const columns = [
  "fullName",
  "email",
  "phone",
  "title",
  "location",
  "skills",
  "source",
  "profileUrl",
  "notes",
  "createdAt",
] as const;

function cell(value: string) {
  if (/[",\n]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

export function candidatesToCsv(rows: CandidateRecord[]) {
  const header = columns.join(",");
  const body = rows.map((row) =>
    columns
      .map((column) => cell(column === "createdAt" ? String(row.createdAt) : row[column]))
      .join(","),
  );
  return [header, ...body].join("\n");
}
