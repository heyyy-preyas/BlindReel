(() => {
  "use strict";

  const Storage = window.BlindReelStorage;
  const Analysis = window.BlindReelAnalysis;
  const Design = window.BlindReelDesign;
  const ReportView = window.BlindReelReportView;

  const els = {
    profilePillBtn: document.getElementById("profile-pill-btn"),
    profilePillLabel: document.getElementById("profile-pill-label"),
    profileMenu: document.getElementById("profile-menu"),
    profileHeading: document.getElementById("profile-heading"),
    profileCounts: document.getElementById("profile-counts"),
    revealSegmented: document.getElementById("reveal-segmented"),
    modeBlindBtn: document.getElementById("mode-blind-btn"),
    modeRevealedBtn: document.getElementById("mode-revealed-btn"),
    exportMenuBtn: document.getElementById("export-menu-btn"),
    exportMenu: document.getElementById("export-menu"),
    moreMenuBtn: document.getElementById("more-menu-btn"),
    moreMenu: document.getElementById("more-menu"),
    copyBtn: document.getElementById("copy-report-btn"),
    csvBtn: document.getElementById("download-csv-btn"),
    backupBtn: document.getElementById("backup-json-btn"),
    importBtn: document.getElementById("import-json-btn"),
    importInput: document.getElementById("import-file-input"),
    cleanupBtn: document.getElementById("cleanup-empty-btn"),
    clearBtn: document.getElementById("clear-profile-btn"),
    clearBtnLabel: document.getElementById("clear-btn-label"),
    cancelClearBtn: document.getElementById("cancel-clear-btn"),
    banner: document.getElementById("feedback-banner"),
    emptyState: document.getElementById("empty-state"),
    reportBodyMount: document.getElementById("report-body-mount")
  };

  let currentUsername = null;
  let visibleProfiles = [];
  let ratedReels = [];
  let totalSeen = 0;
  let isRevealed = false;
  let sortMode = "perf";
  let confirmingClear = false;
  let bannerTimer = null;

  function injectSharedViewStyles() {
    if (!ReportView) return;
    const style = document.createElement("style");
    style.textContent = ReportView.REPORT_VIEW_CSS;
    document.head.appendChild(style);
  }

  function mountStaticIcons() {
    if (!Design) return;
    document.querySelectorAll("[data-icon]").forEach((el) => {
      const name = el.getAttribute("data-icon");
      const size = el.classList.contains("empty-glyph") ? 32 : 15;
      el.innerHTML = Design.iconHtml(name, size);
    });
  }

  function showBanner(message, type = "success") {
    els.banner.textContent = message;
    els.banner.className = `banner is-${type}`;
    els.banner.hidden = false;
    if (bannerTimer !== null) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      els.banner.hidden = true;
    }, 3500);
  }

  function csvEscape(val) {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function closeMenus() {
    els.profileMenu.hidden = true;
    els.profilePillBtn.setAttribute("aria-expanded", "false");
    els.exportMenu.hidden = true;
    els.exportMenuBtn.setAttribute("aria-expanded", "false");
    els.moreMenu.hidden = true;
    els.moreMenuBtn.setAttribute("aria-expanded", "false");
  }

  function renderProfileMenu() {
    els.profileMenu.innerHTML = "";
    if (!currentUsername) {
      els.profilePillBtn.hidden = true;
      return;
    }

    els.profilePillBtn.hidden = visibleProfiles.length <= 1;
    els.profilePillLabel.textContent = currentUsername === "_unassigned" ? "Unassigned" : `@${currentUsername}`;

    for (const p of visibleProfiles) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `menu-item${p.username === currentUsername ? " is-selected" : ""}`;
      btn.setAttribute("role", "menuitem");
      btn.textContent = p.username === "_unassigned"
        ? `Unassigned (${p.rated})`
        : `@${p.username} (${p.rated}/${p.total})`;
      btn.addEventListener("click", () => {
        closeMenus();
        const url = new URL(location.href);
        url.searchParams.set("profile", p.username);
        history.replaceState(null, "", url.toString());
        loadProfile(p.username);
      });
      els.profileMenu.appendChild(btn);
    }
  }

  function render() {
    renderProfileMenu();

    els.modeBlindBtn.classList.toggle("is-active", !isRevealed);
    els.modeBlindBtn.setAttribute("aria-pressed", String(!isRevealed));
    els.modeRevealedBtn.classList.toggle("is-active", isRevealed);
    els.modeRevealedBtn.setAttribute("aria-pressed", String(isRevealed));

    if (!currentUsername) {
      els.profileHeading.textContent = "No rated profiles yet";
      els.profileCounts.textContent = "0 rated of 0 seen";
      els.emptyState.hidden = false;
      els.reportBodyMount.innerHTML = "";
      els.revealSegmented.hidden = true;
      els.copyBtn.disabled = true;
      els.csvBtn.disabled = true;
      els.clearBtn.disabled = true;
      return;
    }

    els.profileHeading.textContent = currentUsername === "_unassigned" ? "Unassigned" : `@${currentUsername}`;
    els.profileCounts.textContent = `${ratedReels.length} rated of ${totalSeen} seen`;

    const hasRated = ratedReels.length > 0;
    els.emptyState.hidden = hasRated;
    els.revealSegmented.hidden = !hasRated;
    els.copyBtn.disabled = !hasRated;
    els.csvBtn.disabled = !hasRated;
    els.clearBtn.disabled = totalSeen === 0;

    if (!hasRated) {
      els.reportBodyMount.innerHTML = "";
      return;
    }

    const analysis = Analysis.analyzeProfile(ratedReels);
    ReportView.renderReportBody(els.reportBodyMount, {
      username: currentUsername,
      ratedReels,
      totalSeen,
      analysis,
      isRevealed,
      sortMode,
      onSortChange: (nextSort) => {
        sortMode = nextSort;
        render();
      },
      onMoveReel: async (reel) => {
        const target = window.prompt("Enter Instagram username to move this reel to (without @):");
        if (!target) return;
        const ok = await Storage.moveReel("_unassigned", reel.reelId, target);
        if (ok) {
          showBanner(`Moved reel to @${target.trim().replace(/^@/, "")}.`, "success");
          await loadProfile(currentUsername);
        }
      }
    });
  }

  async function loadProfile(username) {
    const all = await Storage.listProfiles();
    visibleProfiles = all.filter((p) => p.rated > 0);

    const params = new URLSearchParams(location.search);
    const paramUser = params.get("profile");
    let target = username || paramUser;

    if (target) {
      const stats = await Storage.getStats(target);
      if (stats.rated === 0 && !visibleProfiles.some((p) => p.username === target)) {
        target = visibleProfiles[0] ? visibleProfiles[0].username : null;
      }
    } else {
      target = visibleProfiles[0] ? visibleProfiles[0].username : null;
    }

    currentUsername = target;
    isRevealed = false;
    sortMode = "perf";
    resetClearConfirm();

    if (currentUsername) {
      const reels = await Storage.listReels(currentUsername);
      totalSeen = reels.length;
      ratedReels = reels
        .filter((r) => typeof r.score === "number")
        .sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    } else {
      totalSeen = 0;
      ratedReels = [];
    }

    render();
  }

  function resetClearConfirm() {
    confirmingClear = false;
    els.clearBtnLabel.textContent = "Clear this profile's data";
    els.clearBtn.classList.remove("is-confirming");
    els.cancelClearBtn.hidden = true;
  }

  function downloadBlob(content, filename, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function buildTextReport() {
    const dateStr = new Date().toISOString().slice(0, 10);
    const analysis = Analysis.analyzeProfile(ratedReels);
    const lines = [
      `# BlindReel Report — @${currentUsername}`,
      `Date: ${dateStr}`,
      `Rated: ${ratedReels.length} of ${totalSeen} seen`,
      "",
      "## Your ranking"
    ];

    ratedReels.forEach((r, idx) => {
      const tags = (r.tags || []).join(", ");
      const note = r.note ? ` — "${r.note}"` : "";
      const url = r.url || `https://www.instagram.com/reel/${r.reelId}/`;
      let perfSuffix = "";
      if (isRevealed && analysis.ready) {
        const matchInfo = analysis.matchMap.get(r.reelId);
        if (matchInfo) perfSuffix = ` · Perf #${matchInfo.perfRank} (${matchInfo.label})`;
      }
      lines.push(`${idx + 1}. ${r.score}/5${tags ? ` [${tags}]` : ""}${note}${perfSuffix} (${url})`);
    });

    if (isRevealed && analysis.ready) {
      lines.push(
        "",
        "## Reviewer accuracy",
        `- Primary metric: ${analysis.metricKey}`,
        `- Rank agreement: ${analysis.rankAgreement}% (${analysis.agreementLabel})`,
        `- Verdict: ${analysis.verdictSentence}`
      );
      if (analysis.tagPerformance.length > 0) {
        lines.push(
          "",
          "## Tag performance",
          analysis.tagPerformance.map((tp) => `- ${tp.tag} (${tp.count}): ${tp.ratio}x median`).join("\n")
        );
      }
    }

    return lines.join("\n");
  }

  function setupEvents() {
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".menu-wrap")) closeMenus();
    });

    els.profilePillBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = els.profileMenu.hidden;
      closeMenus();
      els.profileMenu.hidden = !opening;
      els.profilePillBtn.setAttribute("aria-expanded", String(opening));
    });

    els.exportMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = els.exportMenu.hidden;
      closeMenus();
      els.exportMenu.hidden = !opening;
      els.exportMenuBtn.setAttribute("aria-expanded", String(opening));
    });

    els.moreMenuBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      const opening = els.moreMenu.hidden;
      closeMenus();
      els.moreMenu.hidden = !opening;
      els.moreMenuBtn.setAttribute("aria-expanded", String(opening));
    });

    els.modeBlindBtn.addEventListener("click", () => {
      if (!isRevealed) return;
      isRevealed = false;
      render();
    });

    els.modeRevealedBtn.addEventListener("click", () => {
      if (isRevealed) return;
      isRevealed = true;
      sortMode = "perf";
      render();
    });

    els.copyBtn.addEventListener("click", async () => {
      closeMenus();
      try {
        await navigator.clipboard.writeText(buildTextReport());
        showBanner("Copied report to clipboard.", "success");
      } catch (_err) {
        showBanner("Could not copy to clipboard.", "error");
      }
    });

    els.csvBtn.addEventListener("click", () => {
      closeMenus();
      const analysis = Analysis.analyzeProfile(ratedReels);
      const header = ["rank", "reelUrl", "score", "tags", "note", "views", "likes", "comments", "perfRank", "vsYourScore"];
      const rows = [header.join(",")];
      ratedReels.forEach((r, idx) => {
        const m = r.metrics || {};
        const url = r.url || `https://www.instagram.com/reel/${r.reelId}/`;
        const matchInfo = analysis.ready ? analysis.matchMap.get(r.reelId) : null;
        rows.push([
          idx + 1,
          csvEscape(url),
          r.score,
          csvEscape((r.tags || []).join("; ")),
          csvEscape(r.note || ""),
          m.views ?? "",
          m.likes ?? "",
          m.comments ?? "",
          matchInfo ? matchInfo.perfRank : "",
          matchInfo ? matchInfo.label : ""
        ].join(","));
      });
      downloadBlob(rows.join("\n"), `blindreel-${currentUsername}.csv`, "text/csv;charset=utf-8");
    });

    els.backupBtn.addEventListener("click", async () => {
      closeMenus();
      const data = await Storage.exportAll();
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(JSON.stringify(data, null, 2), `blindreel-backup-${dateStr}.json`, "application/json");
      showBanner("Backup downloaded.", "success");
    });

    els.importBtn.addEventListener("click", () => {
      closeMenus();
      els.importInput.value = "";
      els.importInput.click();
    });

    els.importInput.addEventListener("change", () => {
      const file = els.importInput.files && els.importInput.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = async () => {
        try {
          const parsed = JSON.parse(String(reader.result || ""));
          const res = await Storage.importAll(parsed);
          if (!res.ok) {
            showBanner(res.error || "Invalid backup file.", "error");
            return;
          }
          await loadProfile(currentUsername);
          showBanner(`Backup imported (${res.importedCount} entries merged).`, "success");
        } catch (_err) {
          showBanner("Could not read backup file. Please select a valid BlindReel JSON file.", "error");
        }
      };
      reader.readAsText(file);
    });

    els.cleanupBtn.addEventListener("click", async () => {
      closeMenus();
      const removed = await Storage.cleanEmptyProfiles();
      await loadProfile(currentUsername);
      showBanner(
        removed > 0 ? `Removed ${removed} empty profile(s).` : "No empty profiles to clean up.",
        "success"
      );
    });

    els.clearBtn.addEventListener("click", async () => {
      if (!currentUsername) return;
      if (!confirmingClear) {
        confirmingClear = true;
        els.clearBtnLabel.textContent = "Confirm clear?";
        els.clearBtn.classList.add("is-confirming");
        els.cancelClearBtn.hidden = false;
        return;
      }
      closeMenus();
      await Storage.clearProfile(currentUsername);
      resetClearConfirm();
      await loadProfile(null);
      showBanner("Profile data cleared.", "success");
    });

    els.cancelClearBtn.addEventListener("click", resetClearConfirm);
  }

  injectSharedViewStyles();
  mountStaticIcons();
  setupEvents();
  loadProfile(null);
})();
