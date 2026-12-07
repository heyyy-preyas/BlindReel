(() => {
  "use strict";

  const Storage = window.BlindReelStorage;

  const els = {
    profileSelect: document.getElementById("profile-select"),
    profileHeading: document.getElementById("profile-heading"),
    profileCounts: document.getElementById("profile-counts"),
    copyBtn: document.getElementById("copy-report-btn"),
    csvBtn: document.getElementById("download-csv-btn"),
    backupBtn: document.getElementById("backup-json-btn"),
    importBtn: document.getElementById("import-json-btn"),
    importInput: document.getElementById("import-file-input"),
    clearBtn: document.getElementById("clear-profile-btn"),
    cancelClearBtn: document.getElementById("cancel-clear-btn"),
    banner: document.getElementById("feedback-banner"),
    emptyState: document.getElementById("empty-state"),
    emptyStateText: document.getElementById("empty-state-text"),
    rankingSection: document.getElementById("ranking-section"),
    revealBtn: document.getElementById("reveal-btn"),
    rankingList: document.getElementById("ranking-list"),
    matchSection: document.getElementById("match-section"),
    primaryMetricLabel: document.getElementById("primary-metric-label"),
    matchBody: document.getElementById("match-body"),
    insightsSection: document.getElementById("insights-section"),
    insightsSummary: document.getElementById("insights-summary"),
    insightsBars: document.getElementById("insights-bars")
  };

  let currentUsername = null;
  let allProfiles = [];
  let ratedReels = [];
  let totalSeen = 0;
  let isRevealed = false;
  let confirmingClear = false;
  let bannerTimer = null;

  function showBanner(message, type = "success") {
    els.banner.textContent = message;
    els.banner.className = `banner is-${type}`;
    els.banner.hidden = false;
    if (bannerTimer !== null) clearTimeout(bannerTimer);
    bannerTimer = setTimeout(() => {
      els.banner.hidden = true;
    }, 3500);
  }

  function formatNumber(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString();
  }

  function csvEscape(val) {
    const str = val === null || val === undefined ? "" : String(val);
    if (/[",\n\r]/.test(str)) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  }

  function averageRanksDesc(values) {
    const indexed = values.map((v, idx) => ({ v, idx }));
    indexed.sort((a, b) => b.v - a.v);

    const ranks = new Array(values.length);
    let i = 0;
    while (i < indexed.length) {
      let j = i + 1;
      while (j < indexed.length && indexed[j].v === indexed[i].v) {
        j += 1;
      }
      const avgRank = (i + 1 + j) / 2;
      for (let k = i; k < j; k += 1) {
        ranks[indexed[k].idx] = avgRank;
      }
      i = j;
    }
    return ranks;
  }

  function spearmanPercent(scores, metrics) {
    const n = scores.length;
    if (n < 2) return 50;
    const rx = averageRanksDesc(scores);
    const ry = averageRanksDesc(metrics);

    const meanX = rx.reduce((a, b) => a + b, 0) / n;
    const meanY = ry.reduce((a, b) => a + b, 0) / n;

    let num = 0;
    let denX = 0;
    let denY = 0;
    for (let i = 0; i < n; i += 1) {
      const dx = rx[i] - meanX;
      const dy = ry[i] - meanY;
      num += dx * dy;
      denX += dx * dx;
      denY += dy * dy;
    }

    const den = Math.sqrt(denX * denY);
    if (den === 0) return 50;
    const rho = Math.max(-1, Math.min(1, num / den));
    return Math.round(((rho + 1) / 2) * 100);
  }

  function agreementLabel(pct) {
    if (pct >= 70) return "Strong match";
    if (pct >= 40) return "Mixed";
    return "Your taste differs from the algorithm";
  }

  function computeMatchData() {
    const withViews = ratedReels.filter((r) => typeof r.metrics?.views === "number");
    const withLikes = ratedReels.filter((r) => typeof r.metrics?.likes === "number");

    let metricKey = null;
    if (withViews.length >= 3 && withViews.length >= withLikes.length) {
      metricKey = "views";
    } else if (withLikes.length >= 3) {
      metricKey = "likes";
    } else if (withViews.length >= 3) {
      metricKey = "views";
    }

    if (!metricKey) {
      return { ready: false };
    }

    const eligible = ratedReels.filter((r) => typeof r.metrics?.[metricKey] === "number");
    const byMetric = [...eligible].sort((a, b) => b.metrics[metricKey] - a.metrics[metricKey]);
    const perfRankMap = new Map();
    byMetric.forEach((r, idx) => perfRankMap.set(r.reelId, idx + 1));

    const byScore = [...eligible].sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    const top3ScoreIds = new Set(byScore.slice(0, 3).map((r) => r.reelId));
    const top3MetricIds = byMetric.slice(0, 3).map((r) => r.reelId);
    const top3Overlap = top3MetricIds.filter((id) => top3ScoreIds.has(id)).length;

    const pct = spearmanPercent(
      eligible.map((r) => r.score),
      eligible.map((r) => r.metrics[metricKey])
    );

    const half = Math.ceil(eligible.length / 2);
    const hiddenGems = eligible
      .filter((r) => r.score >= 4 && perfRankMap.get(r.reelId) > half)
      .sort((a, b) => b.score - a.score || a.metrics[metricKey] - b.metrics[metricKey])
      .slice(0, 3);

    const numbersOverQuality = eligible
      .filter((r) => r.score <= 2 && perfRankMap.get(r.reelId) <= half)
      .sort((a, b) => b.metrics[metricKey] - a.metrics[metricKey] || a.score - b.score)
      .slice(0, 3);

    return {
      ready: true,
      metricKey,
      perfRankMap,
      top3Overlap,
      pct,
      label: agreementLabel(pct),
      hiddenGems,
      numbersOverQuality
    };
  }

  function renderProfileSelect() {
    els.profileSelect.innerHTML = "";
    if (allProfiles.length <= 1) {
      els.profileSelect.hidden = true;
      return;
    }

    els.profileSelect.hidden = false;
    for (const p of allProfiles) {
      const opt = document.createElement("option");
      opt.value = p.username;
      opt.textContent = `@${p.username} (${p.rated}/${p.total})`;
      if (p.username === currentUsername) opt.selected = true;
      els.profileSelect.appendChild(opt);
    }
  }

  function renderRanking(matchData) {
    els.rankingList.innerHTML = "";
    els.rankingSection.classList.toggle("is-revealed", isRevealed);
    els.revealBtn.textContent = isRevealed ? "Hide again" : "Reveal numbers";
    els.revealBtn.setAttribute("aria-pressed", String(isRevealed));

    // Also compute overall performance rank across all rated reels that have a primary metric
    const perfMap = matchData.ready ? matchData.perfRankMap : new Map();

    ratedReels.forEach((reel, index) => {
      const li = document.createElement("li");
      li.className = "reel-row";

      const main = document.createElement("div");
      main.className = "reel-main";

      const rankBadge = document.createElement("span");
      rankBadge.className = "rank-badge";
      rankBadge.textContent = `#${index + 1}`;

      const scorePill = document.createElement("span");
      scorePill.className = "score-pill";
      scorePill.textContent = `${reel.score}/5`;

      const details = document.createElement("div");
      details.className = "reel-details";

      if (Array.isArray(reel.tags) && reel.tags.length > 0) {
        const tagList = document.createElement("div");
        tagList.className = "tag-list";
        for (const tag of reel.tags) {
          const chip = document.createElement("span");
          chip.className = "tag-chip";
          chip.textContent = tag;
          tagList.appendChild(chip);
        }
        details.appendChild(tagList);
      }

      if (reel.note) {
        const noteEl = document.createElement("p");
        noteEl.className = "reel-note";
        noteEl.textContent = reel.note;
        details.appendChild(noteEl);
      } else if (!reel.tags || reel.tags.length === 0) {
        const idEl = document.createElement("p");
        idEl.className = "section-sub";
        idEl.textContent = reel.reelId;
        details.appendChild(idEl);
      }

      main.append(rankBadge, scorePill, details);

      const right = document.createElement("div");
      right.className = "reel-right";

      const metricsBox = document.createElement("div");
      metricsBox.className = "metrics-box";
      metricsBox.setAttribute("aria-hidden", String(!isRevealed));

      const m = reel.metrics || {};
      const viewsSpan = document.createElement("span");
      viewsSpan.textContent = `Views: ${formatNumber(m.views)}`;
      const likesSpan = document.createElement("span");
      likesSpan.textContent = `Likes: ${formatNumber(m.likes)}`;
      const commentsSpan = document.createElement("span");
      commentsSpan.textContent = `Comments: ${formatNumber(m.comments)}`;
      metricsBox.append(viewsSpan, likesSpan, commentsSpan);

      const perfRank = perfMap.get(reel.reelId);
      if (perfRank) {
        const perfBadge = document.createElement("span");
        perfBadge.className = "perf-rank";
        perfBadge.textContent = `Perf #${perfRank}`;
        metricsBox.appendChild(perfBadge);
      }

      const openLink = document.createElement("a");
      openLink.className = "open-link";
      openLink.href = reel.url || `https://www.instagram.com/reel/${encodeURIComponent(reel.reelId)}/`;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.textContent = "Open reel";

      right.append(metricsBox, openLink);
      li.append(main, right);
      els.rankingList.appendChild(li);
    });
  }

  function renderOutlierList(title, items, metricKey) {
    const box = document.createElement("div");
    box.className = "outlier-box";

    const h3 = document.createElement("h3");
    h3.textContent = title;
    box.appendChild(h3);

    if (items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "section-sub";
      empty.textContent = "None found.";
      box.appendChild(empty);
      return box;
    }

    const ul = document.createElement("ul");
    ul.className = "outlier-list";
    for (const r of items) {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = r.url || `https://www.instagram.com/reel/${encodeURIComponent(r.reelId)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = r.note ? r.note.slice(0, 32) : r.reelId;

      const meta = document.createElement("span");
      meta.textContent = `${r.score}/5 · ${formatNumber(r.metrics[metricKey])} ${metricKey}`;
      li.append(link, meta);
      ul.appendChild(li);
    }
    box.appendChild(ul);
    return box;
  }

  function renderMatchSummary(matchData) {
    if (!isRevealed) {
      els.matchSection.hidden = true;
      return;
    }

    els.matchSection.hidden = false;
    els.matchBody.innerHTML = "";

    if (!matchData.ready) {
      els.primaryMetricLabel.textContent = "Needs more captured metrics";
      const msg = document.createElement("p");
      msg.className = "section-sub";
      msg.textContent = "Rate at least 3 reels that have captured views or likes to calculate your match summary.";
      els.matchBody.appendChild(msg);
      return;
    }

    els.primaryMetricLabel.textContent = `Primary metric: ${
      matchData.metricKey === "views" ? "Views" : "Likes"
    }`;

    const grid = document.createElement("div");
    grid.className = "match-grid";

    const overlapBox = document.createElement("div");
    overlapBox.className = "stat-box";
    overlapBox.innerHTML = `
      <span class="stat-label">Top-3 overlap</span>
      <span class="stat-value">${matchData.top3Overlap} of 3</span>
      <span class="stat-sub">Your top 3 vs. top 3 by ${matchData.metricKey}</span>
    `;

    const agreeBox = document.createElement("div");
    agreeBox.className = "stat-box";
    agreeBox.innerHTML = `
      <span class="stat-label">Rank agreement</span>
      <span class="stat-value">${matchData.pct}%</span>
      <span class="stat-sub">${matchData.label}</span>
    `;

    grid.append(overlapBox, agreeBox);
    els.matchBody.appendChild(grid);

    const outliers = document.createElement("div");
    outliers.className = "outliers-grid";
    outliers.style.marginTop = "12px";
    outliers.append(
      renderOutlierList("Hidden gems (rated 4–5, bottom half)", matchData.hiddenGems, matchData.metricKey),
      renderOutlierList("Numbers over quality (top half, rated 1–2)", matchData.numbersOverQuality, matchData.metricKey)
    );
    els.matchBody.appendChild(outliers);
  }

  function renderTagInsights() {
    if (ratedReels.length < 3) {
      els.insightsSection.hidden = true;
      return;
    }

    els.insightsSection.hidden = false;
    els.insightsBars.innerHTML = "";

    const highRated = ratedReels.filter((r) => r.score >= 4);
    const counts = new Map();
    for (const r of highRated) {
      for (const tag of r.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (sorted.length === 0) {
      els.insightsSummary.textContent = "Tag your 4–5 rated reels to see what qualities stand out.";
      return;
    }

    const maxCount = sorted[0][1];
    if (sorted.length >= 2) {
      els.insightsSummary.textContent = `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]} and ${sorted[1][0]}.`;
    } else {
      els.insightsSummary.textContent = `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]}.`;
    }

    for (const [tag, count] of sorted) {
      const row = document.createElement("div");
      row.className = "bar-row";

      const label = document.createElement("span");
      label.className = "bar-label";
      label.textContent = tag;

      const track = document.createElement("div");
      track.className = "bar-track";
      const fill = document.createElement("div");
      fill.className = "bar-fill";
      fill.style.width = `${Math.round((count / maxCount) * 100)}%`;
      track.appendChild(fill);

      const num = document.createElement("span");
      num.className = "bar-count";
      num.textContent = String(count);

      row.append(label, track, num);
      els.insightsBars.appendChild(row);
    }
  }

  function render() {
    renderProfileSelect();

    if (!currentUsername) {
      els.profileHeading.textContent = "No profiles yet";
      els.profileCounts.textContent = "0 rated of 0 seen";
      els.emptyState.hidden = false;
      els.rankingSection.hidden = true;
      els.matchSection.hidden = true;
      els.insightsSection.hidden = true;
      els.copyBtn.disabled = true;
      els.csvBtn.disabled = true;
      els.clearBtn.disabled = true;
      return;
    }

    els.profileHeading.textContent = `@${currentUsername}`;
    els.profileCounts.textContent = `${ratedReels.length} rated of ${totalSeen} seen`;

    const hasRated = ratedReels.length > 0;
    els.emptyState.hidden = hasRated;
    els.rankingSection.hidden = !hasRated;
    els.copyBtn.disabled = !hasRated;
    els.csvBtn.disabled = !hasRated;
    els.clearBtn.disabled = totalSeen === 0;

    if (!hasRated) {
      els.matchSection.hidden = true;
      els.insightsSection.hidden = true;
      return;
    }

    const matchData = computeMatchData();
    renderRanking(matchData);
    renderMatchSummary(matchData);
    renderTagInsights();
  }

  async function loadProfile(username) {
    allProfiles = await Storage.listProfiles();

    const params = new URLSearchParams(location.search);
    const paramUser = params.get("profile");
    let target = username || paramUser;

    if (!target || !allProfiles.some((p) => p.username === target)) {
      if (paramUser && !username) {
        target = paramUser;
      } else {
        target = allProfiles[0] ? allProfiles[0].username : null;
      }
    }

    currentUsername = target;
    isRevealed = false;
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
    els.clearBtn.textContent = "Clear this profile's data";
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
      lines.push(`${idx + 1}. ${r.score}/5${tags ? ` [${tags}]` : ""}${note} (${url})`);
    });

    if (ratedReels.length >= 3) {
      const highRated = ratedReels.filter((r) => r.score >= 4);
      const counts = new Map();
      for (const r of highRated) {
        for (const t of r.tags || []) counts.set(t, (counts.get(t) || 0) + 1);
      }
      const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
      if (sorted.length > 0) {
        lines.push("", "## What works (4–5 rated)", sorted.map(([t, c]) => `- ${t}: ${c}`).join("\n"));
      }
    }

    if (isRevealed) {
      const matchData = computeMatchData();
      if (matchData.ready) {
        lines.push(
          "",
          "## Match summary",
          `- Primary metric: ${matchData.metricKey}`,
          `- Top-3 overlap: ${matchData.top3Overlap} of 3`,
          `- Rank agreement: ${matchData.pct}% (${matchData.label})`
        );
      }
    }

    return lines.join("\n");
  }

  function setupEvents() {
    els.profileSelect.addEventListener("change", () => {
      const nextUser = els.profileSelect.value;
      const url = new URL(location.href);
      url.searchParams.set("profile", nextUser);
      history.replaceState(null, "", url.toString());
      loadProfile(nextUser);
    });

    els.revealBtn.addEventListener("click", () => {
      isRevealed = !isRevealed;
      render();
    });

    els.copyBtn.addEventListener("click", async () => {
      try {
        await navigator.clipboard.writeText(buildTextReport());
        showBanner("Copied report to clipboard.", "success");
      } catch (_err) {
        showBanner("Could not copy to clipboard.", "error");
      }
    });

    els.csvBtn.addEventListener("click", () => {
      const header = ["rank", "reelUrl", "score", "tags", "note", "views", "likes", "comments"];
      const rows = [header.join(",")];
      ratedReels.forEach((r, idx) => {
        const m = r.metrics || {};
        const url = r.url || `https://www.instagram.com/reel/${r.reelId}/`;
        rows.push([
          idx + 1,
          csvEscape(url),
          r.score,
          csvEscape((r.tags || []).join("; ")),
          csvEscape(r.note || ""),
          m.views ?? "",
          m.likes ?? "",
          m.comments ?? ""
        ].join(","));
      });
      downloadBlob(rows.join("\n"), `blindreel-${currentUsername}.csv`, "text/csv;charset=utf-8");
    });

    els.backupBtn.addEventListener("click", async () => {
      const data = await Storage.exportAll();
      const dateStr = new Date().toISOString().slice(0, 10);
      downloadBlob(JSON.stringify(data, null, 2), `blindreel-backup-${dateStr}.json`, "application/json");
      showBanner("Backup downloaded.", "success");
    });

    els.importBtn.addEventListener("click", () => {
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

    els.clearBtn.addEventListener("click", async () => {
      if (!currentUsername) return;
      if (!confirmingClear) {
        confirmingClear = true;
        els.clearBtn.textContent = "Confirm clear?";
        els.clearBtn.classList.add("is-confirming");
        els.cancelClearBtn.hidden = false;
        return;
      }
      await Storage.clearProfile(currentUsername);
      resetClearConfirm();
      await loadProfile(null);
      showBanner("Profile data cleared.", "success");
    });

    els.cancelClearBtn.addEventListener("click", resetClearConfirm);
  }

  setupEvents();
  loadProfile(null);
})();
