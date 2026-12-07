(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;

  let gridObserver = null;
  let observedProfile = null;
  const observedTiles = new WeakSet();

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
    if (!el) return false;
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

  // Locate the post's primary action bar (contains Like + Comment icons together, outside comments)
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

    // Reels page rail: find the Like icon outside comments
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
      if (isInsideComment(el)) continue;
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

  function extractCaption(scope) {
    if (!scope || !CFG) return "";
    const candidates = scope.querySelectorAll(CFG.capture.captionSelectors);
    for (const el of candidates) {
      if (isInsideComment(el) && el.tagName.toLowerCase() !== "h1") continue;
      if (el.closest("header")) continue;
      const text = el.textContent.replace(/\s+/g, " ").trim();
      if (text.length >= 4 && !CFG.textPatterns.compactCount.test(text)) {
        return text.length > 60 ? `${text.slice(0, 57)}...` : text;
      }
    }
    return "";
  }

  function captureActiveReel(ctx) {
    if (!ctx || !ctx.reelId || !Storage || !CFG) return;

    const scope =
      document.querySelector('div[role="dialog"]') ||
      document.querySelector("article") ||
      document.querySelector("main") ||
      document.body;
    if (!scope) return;

    const actionBar = findPrimaryActionBar(scope);

    let likes = null;
    let likesSource = null;
    let likesApprox = false;

    const barLikes = extractIconCount(actionBar, CFG.capture.likeIconLabels);
    if (barLikes !== null) {
      likes = barLikes;
      likesSource = "actionbar";
    } else {
      const phraseLikes = extractPhraseCount(scope, CFG.capture.likePhrase);
      if (phraseLikes !== null) {
        likes = phraseLikes;
        likesSource = "text";
      } else {
        const approxLikes = extractPhraseCount(scope, CFG.capture.likedByOthersPhrase);
        if (approxLikes !== null) {
          likes = approxLikes;
          likesSource = "text";
          likesApprox = true;
        }
      }
    }

    let comments = null;
    let commentsSource = null;
    const barComments = extractIconCount(actionBar, CFG.capture.commentIconLabels);
    if (barComments !== null) {
      comments = barComments;
      commentsSource = "actionbar";
    } else {
      const phraseComments = extractPhraseCount(scope, CFG.capture.commentPhrase);
      if (phraseComments !== null) {
        comments = phraseComments;
        commentsSource = "text";
      }
    }

    let views = null;
    let viewsSource = null;
    const phraseViews = extractPhraseCount(scope, CFG.capture.viewPhrase);
    if (phraseViews !== null) {
      views = phraseViews;
      viewsSource = "text";
    }

    const caption = extractCaption(scope);

    const metrics = {
      views,
      likes,
      comments,
      likesApprox,
      sources: { views: viewsSource, likes: likesSource, comments: commentsSource },
      owner: ctx.owner || "",
      caption,
      url: ctx.url || location.href,
      capturedAt: Date.now()
    };

    log("Captured reel metrics:", ctx.reviewedProfile, ctx.reelId, metrics);
    Storage.saveMetrics(ctx.reviewedProfile, ctx.reelId, metrics);
  }

  function getExactGridReelId(tile) {
    if (!tile || !tile.href) return null;
    if (tile.closest('div[role="dialog"], article, nav, aside')) return null;
    if (isInsideComment(tile)) return null;
    try {
      const url = new URL(tile.href, location.origin);
      const match = url.pathname.match(CFG.context.exactReelAnchorRegex);
      return match ? match[1] : null;
    } catch (_err) {
      return null;
    }
  }

  function captureGridTile(tile, profileUsername) {
    if (!tile || !profileUsername || !Storage || !CFG) return;
    const reelId = getExactGridReelId(tile);
    if (!reelId) return;

    const hasViewIcon = Boolean(tile.querySelector(CFG.selectors.viewIcons)) ||
      Array.from(tile.querySelectorAll("svg")).some((s) =>
        CFG.capture.viewIconLabels.some((re) => re.test(getSvgLabel(s)))
      );

    const isReelsTab = /\/reels\/?$/.test(location.pathname);
    if (!hasViewIcon && !isReelsTab) return;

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
        sources: { views: "grid", likes: null, comments: null },
        owner: profileUsername,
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

  window.BlindReelCapture = {
    parseCount,
    captureActiveReel,
    captureProfileGrid,
    stopGridObserver
  };
})();
