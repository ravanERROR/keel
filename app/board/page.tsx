import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { requireUser } from "@/lib/auth";
import { getMongoDb } from "@/lib/db";
import { SAMPLE_PROFILES } from "@/lib/sample-profiles";

export default async function BoardPage() {
  const user = await requireUser();
  const db = await getMongoDb();
  const saved = await db
    .collection("candidates")
    .find({
      companyId: user.companyId,
      email: { $in: SAMPLE_PROFILES.map((profile) => profile.email) },
    })
    .project({ email: 1 })
    .toArray();
  const onDesk = new Set(saved.map((row) => String(row.email ?? "").trim().toLowerCase()));
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Sample board</p>
        <h1 className="text-2xl font-semibold tracking-tight">Sample profiles on the board</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          This board stands in for a job board. Keel Assist reads the open profile after you confirm the save. It does not log into Dice, Monster, LinkedIn, or Naukri.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {SAMPLE_PROFILES.map((profile) => (
          <li key={profile.slug}>
            <Link
              href={`/board/${profile.slug}`}
              className="block rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:bg-muted/40"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{profile.fullName}</p>
                  <p className="text-sm text-muted-foreground">{profile.title}</p>
                  <p className="mt-2 text-sm">{profile.location}</p>
                </div>
                <Badge variant={onDesk.has(profile.email.toLowerCase()) ? "secondary" : "default"}>
                  {onDesk.has(profile.email.toLowerCase()) ? "Already on desk" : "New"}
                </Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
