(() => {
  "use strict";

  const Design = window.BlindReelDesign;

  function icon(name, size = 14) {
    return Design ? Design.iconHtml(name, size) : "";
  }

  function formatNumber(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString();
  }

  function formatShortDate(ts) {
    if (!ts) return "";
    return new Date(ts).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  }

  function formatReelLabel(reel) {
    if (reel.caption) return reel.caption;
    const d = formatShortDate(reel.updatedAt || reel.createdAt);
    return d ? `Reel · ${d}` : `Reel · ${reel.reelId.slice(0, 8)}`;
  }

  function formatRatedSub(reel) {
    const d = formatShortDate(reel.updatedAt || reel.createdAt);
    return d ? `Rated ${d}` : "";
  }

  const REPORT_VIEW_CSS = `
    .brv-stack {
      display: flex;
      flex-direction: column;
      gap: 16px;
    }

    .brv-summary-grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 12px;
    }

    .brv-stat-tile,
    .brv-card {
      background: var(--surface);
      border-radius: var(--radius-card);
      padding: 16px;
    }

    .brv-stat-tile {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .brv-stat-label {
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--label-2);
    }

    .brv-stat-num {
      font-size: 34px;
      font-weight: 600;
      line-height: 1.15;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }

    .brv-section-card {
      display: flex;
      flex-direction: column;
      gap: 12px;
    }

    .brv-section-header {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .brv-section-title {
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .brv-section-sub {
      font-size: 13px;
      color: var(--label-2);
    }

    .brv-segmented {
      display: inline-flex;
      background: var(--surface-2);
      border-radius: var(--radius-control);
      padding: 2px;
      gap: 2px;
    }

    .brv-seg-btn {
      appearance: none;
      background: transparent;
      border: none;
      color: var(--label-2);
      font-size: 13px;
      font-weight: 500;
      font-family: inherit;
      padding: 4px 10px;
      border-radius: 8px;
      cursor: pointer;
    }

    .brv-seg-btn.is-active {
      background: var(--surface);
      color: var(--label);
      font-weight: 600;
      box-shadow: 0 1px 2px rgba(0, 0, 0, 0.08);
    }

    .brv-table-wrap {
      overflow-x: auto;
      border-radius: var(--radius-row);
    }

    .brv-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 13px;
    }

    .brv-table thead th {
      position: sticky;
      top: 0;
      background: var(--surface);
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.03em;
      color: var(--label-2);
      text-align: left;
      padding: 10px 8px;
      border-bottom: 1px solid var(--separator);
      white-space: nowrap;
    }

    .brv-table tbody tr {
      height: 52px;
    }

    .brv-table tbody td {
      padding: 6px 8px;
      border-bottom: 1px solid var(--separator);
      vertical-align: middle;
    }

    .brv-table tbody tr:last-child td {
      border-bottom: none;
    }

    .brv-table .num {
      text-align: right;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .brv-reel-cell {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 180px;
      max-width: 260px;
    }

    .brv-thumb {
      width: 40px;
      height: 40px;
      border-radius: 8px;
      object-fit: cover;
      flex-shrink: 0;
      background: var(--surface-2);
    }

    .brv-thumb-fallback {
      width: 40px;
      height: 40px;
      border-radius: 8px;
      flex-shrink: 0;
      background: var(--surface-2);
      color: var(--label-3);
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .brv-reel-text {
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 1px;
    }

    .brv-reel-link {
      color: var(--label);
      font-weight: 500;
      text-decoration: none;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      display: block;
    }

    .brv-reel-link:hover {
      color: var(--accent);
    }

    .brv-reel-sub {
      font-size: 11px;
      color: var(--label-2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .brv-tag-list {
      display: flex;
      flex-wrap: wrap;
      gap: 4px;
    }

    .brv-tag-chip {
      font-size: 11px;
      font-weight: 500;
      color: var(--label-2);
      border: 1px solid var(--separator);
      border-radius: var(--radius-pill);
      padding: 2px 7px;
      white-space: nowrap;
    }

    .brv-match-glyph {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 600;
      white-space: nowrap;
    }

    .brv-match-ok { color: var(--green-ink); }
    .brv-match-shift { color: var(--orange-ink); }

    .brv-row-actions {
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }

    .brv-open-link {
      font-size: 13px;
      font-weight: 500;
      color: var(--accent);
      text-decoration: none;
      display: inline-flex;
      align-items: center;
      gap: 2px;
      white-space: nowrap;
    }

    .brv-move-btn {
      background: var(--surface-2);
      color: var(--label);
      border: none;
      border-radius: 8px;
      padding: 4px 8px;
      font-size: 11px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
    }

    .brv-grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(250px, 1fr));
      gap: 12px;
    }

    .brv-inset-box {
      background: var(--surface-2);
      border-radius: var(--radius-row);
      padding: 12px 16px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .brv-inset-box h3 {
      font-size: 13px;
      font-weight: 600;
    }

    .brv-inset-list {
      list-style: none;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 13px;
    }

    .brv-inset-list li {
      display: flex;
      justify-content: space-between;
      gap: 8px;
      color: var(--label-2);
      font-variant-numeric: tabular-nums;
    }

    .brv-inset-list a {
      color: var(--label);
      font-weight: 500;
      text-decoration: none;
    }

    .brv-inset-list a:hover {
      color: var(--accent);
    }

    .brv-bars-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }

    .brv-bar-row {
      display: flex;
      align-items: center;
      gap: 12px;
      font-size: 13px;
    }

    .brv-bar-label {
      width: 96px;
      font-weight: 500;
      flex-shrink: 0;
    }

    .brv-bar-track {
      flex: 1;
      height: 6px;
      background: var(--surface-2);
      border-radius: var(--radius-pill);
      overflow: hidden;
    }

    .brv-bar-fill {
      height: 100%;
      background: var(--accent);
      border-radius: var(--radius-pill);
    }

    .brv-bar-val {
      min-width: 84px;
      text-align: right;
      color: var(--label-2);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    .brv-footnote {
      font-size: 13px;
      color: var(--label-2);
      padding: 0 4px;
      font-variant-numeric: tabular-nums;
    }
  `;

  function buildThumbNode(reel) {
    if (reel.thumbUrl) {
      const img = document.createElement("img");
      img.className = "brv-thumb";
      img.src = reel.thumbUrl;
      img.alt = "";
      img.loading = "lazy";
      img.addEventListener("error", () => {
        const placeholder = document.createElement("span");
        placeholder.className = "brv-thumb-fallback";
        placeholder.innerHTML = icon("eyeOff", 16);
        img.replaceWith(placeholder);
      });
      return img;
    }
    const placeholder = document.createElement("span");
    placeholder.className = "brv-thumb-fallback";
    placeholder.innerHTML = icon("eyeOff", 16);
    return placeholder;
  }

  function renderBarRow(labelText, pct, rightValue) {
    const row = document.createElement("div");
    row.className = "brv-bar-row";

    const label = document.createElement("span");
    label.className = "brv-bar-label";
    label.textContent = labelText;

    const track = document.createElement("div");
    track.className = "brv-bar-track";
    const fill = document.createElement("div");
    fill.className = "brv-bar-fill";
    fill.style.width = `${pct <= 0 ? 0 : Math.max(4, Math.min(100, pct))}%`;
    track.appendChild(fill);

    const val = document.createElement("span");
    val.className = "brv-bar-val";
    val.textContent = rightValue;

    row.append(label, track, val);
    return row;
  }

  function renderOutlierBox(title, items, metricKey) {
    const box = document.createElement("div");
    box.className = "brv-inset-box";

    const h3 = document.createElement("h3");
    h3.textContent = title;
    box.appendChild(h3);

    if (!items || items.length === 0) {
      const empty = document.createElement("p");
      empty.className = "brv-section-sub";
      empty.textContent = "None found.";
      box.appendChild(empty);
      return box;
    }

    const ul = document.createElement("ul");
    ul.className = "brv-inset-list";
    for (const r of items) {
      const li = document.createElement("li");
      const link = document.createElement("a");
      link.href = r.url || `https://www.instagram.com/reel/${encodeURIComponent(r.reelId)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = formatReelLabel(r).slice(0, 34);
      link.title = r.reelId;

      const meta = document.createElement("span");
      meta.textContent = `${r.score}/5 · ${formatNumber(r.metrics[metricKey])} ${metricKey}`;
      li.append(link, meta);
      ul.appendChild(li);
    }
    box.appendChild(ul);
    return box;
  }

  function getSortedReels(ratedReels, analysis, isRevealed, sortMode) {
    if (!isRevealed || sortMode === "score" || !analysis.ready) {
      return [...ratedReels].sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    }
    const key = analysis.metricKey;
    return [...ratedReels].sort((a, b) => {
      const av = typeof a.metrics?.[key] === "number" ? a.metrics[key] : -1;
      const bv = typeof b.metrics?.[key] === "number" ? b.metrics[key] : -1;
      return bv - av || b.score - a.score;
    });
  }

  function renderReportBody(container, opts) {
    const {
      username,
      ratedReels,
      analysis,
      isRevealed,
      sortMode,
      onSortChange,
      onMoveReel
    } = opts;

    container.innerHTML = "";
    const stack = document.createElement("div");
    stack.className = "brv-stack";

    // 1. Summary stat tiles
    const summaryGrid = document.createElement("section");
    summaryGrid.className = "brv-summary-grid";

    const ratedTile = document.createElement("div");
    ratedTile.className = "brv-stat-tile";
    ratedTile.innerHTML = `<span class="brv-stat-label">Reels rated</span><span class="brv-stat-num">${ratedReels.length}</span>`;
    summaryGrid.appendChild(ratedTile);

    if (isRevealed && analysis.ready) {
      const accTile = document.createElement("div");
      accTile.className = "brv-stat-tile";
      accTile.innerHTML = `<span class="brv-stat-label">Accuracy</span><span class="brv-stat-num">${analysis.rankAgreement}%</span>`;

      const hitTile = document.createElement("div");
      hitTile.className = "brv-stat-tile";
      const hitVal = analysis.hitRate.highHitPct !== null ? `${analysis.hitRate.highHitPct}%` : "—";
      hitTile.innerHTML = `<span class="brv-stat-label">Hit rate</span><span class="brv-stat-num">${hitVal}</span>`;

      summaryGrid.append(accTile, hitTile);
    }
    stack.appendChild(summaryGrid);

    // 2. Ranking / comparison table card
    const tableCard = document.createElement("section");
    tableCard.className = "brv-card brv-section-card";

    const header = document.createElement("div");
    header.className = "brv-section-header";

    const headText = document.createElement("div");
    const h2 = document.createElement("h2");
    h2.className = "brv-section-title";
    h2.textContent = "Ranking";
    const sub = document.createElement("p");
    sub.className = "brv-section-sub";
    sub.textContent = isRevealed
      ? "Blind ratings compared against captured post performance."
      : "Ordered by your blind score before seeing any numbers.";
    headText.append(h2, sub);
    header.appendChild(headText);

    // B2: Sort control visible only after Reveal; default "By performance" first
    if (isRevealed && analysis.ready) {
      const sortSeg = document.createElement("div");
      sortSeg.className = "brv-segmented";
      sortSeg.setAttribute("role", "group");
      sortSeg.setAttribute("aria-label", "Sort ranking");

      const perfBtn = document.createElement("button");
      perfBtn.type = "button";
      perfBtn.className = `brv-seg-btn${sortMode === "perf" ? " is-active" : ""}`;
      perfBtn.setAttribute("aria-pressed", String(sortMode === "perf"));
      perfBtn.textContent = "By performance";
      perfBtn.addEventListener("click", () => onSortChange && onSortChange("perf"));

      const scoreBtn = document.createElement("button");
      scoreBtn.type = "button";
      scoreBtn.className = `brv-seg-btn${sortMode === "score" ? " is-active" : ""}`;
      scoreBtn.setAttribute("aria-pressed", String(sortMode === "score"));
      scoreBtn.textContent = "By your score";
      scoreBtn.addEventListener("click", () => onSortChange && onSortChange("score"));

      sortSeg.append(perfBtn, scoreBtn);
      header.appendChild(sortSeg);
    }
    tableCard.appendChild(header);

    const tableWrap = document.createElement("div");
    tableWrap.className = "brv-table-wrap";
    const table = document.createElement("table");
    table.className = "brv-table";

    const thead = document.createElement("thead");
    thead.innerHTML = `
      <tr>
        <th class="num">#</th>
        <th>Reel</th>
        <th>Score</th>
        <th>Tags</th>
        ${isRevealed ? `
          <th class="num">Views</th>
          <th class="num">Likes</th>
          <th class="num">Comments</th>
          <th class="num">Perf #</th>
          <th>vs your score</th>
        ` : ""}
        <th class="num"></th>
      </tr>
    `;

    const scoreOrder = [...ratedReels].sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    const yourRankMap = new Map();
    scoreOrder.forEach((r, idx) => yourRankMap.set(r.reelId, idx + 1));

    const rows = getSortedReels(ratedReels, analysis, isRevealed, sortMode);
    const tbody = document.createElement("tbody");

    for (const reel of rows) {
      const tr = document.createElement("tr");
      const m = reel.metrics || {};

      const rankTd = document.createElement("td");
      rankTd.className = "num";
      rankTd.textContent = `#${yourRankMap.get(reel.reelId)}`;

      const labelTd = document.createElement("td");
      const cell = document.createElement("div");
      cell.className = "brv-reel-cell";
      cell.appendChild(buildThumbNode(reel));

      const textCol = document.createElement("div");
      textCol.className = "brv-reel-text";
      const link = document.createElement("a");
      link.className = "brv-reel-link";
      link.href = reel.url || `https://www.instagram.com/reel/${encodeURIComponent(reel.reelId)}/`;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = formatReelLabel(reel);
      link.title = reel.reelId;
      textCol.appendChild(link);

      const ratedStr = formatRatedSub(reel);
      const subText = reel.note ? `${ratedStr} · ${reel.note}` : ratedStr;
      if (subText) {
        const subEl = document.createElement("span");
        subEl.className = "brv-reel-sub";
        subEl.textContent = subText;
        textCol.appendChild(subEl);
      }
      cell.appendChild(textCol);
      labelTd.appendChild(cell);

      const scoreTd = document.createElement("td");
      const scoreChip = document.createElement("span");
      scoreChip.className = `grade-chip grade-${reel.score}`;
      scoreChip.textContent = `${reel.score}/5`;
      scoreTd.appendChild(scoreChip);

      const tagsTd = document.createElement("td");
      const tagWrap = document.createElement("div");
      tagWrap.className = "brv-tag-list";
      for (const t of reel.tags || []) {
        const chip = document.createElement("span");
        chip.className = "brv-tag-chip";
        chip.textContent = t;
        tagWrap.appendChild(chip);
      }
      tagsTd.appendChild(tagWrap);

      tr.append(rankTd, labelTd, scoreTd, tagsTd);

      if (isRevealed) {
        const matchInfo = analysis.ready ? analysis.matchMap.get(reel.reelId) : null;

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
        perfTd.textContent = matchInfo ? `#${matchInfo.perfRank}` : "—";

        const vsTd = document.createElement("td");
        if (matchInfo) {
          const glyphName =
            matchInfo.key === "beat" ? "arrowUp" :
            matchInfo.key === "below" ? "arrowDown" : "check";
          const cls = matchInfo.key === "inline" ? "brv-match-ok" : "brv-match-shift";
          vsTd.innerHTML = `<span class="brv-match-glyph ${cls}">${icon(glyphName, 14)}<span>${matchInfo.label}</span></span>`;
        } else {
          vsTd.textContent = "—";
        }

        tr.append(viewsTd, likesTd, commentsTd, perfTd, vsTd);
      }

      const actionsTd = document.createElement("td");
      actionsTd.className = "num";
      const actionWrap = document.createElement("div");
      actionWrap.className = "brv-row-actions";

      if (username === "_unassigned" && typeof onMoveReel === "function") {
        const moveBtn = document.createElement("button");
        moveBtn.type = "button";
        moveBtn.className = "brv-move-btn";
        moveBtn.textContent = "Move…";
        moveBtn.addEventListener("click", () => onMoveReel(reel));
        actionWrap.appendChild(moveBtn);
      }

      const openLink = document.createElement("a");
      openLink.className = "brv-open-link";
      openLink.href = reel.url || `https://www.instagram.com/reel/${encodeURIComponent(reel.reelId)}/`;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      openLink.innerHTML = `<span>Open</span>${icon("chevronRight", 13)}`;
      actionWrap.appendChild(openLink);

      actionsTd.appendChild(actionWrap);
      tr.appendChild(actionsTd);
      tbody.appendChild(tr);
    }

    table.append(thead, tbody);
    tableWrap.appendChild(table);
    tableCard.appendChild(tableWrap);
    stack.appendChild(tableCard);

    // 3. Reviewer accuracy & Performance breakdown (revealed + ready)
    if (isRevealed && analysis.ready) {
      const accCard = document.createElement("section");
      accCard.className = "brv-card brv-section-card";
      accCard.innerHTML = `
        <div>
          <h2 class="brv-section-title">Reviewer accuracy</h2>
          <p class="brv-section-sub">Primary metric: ${
            analysis.metricKey === "views" ? "Views" : "Likes"
          } — ${analysis.verdictSentence}</p>
        </div>
      `;
      const outGrid = document.createElement("div");
      outGrid.className = "brv-grid-2";
      outGrid.append(
        renderOutlierBox("Beat your score", analysis.beatYourScore, analysis.metricKey),
        renderOutlierBox("Below your score", analysis.belowYourScore, analysis.metricKey)
      );
      accCard.appendChild(outGrid);
      stack.appendChild(accCard);

      const breakCard = document.createElement("section");
      breakCard.className = "brv-card brv-section-card";
      breakCard.innerHTML = `<h2 class="brv-section-title">Performance breakdown</h2>`;
      const breakGrid = document.createElement("div");
      breakGrid.className = "brv-grid-2";

      const tierBox = document.createElement("div");
      tierBox.className = "brv-inset-box";
      tierBox.innerHTML = `<h3>Score-tier performance (median ${analysis.metricKey})</h3>`;
      const tierBars = document.createElement("div");
      tierBars.className = "brv-bars-list";
      const maxTier = Math.max(1, ...analysis.tierPerformance.map((t) => t.median || 0));
      for (const tier of analysis.tierPerformance) {
        const pct = tier.median ? Math.round((tier.median / maxTier) * 100) : 0;
        tierBars.appendChild(renderBarRow(`${tier.label} (${tier.count})`, pct, formatNumber(tier.median)));
      }
      tierBox.appendChild(tierBars);

      const tagBox = document.createElement("div");
      tagBox.className = "brv-inset-box";
      tagBox.innerHTML = `<h3>Tag performance (≥2 reels)</h3>`;
      if (analysis.tagPerformance.length === 0) {
        const empty = document.createElement("p");
        empty.className = "brv-section-sub";
        empty.textContent = "Need at least 2 rated reels with the same tag and metrics.";
        tagBox.appendChild(empty);
      } else {
        const tagBars = document.createElement("div");
        tagBars.className = "brv-bars-list";
        const maxRatio = Math.max(1, ...analysis.tagPerformance.map((tp) => tp.ratio));
        for (const tp of analysis.tagPerformance) {
          const pct = Math.round((tp.ratio / maxRatio) * 100);
          tagBars.appendChild(renderBarRow(`${tp.tag} (${tp.count})`, pct, `${tp.ratio}x median`));
        }
        tagBox.appendChild(tagBars);
      }

      breakGrid.append(tierBox, tagBox);
      breakCard.appendChild(breakGrid);
      stack.appendChild(breakCard);
    }

    // 4. What works (tag insights)
    if (ratedReels.length >= 3) {
      const highRated = ratedReels.filter((r) => r.score >= 4);
      const counts = new Map();
      for (const r of highRated) {
        for (const tag of r.tags || []) {
          counts.set(tag, (counts.get(tag) || 0) + 1);
        }
      }
      const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
      if (sorted.length > 0) {
        const insCard = document.createElement("section");
        insCard.className = "brv-card brv-section-card";
        const summary = sorted.length >= 2
          ? `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]} and ${sorted[1][0]}.`
          : `Your top-rated reels (4–5) most often stood out for ${sorted[0][0]}.`;
        insCard.innerHTML = `
          <div>
            <h2 class="brv-section-title">What works</h2>
            <p class="brv-section-sub">${summary}</p>
          </div>
        `;
        const bars = document.createElement("div");
        bars.className = "brv-bars-list";
        const maxCount = sorted[0][1];
        for (const [tag, count] of sorted) {
          bars.appendChild(renderBarRow(tag, Math.round((count / maxCount) * 100), String(count)));
        }
        insCard.appendChild(bars);
        stack.appendChild(insCard);
      }
    }

    // 5. Coverage footnote
    const cov = analysis.coverage;
    const lowCoverage = cov.views < Math.ceil(cov.total / 2);
    const foot = document.createElement("p");
    foot.className = "brv-footnote";
    foot.textContent = `Views ${cov.views}/${cov.total} · Likes ${cov.likes}/${cov.total}${
      lowCoverage ? " — Open the profile's Reels tab and scroll so view counts are captured." : ""
    }`;
    stack.appendChild(foot);

    container.appendChild(stack);
  }

  window.BlindReelReportView = {
    REPORT_VIEW_CSS,
    formatNumber,
    formatReelLabel,
    renderReportBody
  };
})();
