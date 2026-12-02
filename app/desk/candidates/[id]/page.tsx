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
import { getMongoDb } from "@/lib/db";
import { formatWhen } from "@/lib/format";
import { cleanLinkedInText, isLinkedInSource } from "@/lib/linkedin-text";
import { aggregateProfileSkills } from "@/lib/skills";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";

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
  const summary = clean(person.summary as string | undefined);
  const experience = clean(person.experience as string | undefined);
  const education = clean(person.education as string | undefined);
  const certifications = clean(person.certifications as string | undefined);
  const languages = clean(person.languages as string | undefined);
  const rawText = clean(person.rawText as string | undefined);
  const skills = linkedIn
    ? aggregateProfileSkills({
        skills: String(person.skills ?? ""),
        experience,
        education,
        certifications,
        rawText,
      })
    : String(person.skills ?? "");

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
        <h1 className="font-heading mt-1 text-2xl font-semibold tracking-tight">{person.fullName}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {person.title ? (
            <>
              <span className="text-foreground/90">{person.title}</span>
              <span aria-hidden> · </span>
            </>
          ) : null}
          Added {formatWhen(person.createdAt)}
        </p>
      </div>
      <ProfileContactCard>
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd>{person.email || "Not captured"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Phone</dt>
          <dd>{person.phone || "Not captured"}</dd>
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
        <div className="sm:col-span-2">
          <dt className="text-muted-foreground">Profile</dt>
          <dd className="truncate">
            <a href={person.profileUrl} target="_blank" rel="noreferrer" className="underline">
              {person.profileUrl}
            </a>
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

      {experience ? <ProfileWorkExperienceSection text={experience} /> : null}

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
