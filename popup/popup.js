(() => {
  "use strict";

  const toggle = document.getElementById("blind-toggle");
  const statusEl = document.getElementById("tab-status");
  const profileStatsEl = document.getElementById("profile-stats");
  const openReportBtn = document.getElementById("open-report-btn");
  const reportHelperEl = document.getElementById("report-helper");
  const openAllBtn = document.getElementById("open-all-btn");
  const Storage = window.BlindReelStorage;

  let activeProfileUsername = null;

  function setStatus(active) {
    if (active) {
      statusEl.textContent = "Active on this tab";
      statusEl.classList.add("is-active");
    } else {
      statusEl.textContent = "Open instagram.com to use";
      statusEl.classList.remove("is-active");
    }
  }

  async function updateProfileStats(profileUsername) {
    activeProfileUsername = profileUsername;
    if (!profileUsername || !Storage) {
      profileStatsEl.textContent = "Open a profile to start rating.";
      openReportBtn.disabled = true;
      reportHelperEl.hidden = true;
      return;
    }
    const { total, rated } = await Storage.getStats(profileUsername);
    profileStatsEl.textContent = `Rated on this profile: ${rated} of ${total}`;
    const canOpen = rated >= 1;
    openReportBtn.disabled = !canOpen;
    reportHelperEl.hidden = canOpen;
  }

  function openReport(profileUsername) {
    const path = profileUsername
      ? `report/report.html?profile=${encodeURIComponent(profileUsername)}`
      : "report/report.html";
    chrome.tabs.create({ url: chrome.runtime.getURL(path) });
  }

  function checkActiveTab() {
    chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
      const tab = tabs && tabs[0];
      if (!tab || typeof tab.id !== "number") {
        setStatus(false);
        updateProfileStats(null);
        return;
      }

      chrome.tabs.sendMessage(tab.id, { type: "PING" }, (response) => {
        if (chrome.runtime.lastError || !response || !response.active) {
          setStatus(false);
          updateProfileStats(null);
          return;
        }
        setStatus(true);
        updateProfileStats(response.profileUsername || null);
      });
    });
  }

  function init() {
    chrome.storage.local.get({ blindMode: false }, (result) => {
      toggle.checked = Boolean(result.blindMode);
    });

    toggle.addEventListener("change", () => {
      chrome.storage.local.set({ blindMode: toggle.checked });
    });

    openReportBtn.addEventListener("click", () => {
      if (activeProfileUsername) openReport(activeProfileUsername);
    });

    openAllBtn.addEventListener("click", () => {
      openReport(null);
    });

    checkActiveTab();
  }

  init();
})();
