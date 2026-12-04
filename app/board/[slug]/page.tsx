import Link from "next/link";
import { notFound } from "next/navigation";
import { saveFromDeskAction } from "@/lib/actions";
import { reasonLabel } from "@/lib/format";
import { requestOrigin } from "@/lib/origin";
import { findSampleProfile, profileUrl } from "@/lib/sample-profiles";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const messages: Record<string, string> = {
  saved: "Saved to the desk. One credit was spent.",
  duplicate: "Already in your database. The credit was not spent.",
  no_credits: "The desk is out of credits. Nothing was saved.",
  invalid: "That profile could not be saved.",
};

export default async function ProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ result?: string; reason?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const profile = findSampleProfile(slug);
  if (!profile) notFound();
  const url = profileUrl(profile.slug, await requestOrigin());
  const notice = query.result ? messages[query.result] : null;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/board" className="text-sm text-muted-foreground hover:underline">
        Sample board
      </Link>
      {notice ? (
        <p
          className={
            query.result === "duplicate" || query.result === "saved"
              ? "rounded-lg bg-primary/10 px-3 py-2 text-sm"
              : "rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive"
          }
        >
          {notice}
          {query.result === "duplicate" && query.reason
            ? ` Matched on ${reasonLabel(query.reason)}.`
            : ""}
        </p>
      ) : null}
      <article
        data-keel-profile
        data-name={profile.fullName}
        data-email={profile.email}
        data-phone={profile.phone}
        data-title={profile.title}
        data-source={profile.source}
        data-url={url}
        data-skills={profile.skills.join(", ")}
        data-location={profile.location}
        data-summary={profile.summary}
        className="rounded-xl bg-card p-5 ring-1 ring-foreground/10"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">{profile.fullName}</h1>
            <p className="text-muted-foreground">{profile.title}</p>
          </div>
          <Badge variant="outline">{profile.location}</Badge>
        </div>
        <p className="mt-4 max-w-2xl text-sm leading-6">{profile.summary}</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Email</dt>
            <dd>{profile.email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Phone</dt>
            <dd>{profile.phone}</dd>
          </div>
        </dl>
        <ul className="mt-4 flex flex-wrap gap-2">
          {profile.skills.map((skill) => (
            <li key={skill}>
              <Badge variant="secondary">{skill}</Badge>
            </li>
          ))}
        </ul>
      </article>

      <div
        id="keel-extension-missing"
        className="rounded-xl border border-dashed px-4 py-4 text-sm text-muted-foreground"
      >
        Keel Assist is not connected in this browser. Load the unpacked extension from the{" "}
        <code>extension</code> folder, paste the token from Settings, then reload this profile. You can also save from this signed-in tab.
      </div>

      <form action={saveFromDeskAction} className="flex max-w-xl flex-col gap-3">
        <input type="hidden" name="board" value="board" />
        <input type="hidden" name="slug" value={profile.slug} />
        <input type="hidden" name="fullName" value={profile.fullName} />
        <input type="hidden" name="email" value={profile.email} />
        <input type="hidden" name="phone" value={profile.phone} />
        <input type="hidden" name="title" value={profile.title} />
        <input type="hidden" name="source" value={profile.source} />
        <input type="hidden" name="profileUrl" value={url} />
        <input type="hidden" name="skills" value={profile.skills.join(", ")} />
        <input type="hidden" name="location" value={profile.location} />
        <input type="hidden" name="summary" value={profile.summary} />
        <input type="hidden" name="externalId" value={url} />
        <label htmlFor="notes" className="text-sm font-medium">
          Note to sync onto the candidate
        </label>
        <textarea
          id="notes"
          name="notes"
          rows={3}
          placeholder="Optional. A duplicate appends this note instead of spending a credit."
          className="rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm"
        />
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit">Save from this tab</Button>
          <p className="text-sm text-muted-foreground">
            Review the profile first. A duplicate keeps the credit and still stores the note.
          </p>
        </div>
      </form>
    </div>
  );
}
