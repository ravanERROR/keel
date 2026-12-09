import Link from "next/link";
import { notFound } from "next/navigation";
import { blockCandidateAction, unblockCandidateAction } from "@/lib/actions";
import { listCompanyCandidates } from "@/lib/admin";
import { getCompany } from "@/lib/capture";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

export default async function CompanyCandidatesAdminPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  try {
    await getCompany(id);
  } catch {
    notFound();
  }
  const candidates = await listCompanyCandidates(id, true);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">
          <Link href="/admin" className="hover:underline">
            Companies
          </Link>
          {" · "}
          <Link href={`/admin/companies/${id}`} className="hover:underline">
            Company
          </Link>
        </p>
        <h1 className="mt-1 text-2xl font-semibold tracking-tight">Candidates</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Blocked candidates are hidden from recruiters and new saves for that person are rejected.
        </p>
      </div>

      <ul className="flex flex-col gap-3">
        {candidates.map((person) => (
          <li
            key={person.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
          >
            <div className="min-w-0">
              <p className="font-medium">{person.fullName}</p>
              <p className="truncate text-sm text-muted-foreground">
                {person.email || "—"} · {person.title || "No title"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {person.blocked ? <Badge variant="destructive">Blocked</Badge> : null}
              {person.blocked ? (
                <form action={unblockCandidateAction}>
                  <input type="hidden" name="companyId" value={id} />
                  <input type="hidden" name="candidateId" value={person.id} />
                  <Button type="submit" variant="outline" size="sm">
                    Unblock
                  </Button>
                </form>
              ) : (
                <form action={blockCandidateAction}>
                  <input type="hidden" name="companyId" value={id} />
                  <input type="hidden" name="candidateId" value={person.id} />
                  <Button type="submit" variant="outline" size="sm">
                    Block
                  </Button>
                </form>
              )}
            </div>
          </li>
        ))}
        {candidates.length === 0 ? (
          <li className="text-sm text-muted-foreground">No candidates for this company.</li>
        ) : null}
      </ul>
    </div>
  );
}