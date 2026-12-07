(() => {
  "use strict";

  const hasWindow = typeof window !== "undefined";
  const CFG = hasWindow ? window.BLINDREEL_CONFIG : null;
  const Storage = hasWindow ? window.BlindReelStorage : null;

  let gridObserver = null;
  let observedProfile = null;
  const observedTiles = new WeakSet();

  let settleTimer = null;
  let settleObserver = null;
  let pendingReelId = null;

  const recentSignatures = new Map();
  let lastCaptureMeta = {
    reelId: null,
    views: { selector: "not found", value: null, source: "not found" },
    likes: { selector: "not found", value: null, source: "not found" },
    comments: { selector: "not found", value: null, source: "not found" },
    caption: { selector: "not found", value: null, source: "not found" }
  };

  function log(...args) {
    if (CFG && CFG.debug) {
      console.log("[BlindReel:capture]", ...args);
    }
  }

  function parseCount(raw) {
    if (typeof raw !== "string") return null;
    const cleaned = raw.trim();
    if (!cleaned) return null;

    let numToken = null;
    let suffix = "";

    const standalone = cleaned.match(/^([\d.,]+)\s*([KMB])?$/i);
    if (standalone) {
      numToken = standalone[1];
      suffix = (standalone[2] || "").toUpperCase();
    } else {
      const phrase = cleaned.match(
        /^(?:and\s+)?([\d.,]+)\s*([KMB])?\s+(?:likes?|views?|plays?|comments?|others?)$/i
      );
      if (!phrase) return null;
      numToken = phrase[1];
      suffix = (phrase[2] || "").toUpperCase();
    }

    if (!numToken || !/\d/.test(numToken)) return null;

    let normalized;
    if (suffix) {
      if (/^\d+,\d{1,2}$/.test(numToken)) {
        normalized = numToken.replace(",", ".");
      } else if (/^\d{1,3}(?:,\d{3})+(?:\.\d+)?$/.test(numToken)) {
        normalized = numToken.replace(/,/g, "");
      } else if (/^\d+(?:\.\d+)?$/.test(numToken)) {
        normalized = numToken;
      } else {
        return null;
      }
    } else if (/^\d{1,3}(?:,\d{3})+$/.test(numToken) || /^\d+$/.test(numToken)) {
      normalized = numToken.replace(/,/g, "");
    } else {
      return null;
    }

    const num = parseFloat(normalized);
    if (!Number.isFinite(num)) return null;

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

  function isCommentRow(container) {
    if (!container) return false;
    if (container.querySelector('a[href*="/c/"]')) return true;
    const buttons = container.querySelectorAll('button, [role="button"], span');
    for (const btn of buttons) {
      if (btn.children.length === 0 && CFG.context.replyLabelRegex.test(btn.textContent.trim())) {
        return true;
      }
    }
    return false;
  }

  function isInsideComment(el) {
    if (!el || !CFG) return false;
    const li = el.closest("li");
    if (li && isCommentRow(li)) return true;
    const list = el.closest(CFG.context.commentContainerSelectors);
    if (list && isCommentRow(list)) return true;
    return false;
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

  function getPathname(href) {
    try {
      return new URL(href, location.origin).pathname;
    } catch (_err) {
      return "";
    }
  }

  function findBoundContainer(reelId) {
    if (!reelId || !CFG) return null;
    const candidates = [
      document.querySelector('div[role="dialog"]'),
      document.querySelector("article"),
      document.querySelector("main")
    ].filter(Boolean);

    for (const container of candidates) {
      const links = container.querySelectorAll(CFG.selectors.gridTileLinks);
      for (const a of links) {
        if (a.closest("nav, aside")) continue;
        if (isInsideComment(a)) continue;
        const path = getPathname(a.href);
        const match = path.match(CFG.context.exactReelAnchorRegex);
        if (match && match[1] === reelId) {
          return container;
        }
      }
    }

    // Standalone permalink page fallback: no other reel links exist inside main/article
    const standalone = document.querySelector("article") || document.querySelector("main");
    if (standalone) {
      const pathMatch = location.pathname.match(CFG.context.reelPathRegex);
      if (pathMatch && pathMatch[1] === reelId) {
        const otherLinks = standalone.querySelectorAll(CFG.selectors.gridTileLinks);
        let conflict = false;
        for (const a of otherLinks) {
          if (isInsideComment(a)) continue;
          const m = getPathname(a.href).match(CFG.context.exactReelAnchorRegex);
          if (m && m[1] !== reelId) {
            conflict = true;
            break;
          }
        }
        if (!conflict) return standalone;
      }
    }

    return null;
  }

  function findPrimaryActionBar(scope) {
    if (!scope || !CFG) return null;
    const sections = scope.querySelectorAll("section");
    for (const sec of sections) {
      if (isInsideComment(sec)) continue;
      const svgs = Array.from(sec.querySelectorAll("svg"));
      const hasLike = svgs.some((s) => CFG.capture.likeIconLabels.some((re) => re.test(getSvgLabel(s))));
      const hasComment = svgs.some((s) => CFG.capture.commentIconLabels.some((re) => re.test(getSvgLabel(s))));
      if (hasLike && hasComment) return sec;
    }

    const svgs = scope.querySelectorAll("svg");
    for (const svg of svgs) {
      if (isInsideComment(svg)) continue;
      if (CFG.capture.likeIconLabels.some((re) => re.test(getSvgLabel(svg)))) {
        return svg.closest("section") || svg.parentElement?.parentElement?.parentElement || scope;
      }
    }
    return null;
  }

  function extractIconCount(bar, labelPatterns) {
    if (!bar || !CFG) return null;
    const svgs = bar.querySelectorAll("svg");
    for (const svg of svgs) {
      if (isInsideComment(svg)) continue;
      const label = getSvgLabel(svg);
      if (!label || !labelPatterns.some((re) => re.test(label))) continue;

      const btn = svg.closest(CFG.selectors.actionButtonAncestor);
      if (btn) {
        const inner = findLeafCount(btn);
        if (inner !== null) return { value: inner, selector: `svg[aria-label="${label}"]` };
      }

      const anchor = btn || svg;
      const wrapper = anchor.parentElement;
      if (wrapper && wrapper.children.length <= 4) {
        for (const sibling of wrapper.children) {
          if (sibling === anchor || sibling.contains(svg)) continue;
          if (sibling.querySelector("svg")) continue;
          const sibVal = findLeafCount(sibling);
          if (sibVal !== null) return { value: sibVal, selector: `svg[aria-label="${label}"]+sibling` };
        }
      }
    }
    return null;
  }

  function extractPhraseCount(scope, phraseRegex, selectorLabel) {
    if (!scope || !CFG) return null;
    const candidates = scope.querySelectorAll(CFG.selectors.textCandidates);
    for (const el of candidates) {
      if (isInsideComment(el)) continue;
      if (el.closest('[contenteditable="true"], input, textarea')) continue;
      if (el.querySelector("svg, article, time")) continue;
      const text = el.textContent.trim();
      if (!text || text.length > CFG.maxTextLength) continue;
      const match = text.match(phraseRegex);
      if (match && match[1]) {
        const parsed = parseCount(match[1]);
        if (parsed !== null) return { value: parsed, selector: selectorLabel };
      }
    }
    return null;
  }

  function cleanCaptionCandidate(raw, owner) {
    if (typeof raw !== "string" || !CFG) return "";
    let firstLine = raw.split(/\r?\n/)[0].replace(/\s+/g, " ").trim();
    if (!firstLine) return "";

    if (owner) {
      const escaped = owner.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      firstLine = firstLine.replace(new RegExp(`^@?${escaped}\\s*[:\\-]?\\s*`, "i"), "").trim();
    }

    if (firstLine.length > 80) {
      firstLine = firstLine.replace(/(\s+#\S+)+\s*$/, "").trim();
    }
    if (firstLine.length > 80) {
      firstLine = `${firstLine.slice(0, 77).trimEnd()}...`;
    }

    if (firstLine.length < 3) return "";
    if (CFG.capture.captionRejectPatterns.some((re) => re.test(firstLine))) return "";
    return firstLine;
  }

  function isValidAltCaption(alt) {
    if (typeof alt !== "string" || !CFG) return false;
    const trimmed = alt.trim();
    if (!trimmed) return false;
    if (CFG.capture.altRejectPatterns.some((re) => re.test(trimmed))) return false;
    return true;
  }

  function extractCaption(scope, owner) {
    if (!scope || !CFG) return { value: "", selector: "not found", source: "not found" };

    // 1. Owner's caption block at top of post/comment list
    const candidates = scope.querySelectorAll(CFG.capture.captionSelectors);
    for (const el of candidates) {
      if (el.closest("header")) continue;
      const cleaned = cleanCaptionCandidate(el.textContent, owner);
      if (cleaned) {
        return { value: cleaned, selector: el.tagName.toLowerCase(), source: "caption-block" };
      }
    }

    // 2. og:description / og:title on permalink pages (not when a modal overlays a profile)
    if (!document.querySelector('div[role="dialog"]')) {
      const ogDesc = document.querySelector('meta[property="og:description"]')?.getAttribute("content") || "";
      const quotedMatch = ogDesc.match(/:\s*["“](.+?)["”]\s*$/);
      const fromOg = cleanCaptionCandidate(quotedMatch ? quotedMatch[1] : ogDesc, owner);
      if (fromOg) {
        return { value: fromOg, selector: 'meta[property="og:description"]', source: "meta" };
      }

      const ogTitle = document.querySelector('meta[property="og:title"]')?.getAttribute("content") || document.title || "";
      const titleMatch = ogTitle.match(/on Instagram:\s*["“]?(.+?)["”]?\s*$/i);
      if (titleMatch) {
        const fromTitle = cleanCaptionCandidate(titleMatch[1], owner);
        if (fromTitle) {
          return { value: fromTitle, selector: 'meta[property="og:title"]', source: "meta" };
        }
      }
    }

    // 3. Image alt if it reads like a caption
    const imgs = scope.querySelectorAll("img[alt]");
    for (const img of imgs) {
      if (img.closest("header")) continue;
      const alt = img.getAttribute("alt") || "";
      if (!isValidAltCaption(alt)) continue;
      const cleaned = cleanCaptionCandidate(alt, owner);
      if (cleaned) {
        return { value: cleaned, selector: "img[alt]", source: "alt" };
      }
    }

    return { value: "", selector: "not found", source: "not found" };
  }

  function extractThumbUrl(scope) {
    if (!scope) return "";
    const video = scope.querySelector("video[poster]");
    if (video && video.poster) return video.poster;
    const imgs = scope.querySelectorAll("img[src]");
    for (const img of imgs) {
      if (img.closest("header")) continue;
      if (img.src && !img.src.startsWith("data:")) return img.src;
    }
    return "";
  }

  function performReelCapture(ctx) {
    if (!ctx || !ctx.reelId || !Storage || !CFG) return;
    const currentPathMatch = location.pathname.match(CFG.context.reelPathRegex);
    if (!currentPathMatch || currentPathMatch[1] !== ctx.reelId) {
      log("Skipped capture: URL reelId changed before settle", ctx.reelId);
      return;
    }

    const scope = findBoundContainer(ctx.reelId);
    if (!scope) {
      log("Skipped capture: no DOM container matched reelId", ctx.reelId);
      return;
    }

    const actionBar = findPrimaryActionBar(scope);

    let likes = null;
    let likesSource = null;
    let likesApprox = false;
    let likesSelector = "not found";

    const barLikes = extractIconCount(actionBar, CFG.capture.likeIconLabels);
    if (barLikes !== null) {
      likes = barLikes.value;
      likesSource = "actionbar";
      likesSelector = barLikes.selector;
    } else {
      const phraseLikes = extractPhraseCount(scope, CFG.capture.likePhrase, "likePhrase");
      if (phraseLikes !== null) {
        likes = phraseLikes.value;
        likesSource = "text";
        likesSelector = phraseLikes.selector;
      } else {
        const approxLikes = extractPhraseCount(scope, CFG.capture.likedByOthersPhrase, "likedByOthersPhrase");
        if (approxLikes !== null) {
          likes = approxLikes.value;
          likesSource = "text";
          likesApprox = true;
          likesSelector = approxLikes.selector;
        }
      }
    }

    let comments = null;
    let commentsSource = null;
    let commentsSelector = "not found";
    const barComments = extractIconCount(actionBar, CFG.capture.commentIconLabels);
    if (barComments !== null) {
      comments = barComments.value;
      commentsSource = "actionbar";
      commentsSelector = barComments.selector;
    } else {
      const phraseComments = extractPhraseCount(scope, CFG.capture.commentPhrase, "commentPhrase");
      if (phraseComments !== null) {
        comments = phraseComments.value;
        commentsSource = "text";
        commentsSelector = phraseComments.selector;
      }
    }

    let views = null;
    let viewsSource = null;
    let viewsSelector = "not found";
    const phraseViews = extractPhraseCount(scope, CFG.capture.viewPhrase, "viewPhrase");
    if (phraseViews !== null) {
      views = phraseViews.value;
      viewsSource = "text";
      viewsSelector = phraseViews.selector;
    }

    const capInfo = extractCaption(scope, ctx.owner || ctx.reviewedProfile);
    const caption = capInfo.value;
    const thumbUrl = extractThumbUrl(scope);

    lastCaptureMeta = {
      reelId: ctx.reelId,
      views: { selector: viewsSelector, value: views, source: viewsSource || "not found" },
      likes: { selector: likesSelector, value: likes, source: likesSource || "not found" },
      comments: { selector: commentsSelector, value: comments, source: commentsSource || "not found" },
      caption: { selector: capInfo.selector, value: caption || null, source: capInfo.source }
    };

    // A4 duplicate guard: drop if identical non-empty caption + metrics already saved for a different reelId
    if (caption && (views !== null || likes !== null || comments !== null)) {
      const sig = JSON.stringify({ caption, views, likes, comments });
      const prevReelId = recentSignatures.get(sig);
      if (prevReelId && prevReelId !== ctx.reelId) {
        log("Dropped duplicate capture signature for", ctx.reelId, "(matches", prevReelId, ")");
        return;
      }
      recentSignatures.set(sig, ctx.reelId);
    }

    const metrics = {
      views,
      likes,
      comments,
      likesApprox,
      sources: { views: viewsSource, likes: likesSource, comments: commentsSource },
      owner: ctx.owner || "",
      caption,
      thumbUrl,
      url: ctx.url || location.href,
      capturedAt: Date.now()
    };

    log("Captured reel metrics:", ctx.reviewedProfile, ctx.reelId, metrics);
    Storage.saveMetrics(ctx.reviewedProfile, ctx.reelId, metrics);
  }

  function stopSettleObserver() {
    if (settleTimer !== null) {
      clearTimeout(settleTimer);
      settleTimer = null;
    }
    if (settleObserver) {
      settleObserver.disconnect();
      settleObserver = null;
    }
  }

  function captureActiveReel(ctx) {
    if (!ctx || !ctx.reelId || !Storage || !CFG) {
      pendingReelId = null;
      stopSettleObserver();
      return;
    }

    if (pendingReelId === ctx.reelId && settleTimer !== null) {
      return;
    }

    pendingReelId = ctx.reelId;
    stopSettleObserver();

    const target =
      document.querySelector('div[role="dialog"]') ||
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;

    const resetTimer = () => {
      if (settleTimer !== null) clearTimeout(settleTimer);
      settleTimer = setTimeout(() => {
        settleTimer = null;
        if (settleObserver) {
          settleObserver.disconnect();
          settleObserver = null;
        }
        performReelCapture(ctx);
      }, 400);
    };

    if (target) {
      settleObserver = new MutationObserver(resetTimer);
      settleObserver.observe(target, { childList: true, subtree: true, characterData: true });
    }
    resetTimer();
  }

  function getExactGridReelId(tile) {
    if (!tile || !tile.href || !CFG) return null;
    if (tile.closest('div[role="dialog"], article, nav, aside')) return null;
    if (isInsideComment(tile)) return null;
    const path = getPathname(tile.href);
    const match = path.match(CFG.context.exactReelAnchorRegex);
    return match ? match[1] : null;
  }

  function extractGridHoverStats(tile) {
    let likes = null;
    let comments = null;
    const listItems = Array.from(tile.querySelectorAll("ul li"));
    if (listItems.length === 0) return { likes, comments };

    listItems.forEach((li, idx) => {
      const svgs = Array.from(li.querySelectorAll("svg"));
      const count = findLeafCount(li);
      if (count === null) return;

      const isLike = svgs.some((s) => CFG.capture.likeIconLabels.some((re) => re.test(getSvgLabel(s))));
      const isComment = svgs.some((s) => CFG.capture.commentIconLabels.some((re) => re.test(getSvgLabel(s))));

      if (isLike) likes = count;
      else if (isComment) comments = count;
      else if (listItems.length === 2) {
        if (idx === 0) likes = count;
        if (idx === 1) comments = count;
      }
    });

    return { likes, comments };
  }

  function captureGridTile(tile, profileUsername) {
    if (!tile || !profileUsername || !Storage || !CFG) return;
    const reelId = getExactGridReelId(tile);
    if (!reelId) return;

    const hasViewIcon = Boolean(tile.querySelector(CFG.selectors.viewIcons)) ||
      Array.from(tile.querySelectorAll("svg")).some((s) =>
        CFG.capture.viewIconLabels.some((re) => re.test(getSvgLabel(s)))
      );

    let views = null;
    if (hasViewIcon) {
      const viewSvg = tile.querySelector(CFG.selectors.viewIcons) ||
        Array.from(tile.querySelectorAll("svg")).find((s) =>
          CFG.capture.viewIconLabels.some((re) => re.test(getSvgLabel(s)))
        );
      const badgeGroup = viewSvg ? (viewSvg.closest("div") || viewSvg.parentElement) : null;
      if (badgeGroup) {
        const v = findLeafCount(badgeGroup) ?? findLeafCount(badgeGroup.parentElement);
        if (v !== null) views = v;
      }
    }

    const { likes, comments } = extractGridHoverStats(tile);

    const img = tile.querySelector("img");
    const thumbUrl = img && img.src && !img.src.startsWith("data:") ? img.src : "";
    let caption = "";
    if (img && isValidAltCaption(img.alt)) {
      caption = cleanCaptionCandidate(img.alt, profileUsername);
    }

    if (views !== null || likes !== null || comments !== null || thumbUrl || caption) {
      Storage.saveMetrics(profileUsername, reelId, {
        views,
        likes,
        comments,
        sources: {
          views: views !== null ? "grid" : null,
          likes: likes !== null ? "grid" : null,
          comments: comments !== null ? "grid" : null
        },
        owner: profileUsername,
        caption,
        thumbUrl,
        url: tile.href,
        capturedAt: Date.now()
      });
    }
  }

  function ensureGridObserver(profileUsername) {
    if (observedProfile !== profileUsername) {
      if (gridObserver) {
        gridObserver.disconnect();
        gridObserver = null;
      }
      observedProfile = profileUsername;
    }
    if (!gridObserver && profileUsername && typeof IntersectionObserver === "function") {
      gridObserver = new IntersectionObserver((entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            captureGridTile(entry.target, observedProfile);
          }
        }
      }, { threshold: 0.1 });
    }
  }

  function captureProfileGrid(profileUsername) {
    if (!profileUsername || !Storage || !CFG) return;
    ensureGridObserver(profileUsername);

    const tiles = document.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const tile of tiles) {
      const reelId = getExactGridReelId(tile);
      if (!reelId) continue;
      captureGridTile(tile, profileUsername);
      if (gridObserver && !observedTiles.has(tile)) {
        observedTiles.add(tile);
        gridObserver.observe(tile);
      }
    }
  }

  function stopGridObserver() {
    if (gridObserver) {
      gridObserver.disconnect();
      gridObserver = null;
    }
    observedProfile = null;
  }

  // A7: Sanitized DOM snapshot for debugging selectors (nothing sent anywhere)
  function sanitizeNodeHtml(el) {
    if (!el) return "";
    const clone = el.cloneNode(true);
    const all = [clone, ...clone.querySelectorAll("*")];
    for (const node of all) {
      node.removeAttribute("src");
      node.removeAttribute("srcset");
      node.removeAttribute("style");
      if (node.tagName === "A" && node.hasAttribute("href")) {
        node.setAttribute("href", getPathname(node.href));
      }
    }
    return clone.outerHTML.slice(0, 1200);
  }

  function buildDebugSnapshot(ctx, blindMode) {
    const version = (typeof chrome !== "undefined" && chrome.runtime?.getManifest)
      ? chrome.runtime.getManifest().version
      : "";

    const tiles = [];
    const gridAnchors = document.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const a of gridAnchors) {
      if (tiles.length >= 3) break;
      const reelId = getExactGridReelId(a);
      if (!reelId) continue;
      tiles.push({
        hrefPath: getPathname(a.href),
        outerHTML: sanitizeNodeHtml(a)
      });
    }

    let modalOutline = null;
    if (ctx && ctx.reelId) {
      const scope = findBoundContainer(ctx.reelId) || document.querySelector('div[role="dialog"]') || document.querySelector("article");
      if (scope) {
        const header = scope.querySelector("header");
        const bar = findPrimaryActionBar(scope);
        const cap = scope.querySelector(CFG.capture.captionSelectors);
        const likesEl = Array.from(scope.querySelectorAll(CFG.selectors.textCandidates))
          .find((el) => !isInsideComment(el) && (CFG.capture.likePhrase.test(el.textContent) || CFG.capture.likedByOthersPhrase.test(el.textContent)));
        modalOutline = {
          header: header ? sanitizeNodeHtml(header) : null,
          captionBlock: cap ? sanitizeNodeHtml(cap) : null,
          actionBar: bar ? sanitizeNodeHtml(bar) : null,
          likesLine: likesEl ? sanitizeNodeHtml(likesEl) : null
        };
      }
    }

    return {
      url: location.href,
      reviewedProfile: ctx ? ctx.reviewedProfile : null,
      reelId: ctx ? ctx.reelId : null,
      blindMode: Boolean(blindMode),
      version,
      gridTiles: tiles,
      modalOutline,
      metrics: lastCaptureMeta.reelId === (ctx ? ctx.reelId : null) ? lastCaptureMeta : "not captured"
    };
  }

  const api = {
    parseCount,
    captureActiveReel,
    captureProfileGrid,
    stopGridObserver,
    buildDebugSnapshot
  };

  if (hasWindow) {
    window.BlindReelCapture = api;
  }
  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
})();
