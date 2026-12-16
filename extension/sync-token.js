const origin = location.origin.replace(/\/$/, "");

fetch(`${origin}/api/extension/token`, { credentials: "same-origin" })
  .then((response) => (response.ok ? response.json() : null))
  .then((body) => {
    const token = String(body?.token || "").trim();
    if (!token) return;
    chrome.storage.local.set({ token, apiBase: origin });
  })
  .catch(() => {});
