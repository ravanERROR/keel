const autoSave = document.getElementById("autoSave");
const status = document.getElementById("status");
const updateStatus = document.getElementById("updateStatus");
const updateButton = document.getElementById("updateButton");
let updateUrl = "";

function showSignedInName() {
  chrome.storage.local.get({ userName: "" }, (stored) => {
    status.textContent = String(stored.userName || "").trim() || "Not signed in";
  });
}

chrome.storage.local.get({ autoSave: false }, (stored) => {
  if (autoSave) autoSave.checked = Boolean(stored.autoSave);
});

chrome.runtime.sendMessage({ type: "sync_signed_in" }, (result) => {
  if (chrome.runtime.lastError) {
    showSignedInName();
    return;
  }
  status.textContent = String(result?.name || "").trim() || "Not signed in";
});

if (autoSave) {
  autoSave.addEventListener("change", () => {
    chrome.storage.local.set({ autoSave: autoSave.checked }, () => {
      showSignedInName();
    });
  });
}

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
  chrome.runtime.sendMessage({ type: "open_dashboard" }, (result) => {
    if (chrome.runtime.lastError || !result?.ok) {
      status.textContent =
        result?.message || chrome.runtime.lastError?.message || "Could not open the dashboard.";
      return;
    }
    showSignedInName();
  });
});
