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

function experienceCsvValue(value: unknown) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((job) => {
      if (!job || typeof job !== "object") return "";
      const record = job as Record<string, unknown>;
      const text = (key: string) => (typeof record[key] === "string" ? record[key] : "");
      const company = [text("company"), text("employmentType")].filter(Boolean).join(" · ");
      const dates = [text("startDate"), text("endDate")].filter(Boolean).join(" – ");
      return [text("title"), company, dates, text("description")].filter(Boolean).join("\n");
    })
    .filter(Boolean)
    .join("\n\n");
}

function cell(value: string) {
  if (/[",\n\r]/.test(value)) return `"${value.replaceAll('"', '""')}"`;
  return value;
}

export function candidatesToCsv(rows: CandidateRecord[]) {
  const header = columns.join(",");
  const body = rows.map((row) =>
    columns
      .map((column) =>
        cell(
          column === "createdAt"
            ? String(row.createdAt)
            : column === "experience"
              ? experienceCsvValue(row.experience)
              : String(row[column] ?? ""),
        ),
      )
      .join(","),
  );
  return [header, ...body].join("\n");
}
