"use server";

import { randomBytes, randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import {
  clearSession,
  createSession,
  isCompanyBlocked,
  isUserActive,
  requireSuperAdmin,
  requireUser,
  type UserDoc,
} from "./auth";
import {
  captureProfile,
  listCandidates,
  removeBlockedIdentitiesForCandidate,
  syncBlockedIdentitiesForCandidate,
  type CandidateRecord,
} from "./capture";
import { getMongoDb } from "./db";
import { parseProfile } from "./profile-input";
import { hashPassword, verifyPassword } from "./passwords";
import { companyInboxUrl, deliverCandidates } from "./webhook";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const db = await getMongoDb();
  const row = await db.collection("users").findOne({ email });
  if (!row || !verifyPassword(password, row.passwordHash)) {
    redirect("/login?error=credentials");
  }
  const user = row as unknown as UserDoc;
  if (user.blocked || (user.companyId && (await isCompanyBlocked(user.companyId)))) {
    redirect("/login?error=blocked");
  }
  if (user.role !== "super_admin" && user.companyId && !(await isUserActive(user))) {
    redirect("/login?error=blocked");
  }
  await createSession(user.id);
  if (user.role === "super_admin") redirect("/admin");
  redirect("/desk");
}

export async function logoutAction() {
  await clearSession();
  redirect("/login");
}

export async function updateNotesAction(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const notes = String(formData.get("notes") ?? "").slice(0, 4000);
  const db = await getMongoDb();
  const existing = await db.collection("candidates").findOne({ id });
  if (!existing || existing.companyId !== user.companyId) redirect("/desk/candidates");
  await db.collection("candidates").updateOne(
    { id, companyId: user.companyId },
    { $set: { notes } },
  );
  revalidatePath(`/desk/candidates/${id}`);
  revalidatePath("/desk/candidates");
}

export async function rotateTokenAction() {
  const user = await requireUser();
  const apiToken = randomBytes(24).toString("hex");
  const db = await getMongoDb();
  await db.collection("users").updateOne({ id: user.id }, { $set: { apiToken } });
  revalidatePath("/desk/settings");
}

export async function deliverWebhookAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) redirect("/admin");
  const candidates = await listCandidates(companyId);
  const people = candidates.map((person) => ({
    fullName: person.fullName,
    email: person.email,
    phone: person.phone,
    title: person.title,
    location: person.location,
    skills: person.skills,
    externalId: person.externalId ?? "",
    source: person.source,
    profileUrl: person.profileUrl,
    summary: person.summary ?? "",
    experience: person.experience ?? [],
    education: person.education ?? "",
    certifications: person.certifications ?? "",
    languages: person.languages ?? "",
    notes: person.notes,
    rawText: person.rawText ?? "",
  }));
  const result = await deliverCandidates(companyId, {
    source: "keel",
    company: String(company.name),
    candidates: people,
  });
  redirect(`/admin/companies/${companyId}?delivery=${encodeURIComponent(result.message)}`);
}

export async function createCompanyAction(formData: FormData) {
  await requireSuperAdmin();
  const name = String(formData.get("name") ?? "").trim().slice(0, 200);
  if (!name) redirect("/admin?error=company");
  const id = name.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || randomUUID();
  const db = await getMongoDb();
  const existing = await db.collection("companies").findOne({ id });
  if (existing) redirect("/admin?error=exists");
  await db.collection("companies").insertOne({
    id,
    name,
    blocked: false,
    webhookUrl: companyInboxUrl(id),
    webhookSecret: randomBytes(24).toString("hex"),
  });
  revalidatePath("/admin");
  redirect(`/admin/companies/${id}`);
}

export async function blockCompanyAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const db = await getMongoDb();
  await db.collection("companies").updateOne({ id: companyId }, { $set: { blocked: true } });
  await db.collection("users").updateMany({ companyId }, { $set: { blocked: true } });
  revalidatePath("/admin");
  revalidatePath(`/admin/companies/${companyId}`);
}

export async function unblockCompanyAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const db = await getMongoDb();
  await db.collection("companies").updateOne({ id: companyId }, { $set: { blocked: false } });
  await db.collection("users").updateMany(
    { companyId, role: "recruiter" },
    { $set: { blocked: false } },
  );
  revalidatePath("/admin");
  revalidatePath(`/admin/companies/${companyId}`);
}

export async function createRecruiterAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const name = String(formData.get("name") ?? "").trim().slice(0, 120);
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "").trim() || "keel-demo";
  if (!name || !email) redirect(`/admin/companies/${companyId}?error=recruiter`);
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) redirect("/admin");
  const taken = await db.collection("users").findOne({ email });
  if (taken) redirect(`/admin/companies/${companyId}?error=email`);
  await db.collection("users").insertOne({
    id: randomUUID(),
    companyId,
    role: "recruiter",
    name,
    email,
    passwordHash: hashPassword(password),
    apiToken: randomBytes(24).toString("hex"),
    blocked: Boolean(company.blocked),
  });
  revalidatePath(`/admin/companies/${companyId}`);
}

export async function blockRecruiterAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const db = await getMongoDb();
  await db.collection("users").updateOne(
    { id: userId, companyId, role: "recruiter" },
    { $set: { blocked: true } },
  );
  revalidatePath(`/admin/companies/${companyId}`);
}

export async function unblockRecruiterAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const userId = String(formData.get("userId") ?? "");
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (company?.blocked) redirect(`/admin/companies/${companyId}?error=company-blocked`);
  await db.collection("users").updateOne(
    { id: userId, companyId, role: "recruiter" },
    { $set: { blocked: false } },
  );
  revalidatePath(`/admin/companies/${companyId}`);
}

export async function blockCandidateAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const candidateId = String(formData.get("candidateId") ?? "");
  const db = await getMongoDb();
  const candidate = await db.collection<CandidateRecord>("candidates").findOne({
    id: candidateId,
    companyId,
  });
  if (!candidate) redirect(`/admin/companies/${companyId}/candidates`);
  await db.collection("candidates").updateOne(
    { id: candidateId, companyId },
    { $set: { blocked: true } },
  );
  await syncBlockedIdentitiesForCandidate({ ...candidate, blocked: true });
  revalidatePath(`/admin/companies/${companyId}/candidates`);
  revalidatePath("/desk/candidates");
}

export async function unblockCandidateAction(formData: FormData) {
  await requireSuperAdmin();
  const companyId = String(formData.get("companyId") ?? "");
  const candidateId = String(formData.get("candidateId") ?? "");
  const db = await getMongoDb();
  const candidate = await db.collection<CandidateRecord>("candidates").findOne({
    id: candidateId,
    companyId,
  });
  if (!candidate) redirect(`/admin/companies/${companyId}/candidates`);
  await db.collection("candidates").updateOne(
    { id: candidateId, companyId },
    { $set: { blocked: false } },
  );
  await removeBlockedIdentitiesForCandidate(candidate);
  revalidatePath(`/admin/companies/${companyId}/candidates`);
  revalidatePath("/desk/candidates");
}

export async function saveFromDeskAction(formData: FormData) {
  const user = await requireUser();
  const slug = String(formData.get("slug") ?? "");
  const board = String(formData.get("board") ?? "board");
  const parsed = parseProfile({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    phone: formData.get("phone"),
    title: formData.get("title"),
    source: formData.get("source"),
    profileUrl: formData.get("profileUrl"),
    externalId: formData.get("externalId"),
    notes: formData.get("notes"),
    skills: formData.get("skills"),
    location: formData.get("location"),
    summary: formData.get("summary"),
    experience: formData.get("experience"),
    education: formData.get("education"),
    certifications: formData.get("certifications"),
    languages: formData.get("languages"),
    rawText: formData.get("rawText"),
  });
  if (typeof parsed === "string") {
    redirect(`/${board}/${slug}?result=invalid`);
  }
  const result = await captureProfile(user.id, parsed);
  if (result.outcome === "blocked") {
    redirect(`/${board}/${slug}?result=blocked`);
  }
  const reason = result.outcome === "duplicate" ? result.reason : "";
  redirect(`/${board}/${slug}?result=${result.outcome}&reason=${reason ?? ""}`);
}