import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";
import { ProfileSkillsBadges } from "@/components/profile-skills-badges";
import { parseSkillsList } from "@/lib/skills";
import {
  getProfileExperiencePresentation,
  parseEducationBlocks,
  parseProfileEntry,
  splitProfileBlocks,
  type ProfileEducationEntry,
  type ProfileEntryLines,
} from "@/lib/linkedin-text";

function ProfileEducationCard({ entry }: { entry: ProfileEducationEntry }) {
  if (!entry.school) return null;

  return (
    <article className="flex flex-col gap-1 border-b border-foreground/5 pb-5 last:border-0 last:pb-0">
      <h3 className="text-base font-semibold tracking-tight text-foreground">{entry.school}</h3>
      {entry.degreeLine ? (
        <p className="text-sm leading-relaxed text-foreground/90">{entry.degreeLine}</p>
      ) : null}
      {entry.datesLine ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{entry.datesLine}</p>
      ) : null}
      {entry.activitiesLine ? (
        <p className="text-sm leading-relaxed text-foreground/85">{entry.activitiesLine}</p>
      ) : null}
      {entry.body.length > 0 ? (
        <div className="mt-1 flex flex-col gap-1.5 text-sm leading-relaxed text-foreground/90">
          {entry.body.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function ProfileEducationSection({ text }: { text: string }) {
  const schools = parseEducationBlocks(text);
  if (!schools.length) return null;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold tracking-tight">Education</h2>
      <div className="flex flex-col gap-5 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
        {schools.map((school, index) => (
          <ProfileEducationCard key={`${school.school}-${index}`} entry={school} />
        ))}
      </div>
    </section>
  );
}

function ProfileEntryCard({
  entry,
  nested = false,
}: {
  entry: ProfileEntryLines;
  nested?: boolean;
}) {
  if (!entry.title) return null;

  const { employment, datesLine, location } = entry.metaParts;
  const employerLine =
    entry.subtitle && employment
      ? `${entry.subtitle} · ${employment}`
      : entry.subtitle || employment;

  return (
    <article className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold leading-snug text-foreground">{entry.title}</h3>
      {nested ? (
        <div className="flex flex-col gap-0.5 text-xs leading-relaxed text-muted-foreground">
          {employment ? <p>{employment}</p> : null}
          {datesLine ? <p>{datesLine}</p> : null}
          {location ? <p>{location}</p> : null}
        </div>
      ) : employerLine || datesLine || location ? (
        <div className="flex flex-col gap-0.5">
          {employerLine ? (
            <p className="text-sm font-medium leading-snug text-foreground/85">{employerLine}</p>
          ) : null}
          {datesLine ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{datesLine}</p>
          ) : null}
          {location ? (
            <p className="text-xs leading-relaxed text-muted-foreground">{location}</p>
          ) : null}
        </div>
      ) : entry.metaLine ? (
        <p className="text-xs leading-relaxed text-muted-foreground">{entry.metaLine}</p>
      ) : null}
      {entry.body.length > 0 ? (
        <div className="mt-1.5 flex flex-col gap-1.5 text-sm leading-relaxed text-foreground/90">
          {entry.body.map((paragraph, index) => (
            <p key={index}>{paragraph}</p>
          ))}
        </div>
      ) : null}
      {entry.skills.length > 0 ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {entry.skills.map((skill) => (
            <span
              key={skill}
              className="inline-flex items-center rounded-md bg-muted px-2 py-0.5 text-xs font-normal text-muted-foreground"
            >
              {skill}
            </span>
          ))}
        </div>
      ) : null}
    </article>
  );
}

export function ProfileWorkExperienceSection({ text }: { text: string }) {
  const { groups, totalTenure } = getProfileExperiencePresentation(text);
  if (!groups.length) return null;

  return (
    <section className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <h2 className="text-base font-semibold tracking-tight">Work experience</h2>
        {totalTenure ? (
          <Badge
            variant="secondary"
            className="border border-foreground/15 bg-foreground/[0.06] px-2.5 py-0.5 text-sm font-medium text-foreground"
          >
            {totalTenure}
          </Badge>
        ) : null}
      </div>
      <div className="flex flex-col gap-5 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
        {groups.map((group, groupIndex) => {
          const showCompanyHeader = group.roles.length > 1 || Boolean(group.companyTenure);

          return (
            <section
              key={`${group.company}-${groupIndex}`}
              className="border-b border-foreground/5 pb-5 last:border-0 last:pb-0"
            >
              {showCompanyHeader ? (
                <header className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <h3 className="text-base font-semibold tracking-tight text-foreground">
                    {group.company}
                  </h3>
                  {group.companyTenure ? (
                    <Badge
                      variant="secondary"
                      className="border border-foreground/15 bg-foreground/[0.06] px-2.5 py-0.5 text-sm font-medium text-foreground"
                    >
                      {group.companyTenure}
                    </Badge>
                  ) : null}
                </header>
              ) : null}
              <ul
                className={
                  showCompanyHeader
                    ? "flex flex-col gap-4 border-l-2 border-foreground/10 pl-4 sm:pl-5"
                    : "flex flex-col gap-4"
                }
              >
                {group.roles.map((role, index) => (
                  <li
                    key={`${group.company}-${role.title}-${index}`}
                    className="border-b border-foreground/5 pb-4 last:border-0 last:pb-0"
                  >
                    <ProfileEntryCard entry={role} nested={showCompanyHeader} />
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
      </div>
    </section>
  );
}

export function ProfileProseSection({
  title,
  text,
  asBlocks = false,
}: {
  title: string;
  text: string;
  asBlocks?: boolean;
}) {
  const blocks = asBlocks ? splitProfileBlocks(text) : [];
  const useStructuredList = asBlocks && blocks.length > 0;

  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-base font-semibold tracking-tight">{title}</h2>
      {useStructuredList ? (
        <ul className="flex flex-col gap-4 rounded-xl bg-card p-4 text-sm ring-1 ring-foreground/10">
          {blocks.map((block, index) => (
            <li
              key={index}
              className="border-b border-foreground/5 pb-4 last:border-0 last:pb-0"
            >
              <ProfileEntryCard entry={parseProfileEntry(block)} />
            </li>
          ))}
        </ul>
      ) : (
        <div className="whitespace-pre-line rounded-xl bg-card p-4 text-sm leading-relaxed ring-1 ring-foreground/10">
          {text}
        </div>
      )}
    </section>
  );
}

export function ProfileSkills({ skills }: { skills: string }) {
  const items = parseSkillsList(skills);
  if (!items.length) return null;
  return <ProfileSkillsBadges items={items} />;
}

export function ProfileContactCard({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-xl bg-card p-4 ring-1 ring-foreground/10">
      <h2 className="sr-only">Contact and source</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-2">{children}</dl>
    </section>
  );
}