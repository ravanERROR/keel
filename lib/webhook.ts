import "server-only";

import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { getMongoDb } from "./db";

export function signBody(secret: string, body: string) {
  return `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;
}

export function signatureMatches(secret: string, body: string, header: string) {
  const expected = signBody(secret, body);
  const actual = header.trim();
  const left = Buffer.from(expected);
  const right = Buffer.from(actual);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function companyInboxUrl(companyId: string) {
  return `http://127.0.0.1:4187/api/webhook-inbox/${encodeURIComponent(companyId)}`;
}

export function webhookUrlError(url: string) {
  if (!url) return "Add a webhook URL first.";
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return "That webhook URL is not valid.";
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return "The webhook URL must be http or https.";
  }
  if (
    parsed.port !== "4187" &&
    !parsed.hostname.endsWith(".trycloudflare.com") &&
    !parsed.hostname.includes("keelpavan.com")
  ) {
    return "This demo only delivers to the local Keel inbox on port 4187.";
  }
  return null;
}

export async function deliverCandidates(
  companyId: string,
  payload: unknown,
) {
  const db = await getMongoDb();
  const company = await db.collection("companies").findOne({ id: companyId });
  if (!company) throw new Error("Company is missing.");
  const url = companyInboxUrl(companyId);
  if (company.webhookUrl !== url) {
    await db.collection("companies").updateOne({ id: companyId }, { $set: { webhookUrl: url } });
  }

  const body = JSON.stringify(payload);
  const signature = signBody(company.webhookSecret, body);
  let statusCode = 0;
  let detail = "";
  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-keel-signature": signature,
      },
      body,
    });
    statusCode = response.status;
    detail = (await response.text()).slice(0, 500);
  } catch (error) {
    detail = error instanceof Error ? error.message : "Delivery failed.";
  }

  if (statusCode < 200 || statusCode >= 300) {
    const count = Array.isArray((payload as { candidates?: unknown }).candidates)
      ? (payload as { candidates: unknown[] }).candidates.length
      : 0;
    await db.collection("webhookDeliveries").insertOne({
      id: randomUUID(),
      companyId,
      statusCode,
      signatureOk: false,
      candidateCount: count,
      detail: detail || `HTTP ${statusCode}`,
      createdAt: Date.now(),
    });
  }

  return {
    ok: statusCode >= 200 && statusCode < 300,
    message:
      statusCode >= 200 && statusCode < 300
        ? "Delivered. The local inbox checked the signature."
        : `Delivery returned ${statusCode || "no response"}.`,
  };
}
