export function reasonLabel(reason: string | null | undefined) {
  if (reason === "email") return "same email";
  if (reason === "phone") return "same phone";
  if (reason === "external_id") return "same profile ID";
  if (reason === "name_url") return "same name and profile";
  if (reason === "fuzzy_name") return "a very similar name";
  return reason ?? "";
}

export function formatWhen(timestamp: number) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: "America/Chicago",
  }).format(new Date(timestamp));
}
