(() => {
  "use strict";

  const Storage = window.BlindReelStorage;
  const Analysis = window.BlindReelAnalysis;
  const Design = window.BlindReelDesign;

  const els = {
    profilePillBtn: document.getElementById("profile-pill-btn"),
    profilePillLabel: document.getElementById("profile-pill-label"),
    profileMenu: document.getElementById("profile-menu"),
    profileHeading: document.getElementById("profile-heading"),
    profileCounts: document.getElementById("profile-counts"),
    coverageLine: document.getElementById("coverage-line"),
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
    emptyStateText: document.getElementById("empty-state-text"),
    summaryTiles: document.getElementById("summary-tiles"),
    tileRated: document.getElementById("tile-rated"),
    tileAccuracyWrap: document.getElementById("tile-accuracy-wrap"),
    tileAccuracy: document.getElementById("tile-accuracy"),
    tileHitWrap: document.getElementById("tile-hit-wrap"),
    tileHit: document.getElementById("tile-hit"),
    rankingSection: document.getElementById("ranking-section"),
    rankingSub: document.getElementById("ranking-sub"),
    sortToggle: document.getElementById("sort-toggle"),
    sortScoreBtn: document.getElementById("sort-score-btn"),
    sortPerfBtn: document.getElementById("sort-perf-btn"),
    comparisonTbody: document.getElementById("comparison-tbody"),
    matchSection: document.getElementById("match-section"),
    primaryMetricLabel: document.getElementById("primary-metric-label"),
    matchBody: document.getElementById("match-body"),
    perfBreakdownSection: document.getElementById("perf-breakdown-section"),
    perfBreakdownBody: document.getElementById("perf-breakdown-body"),
    insightsSection: document.getElementById("insights-section"),
    insightsSummary: document.getElementById("insights-summary"),
    insightsBars: document.getElementById("insights-bars")
  };

  let currentUsername = null;
  let visibleProfiles = [];
  let ratedReels = [];
  let totalSeen = 0;
  let isRevealed = false;
  let sortMode = "score";
  let confirmingClear = false;
  let bannerTimer = null;

  function icon(name, size = 15) {
    return Design ? Design.iconHtml(name, size) : "";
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

  function formatNumber(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString();
  }

  function formatReelLabel(reel) {
    if (reel.caption) return reel.caption;
    const ts = reel.updatedAt || reel.createdAt;
    if (ts) {
      const d = new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
      return `Reel · ${d}`;
    }
    return `Reel · ${reel.reelId.slice(0, 8)}`;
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

  function getYourRankMap() {
    const map = new Map();
    ratedReels.forEach((r, idx) => map.set(r.reelId, idx + 1));
    return map;
  }

  function getSortedForDisplay(analysis) {
    if (!isRevealed || sortMode === "score" || !analysis.ready) {
      return ratedReels;
    }
    const key = analysis.metricKey;
    return [...ratedReels].sort((a, b) => {
      const av = typeof a.metrics?.[key] === "number" ? a.metrics[key] : -1;
      const bv = typeof b.metrics?.[key] === "number" ? b.metrics[key] : -1;
      return bv - av || b.score - a.score;
    });
  }

  function renderTable(analysis) {
    els.modeBlindBtn.classList.toggle("is-active", !isRevealed);
    els.modeBlindBtn.setAttribute("aria-pressed", String(!isRevealed));
    els.modeRevealedBtn.classList.toggle("is-active", isRevealed);
    els.modeRevealedBtn.setAttribute("aria-pressed", String(isRevealed));

    els.rankingSub.textContent = isRevealed
      ? "Blind ratings compared against captured post performance."
      : "Ordered by your blind score before seeing any numbers.";

    els.sortToggle.hidden = !isRevealed || !analysis.ready;
    els.sortScoreBtn.classList.toggle("is-active", sortMode === "score");
    els.sortScoreBtn.setAttribute("aria-pressed", String(sortMode === "score"));
    els.sortPerfBtn.classList.toggle("is-active", sortMode === "perf");
    els.sortPerfBtn.setAttribute("aria-pressed", String(sortMode === "perf"));

    document.querySelectorAll(".col-revealed").forEach((th) => {
      th.hidden = !isRevealed;
    });

    els.comparisonTbody.innerHTML = "";
    const yourRankMap = getYourRankMap();
    const rows = getSortedForDisplay(analysis);

    for (const reel of rows) {
      const tr = document.createElement("tr");
      const yourRank = yourRankMap.get(reel.reelId);
      const m = reel.metrics || {};

      const rankTd = document.createElement("td");
      rankTd.className = "num";
      rankTd.textContent = `#${yourRank}`;

      const labelTd = document.createElement("td");
      const link = document.createElement("a");
      link.className = "table-reel-link";
      link.href = reel.url || `https://www.instagram.com/reel/${encodeURIComponent(reel.reelId)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = formatReelLabel(reel);
      link.title = reel.reelId;
      labelTd.appendChild(link);
      if (reel.note) {
        const noteSub = document.createElement("div");
        noteSub.className = "reel-note-sub";
        noteSub.textContent = reel.note;
        labelTd.appendChild(noteSub);
      }

      const scoreTd = document.createElement("td");
      const scoreChip = document.createElement("span");
      scoreChip.className = `grade-chip grade-${reel.score}`;
      scoreChip.textContent = `${reel.score}/5`;
      scoreTd.appendChild(scoreChip);

      const tagsTd = document.createElement("td");
      const tagWrap = document.createElement("div");
      tagWrap.className = "tag-list";
      for (const t of reel.tags || []) {
        const chip = document.createElement("span");
        chip.className = "tag-chip";
        chip.textContent = t;
        tagWrap.appendChild(chip);
      }
      tagsTd.appendChild(tagWrap);

      tr.append(rankTd, labelTd, scoreTd, tagsTd);

      if (isRevealed) {
        const perfRank = analysis.ready ? analysis.perfRankMap.get(reel.reelId) : null;

        const viewsTd = document.createElement("td");
        viewsTd.className = "num";
        viewsTd.textContent = formatNumber(m.views);

        const likesTd = document.createElement("td");
        likesTd.className = "num";
        likesTd.textContent = m.likesApprox && typeof m.likes === "number"
          ? `~${formatNumber(m.likes)}`
          : formatNumber(m.likes);

        const commentsTd = document.createElement("td");
        commentsTd.className = "num";
        commentsTd.textContent = formatNumber(m.comments);

        const perfTd = document.createElement("td");
        perfTd.className = "num";
        perfTd.textContent = perfRank ? `#${perfRank}` : "—";

        const matchTd = document.createElement("td");
        if (analysis.ready && typeof m[analysis.metricKey] === "number") {
          const match = Analysis.classifyMatch(reel.score, m[analysis.metricKey], analysis.medianMetric);
          const glyphName = match === "underrated" ? "arrowUp" : match === "overrated" ? "arrowDown" : "check";
          const cls = match === "match" ? "match-ok" : "match-shift";
          const labelText = match === "underrated" ? "Underrated" : match === "overrated" ? "Overrated" : "Matches";
          matchTd.innerHTML = `<span class="match-glyph ${cls}">${icon(glyphName, 14)}<span>${labelText}</span></span>`;
        } else {
          matchTd.textContent = "—";
        }

        tr.append(viewsTd, likesTd, commentsTd, perfTd, matchTd);
      }

      const actionsTd = document.createElement("td");
      actionsTd.className = "num";
      const actionWrap = document.createElement("div");
      actionWrap.className = "row-actions";

      if (currentUsername === "_unassigned") {
        const moveBtn = document.createElement("button");
        moveBtn.type = "button";
        moveBtn.className = "move-btn";
        moveBtn.textContent = "Move…";
        moveBtn.addEventListener("click", async () => {
          const target = window.prompt("Enter Instagram username to move this reel to (without @):");
          if (!target) return;
          const ok = await Storage.moveReel("_unassigned", reel.reelId, target);
          if (ok) {
            showBanner(`Moved reel to @${target.trim().replace(/^@/, "")}.`, "success");
            await loadProfile(currentUsername);
          }
        });
        actionWrap.appendChild(moveBtn);
      }

      const openLink = document.createElement("a");
      openLink.className = "open-link";
      openLink.href = reel.url || `https://www.instagram.com/reel/${encodeURIComponent(reel.reelId)}/`;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.innerHTML = `<span>Open</span>${icon("chevronRight", 13)}`;
      actionWrap.appendChild(openLink);

      actionsTd.appendChild(actionWrap);
      tr.appendChild(actionsTd);

      els.comparisonTbody.appendChild(tr);
    }
  }

  function renderSummaryTiles(analysis) {
    els.summaryTiles.hidden = false;
    els.tileRated.textContent = String(ratedReels.length);

    if (isRevealed && analysis.ready) {
      els.tileAccuracyWrap.hidden = false;
      els.tileHitWrap.hidden = false;
      els.tileAccuracy.textContent = `${analysis.rankAgreement}%`;
      els.tileHit.textContent = analysis.hitRate.highHitPct !== null
        ? `${analysis.hitRate.highHitPct}%`
        : "—";
    } else {
      els.tileAccuracyWrap.hidden = true;
      els.tileHitWrap.hidden = true;
    }
  }

  function renderOutlierList(title, items, metricKey) {
    const box = document.createElement("div");
    box.className = "inset-box";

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
    ul.className = "inset-list";
    for (const r of items) {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = r.url || `https://www.instagram.com/reel/${encodeURIComponent(r.reelId)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = formatReelLabel(r).slice(0, 32);
      link.title = r.reelId;

      const meta = document.createElement("span");
      meta.textContent = `${r.score}/5 · ${formatNumber(r.metrics[metricKey])} ${metricKey}`;
      li.append(link, meta);
      ul.appendChild(li);
    }
    box.appendChild(ul);
    return box;
  }

  function renderBarRow(labelText, pct, rightValue) {
    const row = document.createElement("div");
    row.className = "bar-row";

    const label = document.createElement("span");
    label.className = "bar-label";
    label.textContent = labelText;

    const track = document.createElement("div");
    track.className = "bar-track";
    const fill = document.createElement("div");
    fill.className = "bar-fill";
    fill.style.width = `${Math.max(4, Math.min(100, pct))}%`;
    track.appendChild(fill);

    const val = document.createElement("span");
    val.className = "bar-val";
    val.textContent = rightValue;

    row.append(label, track, val);
    return row;
  }

  function renderMatchAndBreakdown(analysis) {
    if (!isRevealed || !analysis.ready) {
      els.matchSection.hidden = true;
      els.perfBreakdownSection.hidden = true;
      return;
    }

    els.matchSection.hidden = false;
    els.matchBody.innerHTML = "";
    els.primaryMetricLabel.textContent = `Primary metric: ${
      analysis.metricKey === "views" ? "Views" : "Likes"
    } — ${analysis.verdictSentence}`;

    els.matchBody.append(
      renderOutlierList("Hidden gems (rated 4–5, bottom half)", analysis.hiddenGems, analysis.metricKey),
      renderOutlierList("Numbers over quality (top half, rated 1–2)", analysis.numbersOverQuality, analysis.metricKey)
    );

    els.perfBreakdownSection.hidden = false;
    els.perfBreakdownBody.innerHTML = "";

    const tierBox = document.createElement("div");
    tierBox.className = "inset-box";
    tierBox.innerHTML = `<h3>Score-tier performance (median ${analysis.metricKey})</h3>`;
    const tierBars = document.createElement("div");
    tierBars.className = "bars-list";
    const maxTier = Math.max(1, ...analysis.tierPerformance.map((t) => t.median || 0));
    for (const tier of analysis.tierPerformance) {
      const pct = tier.median ? Math.round((tier.median / maxTier) * 100) : 0;
      tierBars.appendChild(renderBarRow(`${tier.label} (${tier.count})`, pct, formatNumber(tier.median)));
    }
    tierBox.appendChild(tierBars);

    const tagBox = document.createElement("div");
    tagBox.className = "inset-box";
    tagBox.innerHTML = `<h3>Tag performance (≥2 reels)</h3>`;
    if (analysis.tagPerformance.length === 0) {
      const empty = document.createElement("p");
      empty.className = "section-sub";
      empty.textContent = "Need at least 2 rated reels with the same tag and metrics.";
      tagBox.appendChild(empty);
    } else {
      const tagBars = document.createElement("div");
      tagBars.className = "bars-list";
      const maxRatio = Math.max(1, ...analysis.tagPerformance.map((tp) => tp.ratio));
      for (const tp of analysis.tagPerformance) {
        const pct = Math.round((tp.ratio / maxRatio) * 100);
        tagBars.appendChild(renderBarRow(`${tp.tag} (${tp.count})`, pct, `${tp.ratio}x median`));
      }
      tagBox.appendChild(tagBars);
    }

    els.perfBreakdownBody.append(tierBox, tagBox);
  }

  function renderTagInsights() {
    if (ratedReels.length < 3) {
      els.insightsSection.hidden = true;
      return;
    }

    const highRated = ratedReels.filter((r) => r.score >= 4);
    const counts = new Map();
    for (const r of highRated) {
      for (const tag of r.tags || []) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }

    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (sorted.length === 0) {
      els.insightsSection.hidden = true;
      return;
    }

    els.insightsSection.hidden = false;
    els.insightsBars.innerHTML = "";

    const maxCount = sorted[0][1];
    els.insightsSummary.textContent = sorted.length >= 2
      ? `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]} and ${sorted[1][0]}.`
      : `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]}.`;

    for (const [tag, count] of sorted) {
      els.insightsBars.appendChild(renderBarRow(tag, Math.round((count / maxCount) * 100), String(count)));
    }
  }

  function render() {
    renderProfileMenu();

    if (!currentUsername) {
      els.profileHeading.textContent = "No rated profiles yet";
      els.profileCounts.textContent = "0 rated of 0 seen";
      els.coverageLine.hidden = true;
      els.emptyState.hidden = false;
      els.summaryTiles.hidden = true;
      els.rankingSection.hidden = true;
      els.matchSection.hidden = true;
      els.perfBreakdownSection.hidden = true;
      els.insightsSection.hidden = true;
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
    els.rankingSection.hidden = !hasRated;
    els.revealSegmented.hidden = !hasRated;
    els.copyBtn.disabled = !hasRated;
    els.csvBtn.disabled = !hasRated;
    els.clearBtn.disabled = totalSeen === 0;

    if (!hasRated) {
      els.summaryTiles.hidden = true;
      els.coverageLine.hidden = true;
      els.matchSection.hidden = true;
      els.perfBreakdownSection.hidden = true;
      els.insightsSection.hidden = true;
      return;
    }

    const analysis = Analysis.analyzeProfile(ratedReels);
    const cov = analysis.coverage;
    const lowCoverage = cov.views < Math.ceil(cov.total / 2);
    els.coverageLine.hidden = false;
    els.coverageLine.textContent = `Views ${cov.views}/${cov.total} · Likes ${cov.likes}/${cov.total}${
      lowCoverage ? " — Open the profile's Reels tab and scroll so view counts are captured." : ""
    }`;

    renderSummaryTiles(analysis);
    renderTable(analysis);
    renderMatchAndBreakdown(analysis);
    renderTagInsights();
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
    sortMode = "score";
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
        const perfRank = analysis.perfRankMap.get(r.reelId);
        const val = r.metrics?.[analysis.metricKey];
        const match = typeof val === "number"
          ? Analysis.classifyMatch(r.score, val, analysis.medianMetric)
          : null;
        if (perfRank) perfSuffix = ` · Perf #${perfRank} (${match})`;
      }
      lines.push(`${idx + 1}. ${r.score}/5${tags ? ` [${tags}]` : ""}${note}${perfSuffix} (${url})`);
    });

    if (isRevealed && analysis.ready) {
      lines.push(
        "",
        "## Reviewer accuracy",
        `- Primary metric: ${analysis.metricKey}`,
        `- Rank agreement: ${analysis.rankAgreement}% (${analysis.agreementLabel})`,
        `- Top-3 overlap: ${analysis.top3Overlap} of 3`,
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
      render();
    });

    els.sortScoreBtn.addEventListener("click", () => {
      sortMode = "score";
      render();
    });

    els.sortPerfBtn.addEventListener("click", () => {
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
      const header = ["rank", "reelUrl", "score", "tags", "note", "views", "likes", "comments", "perfRank", "match"];
      const rows = [header.join(",")];
      ratedReels.forEach((r, idx) => {
        const m = r.metrics || {};
        const url = r.url || `https://www.instagram.com/reel/${r.reelId}/`;
        const perfRank = analysis.ready ? (analysis.perfRankMap.get(r.reelId) ?? "") : "";
        let match = "";
        if (analysis.ready && typeof m[analysis.metricKey] === "number") {
          match = Analysis.classifyMatch(r.score, m[analysis.metricKey], analysis.medianMetric);
        }
        rows.push([
          idx + 1,
          csvEscape(url),
          r.score,
          csvEscape((r.tags || []).join("; ")),
          csvEscape(r.note || ""),
          m.views ?? "",
          m.likes ?? "",
          m.comments ?? "",
          perfRank,
          match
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

  mountStaticIcons();
  setupEvents();
  loadProfile(null);
})();
