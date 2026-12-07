(() => {
  "use strict";

  const SVG_ATTRS = 'viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';

  const ICONS = {
    eye: `<svg ${SVG_ATTRS}><path d="M2.2 10s2.9-5 7.8-5 7.8 5 7.8 5-2.9 5-7.8 5-7.8-5-7.8-5Z"/><circle cx="10" cy="10" r="2.3"/></svg>`,
    eyeOff: `<svg ${SVG_ATTRS}><path d="M3 3l14 14"/><path d="M8.4 5.2A8.5 8.5 0 0 1 10 5c4.9 0 7.8 5 7.8 5a13.4 13.4 0 0 1-2.3 2.9"/><path d="M5.4 7.1A13.7 13.7 0 0 0 2.2 10s2.9 5 7.8 5c1.1 0 2.2-.3 3.1-.7"/><path d="M8.4 8.4a2.3 2.3 0 0 0 3.2 3.2"/></svg>`,
    chevronRight: `<svg ${SVG_ATTRS}><path d="M7.5 4.5l5.5 5.5-5.5 5.5"/></svg>`,
    chevronDown: `<svg ${SVG_ATTRS}><path d="M4.5 7.5l5.5 5.5 5.5-5.5"/></svg>`,
    minus: `<svg ${SVG_ATTRS}><path d="M4.5 10h11"/></svg>`,
    x: `<svg ${SVG_ATTRS}><path d="M5 5l10 10"/><path d="M15 5L5 15"/></svg>`,
    copy: `<svg ${SVG_ATTRS}><rect x="7" y="7" width="9" height="9" rx="2"/><path d="M4.5 13H4a1.5 1.5 0 0 1-1.5-1.5v-7A1.5 1.5 0 0 1 4 3h7a1.5 1.5 0 0 1 1.5 1.5v.5"/></svg>`,
    download: `<svg ${SVG_ATTRS}><path d="M10 3.5v9"/><path d="M6.5 9.5L10 13l3.5-3.5"/><path d="M4 16h12"/></svg>`,
    upload: `<svg ${SVG_ATTRS}><path d="M10 13V4"/><path d="M6.5 7.5L10 4l3.5 3.5"/><path d="M4 16h12"/></svg>`,
    more: `<svg ${SVG_ATTRS}><circle cx="4.5" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="10" cy="10" r="1.1" fill="currentColor" stroke="none"/><circle cx="15.5" cy="10" r="1.1" fill="currentColor" stroke="none"/></svg>`,
    check: `<svg ${SVG_ATTRS}><path d="M4.5 10.5l3.5 3.5 7.5-8"/></svg>`,
    arrowUp: `<svg ${SVG_ATTRS}><path d="M10 15.5v-11"/><path d="M5.5 9L10 4.5 14.5 9"/></svg>`,
    arrowDown: `<svg ${SVG_ATTRS}><path d="M10 4.5v11"/><path d="M5.5 11L10 15.5 14.5 11"/></svg>`,
    trash: `<svg ${SVG_ATTRS}><path d="M4 5.5h12"/><path d="M8 3.5h4"/><path d="M6 5.5l.7 10a1.2 1.2 0 0 0 1.2 1.1h4.2a1.2 1.2 0 0 0 1.2-1.1l.7-10"/></svg>`
  };

  function iconHtml(name, size = 16, className = "") {
    const svg = ICONS[name] || "";
    if (!svg) return "";
    const cls = className ? ` class="${className}"` : "";
    return svg.replace("<svg ", `<svg width="${size}" height="${size}"${cls} `);
  }

  const SHADOW_BASE_CSS = `
    :host {
      all: initial;
      font-family: -apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif;
      --bg: #F2F2F7;
      --surface: #FFFFFF;
      --surface-2: #F2F2F7;
      --separator: rgba(60, 60, 67, 0.18);
      --label: #000000;
      --label-2: rgba(60, 60, 67, 0.62);
      --label-3: rgba(60, 60, 67, 0.32);

      --accent: #007AFF;
      --accent-tint: rgba(0, 122, 255, 0.16);
      --accent-text: #FFFFFF;

      --green: #34C759;
      --green-ink: #1B7A34;
      --green-tint: rgba(52, 199, 89, 0.14);
      --orange: #FF9500;
      --orange-ink: #B25000;
      --orange-tint: rgba(255, 149, 0, 0.14);
      --red: #FF3B30;

      --glass-bg: rgba(255, 255, 255, 0.72);
      --glass-border: rgba(0, 0, 0, 0.06);
      --glass-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.25), 0 8px 30px rgba(0, 0, 0, 0.12);

      --radius-control: 10px;
      --radius-row: 14px;
      --radius-card: 20px;
      --radius-pill: 999px;
      --ease-out: cubic-bezier(0.23, 1, 0.32, 1);
      color: var(--label);
    }

    :host([data-theme="dark"]) {
      --bg: #000000;
      --surface: #1C1C1E;
      --surface-2: #2C2C2E;
      --separator: rgba(84, 84, 88, 0.55);
      --label: #FFFFFF;
      --label-2: rgba(235, 235, 245, 0.62);
      --label-3: rgba(235, 235, 245, 0.32);

      --accent: #0A84FF;
      --accent-tint: rgba(10, 132, 255, 0.16);

      --green: #30D158;
      --green-ink: #30D158;
      --green-tint: rgba(48, 209, 88, 0.16);
      --orange: #FF9F0A;
      --orange-ink: #FF9F0A;
      --orange-tint: rgba(255, 159, 10, 0.16);
      --red: #FF453A;

      --glass-bg: rgba(28, 28, 30, 0.72);
      --glass-border: rgba(255, 255, 255, 0.14);
      --glass-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.25), 0 8px 30px rgba(0, 0, 0, 0.28);
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    .glass {
      background: var(--glass-bg);
      backdrop-filter: blur(24px) saturate(180%);
      -webkit-backdrop-filter: blur(24px) saturate(180%);
      border: 1px solid var(--glass-border);
      box-shadow: var(--glass-shadow);
    }

    @supports not (backdrop-filter: blur(1px)) {
      .glass {
        background: var(--surface);
      }
    }

    .grade-chip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 11px;
      font-weight: 600;
      font-variant-numeric: tabular-nums;
      padding: 2px 8px;
      border-radius: var(--radius-pill);
      white-space: nowrap;
    }

    .grade-1 { background: color-mix(in srgb, var(--accent) 12%, var(--surface)); color: var(--label); }
    .grade-2 { background: color-mix(in srgb, var(--accent) 24%, var(--surface)); color: var(--label); }
    .grade-3 { background: color-mix(in srgb, var(--accent) 42%, var(--surface)); color: var(--label); }
    .grade-4 { background: color-mix(in srgb, var(--accent) 68%, var(--surface)); color: #FFFFFF; }
    .grade-5 { background: var(--accent); color: #FFFFFF; }

    button:focus-visible,
    input:focus-visible {
      outline: 2px solid var(--accent);
      outline-offset: 2px;
    }

    @keyframes br-enter {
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

  function parseRgbLuminance(colorStr) {
    if (!colorStr) return null;
    const match = colorStr.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)(?:[,\s/]+([\d.]+))?\s*\)/i);
    if (!match) return null;
    const alpha = match[4] !== undefined ? parseFloat(match[4]) : 1;
    if (alpha === 0) return null;
    const toLinear = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const r = toLinear(Number(match[1]));
    const g = toLinear(Number(match[2]));
    const b = toLinear(Number(match[3]));
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function detectHostTheme() {
    try {
      const bodyBg = document.body ? getComputedStyle(document.body).backgroundColor : "";
      const rootBg = document.documentElement ? getComputedStyle(document.documentElement).backgroundColor : "";
      const lum = parseRgbLuminance(bodyBg) ?? parseRgbLuminance(rootBg);
      if (lum !== null) {
        return lum < 0.45 ? "dark" : "light";
      }
    } catch (_err) {
      // Fallback below
    }
    return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches
      ? "dark"
      : "light";
  }

  function observeHostTheme(onChange) {
    let lastTheme = detectHostTheme();
    const check = () => {
      const next = detectHostTheme();
      if (next !== lastTheme) {
        lastTheme = next;
        onChange(next);
      }
    };

    const obs = new MutationObserver(check);
    if (document.documentElement) {
      obs.observe(document.documentElement, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    }
    if (document.body) {
      obs.observe(document.body, { attributes: true, attributeFilter: ["class", "style", "data-theme"] });
    }

    const mq = window.matchMedia ? window.matchMedia("(prefers-color-scheme: dark)") : null;
    if (mq && typeof mq.addEventListener === "function") {
      mq.addEventListener("change", check);
    }

    return () => {
      obs.disconnect();
      if (mq && typeof mq.removeEventListener === "function") {
        mq.removeEventListener("change", check);
      }
    };
  }

  window.BlindReelDesign = {
    ICONS,
    iconHtml,
    SHADOW_BASE_CSS,
    detectHostTheme,
    observeHostTheme
  };
})();
