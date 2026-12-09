import Link from "next/link";
import { notFound } from "next/navigation";
import {
  blockCompanyAction,
  blockRecruiterAction,
  createRecruiterAction,
  deliverWebhookAction,
  unblockCompanyAction,
  unblockRecruiterAction,
} from "@/lib/actions";
import { listCompanyRecruiters } from "@/lib/admin";
import { getCompany, latestDelivery } from "@/lib/capture";
import { companyInboxUrl } from "@/lib/webhook";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function CompanyAdminPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; delivery?: string }>;
}) {
  const { id } = await params;
  let company;
  try {
    company = await getCompany(id);
  } catch {
    notFound();
  }
  const recruiters = await listCompanyRecruiters(id);
  const delivery = await latestDelivery(id);
  const query = await searchParams;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href="/admin" className="hover:underline">
              Companies
            </Link>
            {" · "}
            {company.id}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{company.name}</h1>
          {company.blocked ? <Badge className="mt-2" variant="destructive">Company blocked</Badge> : null}
        </div>
        <Link href={`/admin/companies/${id}/candidates`}>
          <Button variant="outline">Candidates</Button>
        </Link>
      </div>

      {query.error &&
      query.error !== "recruiter" &&
      query.error !== "email" &&
      query.error !== "company-blocked" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{query.error}</p>
      ) : null}
      {query.error === "recruiter" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Name and email are required for a new recruiter.
        </p>
      ) : null}
      {query.error === "email" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          That email is already in use.
        </p>
      ) : null}
      {query.error === "company-blocked" ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Unblock the company before unblocking recruiters.
        </p>
      ) : null}
      {query.delivery ? (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">{query.delivery}</p>
      ) : null}

      <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="font-medium">Company access</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Blocking the company blocks every recruiter under it.
        </p>
        <div className="mt-4">
          {company.blocked ? (
            <form action={unblockCompanyAction}>
              <input type="hidden" name="companyId" value={id} />
              <Button type="submit" variant="outline">
                Unblock company
              </Button>
            </form>
          ) : (
            <form action={blockCompanyAction}>
              <input type="hidden" name="companyId" value={id} />
              <Button type="submit" variant="destructive">
                Block company
              </Button>
            </form>
          )}
        </div>
      </section>

      <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
        <h2 className="font-medium">ATS webhook</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          This inbox belongs to {company.name}. Delivery uses it automatically.
        </p>
        <p className="mt-3 break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm">
          {companyInboxUrl(id)}
        </p>
        <form action={deliverWebhookAction} className="mt-4">
          <input type="hidden" name="companyId" value={id} />
          <Button type="submit">Deliver candidates</Button>
        </form>
        {delivery ? (
          <p className="mt-3 text-sm text-muted-foreground">
            Last delivery: HTTP {delivery.statusCode}
            {delivery.signatureOk ? ", signature matched" : ", signature failed"} ·{" "}
            {delivery.candidateCount} candidates.
          </p>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">No delivery yet.</p>
        )}
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="font-medium">Recruiters</h2>
        <form
          action={createRecruiterAction}
          className="grid gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]"
        >
          <input type="hidden" name="companyId" value={id} />
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recruiter-name">Name</Label>
            <Input id="recruiter-name" name="name" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recruiter-email">Email</Label>
            <Input id="recruiter-email" name="email" type="email" required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="recruiter-password">Password</Label>
            <Input id="recruiter-password" name="password" placeholder="keel-demo" />
          </div>
          <div className="flex items-end">
            <Button type="submit">Add recruiter</Button>
          </div>
        </form>
        <ul className="flex flex-col gap-3">
          {recruiters.map((recruiter) => (
            <li
              key={String(recruiter.id)}
              className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card px-4 py-3 ring-1 ring-foreground/10"
            >
              <div>
                <p className="font-medium">{recruiter.name}</p>
                <p className="text-sm text-muted-foreground">{recruiter.email}</p>
              </div>
              <div className="flex items-center gap-2">
                {recruiter.blocked ? <Badge variant="destructive">Blocked</Badge> : null}
                {recruiter.blocked ? (
                  <form action={unblockRecruiterAction}>
                    <input type="hidden" name="companyId" value={id} />
                    <input type="hidden" name="userId" value={String(recruiter.id)} />
                    <Button type="submit" variant="outline" size="sm">
                      Unblock
                    </Button>
                  </form>
                ) : (
                  <form action={blockRecruiterAction}>
                    <input type="hidden" name="companyId" value={id} />
                    <input type="hidden" name="userId" value={String(recruiter.id)} />
                    <Button type="submit" variant="outline" size="sm">
                      Block
                    </Button>
                  </form>
                )}
              </div>
            </li>
          ))}
          {recruiters.length === 0 ? (
            <li className="text-sm text-muted-foreground">No recruiters yet.</li>
          ) : null}
        </ul>
      </section>
    </div>
  );
}