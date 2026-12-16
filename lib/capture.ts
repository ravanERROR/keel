import "server-only";

import { randomUUID } from "node:crypto";
import { findDuplicate, joinEmails, joinPhones, type DuplicateReason, type Identity } from "./dedup";
import { getMongoDb } from "./db";
import { isCompanyBlocked, isUserActive, type UserDoc } from "./auth";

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
  blocked?: boolean;
  createdAt: number;
};

export type CaptureResult =
  | {
      outcome: "saved" | "duplicate";
      reason?: DuplicateReason;
      candidate: CandidateRecord;
    }
  | {
      outcome: "blocked";
      reason?: "user" | "company" | "candidate";
    };

function mergeNotes(existing: string, incoming: string | undefined) {
  const next = (incoming ?? "").trim().slice(0, 4000);
  if (!next || existing.includes(next)) return existing;
  return existing ? `${existing}\n${next}` : next;
}

function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

function normalizePhone(phone: string) {
  return phone.replace(/\D/g, "");
}

async function matchesBlockedIdentity(companyId: string, input: CaptureInput): Promise<boolean> {
  const db = await getMongoDb();
  const blocked = db.collection("blockedIdentities");
  const email = normalizeEmail(input.email);
  if (email) {
    const hit = await blocked.findOne({ companyId, email });
    if (hit) return true;
  }
  const phone = normalizePhone(input.phone);
  if (phone.length >= 7) {
    const hit = await blocked.findOne({ companyId, phone });
    if (hit) return true;
  }
  return false;
}

function sameCompany(companyId: string) {
  return {
    $or: [
      { companyId },
      { companyId: { $exists: false } },
      { companyId: null },
      { companyId: "" },
    ],
  };
}

export async function listCandidates(
  companyId: string,
  opts?: { includeBlocked?: boolean },
): Promise<CandidateRecord[]> {
  const db = await getMongoDb();
  const filter: Record<string, unknown> = { companyId };
  if (!opts?.includeBlocked) filter.blocked = { $ne: true };
  return db.collection<CandidateRecord>("candidates")
    .find(filter)
    .sort({ createdAt: -1 })
    .toArray();
}

export type RecruiterStats = { saved: number; duplicate: number; blocked: number };

export async function recruiterCaptureStats(companyId: string, userIds: string[]) {
  const db = await getMongoDb();
  const people = await listCandidates(companyId);
  const candidateIds = new Set(people.map((person) => person.id));
  const captures = await db.collection("captures")
    .find({
      userId: { $in: userIds },
      candidateId: { $in: [...candidateIds] },
      ...sameCompany(companyId),
    })
    .toArray();

  const stats = new Map<string, RecruiterStats>();
  for (const id of userIds) {
    stats.set(id, { saved: 0, duplicate: 0, blocked: 0 });
  }
  for (const capture of captures) {
    const userId = String(capture.userId);
    const row = stats.get(userId);
    if (!row) continue;
    const outcome = String(capture.outcome);
    if (outcome === "saved") row.saved += 1;
    else if (outcome === "duplicate") row.duplicate += 1;
    else if (outcome === "blocked") row.blocked += 1;
  }
  return stats;
}

export async function listTeam(companyId: string) {
  const db = await getMongoDb();
  const users = await db.collection("users").find({ companyId, role: "recruiter" }).toArray();
  const ids = users.map((user) => String(user.id));
  const stats = await recruiterCaptureStats(companyId, ids);
  const team = users.map((user) => {
    const id = String(user.id);
    return {
      id,
      email: String(user.email),
      name: String(user.name),
      role: String(user.role),
      companyId: String(user.companyId),
      blocked: Boolean(user.blocked),
      stats: stats.get(id) ?? { saved: 0, duplicate: 0, blocked: 0 },
    };
  });
  return team.sort((a, b) => a.name.localeCompare(b.name));
}

export async function getCompany(companyId: string) {
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) throw new Error("Company is missing.");
  return company as unknown as {
    id: string;
    name: string;
    webhookUrl: string;
    webhookSecret: string;
    blocked?: boolean;
  };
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
  const row = await db.collection("users").findOne({ apiToken: token });
  if (!row) return null;
  const user = row as unknown as UserDoc;
  if (!(await isUserActive(user))) return null;
  return user;
}

export async function captureProfile(userId: string, input: CaptureInput): Promise<CaptureResult> {
  const db = await getMongoDb();
  const users = db.collection("users");
  const candidates = db.collection<CandidateRecord>("candidates");
  const captures = db.collection("captures");

  const recruiterRow = await users.findOne({ id: userId });
  if (!recruiterRow) throw new Error("Recruiter is missing.");
  const recruiter = recruiterRow as unknown as UserDoc;
  if (!(await isUserActive(recruiter))) {
    if (recruiter.blocked) return { outcome: "blocked", reason: "user" };
    if (await isCompanyBlocked(recruiter.companyId)) {
      return { outcome: "blocked", reason: "company" };
    }
    return { outcome: "blocked", reason: "user" };
  }

  const companyId = String(recruiter.companyId);
  const existing = await listCandidates(companyId, { includeBlocked: true });
  const duplicate = findDuplicate(input, existing);
  const now = Date.now();

  if (duplicate) {
    if (duplicate.record.blocked) {
      await captures.insertOne({
        id: randomUUID(),
        candidateId: duplicate.record.id,
        companyId,
        outcome: "blocked",
        reason: duplicate.reason,
        userId,
        createdAt: now,
      });
      return { outcome: "blocked", reason: "candidate" };
    }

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
      { id: duplicate.record.id, companyId },
      { $set: enrichedFields },
    );
    await captures.insertOne({
      id: randomUUID(),
      candidateId: duplicate.record.id,
      companyId,
      outcome: "duplicate",
      reason: duplicate.reason,
      userId,
      createdAt: now,
    });

    return {
      outcome: "duplicate",
      reason: duplicate.reason,
      candidate: { ...duplicate.record, ...enrichedFields },
    };
  }

  if (await matchesBlockedIdentity(companyId, input)) {
    await captures.insertOne({
      id: randomUUID(),
      candidateId: null,
      companyId,
      outcome: "blocked",
      reason: "identity",
      userId,
      createdAt: now,
    });
    return { outcome: "blocked", reason: "candidate" };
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
    companyId,
    blocked: false,
    createdAt: now,
  };

  await candidates.insertOne(candidate);
  await captures.insertOne({
    id: randomUUID(),
    candidateId: candidate.id,
    companyId,
    outcome: "saved",
    reason: null,
    userId,
    createdAt: now,
  });

  return { outcome: "saved", candidate };
}

export async function recentCaptures(companyId: string, limit = 8) {
  const db = await getMongoDb();
  const users = await db.collection("users").find({ companyId }).toArray();
  const names = new Map(users.map((user) => [user.id, user.name]));
  const people = await listCandidates(companyId);
  const candidateIds = new Set(people.map((person) => person.id));
  const captures = await db.collection("captures")
    .find({
      candidateId: { $in: [...candidateIds] },
      ...sameCompany(companyId),
    })
    .sort({ createdAt: -1 })
    .limit(limit)
    .toArray();

  return captures.map((capture) => ({
    capture,
    candidate: people.find((person) => person.id === capture.candidateId) ?? null,
    recruiterName: capture.userId ? (names.get(capture.userId) ?? "Recruiter") : "Earlier import",
  }));
}

export async function syncBlockedIdentitiesForCandidate(candidate: CandidateRecord) {
  const db = await getMongoDb();
  const blocked = db.collection("blockedIdentities");
  const email = normalizeEmail(candidate.email);
  const phone = normalizePhone(candidate.phone);
  const ops = [];
  if (email) {
    ops.push(
      blocked.updateOne(
        { companyId: candidate.companyId, email },
        { $set: { companyId: candidate.companyId, email, createdAt: Date.now() } },
        { upsert: true },
      ),
    );
  }
  if (phone.length >= 7) {
    ops.push(
      blocked.updateOne(
        { companyId: candidate.companyId, phone },
        { $set: { companyId: candidate.companyId, phone, createdAt: Date.now() } },
        { upsert: true },
      ),
    );
  }
  await Promise.all(ops);
}

export async function removeBlockedIdentitiesForCandidate(candidate: CandidateRecord) {
  const db = await getMongoDb();
  const blocked = db.collection("blockedIdentities");
  const email = normalizeEmail(candidate.email);
  const phone = normalizePhone(candidate.phone);
  const ops = [];
  if (email) ops.push(blocked.deleteOne({ companyId: candidate.companyId, email }));
  if (phone.length >= 7) ops.push(blocked.deleteOne({ companyId: candidate.companyId, phone }));
  await Promise.all(ops);
}