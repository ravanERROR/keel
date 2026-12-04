import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { notFound } from "next/navigation";
import {
  ProfileContactCard,
  ProfileEducationSection,
  ProfileProseSection,
  ProfileSkills,
  ProfileWorkExperienceSection,
} from "@/components/profile-sections";
import { updateNotesAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import type { ExperienceJob } from "@/lib/capture";
import { getMongoDb } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { experienceTenureLabel, formatJobDuration } from "@/lib/linkedin-experience";
import { cleanLinkedInText, cleanProfileSummary, completeTruncatedExperience, isLinkedInSource, reflowHighlightText, restoreHighlightTitle } from "@/lib/linkedin-text";
import { absorbSkillsFromTitles, aggregateProfileSkills, filterSkillSegmentsFromTitle } from "@/lib/skills";
import { DownloadCandidatePdfButton } from "@/components/download-candidate-pdf";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { buildCandidateResume, externalProfileHref } from "@/lib/candidate-resume";
import { emailsInText, joinEmails, joinPhones, listEmails, listPhones, phonesInText } from "@/lib/dedup";

function experiencePart(value: unknown) {
  return typeof value === "string" ? value.trim() : "";
}

function experienceJobsFrom(value: unknown): ExperienceJob[] {
  if (!Array.isArray(value)) return [];
  const jobs: ExperienceJob[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const title = experiencePart(record.title);
    const company = experiencePart(record.company);
    if (!title && !company) continue;
    jobs.push({
      title,
      company,
      employmentType: experiencePart(record.employmentType),
      startDate: experiencePart(record.startDate),
      endDate: experiencePart(record.endDate),
      description: experiencePart(record.description),
    });
  }
  return jobs;
}

export default async function CandidatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await requireUser();
  const { id } = await params;
  const db = await getMongoDb();
  const person = await db.collection("candidates").findOne({ id });
  if (!person || person.companyId !== user.companyId) notFound();

  const linkedIn = isLinkedInSource(String(person.source ?? ""), String(person.profileUrl ?? ""));
  const clean = (value: string | undefined) =>
    linkedIn && value ? cleanLinkedInText(value) : (value ?? "");
  const summary = linkedIn
    ? cleanProfileSummary(String(person.summary ?? ""))
    : String(person.summary ?? "");
  const legacyExperience = typeof person.experience === "string" ? clean(person.experience) : "";
  const education = clean(person.education as string | undefined);
  const certifications = clean(person.certifications as string | undefined);
  const languages = clean(person.languages as string | undefined);
  const rawText = clean(person.rawText as string | undefined);
  const experienceJobs = experienceJobsFrom(person.experience).map((job) => {
    const description = completeTruncatedExperience(job.description, rawText);
    if (!linkedIn) return { ...job, description };
    return {
      ...job,
      title: restoreHighlightTitle({ ...job, description }, rawText),
      description: reflowHighlightText(description),
    };
  });
  const experienceTenure = experienceTenureLabel(experienceJobs);
  const storedTitle = typeof person.title === "string" ? person.title : "";
  const collectedSkills = linkedIn
    ? aggregateProfileSkills({
        skills: String(person.skills ?? ""),
        experience: legacyExperience,
        education,
        certifications,
        rawText,
      })
    : String(person.skills ?? "");
  const skills = absorbSkillsFromTitles(collectedSkills, [
    storedTitle,
    ...experienceJobs.map((job) => job.title),
  ]);
  const displayTitle = filterSkillSegmentsFromTitle(storedTitle);
  const emailValue = joinEmails(
    typeof person.email === "string" ? person.email : "",
    emailsInText(rawText).join("\n"),
  );
  const phoneValue = joinPhones(
    typeof person.phone === "string" ? person.phone : "",
    phonesInText(rawText).join("\n"),
  );
  const emailLines = listEmails(emailValue);
  const phoneLines = listPhones(phoneValue);
  const profileLabel = typeof person.profileUrl === "string" ? person.profileUrl.trim() : "";
  const profileHref = externalProfileHref(profileLabel);
  const resume = buildCandidateResume({
    fullName: typeof person.fullName === "string" ? person.fullName : "",
    title: displayTitle,
    location: typeof person.location === "string" ? person.location : "",
    email: emailValue,
    phone: phoneValue,
    profileUrl: typeof person.profileUrl === "string" ? person.profileUrl : "",
    summary,
    jobs: experienceJobs,
    experienceText: legacyExperience,
    education,
    skills,
    certifications,
    languages,
  });

  return (
    <div className="flex max-w-3xl flex-col gap-8">
      <div className="flex flex-col gap-2 border-b border-foreground/10 pb-6">
        <Link
          href="/desk/candidates"
          className="inline-flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
        >
          <ChevronLeft className="size-4" aria-hidden />
          All candidates
        </Link>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
          <h1 className="font-heading min-w-0 text-2xl font-semibold tracking-tight">{person.fullName}</h1>
          <DownloadCandidatePdfButton resume={resume} />
        </div>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {displayTitle ? (
            <>
              <span className="text-foreground/90">{displayTitle}</span>
              <span aria-hidden> · </span>
            </>
          ) : null}
          Added {formatWhen(person.createdAt)}
        </p>
        {profileHref ? (
          <a
            href={profileHref}
            target="_blank"
            rel="noopener noreferrer"
            className="block min-w-0 max-w-full truncate text-sm text-foreground underline underline-offset-2"
          >
            {profileLabel}
          </a>
        ) : null}
      </div>
      <ProfileContactCard>
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd>
            {emailLines.length
              ? emailLines.map((email) => <div key={email}>{email}</div>)
              : "Not captured"}
          </dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Phone</dt>
          <dd>
            {phoneLines.length
              ? phoneLines.map((phone) => <div key={phone}>{phone}</div>)
              : "Not captured"}
          </dd>
        </div>
        {skills ? (
          <ProfileSkills skills={skills} />
        ) : (
          <div>
            <dt className="text-muted-foreground">Skills</dt>
            <dd>Not captured</dd>
          </div>
        )}
        <div>
          <dt className="text-muted-foreground">Location</dt>
          <dd>{person.location || "Not captured"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Source</dt>
          <dd>{person.source}</dd>
        </div>
        <div className="min-w-0 sm:col-span-2">
          <dt className="text-muted-foreground">Profile</dt>
          <dd className="truncate">
            {profileHref ? (
              <a href={profileHref} target="_blank" rel="noopener noreferrer" className="underline">
                {profileLabel}
              </a>
            ) : (
              "Not captured"
            )}
          </dd>
        </div>
        {person.externalId ? (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">External ID</dt>
            <dd className="truncate">{person.externalId}</dd>
          </div>
        ) : null}
        {languages ? (
          <div className="sm:col-span-2">
            <dt className="text-muted-foreground">Languages</dt>
            <dd className="whitespace-pre-line">{languages}</dd>
          </div>
        ) : null}
      </ProfileContactCard>

      {summary ? <ProfileProseSection title="Summary / About" text={summary} /> : null}

      {experienceJobs.length ? (
        <section className="flex flex-col gap-3">
          <div className="flex flex-wrap items-baseline gap-2">
            <h2 className="text-base font-semibold tracking-tight">Experience</h2>
            {experienceTenure ? (
              <span className="text-sm text-muted-foreground">{experienceTenure}</span>
            ) : null}
          </div>
          {experienceJobs.map((job, i) => {
            const companyLine = [job.company, job.employmentType].filter(Boolean).join(" · ");
            const dates = [job.startDate, job.endDate].filter(Boolean).join(" – ");
            const duration = formatJobDuration(job.startDate, job.endDate);
            return (
              <div key={i} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                {job.title ? <h3 className="font-semibold">{job.title}</h3> : null}
                {companyLine ? <p>{companyLine}</p> : null}
                {dates ? (
                  <p className="text-sm text-muted-foreground">
                    {duration ? `${dates} ${duration}` : dates}
                  </p>
                ) : null}
                {job.description ? (
                  <p className="mt-2 whitespace-pre-line text-sm">{job.description}</p>
                ) : null}
              </div>
            );
          })}
        </section>
      ) : legacyExperience ? (
        <ProfileWorkExperienceSection text={legacyExperience} />
      ) : null}

      {education ? <ProfileEducationSection text={education} /> : null}

      {certifications ? (
        <ProfileProseSection title="Certifications" text={certifications} asBlocks />
      ) : null}

      {rawText ? (
        <details className="rounded-lg border px-3 py-2 text-sm">
          <summary className="cursor-pointer font-medium text-muted-foreground">
            Full captured profile text ({rawText.length.toLocaleString()} chars)
          </summary>
          <pre className="mt-3 max-h-96 overflow-y-auto whitespace-pre-wrap font-sans text-xs leading-relaxed text-muted-foreground">
            {rawText}
          </pre>
        </details>
      ) : null}
      <form
        action={updateNotesAction}
        className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10"
      >
        <input type="hidden" name="id" value={person.id} />
        <label htmlFor="notes" className="text-base font-semibold tracking-tight">
          Desk notes
        </label>
        <Textarea id="notes" name="notes" defaultValue={person.notes} rows={5} />
        <Button type="submit" className="self-start" size="sm">
          Save notes
        </Button>
      </form>
    </div>
  );
}
