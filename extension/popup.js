const apiBase = document.getElementById("apiBase");
const token = document.getElementById("token");
const autoSave = document.getElementById("autoSave");
const status = document.getElementById("status");
const updateStatus = document.getElementById("updateStatus");
const updateButton = document.getElementById("updateButton");
let updateUrl = "";

chrome.storage.local.get({ apiBase: "", token: "", autoSave: false }, (stored) => {
  if (stored.apiBase) {
    apiBase.value = stored.apiBase;
  } else {
    // If not set yet, check if current tab is a Keel instance on port 4187
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const url = tabs[0]?.url;
      if (url) {
        try {
          const parsed = new URL(url);
          if (parsed.port === "4187") {
            apiBase.value = parsed.origin;
          }
        } catch {}
      }
    });
  }
  token.value = stored.token;
  if (autoSave) {
    autoSave.checked = Boolean(stored.autoSave);
  }
});

if (autoSave) {
  autoSave.addEventListener("change", () => {
    chrome.storage.local.set({ autoSave: autoSave.checked }, () => {
      status.textContent = autoSave.checked
        ? "Auto-save enabled. Profiles save automatically on open."
        : "Auto-save disabled. Save manually using the card button.";
    });
  });
}

document.getElementById("save").addEventListener("click", () => {
  const nextToken = token.value.trim();
  chrome.storage.local.set(
    {
      apiBase: apiBase.value.trim() || "http://127.0.0.1:4187",
      token: nextToken,
      autoSave: autoSave ? autoSave.checked : false,
    },
    () => {
      status.textContent = nextToken
        ? "Settings saved."
        : "Settings saved. (Note: Token is empty).";
    },
  );
});

chrome.runtime.sendMessage({ type: "check_update" }, (result) => {
  if (chrome.runtime.lastError || !result) {
    updateStatus.textContent = `Version ${chrome.runtime.getManifest().version}`;
    return;
  }
  if (result.error) {
    updateStatus.textContent = `Version ${chrome.runtime.getManifest().version}`;
    return;
  }
  if (result.updateAvailable) {
    updateStatus.textContent = `Update available: ${result.latestVersion}`;
    updateUrl = result.releaseUrl;
    updateButton.hidden = false;
  } else {
    updateStatus.textContent = `Up to date: ${chrome.runtime.getManifest().version}`;
  }
});

updateButton.addEventListener("click", () => {
  if (updateUrl) chrome.tabs.create({ url: updateUrl });
});

document.getElementById("openDashboard").addEventListener("click", () => {
  const base = (apiBase.value.trim() || "http://127.0.0.1:4187").replace(/\/$/, "");
  chrome.tabs.create({ url: `${base}/desk` });
});
