(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;

  let hostEl = null;
  let shadowRoot = null;
  let keyListener = null;
  let saveTimer = null;
  let statusTimer = null;

  let currentCtx = null;
  let currentBlindMode = false;
  let isCollapsed = false;

  let state = {
    score: null,
    tags: [],
    note: ""
  };

  const STYLES = `
    :host {
      all: initial;
      position: fixed;
      right: 20px;
      bottom: 20px;
      z-index: 2147483000;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .card {
      --bg: rgba(255, 255, 255, 0.96);
      --surface: #f4f4f5;
      --text: #18181b;
      --muted: #71717a;
      --border: #e4e4e7;
      --accent: #18181b;
      --accent-text: #ffffff;
      --saved: #16a34a;

      width: 260px;
      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 14px;
      padding: 12px 14px;
      box-shadow: 0 10px 30px rgba(0, 0, 0, 0.14);
      backdrop-filter: blur(10px);
      display: flex;
      flex-direction: column;
      gap: 10px;
      animation: br-in 0.18s ease-out;
    }

    .pill {
      --bg: rgba(255, 255, 255, 0.96);
      --text: #18181b;
      --muted: #71717a;
      --border: #e4e4e7;

      background: var(--bg);
      color: var(--text);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 7px 12px;
      box-shadow: 0 6px 20px rgba(0, 0, 0, 0.14);
      backdrop-filter: blur(10px);
      display: inline-flex;
      align-items: center;
      gap: 8px;
      cursor: pointer;
      font-size: 12px;
      font-weight: 600;
      animation: br-in 0.18s ease-out;
    }

    @media (prefers-color-scheme: dark) {
      .card, .pill {
        --bg: rgba(24, 24, 27, 0.94);
        --surface: #27272a;
        --text: #fafafa;
        --muted: #a1a1aa;
        --border: #3f3f46;
        --accent: #f43f5e;
        --accent-text: #ffffff;
        --saved: #4ade80;
        box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
      }
    }

    @keyframes br-in {
      from {
        opacity: 0;
        transform: translateY(8px);
      }
      to {
        opacity: 1;
        transform: translateY(0);
      }
    }

    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }

    .title {
      font-size: 13px;
      font-weight: 600;
      letter-spacing: -0.01em;
    }

    .icon-btn {
      background: transparent;
      border: none;
      color: var(--muted);
      cursor: pointer;
      width: 24px;
      height: 24px;
      border-radius: 6px;
      font-size: 16px;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
    }

    .icon-btn:hover {
      background: var(--surface);
      color: var(--text);
    }

    .scores {
      display: flex;
      justify-content: space-between;
      gap: 6px;
    }

    .score-btn {
      width: 38px;
      height: 38px;
      border-radius: 50%;
      border: 1px solid var(--border);
      background: var(--surface);
      color: var(--text);
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease, transform 0.1s ease;
    }

    .score-btn:hover {
      border-color: var(--accent);
    }

    .score-btn.is-selected {
      background: var(--accent);
      color: var(--accent-text);
      border-color: var(--accent);
      transform: scale(1.04);
    }

    .tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .tag-btn {
      border: 1px solid var(--border);
      background: transparent;
      color: var(--muted);
      border-radius: 999px;
      padding: 4px 9px;
      font-size: 11px;
      font-weight: 500;
      cursor: pointer;
      transition: background-color 0.15s ease, color 0.15s ease, border-color 0.15s ease;
    }

    .tag-btn:hover {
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
      padding: 7px 10px;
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

    .score-btn:focus-visible,
    .tag-btn:focus-visible,
    .icon-btn:focus-visible,
    .pill:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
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

    .status {
      font-size: 11px;
      font-weight: 500;
      color: var(--saved);
      opacity: 0;
      transition: opacity 0.2s ease;
    }

    .status.is-visible {
      opacity: 1;
    }

    .pill-score {
      color: var(--muted);
      font-weight: 500;
    }
  `;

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
      // Ignore storage errors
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
    }, 1400);
  }

  function scheduleSave(immediate = false) {
    if (!currentCtx || !currentCtx.reelId || !Storage) return;
    if (saveTimer !== null) clearTimeout(saveTimer);

    const delay = immediate ? 0 : 250;
    const snapshot = {
      score: state.score,
      tags: [...state.tags],
      note: state.note,
      url: currentCtx.url || location.href
    };
    const { username, reelId } = currentCtx;

    saveTimer = setTimeout(async () => {
      saveTimer = null;
      await Storage.saveRating(username, reelId, snapshot);
      flashSaved();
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
    if (hostEl && document.documentElement.contains(hostEl)) return;
    hostEl = document.createElement("div");
    hostEl.id = CFG.ui.overlayHostId;
    shadowRoot = hostEl.attachShadow({ mode: "open" });
    (document.body || document.documentElement).appendChild(hostEl);
  }

  function render() {
    if (!shadowRoot) return;
    shadowRoot.innerHTML = "";

    const style = document.createElement("style");
    style.textContent = STYLES;
    shadowRoot.appendChild(style);

    if (isCollapsed) {
      const pill = document.createElement("button");
      pill.type = "button";
      pill.className = "pill";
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
      return;
    }

    const card = document.createElement("div");
    card.className = "card";

    // Header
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

    // Score buttons 1-5
    const scoresRow = document.createElement("div");
    scoresRow.className = "scores";
    for (let n = 1; n <= 5; n += 1) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `score-btn${state.score === n ? " is-selected" : ""}`;
      btn.textContent = String(n);
      btn.addEventListener("click", () => {
        state.score = state.score === n ? null : n;
        render();
        scheduleSave(true);
      });
      scoresRow.appendChild(btn);
    }
    card.appendChild(scoresRow);

    // Tag chips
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

    // Note input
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

    // Footer
    const footer = document.createElement("div");
    footer.className = "footer";
    const hint = document.createElement("span");
    hint.className = "hint";
    hint.textContent = "Keys 1–5 to rate";
    const status = document.createElement("span");
    status.className = "status";
    status.id = "br-status";
    status.textContent = "Saved";
    footer.append(hint, status);
    card.appendChild(footer);

    shadowRoot.appendChild(card);
  }

  function destroy() {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      saveTimer = null;
    }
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
  }

  async function updateContext(ctx, blindMode) {
    currentBlindMode = Boolean(blindMode);

    if (!currentBlindMode || !ctx || !ctx.reelId) {
      currentCtx = null;
      destroy();
      return;
    }

    const sameReel =
      currentCtx &&
      currentCtx.reelId === ctx.reelId &&
      currentCtx.username === ctx.username;

    currentCtx = ctx;

    if (!sameReel) {
      const [existing] = await Promise.all([
        Storage.getReel(ctx.username, ctx.reelId),
        loadCollapsedPref()
      ]);

      // Guard if context changed while awaiting storage
      if (!currentBlindMode || !currentCtx || currentCtx.reelId !== ctx.reelId) return;

      state = {
        score: existing && typeof existing.score === "number" ? existing.score : null,
        tags: existing && Array.isArray(existing.tags) ? [...existing.tags] : [],
        note: existing && typeof existing.note === "string" ? existing.note : ""
      };
    }

    ensureHost();
    attachKeyListener();
    render();
  }

  window.BlindReelRating = {
    updateContext,
    destroy
  };
})();
