const GITHUB_REPOSITORY = "ravanERROR/keel";
const UPDATE_ALARM = "keel-update-check";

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
  if (!force) {
    const cached = await chrome.storage.local.get({ updateCheck: null });
    if (
      cached.updateCheck?.checkedAt &&
      Date.now() - cached.updateCheck.checkedAt < 6 * 60 * 60 * 1000
    ) {
      return cached.updateCheck.result;
    }
  }

  try {
    const response = await fetch(
      `https://api.github.com/repos/${GITHUB_REPOSITORY}/releases/latest`,
      { headers: { accept: "application/vnd.github+json" } },
    );
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);

    const release = await response.json();
    const currentVersion = chrome.runtime.getManifest().version;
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
      currentVersion: chrome.runtime.getManifest().version,
      error: error instanceof Error ? error.message : "Update check failed",
    };
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 6 * 60 });
  checkForUpdate(true);
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(UPDATE_ALARM, { periodInMinutes: 6 * 60 });
  checkForUpdate(false);
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === UPDATE_ALARM) checkForUpdate(false);
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "check_update") {
    checkForUpdate(Boolean(message.force)).then(sendResponse);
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
    apiBase: "http://127.0.0.1:4187",
    token: "",
  });
  const token = String(stored.token || "").trim();
  const apiBase = String(stored.apiBase || "http://127.0.0.1:4187").replace(/\/$/, "");
  if (!token) {
    return {
      ok: false,
      error: "missing_token",
      message: "Paste the token from Keel Settings into this extension.",
    };
  }

  const response = await fetch(`${apiBase}/api/captures`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      authorization: `Bearer ${token}`,
    },
    body: JSON.stringify(profile),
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
  return body;
}
