(function () {
  let currentHost = null;
  let lastProfileName = "";
  let navTimer = null;

  function runExtractor() {
    const extractors = globalThis.KEEL_EXTRACTORS || [];
    for (const extractor of extractors) {
      try {
        const found = extractor.extract(document);
        if (found && found.fullName) return found;
      } catch {}
    }
    return null;
  }

  function removePanel() {
    currentHost?.remove();
    currentHost = null;
  }

  function initKeelAssist(attempt = 0) {
    const extracted = runExtractor();
    if (!extracted || extracted.fullName === lastProfileName) {
      if (attempt < 5) {
        navTimer = setTimeout(() => initKeelAssist(attempt + 1), 800);
        return;
      }
      if (!extracted) return;
    }

    const maybeStale = extracted.fullName === lastProfileName;
    lastProfileName = extracted.fullName;

    // Hide placeholder missing banner if present
    const missing = document.getElementById("keel-extension-missing");
    if (missing) missing.hidden = true;

    // Avoid duplicate panel injection
    removePanel();

    const host = document.createElement("div");
    host.id = "keel-assist-host";
    document.body.append(host);
    currentHost = host;

    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .panel {
          position: fixed;
          right: 16px;
          bottom: 16px;
          z-index: 2147483647;
          width: min(320px, calc(100vw - 32px));
          box-sizing: border-box;
          padding: 14px;
          border-radius: 12px;
          background: #f7f6f1;
          color: #1c2b28;
          font: 14px/1.4 ui-sans-serif, system-ui, sans-serif;
          box-shadow: 0 12px 40px rgba(28, 43, 40, 0.18);
        }
        h2 { margin: 0 0 4px; font-size: 14px; }
        .board { margin: 0 0 8px; color: #5c6b68; font-size: 11px; }
        .badge {
          display: inline-block;
          font-size: 10px;
          padding: 2px 6px;
          border-radius: 4px;
          background: #1f4f49;
          color: #f7f6f1;
          margin-left: 6px;
          vertical-align: middle;
        }
        label { display: block; margin-top: 6px; color: #5c6b68; font-size: 11px; }
        input, textarea {
          box-sizing: border-box;
          width: 100%;
          margin-top: 2px;
          border: 1px solid #d5d2c8;
          border-radius: 8px;
          padding: 6px 8px;
          font: inherit;
          background: white;
          color: #1c2b28;
        }
        textarea { min-height: 52px; resize: vertical; }
        button {
          width: 100%;
          margin-top: 8px;
          border: 0;
          border-radius: 8px;
          padding: 8px 10px;
          background: #1f4f49;
          color: #f7f6f1;
          font: inherit;
          cursor: pointer;
        }
        button:disabled { opacity: 0.6; cursor: wait; }
        .status { margin: 8px 0 0; font-size: 13px; line-height: 1.35; }
        .status.auto { color: #1f4f49; font-weight: 500; }
        .bad { color: #8d2b1f; }
        .token-error {
          margin-top: 8px;
          padding: 8px 10px;
          border-radius: 8px;
          background: #fdf0ef;
          border: 1px solid #e8b4b0;
          color: #8d2b1f;
          font-size: 12px;
          line-height: 1.4;
        }
        .token-error strong { display: block; margin-bottom: 3px; font-size: 13px; }
        .fix-btn {
          display: inline-block;
          margin-top: 6px;
          padding: 5px 10px;
          border-radius: 6px;
          background: #8d2b1f;
          color: white;
          font-size: 12px;
          font-family: inherit;
          border: 0;
          cursor: pointer;
          width: auto;
        }
      </style>
      <aside class="panel">
        <div style="display: flex; justify-content: space-between; align-items: baseline;">
          <h2>Keel Assist <span class="badge" id="source-badge"></span></h2>
          <a id="desk-link" href="#" style="font-size: 11px; color: #1f4f49; text-decoration: underline;">Dashboard ↗</a>
        </div>
        <p class="board" id="board"></p>
        <label>Name<input id="name" /></label>
        <label>Title<input id="title" /></label>
        <label>Email<input id="email" /></label>
        <label>Phone<input id="phone" /></label>
        <label>Skills<input id="skills" /></label>
        <label>Location<input id="location" /></label>
        <label>Note<textarea id="notes" placeholder="Optional. Syncs onto the candidate."></textarea></label>
        <button id="save" type="button">Save to desk</button>
        <p class="status" id="status">Review the parsed card, then save. A duplicate keeps your credit.</p>
        <div class="token-error" id="token-error" style="display:none">
          <strong id="token-error-title"></strong>
          <span id="token-error-msg"></span>
          <br>
          <button class="fix-btn" id="fix-token-btn">Open extension popup ↗</button>
        </div>
      </aside>
    `;

    shadow.getElementById("source-badge").textContent = extracted.source || extracted.board;
    shadow.getElementById("board").textContent = `Extractor: ${extracted.board}`;
    shadow.getElementById("name").value = extracted.fullName;
    shadow.getElementById("title").value = extracted.title;
    shadow.getElementById("email").value = extracted.email;
    shadow.getElementById("phone").value = extracted.phone;
    shadow.getElementById("skills").value = extracted.skills || "";
    shadow.getElementById("location").value = extracted.location || "";

    shadow.getElementById("desk-link")?.addEventListener("click", (e) => {
      e.preventDefault();
      chrome.storage.local.get({ apiBase: "http://127.0.0.1:4187" }, (stored) => {
        const base = String(stored.apiBase || "http://127.0.0.1:4187").replace(/\/$/, "");
        window.open(`${base}/desk`, "_blank");
      });
    });

    const button = shadow.getElementById("save");
    const status = shadow.getElementById("status");
    const tokenErrorBox = shadow.getElementById("token-error");
    const tokenErrorTitle = shadow.getElementById("token-error-title");
    const tokenErrorMsg = shadow.getElementById("token-error-msg");

    shadow.getElementById("fix-token-btn")?.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "open_popup" });
    });

    function showTokenError(title, msg) {
      status.textContent = "";
      tokenErrorTitle.textContent = "🔑 " + title;
      tokenErrorMsg.textContent = msg;
      tokenErrorBox.style.display = "block";
      button.disabled = false;
    }

    function hideTokenError() {
      tokenErrorBox.style.display = "none";
    }

    const sessionKey = `keel_autosaved_${extracted.board}_${extracted.externalId}`;

    function executeSave(isAuto = false) {
      const skillsInput = shadow.getElementById("skills");
      const fresh = runExtractor();
      if (fresh?.externalId === extracted.externalId && fresh.skills &&
          skillsInput.value === (extracted.skills || "")) {
        skillsInput.value = fresh.skills;
      }

      const profile = {
        fullName: shadow.getElementById("name").value,
        title: shadow.getElementById("title").value,
        email: shadow.getElementById("email").value,
        phone: shadow.getElementById("phone").value,
        notes: shadow.getElementById("notes").value,
        skills: shadow.getElementById("skills").value,
        location: shadow.getElementById("location").value,
        externalId: extracted.externalId,
        source: extracted.source,
        profileUrl: extracted.profileUrl,
      };
      button.disabled = true;
      hideTokenError();
      status.classList.remove("bad");
      status.classList.toggle("auto", isAuto);
      status.textContent = isAuto ? "⚡ Auto-saving to Keel desk…" : "Checking the desk…";

      chrome.runtime.sendMessage({ type: "capture", profile }, (response) => {
        button.disabled = false;
        if (chrome.runtime.lastError) {
          status.classList.add("bad");
          status.textContent = chrome.runtime.lastError.message || "The extension could not reach the desk.";
          return;
        }
        if (!response?.ok) {
          const isTokenError = response?.error === "invalid_token" || response?.error === "missing_token";
          if (isTokenError) {
            showTokenError(response.error === "missing_token"
              ? "No token saved"
              : "Token rejected by desk",
              response?.message || "Open the extension popup and paste a fresh token from Keel Settings."
            );
          } else {
            status.classList.add("bad");
            status.textContent = response?.message || "The desk rejected this save.";
          }
          return;
        }
        sessionStorage.setItem(sessionKey, "1");
        const alert = response.alert || response.ledger?.alert ? " Credit alert: balance is at threshold." : "";
        if (response.outcome === "duplicate") {
          const reasons = {
            email: "email",
            phone: "phone",
            name_url: "name and profile",
            external_id: "the LinkedIn profile ID",
            fuzzy_name: "a very similar name",
          };
          const prefix = isAuto ? "⚡ Auto-check: " : "";
          status.textContent = `${prefix}Already in company database (${reasons[response.reason] || "a match"}). Your credit was kept.${alert}`;
          return;
        }
        const prefix = isAuto ? "⚡ Auto-saved: " : "Saved: ";
        status.textContent = `${prefix}${response.candidate?.fullName ?? "the profile"}. One credit spent. (${response.ledger?.balance ?? ""} left).${alert}`;
      });
    }

    button.addEventListener("click", () => executeSave(false));

    // Check if Auto-Save is enabled
    chrome.storage.local.get({ autoSave: false }, (stored) => {
      if (!stored.autoSave) return;
      if (maybeStale) {
        status.textContent = "Check that these details match this profile, then save.";
      } else if (sessionStorage.getItem(sessionKey)) {
        status.textContent = "⚡ Already auto-saved in this tab session.";
      } else {
        executeSave(true);
      }
    });
  }

  // Initial check on load
  initKeelAssist();

  // Handle SPA / pushState navigation (e.g. LinkedIn, Indeed, or Naukri candidate browsing without full reload)
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href !== lastUrl) {
      lastUrl = location.href;
      clearTimeout(navTimer);
      removePanel();
      navTimer = setTimeout(initKeelAssist, 800);
    }
  });
  observer.observe(document, { subtree: true, childList: true });
})();
