import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { listCandidates } from "@/lib/capture";
import { rankCandidates, SAMPLE_EVA_JOB } from "@/lib/eva";
import { modelNote } from "@/lib/eva-model";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";

export default async function EvaPage({
  searchParams,
}: {
  searchParams: Promise<{ title?: string; location?: string; must?: string; description?: string }>;
}) {
  const user = await requireUser();
  const query = await searchParams;
  const title = query.title?.trim() ?? "";
  const location = query.location?.trim() ?? "";
  const must = query.must?.trim() ?? "";
  const description = query.description?.trim() ?? "";
  const people = await listCandidates(user.companyId);
  const ranked = title
    ? rankCandidates(
        people.map((person) => ({
          id: person.id,
          fullName: person.fullName,
          title: person.title,
          location: person.location,
          skills: person.skills,
          notes: person.notes,
        })),
        { title, location, mustHave: must, description },
      )
    : [];
  const kept = ranked.filter((row) => row.passed);
  const dropped = ranked.filter((row) => !row.passed);
  const top = kept[0];
  const note = top ? await modelNote(top.explanation) : null;
  const sample = new URLSearchParams({
    title: SAMPLE_EVA_JOB.title,
    location: SAMPLE_EVA_JOB.location,
    must: SAMPLE_EVA_JOB.mustHave,
    description: SAMPLE_EVA_JOB.description,
  });

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Eva</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Eva ranks people already on the Northwind desk. Required skills and location are filters. The score is skill overlap, title, then location. Nothing is emailed.
        </p>
      </div>
      <form action="/desk/eva" className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="title">Job title</Label>
            <Input id="title" name="title" defaultValue={title} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="location">Location</Label>
            <Input id="location" name="location" defaultValue={location} placeholder="Austin, TX or leave open" />
          </div>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="must">Must-have skills</Label>
          <Input id="must" name="must" defaultValue={must} placeholder="Java, SQL" />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="description">Description</Label>
          <Textarea id="description" name="description" defaultValue={description} rows={4} />
        </div>
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <Button type="submit">Rank the desk</Button>
          <Link href={`/desk/eva?${sample.toString()}`} className="text-sm underline">
            Try the Austin Java role
          </Link>
        </div>
      </form>

      {!title ? (
        <p className="rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground">
          {people.length === 0
            ? "The desk is empty. Save a profile, then come back with a job."
            : `${people.length} people are ready to rank. Start with the Austin Java role or type your own.`}
        </p>
      ) : (
        <div className="flex flex-col gap-6">
          <p className="text-sm text-muted-foreground">
            {note
              ? "A model added a note on the top match. The score itself still comes from the desk."
              : "Scored on the desk. No model key is set, so the explanation stays local."}
          </p>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Shortlist</h2>
            {kept.length === 0 ? (
              <p className="text-sm text-muted-foreground">Nobody passed the filters.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {kept.map((row, index) => (
                  <li key={row.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Link href={`/desk/candidates/${row.id}`} className="font-medium hover:underline">
                        {row.fullName}
                      </Link>
                      <Badge>{row.score}</Badge>
                    </div>
                    <p className="text-sm text-muted-foreground">{row.title}</p>
                    <p className="mt-2 text-sm">{index === 0 && note ? note : row.explanation}</p>
                  </li>
                ))}
              </ul>
            )}
          </section>
          <section className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">Filtered out</h2>
            {dropped.length === 0 ? (
              <p className="text-sm text-muted-foreground">Every profile on the desk passed.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {dropped.map((row) => (
                  <li key={row.id} className="flex flex-col gap-1 rounded-lg border border-dashed px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between">
                    <Link href={`/desk/candidates/${row.id}`} className="font-medium hover:underline">
                      {row.fullName}
                    </Link>
                    <span className="text-muted-foreground">{row.reason}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
