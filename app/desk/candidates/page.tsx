import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DeskPageHeader } from "@/components/desk-page-header";
import { requireUser } from "@/lib/auth";
import { listCandidates } from "@/lib/capture";

function experienceQueryText(value: unknown) {
  if (typeof value === "string") return value;
  if (!Array.isArray(value)) return "";
  return value
    .map((job) => {
      if (!job || typeof job !== "object") return "";
      const record = job as Record<string, unknown>;
      return ["title", "company", "employmentType", "startDate", "endDate", "description"]
        .map((key) => (typeof record[key] === "string" ? record[key] : ""))
        .filter(Boolean)
        .join(" ");
    })
    .filter(Boolean)
    .join(" ");
}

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
    return [
      person.fullName,
      person.email,
      person.title,
      person.phone,
      person.skills,
      person.location,
      person.summary ?? "",
      experienceQueryText(person.experience),
      person.education ?? "",
      person.certifications ?? "",
      person.rawText ?? "",
    ]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });

  const countLabel =
    people.length === 0
      ? query
        ? "No matches"
        : "None saved yet"
      : `${people.length} profile${people.length === 1 ? "" : "s"}`;

  return (
    <div className="flex flex-col gap-6">
      <DeskPageHeader
        title="Candidates"
        description="Profiles your company has already paid to keep on the desk."
        actions={
          <>
            <a className={buttonVariants({ variant: "outline", size: "sm" })} href="/api/export">
              Download CSV
            </a>
            <form className="flex gap-2" action="/desk/candidates">
              <Input
                name="q"
                defaultValue={q}
                placeholder="Search name, email, title…"
                className="h-9 sm:w-64"
              />
              <Button type="submit" variant="secondary" size="sm">
                Search
              </Button>
            </form>
          </>
        }
      />

      <div className="flex items-center justify-between gap-2 text-sm text-muted-foreground">
        <p>{query ? `Results for “${q.trim()}”` : "All profiles"}</p>
        <Badge variant="outline" className="font-normal tabular-nums">
          {countLabel}
        </Badge>
      </div>

      {people.length === 0 ? (
        <div className="rounded-xl border border-dashed border-foreground/15 bg-muted/30 px-5 py-12 text-center">
          <p className="font-medium">
            {query ? `No one matches “${q.trim()}”.` : "No candidates on the desk yet."}
          </p>
          <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
            {query
              ? "Try a name from the sample board, or clear the search."
              : "Save Marcus Hale from the sample board to start the list."}
          </p>
          <Button
            nativeButton={false}
            render={<Link href={query ? "/desk/candidates" : "/board"} />}
            className="mt-5"
            variant="outline"
            size="sm"
          >
            {query ? "Clear search" : "Open the sample board"}
          </Button>
        </div>
      ) : (
        <ul className="flex flex-col overflow-hidden rounded-xl bg-card shadow-sm ring-1 ring-foreground/10">
          {people.map((person) => {
            const meta = [person.email, person.location].filter(Boolean).join(" · ");
            return (
              <li key={person.id} className="border-b border-foreground/5 last:border-0">
                <Link
                  href={`/desk/candidates/${person.id}`}
                  className="group flex gap-3 px-4 py-3.5 transition-colors hover:bg-muted/50 sm:items-center sm:justify-between"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-medium leading-snug">{person.fullName}</p>
                    <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground sm:line-clamp-1">
                      {person.title || "No title captured"}
                    </p>
                    {meta ? (
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">{meta}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2 self-start sm:self-center">
                    <Badge variant="secondary" className="max-w-[9rem] truncate font-normal sm:max-w-none">
                      {person.source}
                    </Badge>
                    <ChevronRight
                      className="size-4 text-muted-foreground opacity-60 transition-opacity group-hover:opacity-100"
                      aria-hidden
                    />
                  </div>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}