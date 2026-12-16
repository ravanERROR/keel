const DEFAULT_API_BASE = "https://keelai-nine.vercel.app";
const LEGACY_LOCAL_API_BASES = new Set([
  "http://127.0.0.1:4187",
  "http://localhost:4187",
]);

function resolveApiBase(value) {
  const base = String(value || "").trim().replace(/\/+$/, "");
  if (!base || LEGACY_LOCAL_API_BASES.has(base)) return DEFAULT_API_BASE;
  return base;
}
