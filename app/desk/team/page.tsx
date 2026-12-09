import { requireUser } from "@/lib/auth";
import { listTeam } from "@/lib/capture";
import { Badge } from "@/components/ui/badge";

export default async function TeamPage() {
  const user = await requireUser();
  const team = await listTeam(user.companyId);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Team</h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Everyone on this roster shares one candidate database. Capture counts are per recruiter.
        </p>
      </div>
      <ul className="flex flex-col gap-4">
        {team.map((member) => (
          <li key={member.id} className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
            <div className="flex flex-wrap items-center gap-2">
              <p className="font-medium">{member.name}</p>
              <Badge variant="secondary">recruiter</Badge>
              {member.blocked ? <Badge variant="destructive">Blocked</Badge> : null}
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{member.email}</p>
            <p className="mt-3 text-sm">
              {member.stats.saved} saved · {member.stats.duplicate} duplicates blocked
              {member.stats.blocked > 0 ? ` · ${member.stats.blocked} admin-blocked attempts` : ""}
            </p>
          </li>
        ))}
      </ul>
    </div>
  );
}