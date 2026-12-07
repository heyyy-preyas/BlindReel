(() => {
  "use strict";

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message && message.type === "OPEN_REPORT") {
      const path = message.profile
        ? `report/report.html?profile=${encodeURIComponent(message.profile)}`
        : "report/report.html";
      chrome.tabs.create({ url: chrome.runtime.getURL(path) });
      sendResponse({ ok: true });
    }
  });
})();
