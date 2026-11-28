import { deliverWebhookAction, rotateTokenAction, saveWebhookAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { getCompany, getRecruiterLedger, latestDelivery } from "@/lib/capture";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string; delivery?: string }>;
}) {
  const user = await requireUser();
  const account = user;
  if (!account) return null;
  const ledger = await getRecruiterLedger(user.id);
  const company = await getCompany(user.companyId);
  const delivery = await latestDelivery(user.companyId);
  const query = await searchParams;
  const isAdmin = account.role === "admin";

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Your extension token spends your credits. The candidate list belongs to Northwind.
        </p>
      </div>
      {query.error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">{query.error}</p>
      ) : null}
      {query.delivery ? (
        <p className="rounded-lg bg-primary/10 px-3 py-2 text-sm">{query.delivery}</p>
      ) : null}
      <Card>
        <CardHeader>
          <CardTitle>Your extension token</CardTitle>
          <CardDescription>
            Paste this into Keel Assist. Saves are charged to {account.name}.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          <p className="break-all rounded-lg bg-muted px-3 py-2 font-mono text-sm">{account.apiToken}</p>
          <form action={rotateTokenAction}>
            <Button type="submit" variant="outline">
              Rotate token
            </Button>
          </form>
        </CardContent>
      </Card>
      <Card size="sm">
        <CardHeader>
          <CardTitle>Your credits</CardTitle>
          <CardDescription>
            {ledger.balance} left · {ledger.used} used · {ledger.saved} kept by blocking duplicates.
            Alert at {ledger.threshold}. A new save costs 1. A duplicate costs 0 and still syncs a note.
          </CardDescription>
        </CardHeader>
      </Card>
      <Card>
        <CardHeader>
          <CardTitle>ATS webhook</CardTitle>
          <CardDescription>
            Keel signs the JSON body with HMAC-SHA256 and sends it to a local inbox. This is not a JobDiva or Bullhorn connection.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-4">
          {isAdmin ? (
            <>
              <form action={saveWebhookAction} className="flex flex-col gap-3">
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor="webhookUrl">Inbox URL</Label>
                  <Input id="webhookUrl" name="webhookUrl" defaultValue={company.webhookUrl} />
                </div>
                <Button type="submit" variant="outline" className="self-start">
                  Save URL
                </Button>
              </form>
              <form action={deliverWebhookAction}>
                <Button type="submit">Deliver candidates</Button>
              </form>
              <p className="break-all text-xs text-muted-foreground">
                Signing secret stays on this machine. Header: X-Keel-Signature.
              </p>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">
              An admin delivers the shared list. You can still download the CSV from Candidates.
            </p>
          )}
          {delivery ? (
            <p className="text-sm">
              Last delivery: HTTP {delivery.statusCode}
              {delivery.signatureOk ? ", signature matched" : ", signature failed"} · {delivery.candidateCount} candidates.
            </p>
          ) : (
            <p className="text-sm text-muted-foreground">No delivery yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
