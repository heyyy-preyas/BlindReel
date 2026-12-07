(() => {
  "use strict";

  const toggle = document.getElementById("blind-toggle");
  const statusEl = document.getElementById("tab-status");
  const profileStatsEl = document.getElementById("profile-stats");
  const progressEl = document.getElementById("profile-progress");
  const openReportBtn = document.getElementById("open-report-btn");
  const reportHelperEl = document.getElementById("report-helper");
  const openAllBtn = document.getElementById("open-all-btn");
  const Storage = window.BlindReelStorage;
  const Design = window.BlindReelDesign;

  let activeProfileUsername = null;

  function mountIcons() {
    if (!Design) return;
    document.querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      el.innerHTML = Design.iconHtml(name, 16);
    });
  }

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
      profileStatsEl.textContent = "Open a profile to start rating";
      progressEl.style.width = "0%";
      openReportBtn.disabled = true;
      reportHelperEl.hidden = true;
      return;
    }
    const { total, rated } = await Storage.getStats(profileUsername);
    profileStatsEl.textContent = `${rated} of ${total}`;
    const pct = total > 0 ? Math.min(100, Math.round((rated / total) * 100)) : 0;
    progressEl.style.width = `${pct}%`;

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
    mountIcons();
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
