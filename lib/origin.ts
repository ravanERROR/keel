import "server-only";

import { headers } from "next/headers";

export async function requestOrigin() {
  const configured = process.env.KEEL_ORIGIN?.trim().replace(/\/$/, "");
  try {
    const headerList = await headers();
    const host = headerList.get("x-forwarded-host") ?? headerList.get("host");
    if (host) {
      const forwarded = headerList.get("x-forwarded-proto");
      const proto =
        forwarded ??
        (host.startsWith("127.") || host.startsWith("localhost") || host.startsWith("[::1]")
          ? "http"
          : "https");
      return `${proto}://${host}`;
    }
  } catch {
    // Seed and scripts run without a request.
  }
  return configured || "http://127.0.0.1:4187";
}
