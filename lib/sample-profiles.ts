export type SampleProfile = {
  slug: string;
  fullName: string;
  email: string;
  phone: string;
  title: string;
  location: string;
  source: string;
  summary: string;
  skills: string[];
  alreadyOnDesk: boolean;
};

export const SAMPLE_PROFILES: SampleProfile[] = [
  {
    slug: "priya-nair",
    fullName: "Priya Nair",
    email: "priya.nair@example.com",
    phone: "+1 (512) 555-0142",
    title: "Senior Java Developer",
    location: "Austin, TX",
    source: "Sample board",
    summary:
      "Eight years building Java services for healthcare staffing clients, including the ATS feed Northwind already pays to search.",
    skills: ["Java", "Spring", "SQL", "AWS"],
    alreadyOnDesk: true,
  },
  {
    slug: "marcus-hale",
    fullName: "Marcus Hale",
    email: "marcus.hale@example.com",
    phone: "+1 (737) 555-0198",
    title: "DevOps Engineer",
    location: "Remote — US",
    source: "Sample board",
    summary:
      "Platform engineer who cut deploy time for a 40-person IT staffing firm. Not on the Northwind desk yet.",
    skills: ["Kubernetes", "Terraform", "Python", "CI"],
    alreadyOnDesk: false,
  },
];

export function profileUrl(slug: string, origin = "http://127.0.0.1:4187") {
  return `${origin.replace(/\/$/, "")}/board/${slug}`;
}

export function findSampleProfile(slug: string) {
  return SAMPLE_PROFILES.find((profile) => profile.slug === slug) ?? null;
}
