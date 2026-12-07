(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;
  const Analysis = window.BlindReelAnalysis;
  const Design = window.BlindReelDesign;
  const ReportView = window.BlindReelReportView;

  let hostEl = null;
  let shadowRoot = null;
  let isFirstMount = true;
  let keyListener = null;
  let stopThemeObs = null;
  let saveTimer = null;
  let pendingSaveJob = null;
  let statusTimer = null;
  let contextVersion = 0;

  let currentCtx = null;
  let currentBlindMode = false;
  let isCollapsed = false;
  let isCardRevealed = false;
  let sessionRevealed = false;
  let revealChangeListener = null;

  let state = {
    score: null,
    tags: [],
    note: ""
  };

  let revealData = {
    views: null,
    likes: null,
    comments: null,
    perfRank: null,
    totalRatedWithMetric: 0,
    verdict: null,
    verdictType: "match"
  };

  const RATING_STYLES = `
    ${Design ? Design.SHADOW_BASE_CSS : ""}

    :host {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483000;
    }

    .card {
      width: 244px;
      border-radius: var(--radius-card);
      padding: 12px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .card.is-entering {
      animation: br-enter 140ms var(--ease-out);
    }

    .pill {
      border-radius: var(--radius-pill);
      padding: 7px 12px;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      color: var(--label);
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      transition: transform 140ms var(--ease-out);
    }

    .pill:active {
      transform: scale(0.97);
    }

    .pill-score {
      color: var(--label-2);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    .pill-icon {
      display: inline-flex;
      color: var(--label-2);
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }

    .title {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
      color: var(--label);
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: var(--label-2);
      cursor: pointer;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: background-color 140ms var(--ease-out), transform 140ms var(--ease-out);
    }

    .icon-btn:hover {
      background: var(--surface-2);
      color: var(--label);
    }

    .icon-btn:active {
      transform: scale(0.95);
    }

    .score-group {
      display: flex;
      flex-direction: column;
      gap: 4px;
    }

    .scores {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      padding: 2px;
      gap: 2px;
      background: var(--surface-2);
      border-radius: var(--radius-control);
    }

    .score-btn {
      height: 28px;
      border: none;
      border-radius: 8px;
      background: transparent;
      color: var(--label);
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      transition: background-color 140ms var(--ease-out), color 140ms var(--ease-out), transform 140ms var(--ease-out);
    }

    .score-btn:hover:not(.is-selected) {
      background: var(--separator);
    }

    .score-btn:active {
      transform: scale(0.97);
    }

    .score-btn.is-selected {
      background: var(--accent);
      color: var(--accent-text);
    }

    .hint {
      font-size: 11px;
      color: var(--label-2);
      padding-left: 2px;
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .tag-btn {
      border: 1px solid var(--separator);
      background: transparent;
      color: var(--label-2);
      border-radius: var(--radius-pill);
      padding: 4px 9px;
      font-size: 11px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
      transition: background-color 140ms var(--ease-out), color 140ms var(--ease-out), border-color 140ms var(--ease-out);
    }

    .tag-btn:hover:not(.is-selected) {
      color: var(--label);
    }

    .tag-btn.is-selected {
      background: var(--accent-tint);
      color: var(--accent);
      border-color: transparent;
      font-weight: 600;
    }

    .note-input {
      width: 100%;
      background: var(--surface-2);
      color: var(--label);
      border: none;
      border-radius: var(--radius-control);
      padding: 8px 10px;
      font-size: 13px;
      font-family: inherit;
      outline: none;
    }

    .note-input::placeholder {
      color: var(--label-3);
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 24px;
    }

    .reveal-btn {
      background: transparent;
      border: none;
      color: var(--label);
      font-size: 13px;
      font-weight: 500;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 3px 4px;
      border-radius: 6px;
      cursor: pointer;
      transition: opacity 140ms var(--ease-out);
    }

    .reveal-btn:hover:not(:disabled) {
      color: var(--accent);
    }

    .reveal-btn:disabled {
      color: var(--label-3);
      cursor: not-allowed;
    }

    .status {
      font-size: 11px;
      font-weight: 500;
      color: var(--label-2);
      display: inline-flex;
      align-items: center;
      gap: 4px;
      opacity: 0;
      transition: opacity 150ms var(--ease-out);
    }

    .status.is-visible {
      opacity: 1;
    }

    .status-icon {
      color: var(--green);
      display: inline-flex;
    }

    .reveal-group {
      background: var(--surface-2);
      border-radius: var(--radius-row);
      overflow: hidden;
      animation: br-enter 140ms var(--ease-out);
    }

    .reveal-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 7px 10px;
      font-size: 12px;
      font-variant-numeric: tabular-nums;
      position: relative;
    }

    .reveal-row + .reveal-row::before {
      content: "";
      position: absolute;
      top: 0;
      left: 10px;
      right: 0;
      height: 1px;
      background: var(--separator);
    }

    .reveal-key {
      color: var(--label-2);
    }

    .reveal-val {
      color: var(--label);
      font-weight: 600;
    }

    .verdict-row {
      display: flex;
      justify-content: flex-start;
    }

    .verdict-chip {
      border-radius: var(--radius-pill);
      padding: 3px 9px;
      font-size: 11px;
      font-weight: 600;
    }

    .verdict-match {
      background: var(--green-tint);
      color: var(--green-ink);
    }

    .verdict-shift {
      background: var(--orange-tint);
      color: var(--orange-ink);
    }
  `;

  function formatCompact(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString();
  }

  function icon(name, size = 14) {
    return Design ? Design.iconHtml(name, size) : "";
  }

  function loadCollapsedPref() {
    return new Promise((resolve) => {
      try {
        chrome.storage.local.get({ [CFG.ui.collapsedStorageKey]: false }, (res) => {
          isCollapsed = Boolean(res[CFG.ui.collapsedStorageKey]);
          resolve(isCollapsed);
        });
      } catch (_err) {
        resolve(false);
      }
    });
  }

  function saveCollapsedPref(val) {
    isCollapsed = Boolean(val);
    try {
      chrome.storage.local.set({ [CFG.ui.collapsedStorageKey]: isCollapsed });
    } catch (_err) {
      // Ignore
    }
  }

  function flashSaved() {
    if (!shadowRoot) return;
    const statusEl = shadowRoot.getElementById("br-status");
    if (!statusEl) return;
    statusEl.classList.add("is-visible");
    if (statusTimer !== null) clearTimeout(statusTimer);
    statusTimer = setTimeout(() => {
      statusEl.classList.remove("is-visible");
    }, 1200);
  }

  async function flushPendingSave() {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
    if (pendingSaveJob && Storage) {
      const job = pendingSaveJob;
      pendingSaveJob = null;
      await Storage.saveRating(job.username, job.reelId, job.snapshot);
    }
  }

  function scheduleSave(immediate = false) {
    if (!currentCtx || !currentCtx.reelId || !Storage) return;
    if (saveTimer !== null) clearTimeout(saveTimer);

    const job = {
      username: currentCtx.reviewedProfile,
      reelId: currentCtx.reelId,
      snapshot: {
        score: state.score,
        tags: [...state.tags],
        note: state.note,
        url: currentCtx.url || location.href,
        owner: currentCtx.owner || "",
        caption: currentCtx.caption || ""
      }
    };
    pendingSaveJob = job;

    const delay = immediate ? 0 : 250;
    saveTimer = setTimeout(async () => {
      saveTimer = null;
      if (pendingSaveJob === job) pendingSaveJob = null;
      await Storage.saveRating(job.username, job.reelId, job.snapshot);
      if (currentCtx && currentCtx.reelId === job.reelId) {
        flashSaved();
      }
    }, delay);
  }

  function isTypingTarget(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    const targets = [event.target, document.activeElement, ...path];
    for (const el of targets) {
      if (!el || el === window || el === document) continue;
      const tag = el.tagName ? el.tagName.toUpperCase() : "";
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
      if (el.isContentEditable) return true;
    }
    return false;
  }

  function attachKeyListener() {
    if (keyListener) return;
    keyListener = (event) => {
      if (!currentBlindMode || !currentCtx || !currentCtx.reelId) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      if (!/^[1-5]$/.test(event.key)) return;
      if (isTypingTarget(event)) return;

      const nextScore = Number(event.key);
      state.score = state.score === nextScore ? null : nextScore;
      render();
      scheduleSave(true);
    };
    document.addEventListener("keydown", keyListener);
  }

  function detachKeyListener() {
    if (!keyListener) return;
    document.removeEventListener("keydown", keyListener);
    keyListener = null;
  }

  function applyHostTheme(theme) {
    if (hostEl) hostEl.setAttribute("data-theme", theme);
    if (compareHost) compareHost.setAttribute("data-theme", theme);
  }

  function ensureHost() {
    if (hostEl && document.documentElement.contains(hostEl)) return false;
    hostEl = document.createElement("div");
    hostEl.id = CFG.ui.overlayHostId;
    if (Design) {
      hostEl.setAttribute("data-theme", Design.detectHostTheme());
      if (!stopThemeObs) {
        stopThemeObs = Design.observeHostTheme(applyHostTheme);
      }
    }
    shadowRoot = hostEl.attachShadow({ mode: "open" });
    (document.body || document.documentElement).appendChild(hostEl);
    isFirstMount = true;
    return true;
  }

  async function computeRevealForCurrent() {
    if (!currentCtx || !Storage || !Analysis) return;
    const reels = await Storage.listReels(currentCtx.reviewedProfile);
    const current = reels.find((r) => r.reelId === currentCtx.reelId);
    const m = current?.metrics || {};
    const rated = reels.filter((r) => typeof r.score === "number");
    const analysis = Analysis.analyzeProfile(rated);

    let perfRank = null;
    let verdict = null;
    let verdictType = "match";
    let verdictDetail = "";
    let totalRatedWithMetric = 0;

    if (analysis.ready) {
      const matchInfo = analysis.matchMap.get(currentCtx.reelId);
      totalRatedWithMetric = analysis.sampleSize;
      if (matchInfo) {
        perfRank = matchInfo.perfRank;
        verdict = matchInfo.label;
        verdictType = matchInfo.key === "inline" ? "match" : "shift";
        if (typeof state.score === "number") {
          verdictDetail = `You rated it ${state.score}/5 and it performed #${perfRank} of ${totalRatedWithMetric}.`;
        }
      }
    }

    revealData = {
      views: m.views ?? null,
      likes: m.likes ?? null,
      comments: m.comments ?? null,
      perfRank,
      totalRatedWithMetric,
      verdict,
      verdictType,
      verdictDetail
    };
  }

  function render() {
    if (!shadowRoot) return;
    const activeEl = shadowRoot.activeElement;
    const wasNoteFocused = activeEl && activeEl.classList && activeEl.classList.contains("note-input");
    const selStart = wasNoteFocused ? activeEl.selectionStart : null;

    shadowRoot.innerHTML = "";

    const style = document.createElement("style");
    style.textContent = RATING_STYLES;
    shadowRoot.appendChild(style);

    if (isCollapsed) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pill glass";
      pill.title = "Expand BlindReel rating";
      pill.setAttribute("aria-label", "Expand BlindReel rating");
      pill.innerHTML = `<span>BlindReel</span><span class="pill-score">${
        state.score ? `${state.score}/5` : "Unrated"
      }</span><span class="pill-icon">${icon("chevronRight", 14)}</span>`;
      pill.addEventListener("click", () => {
        saveCollapsedPref(false);
        render();
      });
      shadowRoot.appendChild(pill);
      isFirstMount = false;
      return;
    }

    const card = document.createElement("div");
    card.className = `card glass${isFirstMount ? " is-entering" : ""}`;
    isFirstMount = false;

    const header = document.createElement("div");
    header.className = "header";
    const title = document.createElement("span");
    title.className = "title";
    title.textContent = "Rate this reel";

    const collapseBtn = document.createElement("button");
    collapseBtn.type = "button";
    collapseBtn.className = "icon-btn";
    collapseBtn.title = "Minimize";
    collapseBtn.setAttribute("aria-label", "Minimize rating card");
    collapseBtn.innerHTML = icon("minus", 16);
    collapseBtn.addEventListener("click", () => {
      saveCollapsedPref(true);
      render();
    });
    header.append(title, collapseBtn);
    card.appendChild(header);

    const scoreGroup = document.createElement("div");
    scoreGroup.className = "score-group";
    const scoresRow = document.createElement("div");
    scoresRow.className = "scores";
    for (let n = 1; n <= 5; n += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `score-btn${state.score === n ? " is-selected" : ""}`;
      btn.textContent = String(n);
      btn.addEventListener("click", () => {
        state.score = state.score === n ? null : n;
        if (state.score === null) isCardRevealed = false;
        render();
        scheduleSave(true);
      });
      scoresRow.appendChild(btn);
    }
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = "Keys 1-5";
    scoreGroup.append(scoresRow, hint);
    card.appendChild(scoreGroup);

    const tagsRow = document.createElement("div");
    tagsRow.className = "tags";
    for (const tag of CFG.ui.tags) {
      const isSelected = state.tags.includes(tag);
      const chip = document.createElement("button");
      chip.type = "button";
      chip.className = `tag-btn${isSelected ? " is-selected" : ""}`;
      chip.textContent = tag;
      chip.addEventListener("click", () => {
        if (state.tags.includes(tag)) {
          state.tags = state.tags.filter((t) => t !== tag);
        } else {
          state.tags = [...state.tags, tag];
        }
        render();
        scheduleSave(true);
      });
      tagsRow.appendChild(chip);
    }
    card.appendChild(tagsRow);

    const noteInput = document.createElement("input");
    noteInput.type = "text";
    noteInput.className = "note-input";
    noteInput.placeholder = "Quick note (optional)";
    noteInput.value = state.note;
    noteInput.addEventListener("input", () => {
      state.note = noteInput.value;
      scheduleSave(false);
    });
    card.appendChild(noteInput);

    const footer = document.createElement("div");
    footer.className = "footer";

    const revealBtn = document.createElement("button");
    revealBtn.type = "button";
    revealBtn.className = "reveal-btn";
    revealBtn.innerHTML = `${icon(isCardRevealed ? "eyeOff" : "eye", 15)}<span>${
      isCardRevealed ? "Hide" : "Reveal"
    }</span>`;
    revealBtn.disabled = typeof state.score !== "number";
    revealBtn.addEventListener("click", async () => {
      isCardRevealed = !isCardRevealed;
      if (isCardRevealed) {
        await flushPendingSave();
        await computeRevealForCurrent();
        setSessionRevealed(true);
      }
      render();
    });

    const status = document.createElement("span");
    status.className = "status";
    status.id = "br-status";
    status.innerHTML = `<span class="status-icon">${icon("check", 13)}</span><span>Saved</span>`;

    footer.append(revealBtn, status);
    card.appendChild(footer);

    if (isCardRevealed) {
      const group = document.createElement("div");
      group.className = "reveal-group";
      const rows = [
        ["Views", formatCompact(revealData.views)],
        ["Likes", formatCompact(revealData.likes)],
        ["Comments", formatCompact(revealData.comments)]
      ];
      if (revealData.perfRank) {
        rows.push(["Performance rank", `#${revealData.perfRank} of ${revealData.totalRatedWithMetric}`]);
      }
      group.innerHTML = rows.map(([k, v]) =>
        `<div class="reveal-row"><span class="reveal-key">${k}</span><span class="reveal-val">${v}</span></div>`
      ).join("");
      card.appendChild(group);

      if (revealData.verdict) {
        const vRow = document.createElement("div");
        vRow.className = "verdict-row";
        const chip = document.createElement("span");
        chip.className = `verdict-chip ${revealData.verdictType === "match" ? "verdict-match" : "verdict-shift"}`;
        chip.textContent = revealData.verdict;
        vRow.appendChild(chip);
        card.appendChild(vRow);
      }

      if (revealData.verdictDetail) {
        const detail = document.createElement("p");
        detail.className = "hint";
        detail.textContent = revealData.verdictDetail;
        card.appendChild(detail);
      }
    }

    shadowRoot.appendChild(card);

    if (wasNoteFocused) {
      noteInput.focus();
      if (typeof selStart === "number") {
        noteInput.setSelectionRange(selStart, selStart);
      }
    }
  }

  function destroy() {
    flushPendingSave();
    if (statusTimer !== null) {
      clearTimeout(statusTimer);
      statusTimer = null;
    }
    detachKeyListener();
    if (hostEl) {
      hostEl.remove();
      hostEl = null;
      shadowRoot = null;
    }
    currentCtx = null;
    isCardRevealed = false;
  }

  async function updateContext(ctx, blindMode) {
    currentBlindMode = Boolean(blindMode);

    if (!currentBlindMode || !ctx || !ctx.reelId) {
      destroy();
      return;
    }

    const sameReel =
      currentCtx &&
      currentCtx.reelId === ctx.reelId &&
      currentCtx.reviewedProfile === ctx.reviewedProfile;

    if (sameReel && hostEl && document.documentElement.contains(hostEl)) {
      currentCtx = ctx;
      return;
    }

    await flushPendingSave();

    const version = ++contextVersion;
    currentCtx = ctx;
    isCardRevealed = false;

    const [existing] = await Promise.all([
      Storage.getReel(ctx.reviewedProfile, ctx.reelId),
      loadCollapsedPref()
    ]);

    if (version !== contextVersion || !currentBlindMode) return;

    state = {
      score: existing && typeof existing.score === "number" ? existing.score : null,
      tags: existing && Array.isArray(existing.tags) ? [...existing.tags] : [],
      note: existing && typeof existing.note === "string" ? existing.note : ""
    };

    ensureHost();
    attachKeyListener();
    render();
  }

  function setSessionRevealed(val) {
    const next = Boolean(val);
    if (sessionRevealed !== next) {
      sessionRevealed = next;
      if (typeof revealChangeListener === "function") {
        revealChangeListener(sessionRevealed);
      }
    }
  }

  function isSessionRevealed() {
    return sessionRevealed;
  }

  function onSessionRevealChange(cb) {
    revealChangeListener = cb;
  }

  // --- Part B2 & C2/C3: In-Instagram Profile Compare Panel + Expanded Report Sheet ---
  let compareHost = null;
  let compareShadow = null;
  let compareOpen = false;
  let sheetOpen = false;
  let sheetRevealed = false;
  let sheetSortMode = "perf";
  let sheetEscListener = null;
  let compareProfile = null;

  const COMPARE_STYLES = `
    ${Design ? Design.SHADOW_BASE_CSS : ""}
    ${ReportView ? ReportView.REPORT_VIEW_CSS : ""}

    :host {
      position: fixed;
      left: 50%;
      bottom: 20px;
      transform: translateX(-50%);
      z-index: 2147482900;
    }

    :host([data-open="true"]) {
      left: auto;
      right: 20px;
      top: 72px;
      bottom: 20px;
      transform: none;
    }

    :host([data-sheet="true"]) {
      inset: 0;
      left: 0;
      top: 0;
      right: 0;
      bottom: 0;
      transform: none;
    }

    .pill {
      border-radius: var(--radius-pill);
      padding: 8px 16px;
      cursor: pointer;
      color: var(--label);
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      transition: transform 140ms var(--ease-out);
    }

    .pill:active {
      transform: scale(0.97);
    }

    .panel {
      width: 320px;
      max-height: 100%;
      border-radius: var(--radius-card);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: br-enter 140ms var(--ease-out);
    }

    .panel-header {
      padding: 14px 16px 12px;
      border-bottom: 1px solid var(--separator);
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .panel-header-actions {
      display: flex;
      align-items: center;
      gap: 4px;
    }

    .expand-btn {
      background: var(--surface-2);
      color: var(--label);
      border: none;
      border-radius: 8px;
      padding: 4px 9px;
      font-size: 12px;
      font-weight: 500;
      font-family: inherit;
      cursor: pointer;
    }

    .panel-title {
      font-size: 17px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .close-btn {
      background: transparent;
      border: none;
      color: var(--label-2);
      cursor: pointer;
      width: 28px;
      height: 28px;
      border-radius: 8px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .close-btn:hover {
      background: var(--surface-2);
      color: var(--label);
    }

    .summary {
      padding: 14px 16px;
      border-bottom: 1px solid var(--separator);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .summary-stats {
      display: grid;
      grid-template-columns: 1fr 1fr;
    }

    .stat-col {
      display: flex;
      flex-direction: column;
      gap: 2px;
    }

    .stat-col + .stat-col {
      border-left: 1px solid var(--separator);
      padding-left: 14px;
    }

    .stat-label {
      font-size: 11px;
      font-weight: 500;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      color: var(--label-2);
    }

    .stat-num {
      font-size: 34px;
      font-weight: 600;
      line-height: 1.1;
      letter-spacing: -0.02em;
      font-variant-numeric: tabular-nums;
    }

    .verdict {
      font-size: 13px;
      color: var(--label-2);
      line-height: 1.4;
    }

    .list-wrap {
      overflow-y: auto;
      padding: 12px;
    }

    .list-group {
      background: var(--surface);
      border-radius: var(--radius-row);
      overflow: hidden;
    }

    .row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 10px 12px;
      font-size: 13px;
      position: relative;
    }

    .row + .row::before {
      content: "";
      position: absolute;
      top: 0;
      left: 12px;
      right: 0;
      height: 1px;
      background: var(--separator);
    }

    .row-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 500;
    }

    .row-right {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
      font-variant-numeric: tabular-nums;
    }

    .row-views,
    .row-rank {
      font-size: 11px;
      color: var(--label-2);
    }

    .match-glyph {
      display: inline-flex;
      align-items: center;
    }

    .match-ok { color: var(--green-ink); }
    .match-shift { color: var(--orange-ink); }

    .panel-footer {
      padding: 10px 16px;
      border-top: 1px solid var(--separator);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .footer-meta {
      font-size: 11px;
      color: var(--label-2);
    }

    .report-link {
      background: transparent;
      color: var(--accent);
      border: none;
      padding: 4px 2px;
      font-size: 13px;
      font-weight: 600;
      font-family: inherit;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      cursor: pointer;
    }

    .empty-msg {
      padding: 16px;
      font-size: 13px;
      color: var(--label-2);
    }

    /* C3: Centered expanded glass sheet (~880px, up to 80vh) */
    .sheet-backdrop {
      position: fixed;
      inset: 0;
      background: rgba(0, 0, 0, 0.36);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 16px;
    }

    .sheet {
      width: min(880px, calc(100vw - 32px));
      max-height: 80vh;
      border-radius: var(--radius-card);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: br-enter 140ms var(--ease-out);
    }

    .sheet-header {
      padding: 14px 20px;
      border-bottom: 1px solid var(--separator);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }

    .sheet-header-left,
    .sheet-header-right {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .sheet-body {
      overflow-y: auto;
      padding: 16px 20px 24px;
      background: var(--bg);
    }

    .sheet-mode-seg {
      display: inline-flex;
      background: var(--surface-2);
      border-radius: var(--radius-control);
      padding: 2px;
      gap: 2px;
    }

    .sheet-seg-btn {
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

    .sheet-seg-btn.is-active {
      background: var(--accent);
      color: var(--accent-text);
      font-weight: 600;
    }
  `;

  function attachSheetEsc() {
    if (sheetEscListener) return;
    sheetEscListener = (e) => {
      if (e.key === "Escape" && sheetOpen) {
        sheetOpen = false;
        detachSheetEsc();
        renderCompare();
      }
    };
    document.addEventListener("keydown", sheetEscListener);
  }

  function detachSheetEsc() {
    if (!sheetEscListener) return;
    document.removeEventListener("keydown", sheetEscListener);
    sheetEscListener = null;
  }

  function destroyCompare() {
    compareOpen = false;
    sheetOpen = false;
    sheetRevealed = false;
    detachSheetEsc();
    compareProfile = null;
    if (compareHost) {
      compareHost.remove();
      compareHost = null;
      compareShadow = null;
    }
  }

  async function renderCompare() {
    if (!compareShadow || !compareProfile || !Storage || !Analysis) return;
    const reels = await Storage.listReels(compareProfile);
    const rated = reels
      .filter((r) => typeof r.score === "number")
      .sort((a, b) => b.score - a.score || (b.updatedAt || 0) - (a.updatedAt || 0));
    const analysis = Analysis.analyzeProfile(rated);

    if (compareHost) {
      compareHost.setAttribute("data-open", String(compareOpen && !sheetOpen));
      compareHost.setAttribute("data-sheet", String(sheetOpen));
      if (Design) compareHost.setAttribute("data-theme", Design.detectHostTheme());
    }

    compareShadow.innerHTML = "";
    const style = document.createElement("style");
    style.textContent = COMPARE_STYLES;
    compareShadow.appendChild(style);

    if (sheetOpen && ReportView) {
      const backdrop = document.createElement("div");
      backdrop.className = "sheet-backdrop";
      backdrop.addEventListener("click", (e) => {
        if (e.target === backdrop) {
          sheetOpen = false;
          detachSheetEsc();
          renderCompare();
        }
      });

      const sheet = document.createElement("div");
      sheet.className = "sheet glass";
      sheet.setAttribute("role", "dialog");
      sheet.setAttribute("aria-label", `@${compareProfile} report`);

      const header = document.createElement("div");
      header.className = "sheet-header";

      const left = document.createElement("div");
      left.className = "sheet-header-left";
      const title = document.createElement("h2");
      title.className = "panel-title";
      title.textContent = `@${compareProfile}`;
      const sub = document.createElement("span");
      sub.className = "footer-meta";
      sub.textContent = `${rated.length} rated of ${reels.length} seen`;
      left.append(title, sub);

      const right = document.createElement("div");
      right.className = "sheet-header-right";

      const seg = document.createElement("div");
      seg.className = "sheet-mode-seg";
      seg.setAttribute("role", "group");
      seg.setAttribute("aria-label", "View mode");

      const blindBtn = document.createElement("button");
      blindBtn.type = "button";
      blindBtn.className = `sheet-seg-btn${!sheetRevealed ? " is-active" : ""}`;
      blindBtn.textContent = "Blind";
      blindBtn.addEventListener("click", () => {
        if (!sheetRevealed) return;
        sheetRevealed = false;
        renderCompare();
      });

      const revBtn = document.createElement("button");
      revBtn.type = "button";
      revBtn.className = `sheet-seg-btn${sheetRevealed ? " is-active" : ""}`;
      revBtn.textContent = "Revealed";
      revBtn.addEventListener("click", () => {
        if (sheetRevealed) return;
        sheetRevealed = true;
        sheetSortMode = "perf";
        renderCompare();
      });
      seg.append(blindBtn, revBtn);

      const openTabBtn = document.createElement("button");
      openTabBtn.type = "button";
      openTabBtn.className = "report-link";
      openTabBtn.innerHTML = `<span>Open in new tab</span>${icon("chevronRight", 14)}`;
      openTabBtn.addEventListener("click", () => {
        chrome.runtime.sendMessage({ type: "OPEN_REPORT", profile: compareProfile });
      });

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.className = "close-btn";
      closeBtn.setAttribute("aria-label", "Close report sheet");
      closeBtn.innerHTML = icon("x", 16);
      closeBtn.addEventListener("click", () => {
        sheetOpen = false;
        detachSheetEsc();
        renderCompare();
      });

      right.append(seg, openTabBtn, closeBtn);
      header.append(left, right);

      const body = document.createElement("div");
      body.className = "sheet-body";
      ReportView.renderReportBody(body, {
        username: compareProfile,
        ratedReels: rated,
        totalSeen: reels.length,
        analysis,
        isRevealed: sheetRevealed,
        sortMode: sheetSortMode,
        onSortChange: (nextSort) => {
          sheetSortMode = nextSort;
          renderCompare();
        }
      });

      sheet.append(header, body);
      backdrop.appendChild(sheet);
      compareShadow.appendChild(backdrop);
      return;
    }

    if (!compareOpen) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pill glass";
      pill.textContent = `Compare (${rated.length})`;
      pill.addEventListener("click", () => {
        compareOpen = true;
        if (analysis.ready) setSessionRevealed(true);
        renderCompare();
      });
      compareShadow.appendChild(pill);
      return;
    }

    const panel = document.createElement("div");
    panel.className = "panel glass";

    const header = document.createElement("div");
    header.className = "panel-header";
    const title = document.createElement("h2");
    title.className = "panel-title";
    title.textContent = "Compare";

    const headerActions = document.createElement("div");
    headerActions.className = "panel-header-actions";

    const expandBtn = document.createElement("button");
    expandBtn.type = "button";
    expandBtn.className = "expand-btn";
    expandBtn.textContent = "Expand";
    expandBtn.addEventListener("click", () => {
      sheetOpen = true;
      sheetRevealed = false; // C3: starts in blind state each time
      sheetSortMode = "perf";
      attachSheetEsc();
      renderCompare();
    });

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "close-btn";
    closeBtn.setAttribute("aria-label", "Close compare panel");
    closeBtn.innerHTML = icon("x", 16);
    closeBtn.addEventListener("click", () => {
      compareOpen = false;
      renderCompare();
    });
    headerActions.append(expandBtn, closeBtn);
    header.append(title, headerActions);
    panel.appendChild(header);

    if (!analysis.ready) {
      const empty = document.createElement("p");
      empty.className = "empty-msg";
      empty.textContent = rated.length < 3
        ? `Rate ${3 - rated.length} more reel(s) with captured views or likes to see accuracy stats.`
        : "Scroll the Reels tab so view counts are captured, then reopen Compare.";
      panel.appendChild(empty);
    } else {
      const summary = document.createElement("div");
      summary.className = "summary";
      const hitText = analysis.hitRate.highHitPct !== null ? `${analysis.hitRate.highHitPct}%` : "—";
      summary.innerHTML = `
        <div class="summary-stats">
          <div class="stat-col">
            <span class="stat-label">Accuracy</span>
            <span class="stat-num">${analysis.rankAgreement}%</span>
          </div>
          <div class="stat-col">
            <span class="stat-label">Hit rate</span>
            <span class="stat-num">${hitText}</span>
          </div>
        </div>
        <p class="verdict">${analysis.verdictSentence}</p>
      `;
      panel.appendChild(summary);

      const listWrap = document.createElement("div");
      listWrap.className = "list-wrap";
      const listGroup = document.createElement("div");
      listGroup.className = "list-group";

      const sorted = [...rated]
        .filter((r) => typeof r.metrics?.[analysis.metricKey] === "number")
        .sort((a, b) => b.metrics[analysis.metricKey] - a.metrics[analysis.metricKey]);

      for (const r of sorted) {
        const matchInfo = analysis.matchMap.get(r.reelId);
        const glyphName =
          matchInfo.key === "beat" ? "arrowUp" :
          matchInfo.key === "below" ? "arrowDown" : "check";
        const glyphCls = matchInfo.key === "inline" ? "match-ok" : "match-shift";
        const label = ReportView ? ReportView.formatReelLabel(r) : (r.caption || r.note || `Reel · ${r.reelId.slice(0, 6)}`);

        const row = document.createElement("div");
        row.className = "row";
        row.innerHTML = `
          <span class="row-label" title="${r.reelId}">${label}</span>
          <span class="row-right">
            <span class="grade-chip grade-${r.score}">You ${r.score}</span>
            <span class="row-views">${formatCompact(r.metrics[analysis.metricKey])}</span>
            <span class="row-rank">#${matchInfo.perfRank}</span>
            <span class="match-glyph ${glyphCls}" title="${matchInfo.label}">${icon(glyphName, 14)}</span>
          </span>
        `;
        listGroup.appendChild(row);
      }

      listWrap.appendChild(listGroup);
      panel.appendChild(listWrap);
    }

    const footer = document.createElement("div");
    footer.className = "panel-footer";
    const meta = document.createElement("span");
    meta.className = "footer-meta";
    meta.textContent = `@${compareProfile} · ${rated.length} rated`;

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "report-link";
    reportBtn.innerHTML = `<span>Open full report</span>${icon("chevronRight", 14)}`;
    reportBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_REPORT", profile: compareProfile });
    });

    footer.append(meta, reportBtn);
    panel.appendChild(footer);
    compareShadow.appendChild(panel);
  }

  async function updateCompare(ctx, blindMode) {
    if (!blindMode || !ctx || !ctx.isProfile || ctx.reelId) {
      if (compareHost) {
        compareHost.remove();
        compareHost = null;
        compareShadow = null;
      }
      detachSheetEsc();
      return;
    }

    const stats = await Storage.getStats(ctx.profileUsername);
    if (stats.rated < 1) {
      destroyCompare();
      return;
    }

    compareProfile = ctx.profileUsername;
    if (!compareHost || !document.documentElement.contains(compareHost)) {
      compareHost = document.createElement("div");
      compareHost.id = CFG.ui.compareHostId;
      if (Design) {
        compareHost.setAttribute("data-theme", Design.detectHostTheme());
        if (!stopThemeObs) {
          stopThemeObs = Design.observeHostTheme(applyHostTheme);
        }
      }
      compareShadow = compareHost.attachShadow({ mode: "open" });
      (document.body || document.documentElement).appendChild(compareHost);
    }
    await renderCompare();
  }

  window.BlindReelRating = {
    updateContext,
    destroy,
    setSessionRevealed,
    isSessionRevealed,
    onSessionRevealChange
  };

  window.BlindReelCompare = {
    updateCompare,
    destroy: destroyCompare
  };
})();
