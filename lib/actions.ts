"use server";

import { randomBytes } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { clearSession, createSession, requireAdmin, requireUser } from "./auth";
import { captureProfile, listCandidates } from "./capture";
import { getMongoDb } from "./db";
import { parseProfile } from "./profile-input";
import { verifyPassword } from "./passwords";
import { deliverCandidates, webhookUrlError } from "./webhook";

export async function loginAction(formData: FormData) {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  const db = await getMongoDb();
  const user = await db.collection("users").findOne({ email });
  if (!user || !verifyPassword(password, user.passwordHash)) {
    redirect("/login?error=credentials");
  }
  await createSession(user.id);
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
  await db.collection("candidates").updateOne({ id }, { $set: { notes } });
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

export async function updateCreditsAction(formData: FormData) {
  const admin = await requireAdmin();
  const userId = String(formData.get("userId") ?? "");
  const balance = Number(formData.get("balance"));
  const threshold = Number(formData.get("threshold"));
  if (!Number.isInteger(balance) || balance < 0 || balance > 100000) {
    redirect("/desk/team?error=credits");
  }
  if (!Number.isInteger(threshold) || threshold < 0 || threshold > 100000) {
    redirect("/desk/team?error=credits");
  }
  const db = await getMongoDb();
  const member = await db.collection("users").findOne({ id: userId });
  if (!member || member.companyId !== admin.companyId) redirect("/desk/team");
  await db.collection("recruiterLedgers").updateOne(
    { userId },
    { $set: { balance, alertThreshold: threshold } },
  );
  revalidatePath("/desk/team");
  revalidatePath("/desk");
}

export async function saveWebhookAction(formData: FormData) {
  const admin = await requireAdmin();
  const webhookUrl = String(formData.get("webhookUrl") ?? "").trim();
  const error = webhookUrlError(webhookUrl);
  if (error) redirect(`/desk/settings?error=${encodeURIComponent(error)}`);
  const db = await getMongoDb();
  await db.collection("companies").updateOne(
    { id: admin.companyId },
    { $set: { webhookUrl } },
  );
  revalidatePath("/desk/settings");
}

export async function deliverWebhookAction() {
  const admin = await requireAdmin();
  const candidates = await listCandidates(admin.companyId);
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
  const result = await deliverCandidates(admin.companyId, {
    source: "keel",
    company: "Northwind Staffing",
    candidates: people,
  });
  redirect(`/desk/settings?delivery=${encodeURIComponent(result.message)}`);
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
  const reason = result.outcome === "duplicate" ? result.reason : "";
  redirect(`/${board}/${slug}?result=${result.outcome}&reason=${reason ?? ""}`);
}
