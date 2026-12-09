import "server-only";

import { getMongoDb } from "./db";
import { listCandidates } from "./capture";

export type CompanySummary = {
  id: string;
  name: string;
  blocked: boolean;
  recruiterCount: number;
  candidateCount: number;
  lastCaptureAt: number | null;
};

export async function listCompanies(): Promise<CompanySummary[]> {
  const db = await getMongoDb();
  const companies = await db.collection("companies").find({}).sort({ name: 1 }).toArray();
  const summaries: CompanySummary[] = [];

  for (const company of companies) {
    const companyId = String(company.id);
    const recruiterCount = await db.collection("users").countDocuments({
      companyId,
      role: "recruiter",
    });
    const candidateCount = await db.collection("candidates").countDocuments({
      companyId,
      blocked: { $ne: true },
    });
    const lastCapture = await db.collection("captures")
      .find({ userId: { $in: await recruiterUserIds(companyId) } })
      .sort({ createdAt: -1 })
      .limit(1)
      .next();
    summaries.push({
      id: companyId,
      name: String(company.name),
      blocked: Boolean(company.blocked),
      recruiterCount,
      candidateCount,
      lastCaptureAt: lastCapture?.createdAt ?? null,
    });
  }

  return summaries;
}

async function recruiterUserIds(companyId: string) {
  const db = await getMongoDb();
  const users = await db.collection("users")
    .find({ companyId, role: "recruiter" })
    .project({ id: 1 })
    .toArray();
  return users.map((user) => user.id);
}

export async function listCompanyRecruiters(companyId: string) {
  const db = await getMongoDb();
  return db.collection("users")
    .find({ companyId, role: "recruiter" })
    .sort({ name: 1 })
    .toArray();
}

export async function listCompanyCandidates(companyId: string, includeBlocked = true) {
  return listCandidates(companyId, { includeBlocked });
}