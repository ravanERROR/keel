chrome.tabs.getCurrent(function (tab) {
  function reload() {
    chrome.runtime.reload();
  }
  if (!tab || !tab.id) {
    reload();
    return;
  }
  chrome.tabs.remove(tab.id, reload);
});
