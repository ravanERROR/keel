import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireUser } from "@/lib/auth";
import { getRecruiterLedger, listCandidates, recentCaptures } from "@/lib/capture";
import { formatWhen, reasonLabel } from "@/lib/format";

export default async function DeskPage() {
  const user = await requireUser();
  const ledger = await getRecruiterLedger(user.id);
  const people = await listCandidates(user.companyId);
  const allCaptures = await recentCaptures(user.companyId, 1000);
  const activity = allCaptures.slice(0, 8);
  const harvested = allCaptures.filter((row) => row.capture.outcome === "saved").length;
  const blocked = allCaptures.filter((row) => row.capture.outcome === "duplicate").length;

  const stats = [
    { label: "Resumes harvested", value: String(harvested) },
    { label: "Duplicates blocked", value: String(blocked) },
    { label: "Your credits used", value: String(ledger.used) },
    { label: "Your credits saved", value: String(ledger.saved) },
  ];

  return (
    <div className="flex flex-col gap-8">
      {ledger.alert ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {ledger.balance} credits left. This desk alerts at {ledger.threshold}. Ask an admin before the next paid view.
        </p>
      ) : null}
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Today on the desk</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          {people.length === 0
            ? "The desk is empty. Open the sample board and save a profile."
            : `${people.length} profile${people.length === 1 ? "" : "s"} on the desk.`}
          {" "}
          {ledger.balance} credits left.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} size="sm">
            <CardHeader>
              <CardDescription>{stat.label}</CardDescription>
              <CardTitle className="text-3xl">{stat.value}</CardTitle>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Recent captures</CardTitle>
          <CardDescription>
            Each save spends one credit. A duplicate blocks the view and keeps the credit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <div className="rounded-lg border border-dashed px-4 py-8 text-sm text-muted-foreground">
              No captures yet.{" "}
              <Link href="/board/marcus-hale" className="font-medium text-foreground underline">
                Open Marcus Hale
              </Link>{" "}
              on the sample board and save him. Then try Priya Nair — she should be blocked.
            </div>
          ) : (
            <ul className="flex flex-col gap-3">
              {activity.map(({ capture, candidate, recruiterName }) => (
                <li key={capture.id} className="flex flex-col gap-1 border-b pb-3 last:border-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <Link
                      href={candidate ? `/desk/candidates/${candidate.id}` : "/desk/candidates"}
                      className="font-medium hover:underline"
                    >
                      {candidate?.fullName ?? "Removed profile"}
                    </Link>
                    <p className="text-sm text-muted-foreground">
                      {formatWhen(capture.createdAt)} · {recruiterName}
                      {capture.outcome === "duplicate" ? ` · matched on ${reasonLabel(capture.reason)}` : ""}
                    </p>
                  </div>
                  <Badge variant={capture.outcome === "saved" ? "default" : "secondary"}>
                    {capture.outcome === "saved" ? "Saved · 1 credit" : "Blocked · credit kept"}
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
