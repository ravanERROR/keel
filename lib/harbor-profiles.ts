export const HARBOR_PROFILES = [
  {
    slug: "elena-voss",
    fullName: "Elena Voss",
    email: "elena.voss@example.com",
    phone: "+1 (512) 555-0177",
    title: "Data Analyst",
    location: "Austin, TX",
    source: "Harbor listings",
    summary:
      "Analyst who rebuilt a staffing firm's weekly fill report.",
    skills: ["SQL", "Excel", "Tableau"],
  },
];

export function harborUrl(slug: string) {
  return `http://127.0.0.1:4187/listings/${slug}`;
}

export function findHarborProfile(slug: string) {
  return HARBOR_PROFILES.find((profile) => profile.slug === slug) ?? null;
}
