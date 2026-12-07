(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;
  const Analysis = window.BlindReelAnalysis;
  const Design = window.BlindReelDesign;
  const Capture = window.BlindReelCapture;
  const Rating = window.BlindReelRating;
  const Compare = window.BlindReelCompare;
  if (!CFG) return;

  let blindMode = false;
  let observer = null;
  let scanTimer = null;
  let lastUrl = location.href;
  let stickyReviewedProfile = null;
  let currentContext = {
    reviewedProfile: CFG.context.unassignedKey,
    owner: "",
    profileUsername: null,
    isProfile: false,
    reelId: null,
    url: location.href
  };

  function log(...args) {
    if (CFG.debug) {
      console.log("[BlindReel]", ...args);
    }
  }

  function isElementHidden(el) {
    return el.hasAttribute(CFG.hiddenAttr);
  }

  function markHidden(el, mode = CFG.hiddenValues.invisible) {
    if (!el || el === document.documentElement || el === document.body) return;
    if (isElementHidden(el)) return;
    el.setAttribute(CFG.hiddenAttr, mode);
  }

  function clearHiddenAttributes() {
    const marked = document.querySelectorAll(`[${CFG.hiddenAttr}]`);
    for (const el of marked) {
      el.removeAttribute(CFG.hiddenAttr);
    }
  }

  function isActionOrViewSvg(svg) {
    if (!svg || svg.tagName.toLowerCase() !== "svg") return false;
    if (svg.matches(CFG.selectors.actionIcons) || svg.matches(CFG.selectors.viewIcons)) {
      return true;
    }
    const titleEl = svg.querySelector("title");
    if (!titleEl) return false;
    const title = titleEl.textContent.trim();
    return CFG.svgTitlePatterns.some((re) => re.test(title));
  }

  function isLeafCountElement(el) {
    if (!el || el.children.length > 0) return false;
    const text = el.textContent.trim();
    if (!text || text.length > 20) return false;
    return CFG.textPatterns.compactCount.test(text);
  }

  function hideCountsInside(container) {
    if (!container) return;
    const candidates = container.querySelectorAll("span, div");
    for (const el of candidates) {
      if (isLeafCountElement(el)) {
        markHidden(el, CFG.hiddenValues.invisible);
      }
    }
  }

  // Surface: Reels action rail, feed action bar, permalink action bar.
  // Hides only the count text so the icon button remains clickable.
  function hideActionIconCounts(root) {
    const svgs = root.querySelectorAll("svg");
    for (const svg of svgs) {
      if (!isActionOrViewSvg(svg)) continue;

      const btn = svg.closest(CFG.selectors.actionButtonAncestor);
      if (btn) {
        hideCountsInside(btn);
      }

      // Instagram often places the count span as a sibling of the icon button.
      const anchor = btn || svg;
      const wrapper = anchor.parentElement;
      if (wrapper && wrapper.children.length <= 4) {
        for (const sibling of wrapper.children) {
          if (sibling === anchor || sibling.contains(svg)) continue;
          if (sibling.querySelector("svg")) continue;
          if (isLeafCountElement(sibling)) {
            markHidden(sibling, CFG.hiddenValues.invisible);
          } else {
            hideCountsInside(sibling);
          }
        }
      }
    }
  }

  function hideTileStatGroup(el, tile) {
    if (!el || !tile) return;
    // Walk up to the smallest stat group (li, ul, or small div/span without img/video/type-icon)
    let group = el;
    let cur = el.parentElement;
    while (cur && cur !== tile) {
      if (cur.querySelector("img, video") || cur.querySelector(CFG.selectors.gridTypeIcons)) {
        break;
      }
      if (cur.tagName === "UL" || cur.tagName === "LI") {
        group = cur;
        if (cur.tagName === "UL") break;
      } else if (cur.children.length <= 3 && cur.textContent.trim().length <= 40) {
        group = cur;
      } else {
        break;
      }
      cur = cur.parentElement;
    }
    markHidden(group, CFG.hiddenValues.invisible);
    markHidden(el, CFG.hiddenValues.invisible);
  }

  function hideGridTileCountsForTile(tile) {
    if (!tile) return;
    const uls = tile.querySelectorAll("ul");
    for (const ul of uls) {
      if (!ul.querySelector("img, video")) {
        markHidden(ul, CFG.hiddenValues.invisible);
      }
    }

    const leaves = tile.querySelectorAll("span, div, li");
    for (const el of leaves) {
      if (isLeafCountElement(el)) {
        hideTileStatGroup(el, tile);
      }
    }

    const viewSvgs = tile.querySelectorAll(CFG.selectors.viewIcons);
    for (const svg of viewSvgs) {
      hideTileStatGroup(svg, tile);
    }
  }

  // Surface: Profile grid tiles, explore grid, and reels tab tiles.
  // Hides hover overlay counts and reel view-count groups without breaking tile links or hiding type icons.
  function hideGridTileCounts(root) {
    const tiles = root.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const tile of tiles) {
      hideGridTileCountsForTile(tile);
    }
  }

  // Surface: Feed posts & permalink pages ("1,234 likes", "Liked by ... and others", "View all X comments").
  function hideEngagementPhrases(root) {
    const candidates = root.querySelectorAll(CFG.selectors.textCandidates);
    for (const el of candidates) {
      if (isElementHidden(el)) continue;
      if (el.closest('[contenteditable="true"], input, textarea')) continue;
      if (el.querySelector("svg, article, time")) continue;

      const text = el.textContent.trim();
      if (!text || text.length > CFG.maxTextLength) continue;

      const matchesPhrase = CFG.textPatterns.engagementPhrases.some((re) => re.test(text));
      if (matchesPhrase) {
        markHidden(el, CFG.hiddenValues.invisible);
      }
    }
  }

  function isOwnNode(node) {
    if (!node || node.nodeType !== Node.ELEMENT_NODE) return false;
    if (node.id === CFG.ui.overlayHostId || node.id === CFG.ui.compareHostId) return true;
    if (node.classList && node.classList.contains(CFG.ui.gridBadgeClass)) return true;
    if (node.closest && (node.closest(`#${CFG.ui.overlayHostId}`) || node.closest(`#${CFG.ui.compareHostId}`))) {
      return true;
    }
    return false;
  }

  function isOwnMutation(mutations) {
    if (!mutations || mutations.length === 0) return false;
    for (const m of mutations) {
      if (isOwnNode(m.target)) continue;
      const added = Array.from(m.addedNodes || []);
      const removed = Array.from(m.removedNodes || []);
      const touched = [...added, ...removed];
      if (touched.length > 0 && touched.every(isOwnNode)) continue;
      return false;
    }
    return true;
  }

  function extractPostOwner() {
    for (const selector of CFG.context.postHeaderOwnerSelectors) {
      const links = document.querySelectorAll(selector);
      for (const link of links) {
        if (link.closest(CFG.context.excludedNavSelectors)) continue;
        const href = link.getAttribute("href") || "";
        const match = href.match(/^\/([A-Za-z0-9._]{1,30})\/?$/);
        if (!match) continue;
        const seg = match[1];
        if (CFG.context.nonProfileSegments.includes(seg.toLowerCase())) continue;
        return seg;
      }
    }
    return "";
  }

  function detectContext() {
    const pathname = location.pathname;
    const reelMatch = pathname.match(CFG.context.reelUrlWithUserRegex);

    if (reelMatch) {
      const urlUser = reelMatch[1];
      const reelId = reelMatch[2];
      if (urlUser && !CFG.context.nonProfileSegments.includes(urlUser.toLowerCase())) {
        stickyReviewedProfile = urlUser;
      }
      const owner = extractPostOwner();
      const reviewedProfile = stickyReviewedProfile || owner || CFG.context.unassignedKey;
      return {
        reviewedProfile,
        owner,
        profileUsername: stickyReviewedProfile,
        isProfile: false,
        reelId,
        url: location.href
      };
    }

    const profileMatch = pathname.match(CFG.context.profilePathRegex);
    if (profileMatch) {
      const seg = profileMatch[1];
      if (!CFG.context.nonProfileSegments.includes(seg.toLowerCase())) {
        stickyReviewedProfile = seg;
        return {
          reviewedProfile: seg,
          owner: seg,
          profileUsername: seg,
          isProfile: true,
          reelId: null,
          url: location.href
        };
      }
    }

    // Non-profile, non-reel route (e.g. Home feed, Explore, Direct)
    stickyReviewedProfile = null;
    return {
      reviewedProfile: CFG.context.unassignedKey,
      owner: "",
      profileUsername: null,
      isProfile: false,
      reelId: null,
      url: location.href
    };
  }

  function clearGridBadges() {
    const badges = document.querySelectorAll(`.${CFG.ui.gridBadgeClass}`);
    for (const badge of badges) {
      badge.remove();
    }
  }

  function getExactGridReelId(tile) {
    if (!tile || !tile.href) return null;
    if (tile.closest('div[role="dialog"], article, nav, aside')) return null;
    const commentContainer = tile.closest(CFG.context.commentContainerSelectors);
    if (commentContainer) return null;
    try {
      const url = new URL(tile.href, location.origin);
      const match = url.pathname.match(CFG.context.exactReelAnchorRegex);
      return match ? match[1] : null;
    } catch (_err) {
      return null;
    }
  }

  async function updateGridBadges(ctx) {
    if (!blindMode || !ctx || !ctx.isProfile || !ctx.profileUsername || !Storage) {
      clearGridBadges();
      return;
    }

    const profile = await Storage.getProfile(ctx.profileUsername);
    if (!blindMode) return;

    const revealed = Rating && Rating.isSessionRevealed();
    let perfRankMap = null;
    if (revealed && Analysis) {
      const rated = Object.entries(profile.reels)
        .filter(([, r]) => r && typeof r.score === "number")
        .map(([reelId, r]) => ({ reelId, ...r }));
      const analysis = Analysis.analyzeProfile(rated);
      if (analysis.ready) perfRankMap = analysis.perfRankMap;
    }

    const theme = Design ? Design.detectHostTheme() : "light";
    const tiles = document.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const tile of tiles) {
      const existingBadge = tile.querySelector(`.${CFG.ui.gridBadgeClass}`);
      const reelId = getExactGridReelId(tile);
      if (!reelId) {
        if (existingBadge) existingBadge.remove();
        continue;
      }

      const reel = profile.reels[reelId];
      if (reel && typeof reel.score === "number") {
        const perfRank = perfRankMap ? perfRankMap.get(reelId) : null;
        const label = revealed
          ? (perfRank ? `You ${reel.score} · #${perfRank}` : `You ${reel.score}`)
          : String(reel.score);

        if (existingBadge) {
          if (existingBadge.textContent !== label) {
            existingBadge.textContent = label;
          }
          if (existingBadge.getAttribute("data-theme") !== theme) {
            existingBadge.setAttribute("data-theme", theme);
          }
        } else {
          const badge = document.createElement("span");
          badge.className = CFG.ui.gridBadgeClass;
          badge.setAttribute("aria-hidden", "true");
          badge.setAttribute("data-theme", theme);
          badge.textContent = label;
          tile.appendChild(badge);
        }
      } else if (existingBadge) {
        existingBadge.remove();
      }
    }
  }

  function scanRoot(root) {
    if (!blindMode || !root || root.nodeType !== Node.ELEMENT_NODE) return;
    hideActionIconCounts(root);
    hideGridTileCounts(root);
    hideEngagementPhrases(root);
  }

  function scanDocument() {
    if (!blindMode) return;
    const target = document.body || document.documentElement;
    scanRoot(target);
    log("Scanned document");
  }

  function processPage() {
    currentContext = detectContext();

    // Capture metrics silently whether blind mode is ON or OFF
    if (Capture) {
      if (currentContext.reelId) {
        Capture.captureActiveReel(currentContext);
      }
      if (currentContext.isProfile && currentContext.profileUsername) {
        Capture.captureProfileGrid(currentContext.profileUsername);
      } else {
        Capture.stopGridObserver();
      }
    }

    if (blindMode) {
      scanDocument();
      if (Rating) {
        Rating.updateContext(currentContext, true);
      }
      if (Compare) {
        Compare.updateCompare(currentContext, true);
      }
      if (currentContext.isProfile && currentContext.profileUsername) {
        updateGridBadges(currentContext);
      } else {
        clearGridBadges();
      }
    } else {
      if (Rating) {
        Rating.updateContext(currentContext, false);
      }
      if (Compare) {
        Compare.updateCompare(currentContext, false);
      }
      clearGridBadges();
    }
  }

  function scheduleScan() {
    if (scanTimer !== null) {
      clearTimeout(scanTimer);
    }
    scanTimer = setTimeout(() => {
      scanTimer = null;
      if (location.href !== lastUrl) {
        lastUrl = location.href;
        log("SPA navigation detected:", lastUrl);
      }
      processPage();
    }, CFG.debounceMs);
  }

  function startObserver() {
    if (observer) return;
    const target = document.body || document.documentElement;
    observer = new MutationObserver((mutations) => {
      if (isOwnMutation(mutations)) return;
      scheduleScan();
    });
    observer.observe(target, {
      childList: true,
      subtree: true,
      characterData: true
    });
  }

  function setBlindMode(enabled) {
    const next = Boolean(enabled);
    if (next !== blindMode && Rating) {
      Rating.setSessionRevealed(false);
    }
    blindMode = next;
    document.documentElement.classList.toggle(CFG.rootClass, blindMode);

    if (!blindMode) {
      clearHiddenAttributes();
      clearGridBadges();
    }
    processPage();
    startObserver();
    log("Blind mode:", blindMode);
  }

  function setupListeners() {
    if (Rating) {
      Rating.onSessionRevealChange(() => {
        if (blindMode && currentContext.isProfile) {
          updateGridBadges(currentContext);
        }
      });
    }

    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (Object.prototype.hasOwnProperty.call(changes, "blindMode")) {
        setBlindMode(changes.blindMode.newValue);
      }
      if (Object.prototype.hasOwnProperty.call(changes, "blindreel_data")) {
        if (blindMode && currentContext.isProfile) {
          updateGridBadges(currentContext);
        }
        if (blindMode && Compare) {
          Compare.updateCompare(currentContext, true);
        }
      }
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (!message) return;
      if (message.type === "PING") {
        sendResponse({
          active: true,
          blindMode,
          profileUsername: currentContext.profileUsername || stickyReviewedProfile || null
        });
      } else if (message.type === "DEBUG_SNAPSHOT") {
        const snapshot = Capture ? Capture.buildDebugSnapshot(currentContext, blindMode) : null;
        sendResponse({ snapshot });
      }
    });

    // Synchronous hover hiding so dynamic grid hover overlays never flash counts
    document.addEventListener("pointerover", (event) => {
      if (!blindMode) return;
      const target = event.target;
      if (!target || typeof target.closest !== "function") return;
      const tile = target.closest(CFG.selectors.gridTileLinks);
      if (tile) hideGridTileCountsForTile(tile);
    }, true);

    if (Design) {
      Design.observeHostTheme((theme) => {
        const badges = document.querySelectorAll(`.${CFG.ui.gridBadgeClass}`);
        for (const b of badges) {
          b.setAttribute("data-theme", theme);
        }
      });
    }

    window.addEventListener("popstate", scheduleScan);
    window.addEventListener("hashchange", scheduleScan);
  }

  function init() {
    setupListeners();
    chrome.storage.local.get({ blindMode: false }, (result) => {
      setBlindMode(result.blindMode);
    });
  }

  init();
})();
