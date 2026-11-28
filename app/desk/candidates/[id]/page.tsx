import Link from "next/link";
import { notFound } from "next/navigation";
import { updateNotesAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getMongoDb } from "@/lib/db";
import { formatWhen } from "@/lib/format";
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

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <Link href="/desk/candidates" className="text-sm text-muted-foreground hover:underline">
          All candidates
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">{person.fullName}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {person.title} · added {formatWhen(person.createdAt)}
        </p>
      </div>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="text-muted-foreground">Email</dt>
          <dd>{person.email}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Phone</dt>
          <dd>{person.phone}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Skills</dt>
          <dd>{person.skills || "Not captured"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Location</dt>
          <dd>{person.location || "Not captured"}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Source</dt>
          <dd>{person.source}</dd>
        </div>
        <div>
          <dt className="text-muted-foreground">Profile</dt>
          <dd className="truncate">
            <a href={person.profileUrl} className="underline">
              {person.profileUrl}
            </a>
          </dd>
        </div>
      </dl>
      <form action={updateNotesAction} className="flex flex-col gap-3">
        <input type="hidden" name="id" value={person.id} />
        <label htmlFor="notes" className="text-sm font-medium">
          Desk notes
        </label>
        <Textarea id="notes" name="notes" defaultValue={person.notes} rows={5} />
        <Button type="submit" className="self-start">
          Save notes
        </Button>
      </form>
    </div>
  );
}
