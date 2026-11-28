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
  const email = normalizeEmail(incoming.email);
  const phone = normalizePhone(incoming.phone);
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

  if (email) {
    for (const record of existing) {
      if (normalizeEmail(record.email) === email) {
        return { record, reason: "email" };
      }
    }
  }

  if (phone) {
    for (const record of existing) {
      const recordPhone = normalizePhone(record.phone);
      if (recordPhone && recordPhone === phone) {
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
