import Link from "next/link";
import { createCompanyAction } from "@/lib/actions";
import { listCompanies } from "@/lib/admin";
import { formatWhen } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const companies = await listCompanies();
  const { error } = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Companies</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Each company has a shared candidate database and recruiters. Block a company to block all
          its recruiters.
        </p>
      </div>

      {error === "company" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Enter a company name.
        </p>
      ) : null}
      {error === "exists" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          A company with that id already exists. Pick a different name.
        </p>
      ) : null}

      <form action={createCompanyAction} className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <Label htmlFor="company-name">New company</Label>
          <Input id="company-name" name="name" placeholder="Acme Staffing" required />
        </div>
        <Button type="submit" className="shrink-0">
          Create company
        </Button>
      </form>

      <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
        <table className="w-full min-w-[560px] text-left text-sm">
          <thead className="border-b border-foreground/10 bg-muted/40">
            <tr>
              <th className="px-4 py-3 font-medium">Company</th>
              <th className="px-4 py-3 font-medium">Recruiters</th>
              <th className="px-4 py-3 font-medium">Candidates</th>
              <th className="px-4 py-3 font-medium">Last capture</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody>
            {companies.map((company) => (
              <tr key={company.id} className="border-b border-foreground/5 last:border-0">
                <td className="px-4 py-3">
                  <Link
                    href={`/admin/companies/${company.id}`}
                    className="font-medium hover:underline"
                  >
                    {company.name}
                  </Link>
                  <p className="text-xs text-muted-foreground">{company.id}</p>
                </td>
                <td className="px-4 py-3 tabular-nums">{company.recruiterCount}</td>
                <td className="px-4 py-3 tabular-nums">{company.candidateCount}</td>
                <td className="px-4 py-3 text-muted-foreground">
                  {company.lastCaptureAt ? formatWhen(company.lastCaptureAt) : "—"}
                </td>
                <td className="px-4 py-3">
                  {company.blocked ? (
                    <Badge variant="destructive">Blocked</Badge>
                  ) : (
                    <Badge variant="secondary">Active</Badge>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}