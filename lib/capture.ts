import "server-only";

import { randomUUID } from "node:crypto";
import { findDuplicate, joinEmails, joinPhones, type DuplicateReason, type Identity } from "./dedup";
import { getMongoDb } from "./db";

export type ExperienceJob = {
  title: string;
  company: string;
  employmentType: string;
  startDate: string;
  endDate: string;
  description: string;
};

export type CaptureInput = Identity & {
  title: string;
  source: string;
  notes?: string;
  skills?: string;
  location?: string;
  summary?: string;
  experience?: ExperienceJob[];
  education?: string;
  certifications?: string;
  languages?: string;
  rawText?: string;
};

export type CandidateRecord = {
  id: string;
  fullName: string;
  email: string;
  phone: string;
  title: string;
  source: string;
  profileUrl: string;
  notes: string;
  skills: string;
  location: string;
  externalId?: string;
  summary?: string;
  experience?: ExperienceJob[];
  education?: string;
  certifications?: string;
  languages?: string;
  rawText?: string;
  companyId: string;
  createdAt: number;
};

export type LedgerRecord = {
  balance: number;
  used: number;
  saved: number;
  threshold: number;
  alert: boolean;
};

export type CaptureResult =
  | {
      outcome: "saved" | "duplicate";
      reason?: DuplicateReason;
      candidate: CandidateRecord;
      ledger: LedgerRecord;
    }
  | {
      outcome: "no_credits";
      ledger: LedgerRecord;
    };

function mergeNotes(existing: string, incoming: string | undefined) {
  const next = (incoming ?? "").trim().slice(0, 4000);
  if (!next || existing.includes(next)) return existing;
  return existing ? `${existing}\n${next}` : next;
}

async function readLedger(userId: string): Promise<LedgerRecord> {
  const db = await getMongoDb();
  const row = await db.collection("recruiterLedgers").findOne({ userId });
  if (!row) throw new Error("Recruiter credit ledger is missing.");
  return {
    balance: row.balance,
    used: row.used,
    saved: row.saved,
    threshold: row.alertThreshold,
    alert: row.balance <= row.alertThreshold,
  };
}

export async function listCandidates(companyId: string): Promise<CandidateRecord[]> {
  const db = await getMongoDb();
  return db.collection<CandidateRecord>("candidates")
    .find({ companyId })
    .sort({ createdAt: -1 })
    .toArray();
}

export async function getRecruiterLedger(userId: string) {
  return readLedger(userId);
}

export async function listTeam(companyId: string) {
  const db = await getMongoDb();
  const users = await db.collection("users").find({ companyId }).toArray();
  const team = await Promise.all(users.map(async (user) => ({
    id: String(user.id),
    email: String(user.email),
    name: String(user.name),
    role: String(user.role),
    companyId: String(user.companyId),
    apiToken: String(user.apiToken ?? ""),
    ledger: await readLedger(String(user.id)),
  })));
  return team.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCompany(companyId: string) {
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) throw new Error("Company is missing.");
  return company as unknown as { id: string; name: string; webhookUrl: string; webhookSecret: string };
}

export async function latestDelivery(companyId: string) {
  const db = await getMongoDb();
  return db.collection("webhookDeliveries")
    .find({ companyId })
    .sort({ createdAt: -1 })
    .limit(1)
    .next();
}

export async function findUserByToken(token: string) {
  const db = await getMongoDb();
  return db.collection("users").findOne({ apiToken: token });
}

export async function captureProfile(userId: string, input: CaptureInput): Promise<CaptureResult> {
  const db = await getMongoDb();
  const users = db.collection("users");
  const candidates = db.collection<CandidateRecord>("candidates");
  const captures = db.collection("captures");
  const ledgers = db.collection("recruiterLedgers");

  const recruiter = await users.findOne({ id: userId });
  if (!recruiter) throw new Error("Recruiter is missing.");
  const existing = await listCandidates(recruiter.companyId);
  const duplicate = findDuplicate(input, existing);
  const now = Date.now();

  if (duplicate) {
    const pick = (existingVal: string | undefined, incomingVal: string | undefined, max: number) => {
      const current = (existingVal ?? "").trim();
      return current ? existingVal! : (incomingVal ?? "").trim().slice(0, max);
    };

    const notes = mergeNotes(duplicate.record.notes, input.notes);
    const email = joinEmails(duplicate.record.email, input.email).slice(0, 500);
    const phone = joinPhones(duplicate.record.phone, input.phone).slice(0, 200);
    const externalId = pick(duplicate.record.externalId, input.externalId, 300);
    const skills = pick(duplicate.record.skills, input.skills, 2000);
    const location = pick(duplicate.record.location, input.location, 120);
    const summary = pick(duplicate.record.summary, input.summary, 4000);
    const experience =
      Array.isArray(input.experience) && input.experience.length > 0
        ? input.experience
        : duplicate.record.experience ?? [];
    const education = pick(duplicate.record.education, input.education, 5000);
    const certifications = pick(duplicate.record.certifications, input.certifications, 3000);
    const languages = pick(duplicate.record.languages, input.languages, 1000);
    const rawText = pick(duplicate.record.rawText, input.rawText, 60000);

    const enrichedFields = {
      notes,
      email,
      phone,
      externalId,
      skills,
      location,
      summary,
      experience,
      education,
      certifications,
      languages,
      rawText,
    };

    await candidates.updateOne(
      { id: duplicate.record.id },
      { $set: enrichedFields },
    );
    await captures.insertOne({
      id: randomUUID(),
      candidateId: duplicate.record.id,
      outcome: "duplicate",
      reason: duplicate.reason,
      userId,
      createdAt: now,
    });
    await ledgers.updateOne({ userId }, { $inc: { saved: 1 } });

    return {
      outcome: "duplicate",
      reason: duplicate.reason,
      candidate: { ...duplicate.record, ...enrichedFields },
      ledger: await readLedger(userId),
    };
  }

  const current = await readLedger(userId);
  if (current.balance < 1) {
    return { outcome: "no_credits", ledger: current };
  }

  const candidate: CandidateRecord = {
    id: randomUUID(),
    fullName: input.fullName.trim(),
    email: input.email.trim(),
    phone: input.phone.trim(),
    title: input.title.trim(),
    source: input.source.trim(),
    profileUrl: input.profileUrl.trim(),
    notes: (input.notes ?? "").trim().slice(0, 4000),
    skills: (input.skills ?? "").trim().slice(0, 2000),
    location: (input.location ?? "").trim().slice(0, 120),
    externalId: (input.externalId ?? "").trim().slice(0, 300),
    summary: (input.summary ?? "").trim().slice(0, 4000),
    experience: Array.isArray(input.experience) ? input.experience : [],
    education: (input.education ?? "").trim().slice(0, 5000),
    certifications: (input.certifications ?? "").trim().slice(0, 3000),
    languages: (input.languages ?? "").trim().slice(0, 1000),
    rawText: (input.rawText ?? "").trim().slice(0, 60000),
    companyId: recruiter.companyId,
    createdAt: now,
  };

  await candidates.insertOne(candidate);
  await captures.insertOne({
    id: randomUUID(),
    candidateId: candidate.id,
    outcome: "saved",
    reason: null,
    userId,
    createdAt: now,
  });
  await ledgers.updateOne({ userId }, { $inc: { balance: -1, used: 1 } });

  return { outcome: "saved", candidate, ledger: await readLedger(userId) };
}

export async function recentCaptures(companyId: string, limit = 8) {
  const db = await getMongoDb();
  const users = await db.collection("users").find({ companyId }).toArray();
  const names = new Map(users.map((user) => [user.id, user.name]));
  const people = await listCandidates(companyId);
  const candidateIds = new Set(people.map((person) => person.id));
  const captures = await db.collection("captures")
    .find({ candidateId: { $in: [...candidateIds] } })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return captures.map((capture) => ({
    capture,
    candidate: people.find((person) => person.id === capture.candidateId) ?? null,
    recruiterName: capture.userId ? (names.get(capture.userId) ?? "Recruiter") : "Earlier import",
  }));
}
