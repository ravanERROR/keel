const origin = location.origin.replace(/\/$/, "");

function syncToken() {
  return fetch(`${origin}/api/extension/token`, { credentials: "same-origin" })
    .then((response) => {
      if (response.status === 401) return { signedOut: true };
      if (!response.ok) return null;
      return response.json();
    })
    .then((body) => {
      if (!body) return { ok: false };
      if (body.signedOut) {
        return new Promise((resolve) => {
          chrome.storage.local.remove(["token", "userName"], () => {
            resolve({ ok: false, signedOut: true });
          });
        });
      }
      const token = String(body.token || "").trim();
      const name = String(body.name || "").trim();
      if (!token) return { ok: false, signedOut: true };
      return new Promise((resolve) => {
        chrome.storage.local.set({ token, apiBase: origin, userName: name }, () => {
          resolve({ ok: true, token, apiBase: origin, name });
        });
      });
    })
    .catch(() => ({ ok: false }));
}

syncToken();
setInterval(syncToken, 3000);

const originalPushState = history.pushState;
history.pushState = function (...args) {
  const result = originalPushState.apply(this, args);
  syncToken();
  return result;
};
window.addEventListener("popstate", () => {
  syncToken();
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "sync_token") return;
  syncToken().then(sendResponse);
  return true;
});
