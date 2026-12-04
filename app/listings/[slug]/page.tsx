import Link from "next/link";
import { notFound } from "next/navigation";
import { saveFromDeskAction } from "@/lib/actions";
import { reasonLabel } from "@/lib/format";
import { findHarborProfile, harborUrl } from "@/lib/harbor-profiles";
import { requestOrigin } from "@/lib/origin";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const messages: Record<string, string> = {
  saved: "Saved to the shared Northwind desk. One of your credits was spent.",
  duplicate: "Already in the company database. Your credit was not spent.",
  no_credits: "Your credit balance is empty. Nothing was saved.",
  invalid: "That profile could not be saved.",
};

export default async function HarborProfilePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ result?: string; reason?: string }>;
}) {
  const { slug } = await params;
  const query = await searchParams;
  const profile = findHarborProfile(slug);
  if (!profile) notFound();
  const url = harborUrl(profile.slug, await requestOrigin());
  const notice = query.result ? messages[query.result] : null;

  return (
    <div className="flex flex-col gap-6">
      <Link href="/listings" className="text-sm text-muted-foreground hover:underline">
        Harbor listings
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
      <article className="harbor-profile rounded-xl bg-card p-5 ring-1 ring-foreground/10">
        <h1 className="harbor-name text-2xl font-semibold tracking-tight">{profile.fullName}</h1>
        <p className="harbor-title text-muted-foreground">{profile.title}</p>
        <p className="harbor-summary mt-4 max-w-2xl text-sm leading-6">{profile.summary}</p>
        <p className="harbor-email mt-4 text-sm">{profile.email}</p>
        <p className="harbor-phone text-sm">{profile.phone}</p>
        <p className="harbor-location text-sm">{profile.location}</p>
        <p className="harbor-skills text-sm">{profile.skills.join(", ")}</p>
        <p className="harbor-url sr-only">{url}</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {profile.skills.map((skill) => (
            <Badge key={skill} variant="secondary">
              {skill}
            </Badge>
          ))}
        </div>
      </article>
      <div
        id="keel-extension-missing"
        className="rounded-xl border border-dashed px-4 py-4 text-sm text-muted-foreground"
      >
        Keel Assist is not connected. The Harbor extractor is a separate file from the sample-board extractor. You can still save from this tab after you review the note.
      </div>
      <form action={saveFromDeskAction} className="flex max-w-xl flex-col gap-3">
        <input type="hidden" name="board" value="listings" />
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
          className="rounded-lg border border-input bg-transparent px-2.5 py-2 text-sm"
          placeholder="Optional note"
        />
        <Button type="submit" className="self-start">
          Save from this tab
        </Button>
      </form>
    </div>
  );
}
