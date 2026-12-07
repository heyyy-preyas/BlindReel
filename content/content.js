(() => {
  "use strict";

  const CFG = window.BLINDREEL_CONFIG;
  const Storage = window.BlindReelStorage;
  const Capture = window.BlindReelCapture;
  const Rating = window.BlindReelRating;
  if (!CFG) return;

  let blindMode = false;
  let observer = null;
  let scanTimer = null;
  let lastUrl = location.href;
  let lastProfileUsername = null;
  let currentContext = {
    username: "unknown",
    profileUsername: null,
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

  // Surface: Profile grid tiles, explore grid, and reels tab tiles.
  // Hides hover overlay counts and reel view-count badges without breaking tile links.
  function hideGridTileCounts(root) {
    const tiles = root.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const tile of tiles) {
      const spans = tile.querySelectorAll("span");
      for (const span of spans) {
        if (isLeafCountElement(span)) {
          markHidden(span, CFG.hiddenValues.invisible);
        }
      }

      // Hide view/play icon + count badge on reel grid thumbnails
      const viewSvgs = tile.querySelectorAll(CFG.selectors.viewIcons);
      for (const svg of viewSvgs) {
        markHidden(svg, CFG.hiddenValues.invisible);
      }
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
    if (node.id === CFG.ui.overlayHostId) return true;
    if (node.classList && node.classList.contains(CFG.ui.gridBadgeClass)) return true;
    if (node.closest && node.closest(`#${CFG.ui.overlayHostId}`)) return true;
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

  function extractOwnerUsername() {
    const dialog = document.querySelector('div[role="dialog"]');
    const scopes = dialog ? [dialog] : [document];

    for (const scope of scopes) {
      for (const selector of CFG.context.ownerLinkSelectors) {
        const links = scope.querySelectorAll(selector);
        for (const link of links) {
          const href = link.getAttribute("href") || "";
          const match = href.match(/^\/([A-Za-z0-9._]{1,30})\/?$/);
          if (!match) continue;
          const seg = match[1];
          if (CFG.context.nonProfileSegments.includes(seg.toLowerCase())) continue;
          return seg;
        }
      }
    }

    if (dialog && lastProfileUsername) {
      return lastProfileUsername;
    }
    return "unknown";
  }

  function detectContext() {
    const pathname = location.pathname;
    const reelMatch = pathname.match(CFG.context.reelPathRegex);

    if (reelMatch) {
      const reelId = reelMatch[1];
      const username = extractOwnerUsername();
      const dialogOpen = Boolean(document.querySelector('div[role="dialog"]'));
      return {
        username,
        profileUsername: dialogOpen ? lastProfileUsername : null,
        reelId,
        url: location.href
      };
    }

    const profileMatch = pathname.match(CFG.context.profilePathRegex);
    if (profileMatch) {
      const seg = profileMatch[1];
      if (!CFG.context.nonProfileSegments.includes(seg.toLowerCase())) {
        lastProfileUsername = seg;
        return {
          username: seg,
          profileUsername: seg,
          reelId: null,
          url: location.href
        };
      }
    }

    return {
      username: "unknown",
      profileUsername: null,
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

  async function updateGridBadges(profileUsername) {
    if (!blindMode || !profileUsername || !Storage) {
      clearGridBadges();
      return;
    }

    const profile = await Storage.getProfile(profileUsername);
    if (!blindMode) return;

    const tiles = document.querySelectorAll(CFG.selectors.gridTileLinks);
    for (const tile of tiles) {
      const href = tile.getAttribute("href") || "";
      const match = href.match(CFG.context.reelPathRegex);
      if (!match) continue;

      const reelId = match[1];
      const reel = profile.reels[reelId];
      const existingBadge = tile.querySelector(`.${CFG.ui.gridBadgeClass}`);

      if (reel && typeof reel.score === "number") {
        if (existingBadge) {
          if (existingBadge.textContent !== String(reel.score)) {
            existingBadge.textContent = String(reel.score);
          }
        } else {
          const badge = document.createElement("span");
          badge.className = CFG.ui.gridBadgeClass;
          badge.setAttribute("aria-hidden", "true");
          badge.textContent = String(reel.score);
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
      if (currentContext.profileUsername) {
        Capture.captureProfileGrid(currentContext.profileUsername);
      }
    }

    if (blindMode) {
      scanDocument();
      if (Rating) {
        Rating.updateContext(currentContext, true);
      }
      if (currentContext.profileUsername) {
        updateGridBadges(currentContext.profileUsername);
      } else {
        clearGridBadges();
      }
    } else {
      if (Rating) {
        Rating.updateContext(currentContext, false);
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
    blindMode = Boolean(enabled);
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
    chrome.storage.onChanged.addListener((changes, areaName) => {
      if (areaName !== "local") return;
      if (Object.prototype.hasOwnProperty.call(changes, "blindMode")) {
        setBlindMode(changes.blindMode.newValue);
      }
      if (Object.prototype.hasOwnProperty.call(changes, "blindreel_data")) {
        if (blindMode && currentContext.profileUsername) {
          updateGridBadges(currentContext.profileUsername);
        }
      }
    });

    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (message && message.type === "PING") {
        sendResponse({
          active: true,
          blindMode,
          profileUsername: currentContext.profileUsername || lastProfileUsername || null
        });
      }
    });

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
