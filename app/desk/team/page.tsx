import { updateCreditsAction } from "@/lib/actions";
import { requireUser } from "@/lib/auth";
import { listTeam } from "@/lib/capture";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default async function TeamPage({
  searchParams,
}: {
  searchParams: Promise<{ error?: string }>;
}) {
  const user = await requireUser();
  const team = await listTeam(user.companyId);
  const { error } = await searchParams;
  const isAdmin = user.role === "admin";

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Northwind team</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Admins and recruiters share one candidate database. Each person spends their own credits.
        </p>
      </div>
      {error ? (
        <p className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          Enter a whole number from 0 to 100000 for balance and alert threshold.
        </p>
      ) : null}
      <ul className="flex flex-col gap-4">
        {team.map((member) => (
          <li key={member.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{member.name}</p>
              <Badge variant={member.role === "admin" ? "default" : "secondary"}>{member.role}</Badge>
              {member.ledger.alert ? <Badge variant="destructive">Low credits</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{member.email}</p>
            {isAdmin ? (
              <form action={updateCreditsAction} className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
                <input type="hidden" name="userId" value={member.id} />
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`balance-${member.id}`}>Balance</Label>
                  <Input
                    id={`balance-${member.id}`}
                    name="balance"
                    type="number"
                    min={0}
                    defaultValue={member.ledger.balance}
                  />
                </div>
                <div className="flex flex-col gap-1.5">
                  <Label htmlFor={`threshold-${member.id}`}>Alert at</Label>
                  <Input
                    id={`threshold-${member.id}`}
                    name="threshold"
                    type="number"
                    min={0}
                    defaultValue={member.ledger.threshold}
                  />
                </div>
                <Button type="submit" variant="outline">
                  Update
                </Button>
              </form>
            ) : (
              <p className="mt-3 text-sm">
                {member.ledger.balance} left · {member.ledger.used} used · {member.ledger.saved} saved · alert at {member.ledger.threshold}
              </p>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
