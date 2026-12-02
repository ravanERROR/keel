import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { DeskPageHeader } from "@/components/desk-page-header";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/auth";
import { getRecruiterLedger, listCandidates, recentCaptures } from "@/lib/capture";
import { formatWhen, reasonLabel } from "@/lib/format";
import { Ban, CircleDollarSign, Coins, Users } from "lucide-react";
import { cn } from "cn";

export default async function DeskPage() {
  const user = await requireUser();
  const ledger = await getRecruiterLedger(user.id);
  const people = await listCandidates(user.companyId);
  const allCaptures = await recentCaptures(user.companyId, 1000);
  const activity = allCaptures.slice(0, 8);
  const harvested = allCaptures.filter((row) => row.capture.outcome === "saved").length;
  const blocked = allCaptures.filter((row) => row.capture.outcome === "duplicate").length;

  const stats = [
    {
      label: "Profiles on desk",
      value: String(people.length),
      icon: Users,
      hint: people.length === 1 ? "1 paid profile" : `${people.length} paid profiles`,
    },
    {
      label: "Resumes harvested",
      value: String(harvested),
      icon: CircleDollarSign,
      hint: "Saved with a credit",
    },
    {
      label: "Duplicates blocked",
      value: String(blocked),
      icon: Ban,
      hint: "Credit kept",
    },
    {
      label: "Credits remaining",
      value: String(ledger.balance),
      icon: Coins,
      hint: `${ledger.used} used · ${ledger.saved} saved`,
    },
  ];

  const deskBlurb =
    people.length === 0
      ? "The desk is empty. Open the sample board and save a profile."
      : `${people.length} profile${people.length === 1 ? "" : "s"} on the desk.`;

  return (
    <div className="flex flex-col gap-8">
      {ledger.alert ? (
        <p className="rounded-xl bg-destructive/10 px-4 py-3 text-sm leading-relaxed text-destructive ring-1 ring-destructive/20">
          {ledger.balance} credits left. This desk alerts at {ledger.threshold}. Ask an admin before
          the next paid view.
        </p>
      ) : null}

      <DeskPageHeader
        title="Today on the desk"
        description={
          <>
            {deskBlurb}{" "}
            <span className="text-foreground/80">{ledger.balance} credits left.</span>
          </>
        }
        actions={
          <>
            <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/desk/candidates">
              All candidates
            </Link>
            <Link className={buttonVariants({ variant: "outline", size: "sm" })} href="/board">
              Sample board
            </Link>
          </>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat) => (
          <Card key={stat.label} size="sm" className="shadow-sm">
            <CardHeader className="gap-3">
              <div className="flex items-start justify-between gap-2">
                <CardDescription className="leading-snug">{stat.label}</CardDescription>
                <stat.icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </div>
              <CardTitle className="font-heading tabular-nums text-3xl tracking-tight">
                {stat.value}
              </CardTitle>
              <p className="text-xs text-muted-foreground">{stat.hint}</p>
            </CardHeader>
          </Card>
        ))}
      </div>

      <Card className="shadow-sm">
        <CardHeader>
          <CardTitle className="font-heading">Recent captures</CardTitle>
          <CardDescription>
            Each save spends one credit. A duplicate blocks the view and keeps the credit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {activity.length === 0 ? (
            <div className="rounded-xl border border-dashed border-foreground/15 bg-muted/30 px-5 py-10 text-center text-sm text-muted-foreground">
              <p className="font-medium text-foreground">No captures yet</p>
              <p className="mx-auto mt-2 max-w-md leading-relaxed">
                Open{" "}
                <Link href="/board/marcus-hale" className="font-medium text-foreground underline">
                  Marcus Hale
                </Link>{" "}
                on the sample board and save him. Then try Priya Nair — she should be blocked.
              </p>
            </div>
          ) : (
            <ul className="flex flex-col gap-2">
              {activity.map(({ capture, candidate, recruiterName }) => (
                <li
                  key={capture.id}
                  className="flex flex-col gap-2 rounded-xl bg-muted/35 px-4 py-3 ring-1 ring-foreground/5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <Link
                      href={candidate ? `/desk/candidates/${candidate.id}` : "/desk/candidates"}
                      className="font-medium leading-snug hover:underline"
                    >
                      {candidate?.fullName ?? "Removed profile"}
                    </Link>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted-foreground">
                      {formatWhen(capture.createdAt)} · {recruiterName}
                      {capture.outcome === "duplicate"
                        ? ` · matched on ${reasonLabel(capture.reason)}`
                        : ""}
                    </p>
                  </div>
                  <Badge
                    variant={capture.outcome === "saved" ? "default" : "secondary"}
                    className={cn("w-fit shrink-0")}
                  >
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