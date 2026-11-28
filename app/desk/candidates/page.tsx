import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/auth";
import { listCandidates } from "@/lib/capture";

export default async function CandidatesPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const user = await requireUser();
  const { q = "" } = await searchParams;
  const query = q.trim().toLowerCase();
  const candidates = await listCandidates(user.companyId);
  const people = candidates.filter((person) => {
    if (!query) return true;
    return [person.fullName, person.email, person.title, person.phone]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Candidates</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Profiles Northwind has already paid to keep.
          </p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <a className={buttonVariants({ variant: "outline" })} href="/api/export">
            Download CSV
          </a>
          <form className="flex gap-2" action="/desk/candidates">
            <Input name="q" defaultValue={q} placeholder="Search name, email, title" className="sm:w-64" />
            <Button type="submit" variant="outline">
              Search
            </Button>
          </form>
        </div>
      </div>

      {people.length === 0 ? (
        <div className="rounded-xl border border-dashed px-4 py-12 text-center">
          <p className="font-medium">
            {query ? `No one matches “${q.trim()}”.` : "No candidates on the desk yet."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {query
              ? "Try a name from the sample board, or clear the search."
              : "Save Marcus Hale from the sample board to start the list."}
          </p>
          <Button
            nativeButton={false}
            render={<Link href={query ? "/desk/candidates" : "/board"} />}
            className="mt-4"
            variant="outline"
          >
            {query ? "Clear search" : "Open the sample board"}
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col divide-y rounded-xl bg-card ring-1 ring-foreground/10">
          {people.map((person) => (
            <li key={person.id}>
              <Link
                href={`/desk/candidates/${person.id}`}
                className="flex flex-col gap-1 px-4 py-3 hover:bg-muted/60 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <p className="font-medium">{person.fullName}</p>
                  <p className="text-sm text-muted-foreground">
                    {person.title} · {person.email}
                  </p>
                </div>
                <Badge variant="outline">{person.source}</Badge>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
