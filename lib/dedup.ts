export type Identity = {
  email: string;
  phone: string;
  fullName: string;
  profileUrl: string;
  externalId?: string;
  source?: string;
};

export type DuplicateReason = "email" | "phone" | "external_id" | "name_url" | "fuzzy_name";

export function normalizeEmail(email: string) {
  return email.trim().toLowerCase();
}

export function normalizePhone(phone: string) {
  const digits = phone.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("1")) return digits.slice(1);
  return digits;
}

const EMAIL_LINE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

function emailPattern() {
  return /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;
}

function stripPhoneLabel(value: string) {
  return value.replace(/\s*\((?:cell|mobile|home|work|phone)\)\s*/gi, " ");
}

/** Every email address in a stored contact field. */
export function listEmails(value: string) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const match of value.matchAll(emailPattern())) {
    const email = match[0];
    const key = normalizeEmail(email);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(email);
  }
  return found;
}

/** Emails that occupy their own line in captured page text. */
export function emailsInText(text: string) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\n/)) {
    const email = line.trim();
    if (!EMAIL_LINE.test(email)) continue;
    const key = normalizeEmail(email);
    if (seen.has(key)) continue;
    seen.add(key);
    found.push(email);
  }
  return found;
}

export function joinEmails(...parts: string[]) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    for (const email of listEmails(part)) {
      const key = normalizeEmail(email);
      if (seen.has(key)) continue;
      seen.add(key);
      found.push(email);
    }
  }
  return found.join(", ");
}

function rememberPhone(found: string[], seen: Set<string>, value: string) {
  const phone = stripPhoneLabel(value).trim();
  if (!phone || /[a-z]/i.test(phone) || !/^\+?[\d\s().-]+$/.test(phone)) return;
  const key = normalizePhone(phone);
  if (key.length < 7 || key.length > 15 || seen.has(key)) return;
  seen.add(key);
  found.push(phone);
}

/** Every phone number in a stored contact field. */
export function listPhones(value: string) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const part of value.split(/[\n,;]+/)) rememberPhone(found, seen, part.trim());
  return found;
}

/** Phone numbers that occupy their own line in captured page text. */
export function phonesInText(text: string) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const line of text.split(/\n/)) {
    const phone = line.trim();
    const digits = stripPhoneLabel(phone).replace(/\D/g, "");
    if (digits.length < 10 || digits.length > 15) continue;
    rememberPhone(found, seen, phone);
  }
  return found;
}

export function joinPhones(...parts: string[]) {
  const found: string[] = [];
  const seen = new Set<string>();
  for (const part of parts) {
    for (const phone of listPhones(part)) rememberPhone(found, seen, phone);
  }
  return found.join(", ");
}

export function normalizeName(name: string) {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}

function levenshtein(left: string, right: string) {
  const rows = left.length + 1;
  const cols = right.length + 1;
  const grid: number[][] = Array.from({ length: rows }, () => Array(cols).fill(0));
  for (let row = 0; row < rows; row += 1) grid[row][0] = row;
  for (let col = 0; col < cols; col += 1) grid[0][col] = col;
  for (let row = 1; row < rows; row += 1) {
    for (let col = 1; col < cols; col += 1) {
      const cost = left[row - 1] === right[col - 1] ? 0 : 1;
      grid[row][col] = Math.min(
        grid[row - 1][col] + 1,
        grid[row][col - 1] + 1,
        grid[row - 1][col - 1] + cost,
      );
    }
  }
  return grid[left.length][right.length];
}

function fuzzySamePerson(leftName: string, rightName: string) {
  const left = normalizeName(leftName);
  const right = normalizeName(rightName);
  if (!left || !right || left === right) return false;
  const leftParts = left.split(" ");
  const rightParts = right.split(" ");
  if (leftParts.length < 2 || rightParts.length < 2) return false;
  const leftLast = leftParts.at(-1) ?? "";
  const rightLast = rightParts.at(-1) ?? "";
  if (leftLast.length < 3 || leftLast !== rightLast) return false;
  const leftFirst = leftParts.slice(0, -1).join(" ");
  const rightFirst = rightParts.slice(0, -1).join(" ");
  if (leftFirst.length < 3 || rightFirst.length < 3) return false;
  const distance = levenshtein(leftFirst, rightFirst);
  return distance > 0 && distance <= 1;
}

export function normalizeUrl(url: string) {
  const trimmed = url.trim();
  try {
    const parsed = new URL(trimmed);
    parsed.hash = "";
    const path = parsed.pathname.replace(/\/$/, "") || "/";
    return `${parsed.origin}${path}${parsed.search}`;
  } catch {
    return trimmed.toLowerCase();
  }
}

export function findDuplicate<T extends Identity>(
  incoming: Identity,
  existing: T[],
): { record: T; reason: DuplicateReason } | null {
  const incomingEmails = new Set(listEmails(incoming.email).map(normalizeEmail));
  const incomingPhones = new Set(listPhones(incoming.phone).map(normalizePhone));
  const name = normalizeName(incoming.fullName);
  const url = normalizeUrl(incoming.profileUrl);
  const externalId = (incoming.externalId ?? "").trim();

  if (externalId) {
    for (const record of existing) {
      const candidate = record as T & { externalId?: string; source?: string };
      if (
        candidate.externalId?.trim() === externalId &&
        (!incoming.source || !candidate.source || candidate.source === incoming.source)
      ) {
        return { record, reason: "external_id" };
      }
    }
  }

  if (incomingEmails.size) {
    for (const record of existing) {
      if (listEmails(record.email).some((email) => incomingEmails.has(normalizeEmail(email)))) {
        return { record, reason: "email" };
      }
    }
  }

  if (incomingPhones.size) {
    for (const record of existing) {
      if (listPhones(record.phone).some((phone) => incomingPhones.has(normalizePhone(phone)))) {
        return { record, reason: "phone" };
      }
    }
  }

  if (name && url) {
    for (const record of existing) {
      if (
        normalizeName(record.fullName) === name &&
        normalizeUrl(record.profileUrl) === url
      ) {
        return { record, reason: "name_url" };
      }
    }
  }

  if (name) {
    for (const record of existing) {
      if (fuzzySamePerson(name, record.fullName)) {
        return { record, reason: "fuzzy_name" };
      }
    }
  }

  return null;
}
