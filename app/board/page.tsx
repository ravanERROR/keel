import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { SAMPLE_PROFILES } from "@/lib/sample-profiles";

export default function BoardPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Sample board</p>
        <h1 className="text-2xl font-semibold tracking-tight">Two profiles, one credit decision</h1>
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
                <Badge variant={profile.alreadyOnDesk ? "secondary" : "default"}>
                  {profile.alreadyOnDesk ? "Already on desk" : "New"}
                </Badge>
              </div>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
