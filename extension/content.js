(function () {
  if (globalThis.__keelAssistStarted) return;
  globalThis.__keelAssistStarted = true;

  let currentHost = null;
  let lastProfileName = "";
  let lastSentSignature = "";
  let navTimer = null;
  let autoSaveTimer = null;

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

  // Small self-dismissing message, used instead of the panel when auto-save is on.
  function showToast(message, isError = false) {
    document.getElementById("keel-assist-toast")?.remove();
    const toast = document.createElement("div");
    toast.id = "keel-assist-toast";
    const shadow = toast.attachShadow({ mode: "closed" });
    const box = document.createElement("div");
    box.setAttribute("role", "status");
    box.textContent = message;
    box.style.cssText =
      "position:fixed;right:16px;top:16px;z-index:2147483647;max-width:min(340px,calc(100vw - 32px));" +
      "padding:12px 16px;border-radius:10px;color:#f7f6f1;font:14px/1.4 ui-sans-serif,system-ui,sans-serif;" +
      `box-shadow:0 12px 40px rgba(28,43,40,0.25);background:${isError ? "#8d2b1f" : "#1f4f49"};`;
    shadow.append(box);
    document.body.append(toast);
    setTimeout(() => toast.remove(), isError ? 8000 : 4000);
  }

  function initKeelAssist(attempt = 0) {
    const extracted = runExtractor();
    if (!extracted || extracted.fullName === lastProfileName) {
      if (attempt < 15) {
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
    host.style.display = "none"; // shown only when auto-save is off
    document.body.append(host);
    currentHost = host;

    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        .panel {
          position: fixed;
          right: 16px;
          top: 16px;
          z-index: 2147483647;
          width: min(340px, calc(100vw - 32px));
          max-height: calc(100vh - 32px);
          overflow-y: auto;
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
        details.full-details {
          margin-top: 8px;
          padding: 6px 8px;
          border: 1px solid #d5d2c8;
          border-radius: 8px;
          background: rgba(255, 255, 255, 0.55);
        }
        details.full-details summary {
          cursor: pointer;
          font-size: 11px;
          color: #1f4f49;
          font-weight: 600;
        }
        .raw-meta {
          margin: 6px 0 0;
          font-size: 11px;
          color: #5c6b68;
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
        <details class="full-details">
          <summary id="details-summary">Full profile details</summary>
          <label>Summary / About<textarea id="summary" placeholder="About or resume summary"></textarea></label>
          <label>Experience<textarea id="experience" placeholder="Work history"></textarea></label>
          <label>Education<textarea id="education" placeholder="Degrees & schools"></textarea></label>
          <label>Certifications<input id="certifications" /></label>
          <label>Languages<input id="languages" /></label>
          <p class="raw-meta" id="raw-meta"></p>
        </details>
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
    shadow.getElementById("summary").value = extracted.summary || "";
    let currentExperience = Array.isArray(extracted.experience) ? extracted.experience : [];
    function formatExperience(jobs) {
      if (!Array.isArray(jobs)) return "";
      return jobs
        .map((job) => {
          if (!job || typeof job !== "object") return "";
          const company = [job.company, job.employmentType].filter(Boolean).join(" · ");
          const dates = [job.startDate, job.endDate].filter(Boolean).join(" – ");
          return [job.title, company, dates, job.description].filter(Boolean).join("\n");
        })
        .filter(Boolean)
        .join("\n\n");
    }
    shadow.getElementById("experience").value = formatExperience(currentExperience);
    shadow.getElementById("education").value = extracted.education || "";
    shadow.getElementById("certifications").value = extracted.certifications || "";
    shadow.getElementById("languages").value = extracted.languages || "";
    let currentRawText = extracted.rawText || "";

    function updateDetailsSummary() {
      const capturedParts = [
        shadow.getElementById("summary").value && "summary",
        shadow.getElementById("experience").value && "experience",
        shadow.getElementById("education").value && "education",
        shadow.getElementById("certifications").value && "certs",
        shadow.getElementById("languages").value && "languages",
      ].filter(Boolean);
      const summaryEl = shadow.getElementById("details-summary");
      summaryEl.textContent = capturedParts.length
        ? `Full profile details (${capturedParts.join(", ")})`
        : "Full profile details";
      shadow.getElementById("raw-meta").textContent = currentRawText
        ? `Full page text: ${currentRawText.length.toLocaleString()} chars captured`
        : "No extra full-page text captured yet.";
    }
    updateDetailsSummary();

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

    function executeSave(isAuto = false) {
      const fresh = runExtractor();
      if (fresh?.externalId === extracted.externalId) {
        const refreshField = (id, prevVal, nextVal) => {
          const el = shadow.getElementById(id);
          if (el && nextVal && el.value === (prevVal || "")) {
            el.value = nextVal;
          }
        };
        refreshField("name", extracted.fullName, fresh.fullName);
        refreshField("title", extracted.title, fresh.title);
        refreshField("email", extracted.email, fresh.email);
        refreshField("phone", extracted.phone, fresh.phone);
        refreshField("skills", extracted.skills, fresh.skills);
        refreshField("location", extracted.location, fresh.location);
        refreshField("summary", extracted.summary, fresh.summary);
        if (Array.isArray(fresh.experience) && fresh.experience.length) {
          const experienceField = shadow.getElementById("experience");
          const previousPreview = formatExperience(currentExperience);
          currentExperience = fresh.experience;
          if (experienceField && experienceField.value === previousPreview) {
            experienceField.value = formatExperience(currentExperience);
          }
        }
        refreshField("education", extracted.education, fresh.education);
        refreshField("certifications", extracted.certifications, fresh.certifications);
        refreshField("languages", extracted.languages, fresh.languages);
        if (fresh.rawText && fresh.rawText.length > currentRawText.length) {
          currentRawText = fresh.rawText;
        }
        updateDetailsSummary();
      }

      const profile = {
        fullName: shadow.getElementById("name").value,
        title: shadow.getElementById("title").value,
        email: shadow.getElementById("email").value,
        phone: shadow.getElementById("phone").value,
        notes: shadow.getElementById("notes").value,
        skills: shadow.getElementById("skills").value,
        location: shadow.getElementById("location").value,
        summary: shadow.getElementById("summary").value,
        experience: currentExperience,
        education: shadow.getElementById("education").value,
        certifications: shadow.getElementById("certifications").value,
        languages: shadow.getElementById("languages").value,
        rawText: currentRawText,
        externalId: extracted.externalId,
        source: extracted.source,
        profileUrl: extracted.profileUrl,
      };
      const name = profile.fullName.trim() || "This";
      const email = profile.email.trim();
      const phoneDigits = profile.phone.replace(/\D/g, "");
      if (!email.includes("@") || phoneDigits.length < 7) {
        button.disabled = false;
        status.classList.add("bad");
        status.textContent = isAuto
          ? "Not saved: this profile needs both an email and a phone number."
          : "Add both an email and a phone number before saving.";
        if (isAuto) showToast(`${name} profile not saved: email and phone are required`, true);
        return;
      }
      const signature = profile.externalId || profile.profileUrl || name;
      if (signature === lastSentSignature) {
        button.disabled = false;
        status.textContent = isAuto
          ? "⚡ Already sent this profile."
          : "Already sent this profile.";
        return;
      }
      lastSentSignature = signature;
      button.disabled = true;
      hideTokenError();
      status.classList.remove("bad");
      status.classList.toggle("auto", isAuto);
      status.textContent = isAuto ? "⚡ Auto-saving to Keel desk…" : "Checking the desk…";

      chrome.runtime.sendMessage({ type: "capture", profile }, (response) => {
        button.disabled = false;
        if (chrome.runtime.lastError) {
          lastSentSignature = "";
          status.classList.add("bad");
          status.textContent = chrome.runtime.lastError.message || "The extension could not reach the desk.";
          if (isAuto) showToast(`${name} profile not saved: ${status.textContent}`, true);
          return;
        }
        if (!response?.ok) {
          lastSentSignature = "";
          if (isAuto) {
            showToast(`${name} profile not saved: ${response?.message || "The desk rejected this save."}`, true);
          }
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
        const alert = response.alert || response.ledger?.alert ? " Credit alert: balance is at threshold." : "";
        if (response.outcome === "duplicate") {
          const reasons = {
            email: "email",
            phone: "phone",
            name_url: "name and profile",
            external_id: "profile ID",
            fuzzy_name: "a very similar name",
          };
          const prefix = isAuto ? "⚡ Auto-check: " : "";
          if (isAuto) showToast(`${name} profile already saved${alert ? `.${alert}` : ""}`);
          status.textContent = `${prefix}Already in company database (${reasons[response.reason] || "a match"}). Your credit was kept.${alert}`;
          return;
        }
        if (isAuto) showToast(`${name} profile saved${alert ? `.${alert}` : ""}`);
        const prefix = isAuto ? "⚡ Auto-saved: " : "Saved: ";
        status.textContent = `${prefix}${response.candidate?.fullName ?? "the profile"}. One credit spent. (${response.ledger?.balance ?? ""} left).${alert}`;
      });
    }

    button.addEventListener("click", () => {
      clearTimeout(autoSaveTimer);
      executeSave(false);
    });

    // LinkedIn fills the page in gradually, so wait for real details before auto-saving.
    function saveWhenReady(attempt = 0) {
      if (currentHost !== host) return;
      const fresh = runExtractor();
      const sameProfile = fresh?.externalId === extracted.externalId;
      const detailsReady =
        sameProfile &&
        (fresh.board !== "linkedin" ||
          fresh.experience?.length > 0 ||
          (fresh.title !== "Candidate" && Boolean(fresh.location)));
      const emailReady = Boolean(fresh?.email?.includes("@"));
      const phoneReady = (fresh?.phone || "").replace(/\D/g, "").length >= 7;
      const ready = detailsReady && emailReady && phoneReady;
      if (ready) {
        executeSave(true);
      } else if (attempt < 20) {
        autoSaveTimer = setTimeout(() => saveWhenReady(attempt + 1), 1500);
      } else {
        host.style.display = "";
        status.classList.add("bad");
        status.textContent = emailReady || phoneReady
          ? "Not auto-saved: both an email and a phone number are required."
          : "Not auto-saved: email and phone were not on the profile.";
        showToast(`${extracted.fullName} profile not saved: email and phone are required`, true);
      }
    }

    // Auto-save on: no panel, only a toast. Auto-save off: show the panel.
    chrome.storage.local.get({ autoSave: false }, (stored) => {
      if (currentHost !== host) return;
      if (!stored.autoSave) {
        host.style.display = "";
        return;
      }
      if (maybeStale) {
        showToast(`${extracted.fullName} profile not auto-saved. Reload the page to retry.`, true);
      } else {
        const settleMs = extracted.board === "sample-board" || extracted.board === "harbor" ? 0 : 1500;
        if (settleMs > 0) {
          autoSaveTimer = setTimeout(saveWhenReady, settleMs);
        } else {
          executeSave(true);
        }
      }
    });
  }

  // Initial check on load
  initKeelAssist();

  // Handle SPA / pushState navigation (e.g. LinkedIn, Indeed, or Naukri candidate browsing without full reload)
  let lastUrl = location.href;
  const observer = new MutationObserver(() => {
    if (location.href === lastUrl) return;
    let samePath = false;
    try {
      samePath = new URL(lastUrl).pathname === new URL(location.href).pathname;
    } catch {}
    lastUrl = location.href;
    // Recruiter rewrites the query string while the open profile finishes loading.
    // That is the same profile, so keep the capture already in progress.
    if (samePath) return;
    clearTimeout(navTimer);
    clearTimeout(autoSaveTimer);
    removePanel();
    lastProfileName = "";
    navTimer = setTimeout(initKeelAssist, 800);
  });
  observer.observe(document, { subtree: true, childList: true });
})();
