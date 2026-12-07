(() => {
  "use strict";

  // Central config for all DOM selectors and text/regex matchers.
  // Update entries here if Instagram changes its markup or labels.
  window.BLINDREEL_CONFIG = {
    debug: false,
    rootClass: "blindreel-on",
    hiddenAttr: "data-blindreel-hidden",
    hiddenValues: {
      invisible: "invisible",
      collapse: "collapse"
    },
    debounceMs: 150,
    maxTextLength: 120,

    selectors: {
      // Grid tiles on profile, explore, and reels tabs
      gridTileLinks: 'a[href*="/p/"], a[href*="/reel/"], a[href*="/reels/"]',

      // Action bar & reel rail icons (matched by aria-label; SVG <title> is also checked)
      actionIcons: [
        'svg[aria-label="Like"]',
        'svg[aria-label="Unlike"]',
        'svg[aria-label="Comment"]',
        'svg[aria-label="Share"]',
        'svg[aria-label="Share Post"]',
        'svg[aria-label="Save"]',
        'svg[aria-label="Remove"]'
      ].join(", "),

      // View / play count icons on reels grid tiles
      viewIcons: [
        'svg[aria-label="Play"]',
        'svg[aria-label="View"]',
        'svg[aria-label="Views"]',
        'svg[aria-label="View count"]'
      ].join(", "),

      // Grid tile type indicators that must remain visible (Reel, Carousel, Pinned)
      gridTypeIcons: [
        'svg[aria-label="Reel"]',
        'svg[aria-label="Clip"]',
        'svg[aria-label="Carousel"]',
        'svg[aria-label="Pinned post"]',
        'svg[aria-label="Pinned"]'
      ].join(", "),

      // Closest interactive wrapper around an action icon
      actionButtonAncestor: '[role="button"], button, a',

      // Candidate leaf elements for text-based engagement matching
      textCandidates: 'span, a, div[role="button"], button'
    },

    // Fallback matcher for <svg><title>...</title></svg> when aria-label is absent
    svgTitlePatterns: [
      /^like$/i,
      /^unlike$/i,
      /^comment$/i,
      /^share(\s+post)?$/i,
      /^save$/i,
      /^remove$/i,
      /^play$/i,
      /^views?(\s+count)?$/i
    ],

    textPatterns: {
      // Standalone compact numbers like "845", "1,234", "12.4K", "1.8M"
      // Only applied inside known engagement contexts (action buttons, grid overlays).
      compactCount: /^\s*[\d,]+(?:\.\d+)?\s*[KMB]?\s*$/i,

      // Explicit engagement phrases safe to hide anywhere in short leaf elements
      engagementPhrases: [
        /^\s*[\d,]+(?:\.\d+)?\s*[KMB]?\s+(likes?|views?|plays?|comments?|shares?|reposts?)\s*$/i,
        /^liked\s+by\b/i,
        /^view\s+all\s+[\d,]+(?:\.\d+)?\s*[KMB]?\s+comments?\s*$/i,
        /^see\s+[\d,]+(?:\.\d+)?\s*[KMB]?\s+comments?\s*$/i
      ]
    },

    // Phase 2 & 3: Context detection, silent metric capture, and rating/compare UI config
    ui: {
      overlayHostId: "blindreel-rating-host",
      compareHostId: "blindreel-compare-host",
      gridBadgeClass: "blindreel-grid-badge",
      collapsedStorageKey: "blindreel_collapsed",
      tags: ["Hook", "Pacing", "Audio", "Caption", "Visuals"]
    },

    context: {
      reelPathRegex: /^\/(?:[A-Za-z0-9._]{1,30}\/)?(?:reels?|p)\/([A-Za-z0-9_-]+)/,
      reelUrlWithUserRegex: /^\/(?:([A-Za-z0-9._]{1,30})\/)?(?:reels?|p)\/([A-Za-z0-9_-]+)/,
      exactReelAnchorRegex: /^\/(?:[A-Za-z0-9._]{1,30}\/)?(?:reels?|p)\/([A-Za-z0-9_-]+)\/?$/,
      profilePathRegex: /^\/([A-Za-z0-9._]{1,30})(?:\/(?:reels|tagged|saved|channel))?\/?$/,
      unassignedKey: "_unassigned",
      nonProfileSegments: [
        "reel", "reels", "p", "explore", "direct", "accounts",
        "stories", "notifications", "settings", "about", "legal",
        "privacy", "terms", "api", "static", "developer", "nametag"
      ],
      postHeaderOwnerSelectors: [
        'div[role="dialog"] header a[href^="/"]',
        'article header a[href^="/"]',
        'main header a[href^="/"]'
      ],
      excludedNavSelectors: 'nav, aside',
      commentContainerSelectors: 'ul, [role="list"], [aria-label*="comment" i]',
      commentLinkRegex: /\/c\/\d+/i,
      replyLabelRegex: /^reply$/i
    },

    capture: {
      likeIconLabels: [/^like$/i, /^unlike$/i],
      commentIconLabels: [/^comment$/i],
      viewIconLabels: [/^play$/i, /^views?(\s+count)?$/i],
      actionBarIcons: 'svg[aria-label="Like"], svg[aria-label="Unlike"], svg[aria-label="Comment"]',
      likePhrase: /([\d,]+(?:\.\d+)?\s*[KMB]?)\s+likes?\b/i,
      viewPhrase: /([\d,]+(?:\.\d+)?\s*[KMB]?)\s+(?:views?|plays?)\b/i,
      commentPhrase: /(?:view\s+all\s+|see\s+)?([\d,]+(?:\.\d+)?\s*[KMB]?)\s+comments?\b/i,
      likedByOthersPhrase: /\band\s+([\d,]+(?:\.\d+)?\s*[KMB]?)\s+others?\b/i,
      captionSelectors: 'div[role="dialog"] h1, article h1, div[role="dialog"] ul li:first-child span[dir="auto"], article ul li:first-child span[dir="auto"], div[role="dialog"] span[dir="auto"], article span[dir="auto"]',
      captionRejectPatterns: [
        /^liked\s+by\b/i,
        /\bothers?$/i,
        /\blikes?$/i,
        /\bviews?$/i,
        /^\d/,
        /^\d+\s*[smhdwy]$/i
      ],
      altRejectPatterns: [
        /^(photo|image|video|reel)\s+by\b/i,
        /^may be an?\s+(image|photo|video)\b/i,
        /^no photo description/i
      ]
    }
  };
})();
