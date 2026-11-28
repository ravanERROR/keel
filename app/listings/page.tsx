import Link from "next/link";
import { HARBOR_PROFILES } from "@/lib/harbor-profiles";

export default function HarborPage() {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <p className="text-sm text-muted-foreground">Harbor listings</p>
        <h1 className="text-2xl font-semibold tracking-tight">A second board, a second extractor</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Harbor does not use the sample board markup. Keel Assist reads it with extension/extractors.js, then waits for you to confirm the card.
        </p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {HARBOR_PROFILES.map((profile) => (
          <li key={profile.slug}>
            <Link
              href={`/listings/${profile.slug}`}
              className="block rounded-xl bg-card p-4 ring-1 ring-foreground/10 hover:bg-muted/40"
            >
              <p className="font-medium">{profile.fullName}</p>
              <p className="text-sm text-muted-foreground">{profile.title}</p>
              <p className="mt-2 text-sm">{profile.location}</p>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
