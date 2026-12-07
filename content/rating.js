(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;
  const Analysis = window.BlindReelAnalysis;

  let hostEl = null;
  let shadowRoot = null;
  let isFirstMount = true;
  let keyListener = null;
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
    verdict: null
  };

  const SHARED_TOKENS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .theme {
      --bg: rgba(255, 255, 255, 0.92);
      --surface: #f4f4f5;
      --text: #18181b;
      --muted: #71717a;
      --border: #e4e4e7;
      --accent: #4f46e5;
      --accent-text: #ffffff;
      --saved: #16a34a;
      --radius: 12px;
      --shadow: 0 8px 24px rgba(0, 0, 0, 0.10);
    }

    @media (prefers-color-scheme: dark) {
      .theme {
        --bg: rgba(24, 24, 27, 0.90);
        --surface: #27272a;
        --text: #fafafa;
        --muted: #a1a1aa;
        --border: #3f3f46;
        --accent: #6366f1;
        --accent-text: #ffffff;
        --saved: #4ade80;
        --shadow: 0 8px 24px rgba(0, 0, 0, 0.36);
      }
    }

    @keyframes br-in {
      from { opacity: 0; transform: translateY(6px); }
      to { opacity: 1; transform: translateY(0); }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {
        animation-duration: 0.01ms !important;
        transition-duration: 0.01ms !important;
      }
    }
  `;

  const RATING_STYLES = `
    ${SHARED_TOKENS}

    :host {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483000;
    }

    .card {
      width: 240px;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      padding: 12px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(12px);
      display: flex;
      flex-direction: column;
      gap: 10px;
    }

    .card.is-entering {
      animation: br-in 0.14s ease-out;
    }

    .pill {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 6px 12px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(12px);
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .title {
      font-size: 12px;
      font-weight: 600;
      color: var(--text);
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: var(--muted);
      cursor: pointer;
      width: 22px;
      height: 22px;
      border-radius: 6px;
      font-size: 15px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .icon-btn:hover {
      background: var(--surface);
      color: var(--text);
    }

    /* Compact segmented 1-5 control */
    .scores {
      display: grid;
      grid-template-columns: repeat(5, 1fr);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      background: var(--surface);
    }

    .score-btn {
      height: 30px;
      border: none;
      border-right: 1px solid var(--border);
      background: transparent;
      color: var(--text);
      font-size: 12px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease;
    }

    .score-btn:last-child {
      border-right: none;
    }

    .score-btn:hover:not(.is-selected) {
      background: rgba(128, 128, 128, 0.12);
    }

    .score-btn.is-selected {
      background: var(--accent);
      color: var(--accent-text);
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }

    .tag-btn {
      border: 1px solid var(--border);
      background: transparent;
      color: var(--muted);
      border-radius: 999px;
      padding: 3px 8px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
    }

    .tag-btn:hover:not(.is-selected) {
      color: var(--text);
    }

    .tag-btn.is-selected {
      background: var(--accent);
      color: var(--accent-text);
      border-color: var(--accent);
    }

    .note-input {
      width: 100%;
      background: var(--surface);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 6px 9px;
      font-size: 12px;
      font-family: inherit;
      outline: none;
    }

    .note-input::placeholder {
      color: var(--muted);
    }

    .note-input:focus {
      border-color: var(--accent);
    }

    .footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      min-height: 16px;
    }

    .hint {
      font-size: 10px;
      color: var(--muted);
    }

    .footer-right {
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .status {
      font-size: 11px;
      font-weight: 500;
      color: var(--saved);
      opacity: 0;
      transition: opacity 0.15s ease;
    }

    .status.is-visible {
      opacity: 1;
    }

    .reveal-btn {
      background: transparent;
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 6px;
      padding: 2px 8px;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
    }

    .reveal-btn:disabled {
      opacity: 0.4;
      cursor: not-allowed;
    }

    .reveal-box {
      border-top: 1px solid var(--border);
      padding-top: 8px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      font-size: 11px;
      animation: br-in 0.14s ease-out;
    }

    .reveal-metrics {
      display: flex;
      justify-content: space-between;
      color: var(--muted);
      font-variant-numeric: tabular-nums;
    }

    .reveal-verdict-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }

    .verdict-chip {
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      border-radius: 999px;
      padding: 2px 8px;
      font-size: 10px;
      font-weight: 600;
    }

    .pill-score {
      color: var(--muted);
      font-weight: 500;
      font-variant-numeric: tabular-nums;
    }

    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `;

  function formatCompact(n) {
    if (typeof n !== "number" || !Number.isFinite(n)) return "—";
    if (n >= 1e6) return `${(n / 1e6).toFixed(1).replace(/\.0$/, "")}M`;
    if (n >= 1e3) return `${(n / 1e3).toFixed(1).replace(/\.0$/, "")}K`;
    return n.toLocaleString();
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

    // Capture target reel & snapshot at edit time so navigation never saves to the wrong reel (A4)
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

  function ensureHost() {
    if (hostEl && document.documentElement.contains(hostEl)) return false;
    hostEl = document.createElement("div");
    hostEl.id = CFG.ui.overlayHostId;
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
    let totalRatedWithMetric = 0;

    if (analysis.ready) {
      perfRank = analysis.perfRankMap.get(currentCtx.reelId) || null;
      totalRatedWithMetric = analysis.sampleSize;
      const val = m[analysis.metricKey];
      if (typeof val === "number" && typeof state.score === "number") {
        const match = Analysis.classifyMatch(state.score, val, analysis.medianMetric);
        verdict =
          match === "underrated" ? "You underrated it" :
          match === "overrated" ? "You overrated it" : "Matches";
      }
    }

    revealData = {
      views: m.views ?? null,
      likes: m.likes ?? null,
      comments: m.comments ?? null,
      perfRank,
      totalRatedWithMetric,
      verdict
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
      pill.className = "pill theme";
      pill.title = "Expand BlindReel rating";
      pill.setAttribute("aria-label", "Expand BlindReel rating");
      pill.innerHTML = `<span>BlindReel</span><span class="pill-score">${
        state.score ? `${state.score}/5` : "Unrated"
      }</span>`;
      pill.addEventListener("click", () => {
        saveCollapsedPref(false);
        render();
      });
      shadowRoot.appendChild(pill);
      isFirstMount = false;
      return;
    }

    const card = document.createElement("div");
    card.className = `card theme${isFirstMount ? " is-entering" : ""}`;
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
    collapseBtn.textContent = "−";
    collapseBtn.addEventListener("click", () => {
      saveCollapsedPref(true);
      render();
    });
    header.append(title, collapseBtn);
    card.appendChild(header);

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
    card.appendChild(scoresRow);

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
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = "Keys 1–5";

    const footerRight = document.createElement("div");
    footerRight.className = "footer-right";

    const status = document.createElement("span");
    status.className = "status";
    status.id = "br-status";
    status.textContent = "Saved";

    const revealBtn = document.createElement("button");
    revealBtn.type = "button";
    revealBtn.className = "reveal-btn";
    revealBtn.textContent = isCardRevealed ? "Hide" : "Reveal";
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

    footerRight.append(status, revealBtn);
    footer.append(hint, footerRight);
    card.appendChild(footer);

    if (isCardRevealed) {
      const box = document.createElement("div");
      box.className = "reveal-box";
      box.innerHTML = `
        <div class="reveal-metrics">
          <span>Views ${formatCompact(revealData.views)}</span>
          <span>Likes ${formatCompact(revealData.likes)}</span>
          <span>Comm ${formatCompact(revealData.comments)}</span>
        </div>
      `;
      if (revealData.perfRank || revealData.verdict) {
        const vRow = document.createElement("div");
        vRow.className = "reveal-verdict-row";
        const rankText = document.createElement("span");
        rankText.textContent = revealData.perfRank
          ? `Perf #${revealData.perfRank} of ${revealData.totalRatedWithMetric}`
          : "";
        vRow.appendChild(rankText);
        if (revealData.verdict) {
          const chip = document.createElement("span");
          chip.className = "verdict-chip";
          chip.textContent = revealData.verdict;
          vRow.appendChild(chip);
        }
        box.appendChild(vRow);
      }
      card.appendChild(box);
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

    // Flush any pending edit for the previous reel before switching (A4)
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

  // --- Part B2: In-Instagram Profile Compare Panel ---
  let compareHost = null;
  let compareShadow = null;
  let compareOpen = false;
  let compareProfile = null;

  const COMPARE_STYLES = `
    ${SHARED_TOKENS}

    :host {
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147482900;
    }

    .pill {
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 7px 14px;
      box-shadow: var(--shadow);
      backdrop-filter: blur(12px);
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
    }

    .panel {
      width: 310px;
      max-height: 70vh;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow);
      backdrop-filter: blur(12px);
      display: flex;
      flex-direction: column;
      overflow: hidden;
      animation: br-in 0.14s ease-out;
    }

    .panel-header {
      padding: 12px 14px;
      border-bottom: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }

    .panel-title {
      font-size: 13px;
      font-weight: 700;
    }

    .panel-sub {
      font-size: 11px;
      color: var(--muted);
      margin-top: 2px;
    }

    .close-btn {
      background: transparent;
      border: none;
      color: var(--muted);
      cursor: pointer;
      font-size: 16px;
      line-height: 1;
      padding: 2px 6px;
      border-radius: 6px;
    }

    .close-btn:hover {
      background: var(--surface);
      color: var(--text);
    }

    .list {
      overflow-y: auto;
      padding: 8px 12px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
      padding: 7px 9px;
      border: 1px solid var(--border);
      border-radius: 8px;
      background: var(--surface);
      font-size: 11px;
    }

    .row-label {
      flex: 1;
      min-width: 0;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font-weight: 500;
    }

    .row-meta {
      color: var(--muted);
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
    }

    .panel-footer {
      padding: 10px 14px;
      border-top: 1px solid var(--border);
      display: flex;
      justify-content: space-between;
      align-items: center;
    }

    .report-link {
      background: var(--accent);
      color: var(--accent-text);
      border: none;
      border-radius: 8px;
      padding: 6px 12px;
      font-size: 12px;
      font-weight: 600;
      cursor: pointer;
    }

    .empty-msg {
      padding: 14px;
      font-size: 12px;
      color: var(--muted);
    }

    button:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }
  `;

  function destroyCompare() {
    compareOpen = false;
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
    const rated = reels.filter((r) => typeof r.score === "number");
    const analysis = Analysis.analyzeProfile(rated);

    compareShadow.innerHTML = "";
    const style = document.createElement("style");
    style.textContent = COMPARE_STYLES;
    compareShadow.appendChild(style);

    if (!compareOpen) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pill theme";
      pill.textContent = `Compare (${rated.length})`;
      pill.addEventListener("click", () => {
        compareOpen = true;
        setSessionRevealed(true);
        renderCompare();
      });
      compareShadow.appendChild(pill);
      return;
    }

    const panel = document.createElement("div");
    panel.className = "panel theme";

    const header = document.createElement("div");
    header.className = "panel-header";
    const headText = document.createElement("div");
    const title = document.createElement("div");
    title.className = "panel-title";
    title.textContent = `@${compareProfile} · Compare`;
    const sub = document.createElement("div");
    sub.className = "panel-sub";

    if (analysis.ready) {
      const hitText = analysis.hitRate.highHitPct !== null
        ? ` · Top-picks hit ${analysis.hitRate.highHitPct}%`
        : "";
      sub.textContent = `Accuracy ${analysis.rankAgreement}% (${analysis.metricKey})${hitText}`;
    } else {
      sub.textContent = "Need ≥3 rated reels with captured views or likes.";
    }
    headText.append(title, sub);

    const closeBtn = document.createElement("button");
    closeBtn.type = "button";
    closeBtn.className = "close-btn";
    closeBtn.setAttribute("aria-label", "Close compare panel");
    closeBtn.textContent = "×";
    closeBtn.addEventListener("click", () => {
      compareOpen = false;
      renderCompare();
    });
    header.append(headText, closeBtn);
    panel.appendChild(header);

    if (!analysis.ready) {
      const empty = document.createElement("p");
      empty.className = "empty-msg";
      empty.textContent = "Scroll the Reels tab so view counts are captured, then reopen Compare.";
      panel.appendChild(empty);
    } else {
      const list = document.createElement("div");
      list.className = "list";
      const sorted = [...rated]
        .filter((r) => typeof r.metrics?.[analysis.metricKey] === "number")
        .sort((a, b) => b.metrics[analysis.metricKey] - a.metrics[analysis.metricKey]);

      for (const r of sorted) {
        const perfRank = analysis.perfRankMap.get(r.reelId);
        const match = Analysis.classifyMatch(r.score, r.metrics[analysis.metricKey], analysis.medianMetric);
        const icon = match === "underrated" ? "↑" : match === "overrated" ? "↓" : "✓";
        const label = r.caption || r.note || `Reel ${r.reelId.slice(0, 6)}`;

        const row = document.createElement("div");
        row.className = "row";
        row.innerHTML = `
          <span class="row-label" title="${r.reelId}">${label}</span>
          <span class="row-meta">You ${r.score}/5 · ${formatCompact(r.metrics[analysis.metricKey])} · #${perfRank} ${icon}</span>
        `;
        list.appendChild(row);
      }
      panel.appendChild(list);
    }

    const footer = document.createElement("div");
    footer.className = "panel-footer";
    const countSpan = document.createElement("span");
    countSpan.className = "panel-sub";
    countSpan.textContent = `${rated.length} rated`;

    const reportBtn = document.createElement("button");
    reportBtn.type = "button";
    reportBtn.className = "report-link";
    reportBtn.textContent = "Open full report";
    reportBtn.addEventListener("click", () => {
      chrome.runtime.sendMessage({ type: "OPEN_REPORT", profile: compareProfile });
    });

    footer.append(countSpan, reportBtn);
    panel.appendChild(footer);
    compareShadow.appendChild(panel);
  }

  async function updateCompare(ctx, blindMode) {
    // Only show Compare pill on profile grid (when rating card is not occupying bottom-right)
    if (!blindMode || !ctx || !ctx.isProfile || ctx.reelId) {
      if (compareHost) {
        compareHost.remove();
        compareHost = null;
        compareShadow = null;
      }
      return;
    }

    const stats = await Storage.getStats(ctx.profileUsername);
    if (stats.rated < 3) {
      destroyCompare();
      return;
    }

    compareProfile = ctx.profileUsername;
    if (!compareHost || !document.documentElement.contains(compareHost)) {
      compareHost = document.createElement("div");
      compareHost.id = CFG.ui.compareHostId;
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
