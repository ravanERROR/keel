const GITHUB_REPOSITORY = "ravanERROR/keel";
const UPDATE_ALARM = "keel-update-check";
importScripts("api-base.js");
const SIX_HOURS_MS = 6 * 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 15000;

function normalizeVersion(version) {
  return String(version || "")
    .trim()
    .replace(/^v/i, "")
    .split("-")[0]
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
}

function isNewerVersion(latest, current) {
  const latestParts = normalizeVersion(latest);
  const currentParts = normalizeVersion(current);
  const length = Math.max(latestParts.length, currentParts.length);
  for (let index = 0; index < length; index += 1) {
    const latestPart = latestParts[index] || 0;
    const currentPart = currentParts[index] || 0;
    if (latestPart !== currentPart) return latestPart > currentPart;
  }
  return false;
}

async function checkForUpdate(force = false) {
  const currentVersion = chrome.runtime.getManifest().version;

  if (!force) {
    const cached = await chrome.storage.local.get({ updateCheck: null });
    const check = cached.updateCheck;
    if (
      check?.checkedAt &&
      check.result?.currentVersion === currentVersion &&
      Date.now() - check.checkedAt < SIX_HOURS_MS
    ) {
      return check.result;
    }
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPOSITORY}/releases/latest`,
      {
        headers: { accept: "application/vnd.github+json" },
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      },
    );
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

    const release = await response.json();
    const latestVersion = String(release.tag_name || release.name || "").replace(/^v/i, "");
    const result = {
      currentVersion,
      latestVersion,
      updateAvailable: isNewerVersion(latestVersion, currentVersion),
      releaseUrl: release.html_url || `https://github.com/${GITHUB_REPOSITORY}/releases/latest`,
    };
    await chrome.storage.local.set({
      updateCheck: { checkedAt: Date.now(), result },
    });
    return result;
  } catch (error) {
    return {
      currentVersion,
      error: error instanceof Error ? error.message : "Update check failed",
    };
  }
}

function scheduleUpdateCheck() {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 6 * 60 });
}

chrome.runtime.onInstalled.addListener(() => {
  scheduleUpdateCheck();
  checkForUpdate(true);
});

chrome.runtime.onStartup.addListener(() => {
  scheduleUpdateCheck();
  checkForUpdate(false);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) checkForUpdate(true);
});

const KEEL_TAB_URLS = [
  "https://keelai-nine.vercel.app/*",
  "http://127.0.0.1:4187/*",
  "http://localhost:4187/*",
  "https://keelpavan.com/*",
  "https://*.keelpavan.com/*",
  "http://keelpavan.com/*",
  "http://*.keelpavan.com/*",
];

async function currentSignedInUser() {
  const activeTabs = await chrome.tabs.query({
    active: true,
    currentWindow: true,
    url: KEEL_TAB_URLS,
  });
  const otherTabs = await chrome.tabs.query({ url: KEEL_TAB_URLS });
  const seen = new Set();
  const keelTabs = [];
  for (const tab of [...activeTabs, ...otherTabs]) {
    if (!tab.id || seen.has(tab.id)) continue;
    seen.add(tab.id);
    keelTabs.push(tab);
  }

  let sawSignedOut = false;
  for (const tab of keelTabs) {
    try {
      const result = await chrome.tabs.sendMessage(tab.id, { type: "sync_token" });
      if (result?.ok && result.token) return result;
      if (result?.signedOut) sawSignedOut = true;
    } catch {
      // The Keel tab was opened before this extension version loaded.
    }
  }

  if (sawSignedOut) return { signedOut: true };
  if (keelTabs.length > 0) return { needsRefresh: true };
  return null;
}

async function openDashboard() {
  const stored = await chrome.storage.local.get({
    apiBase: DEFAULT_API_BASE,
    token: "",
  });
  const signedIn = await currentSignedInUser();
  if (signedIn?.signedOut) {
    return {
      ok: false,
      message: "Sign in on the Keel tab, then open the dashboard.",
    };
  }
  if (signedIn?.needsRefresh) {
    return {
      ok: false,
      message: "Refresh the Keel tab you are signed in on, then click Open Dashboard again.",
    };
  }

  const token = String(signedIn?.token || stored.token || "").trim();
  const apiBase = resolveApiBase(signedIn?.apiBase || stored.apiBase);
  if (!token) {
    return {
      ok: false,
      message: "Sign in on Keel first. The extension connects automatically.",
    };
  }

  try {
    const response = await fetch(`${apiBase}/api/extension/session`, {
      method: "POST",
      headers: { authorization: `Bearer ${token}` },
      credentials: "include",
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (response.status === 404) {
      await chrome.tabs.create({ url: `${apiBase}/desk` });
      return { ok: true };
    }
    const body = await response.json().catch(() => null);
    if (!response.ok || !body?.ok || typeof body.url !== "string" || !body.url.startsWith(`${apiBase}/`)) {
      return {
        ok: false,
        message: body?.message || "Sign in on Keel again so the extension can reconnect.",
      };
    }
    await chrome.tabs.create({ url: body.url });
    return { ok: true, name: body.name };
  } catch (error) {
    return {
      ok: false,
      message: error instanceof Error ? error.message : "The desk did not respond.",
    };
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "check_update") {
    checkForUpdate(Boolean(message.force)).then(sendResponse);
    return true;
  }
  if (message?.type === "open_dashboard") {
    openDashboard().then(sendResponse);
    return true;
  }
  if (message?.type !== "capture") return;
  capture(message.profile)
    .then(sendResponse)
    .catch((error) => {
      sendResponse({
        ok: false,
        error: "network",
        message: error instanceof Error ? error.message : "The desk did not respond.",
      });
    });
  return true;
});

async function capture(profile) {
  const stored = await chrome.storage.local.get({
    apiBase: DEFAULT_API_BASE,
    token: "",
  });
  const token = String(stored.token || "").trim();
  const apiBase = resolveApiBase(stored.apiBase);
  if (!token) {
    return {
      ok: false,
      error: "missing_token",
      message: "Sign in on Keel first. The extension connects automatically.",
    };
  }

  const response = await fetch(`${apiBase}/api/captures`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(profile),
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  let body = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }
  if (!body) {
    return {
      ok: false,
      error: "network",
      message: `The desk returned ${response.status} with no JSON.`,
    };
  }
  if (!response.ok) {
    return {
      ...body,
      ok: false,
      error: body.error || "http",
      message: body.message || `The desk returned ${response.status}.`,
    };
  }
  return body;
}
