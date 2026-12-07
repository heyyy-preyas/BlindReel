(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;

  function log(...args) {
    if (CFG && CFG.debug) {
      console.log("[BlindReel:capture]", ...args);
    }
  }

  function parseCount(raw) {
    if (typeof raw !== "string") return null;
    const match = raw.trim().match(/^([\d,]+(?:\.\d+)?)\s*([KMB])?$/i);
    if (!match) return null;

    const num = parseFloat(match[1].replace(/,/g, ""));
    if (!Number.isFinite(num)) return null;

    const suffix = (match[2] || "").toUpperCase();
    const multiplier =
      suffix === "K" ? 1e3 :
      suffix === "M" ? 1e6 :
      suffix === "B" ? 1e9 : 1;

    return Math.round(num * multiplier);
  }

  function getSvgLabel(svg) {
    if (!svg) return "";
    const aria = svg.getAttribute("aria-label");
    if (aria) return aria.trim();
    const title = svg.querySelector("title");
    return title ? title.textContent.trim() : "";
  }

  function findLeafCount(container) {
    if (!container) return null;
    if (container.children.length === 0) {
      return parseCount(container.textContent);
    }
    const leaves = container.querySelectorAll("span, div");
    for (const el of leaves) {
      if (el.children.length === 0) {
        const val = parseCount(el.textContent);
        if (val !== null) return val;
      }
    }
    return null;
  }

  function extractIconCount(scope, labelPatterns) {
    if (!scope || !CFG) return null;
    const svgs = scope.querySelectorAll("svg");
    for (const svg of svgs) {
      const label = getSvgLabel(svg);
      if (!label || !labelPatterns.some((re) => re.test(label))) continue;

      const btn = svg.closest(CFG.selectors.actionButtonAncestor);
      if (btn) {
        const inner = findLeafCount(btn);
        if (inner !== null) return inner;
      }

      const anchor = btn || svg;
      const wrapper = anchor.parentElement;
      if (wrapper && wrapper.children.length <= 4) {
        for (const sibling of wrapper.children) {
          if (sibling === anchor || sibling.contains(svg)) continue;
          if (sibling.querySelector("svg")) continue;
          const sibVal = findLeafCount(sibling);
          if (sibVal !== null) return sibVal;
        }
      }
    }
    return null;
  }

  function extractPhraseCount(scope, phraseRegex) {
    if (!scope || !CFG) return null;
    const candidates = scope.querySelectorAll(CFG.selectors.textCandidates);
    for (const el of candidates) {
      if (el.closest('[contenteditable="true"], input, textarea')) continue;
      if (el.querySelector("svg, article, time")) continue;
      const text = el.textContent.trim();
      if (!text || text.length > CFG.maxTextLength) continue;
      const match = text.match(phraseRegex);
      if (match && match[1]) {
        const parsed = parseCount(match[1]);
        if (parsed !== null) return parsed;
      }
    }
    return null;
  }

  function captureActiveReel(ctx) {
    if (!ctx || !ctx.reelId || !Storage || !CFG) return;

    const scope =
      document.querySelector('div[role="dialog"]') ||
      document.querySelector("main") ||
      document.body;
    if (!scope) return;

    const likes =
      extractIconCount(scope, CFG.capture.likeIconLabels) ??
      extractPhraseCount(scope, CFG.capture.likePhrase) ??
      extractPhraseCount(scope, CFG.capture.likedByOthersPhrase);

    const comments =
      extractIconCount(scope, CFG.capture.commentIconLabels) ??
      extractPhraseCount(scope, CFG.capture.commentPhrase);

    const views =
      extractIconCount(scope, CFG.capture.viewIconLabels) ??
      extractPhraseCount(scope, CFG.capture.viewPhrase);

    const metrics = {
      views,
      likes,
      comments,
      url: ctx.url || location.href,
      capturedAt: Date.now()
    };

    log("Captured reel metrics:", ctx.username, ctx.reelId, metrics);
    Storage.saveMetrics(ctx.username, ctx.reelId, metrics);
  }

  function captureProfileGrid(profileUsername) {
    if (!profileUsername || !Storage || !CFG) return;

    const tiles = document.querySelectorAll('a[href*="/reel/"], a[href*="/reels/"]');
    for (const tile of tiles) {
      const href = tile.getAttribute("href") || "";
      const match = href.match(CFG.context.reelPathRegex);
      if (!match) continue;

      const reelId = match[1];
      const hasViewIcon = Boolean(tile.querySelector(CFG.selectors.viewIcons)) ||
        Array.from(tile.querySelectorAll("svg")).some((s) =>
          CFG.capture.viewIconLabels.some((re) => re.test(getSvgLabel(s)))
        );

      const isReelsTab = /\/reels\/?$/.test(location.pathname);
      if (!hasViewIcon && !isReelsTab) continue;

      let views = null;
      const spans = tile.querySelectorAll("span");
      for (const span of spans) {
        if (span.children.length === 0) {
          const val = parseCount(span.textContent);
          if (val !== null) {
            views = val;
            break;
          }
        }
      }

      if (views !== null) {
        Storage.saveMetrics(profileUsername, reelId, {
          views,
          likes: null,
          comments: null,
          url: tile.href,
          capturedAt: Date.now()
        });
      }
    }
  }

  window.BlindReelCapture = {
    parseCount,
    captureActiveReel,
    captureProfileGrid
  };
})();
