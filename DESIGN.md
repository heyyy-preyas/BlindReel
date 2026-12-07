# BlindReel Design System

One-page visual specification for all BlindReel surfaces (Popup, In-Page Rating Card, In-Page Compare Panel, Grid Chips, and Full Report).

## 1. Visual Direction
Calm, iOS-inspired frosted utility UI: flat colors, hairline separators, grouped inset lists, segmented controls, and large concentric radii. Restraint over decoration—UI recedes behind Instagram media and data.

## 2. Color Tokens (Flat Only)

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--bg` | `#F2F2F7` | `#000000` | Page canvas / grouped backdrop |
| `--surface` | `#FFFFFF` | `#1C1C1E` | Grouped cards, rows, primary containers |
| `--surface-2` | `#F2F2F7` | `#2C2C2E` | Inset inputs, segmented tracks, progress tracks |
| `--separator` | `rgba(60, 60, 67, 0.18)` | `rgba(84, 84, 88, 0.55)` | 1px / hairline dividers |
| `--label` | `#000000` | `#FFFFFF` | Primary text, headings, values |
| `--label-2` | `rgba(60, 60, 67, 0.62)` | `rgba(235, 235, 245, 0.62)` | Secondary labels, footnotes, table headers |
| `--label-3` | `rgba(60, 60, 67, 0.32)` | `rgba(235, 235, 245, 0.32)` | Placeholders, disabled cues |
| `--accent` | `#007AFF` | `#0A84FF` | Primary selection, active controls, focus rings |
| `--green` | `#34C759` | `#30D158` | Semantic "In line" state |
| `--orange` | `#FF9500` | `#FF9F0A` | Semantic "Beat your score" / "Below your score" state |
| `--red` | `#FF3B30` | `#FF453A` | Destructive actions only |

### Score Grade Scale (1–5)
Flat `color-mix(in srgb, var(--accent) <pct>%, var(--surface))` steps:
- `1`: `12%` (text: `--label`)
- `2`: `24%` (text: `--label`)
- `3`: `42%` (text: `--label`)
- `4`: `68%` (text: `#FFFFFF`)
- `5`: `100%` (text: `#FFFFFF`)

## 3. Glass Recipe (Floating In-Page Surfaces & Sticky Bars Only)
- **Light**: `background: rgba(255, 255, 255, 0.72)`, `border: 1px solid rgba(0, 0, 0, 0.06)`, `box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.25), 0 8px 30px rgba(0, 0, 0, 0.12)`
- **Dark**: `background: rgba(28, 28, 30, 0.72)`, `border: 1px solid rgba(255, 255, 255, 0.14)`, `box-shadow: inset 0 0.5px 0 rgba(255, 255, 255, 0.25), 0 8px 30px rgba(0, 0, 0, 0.28)`
- **Blur**: `backdrop-filter: blur(24px) saturate(180%)` (grid chips use `blur(12px)`).
- **Fallback**: `@supports not (backdrop-filter: blur(1px))` falls back to solid `var(--surface)`.
- **Host theme**: In-page shadow hosts read `getComputedStyle(document.body).backgroundColor` luminance and set `data-theme="dark" | "light"` dynamically. Popup and Report follow `prefers-color-scheme`.

## 4. Typography, Spacing, Radii & Motion
- **Font**: `-apple-system, BlinkMacSystemFont, 'SF Pro Text', 'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif`
- **Scale**: `11 / 13 / 15 / 17 / 22 / 34px`, weights `400 / 500 / 600`; titles `letter-spacing: -0.01em`; all numbers use `font-variant-numeric: tabular-nums`.
- **Spacing**: `4 / 8 / 12 / 16 / 24 / 32px`.
- **Radii**: `10px` (controls), `14px` (rows/chip groups), `20px` (cards/sheets), `999px` (pills).
- **Motion**: `120–160ms cubic-bezier(0.23, 1, 0.32, 1)` on `opacity` and `transform` only; tactile `:active` scale `0.97`; honor `@media (prefers-reduced-motion: reduce)`.
- **Icons**: Inline 20px SVG set (`1.75` stroke, round caps/joins, `currentColor`), zero emoji icons.

## 5. Component Specs
- **Popup (`320px`)**: iOS Settings grouped inset lists on `--bg` (`--surface` groups, radius `14–20px`), `44x26` iOS switch, thin flat progress bar, chevron navigation rows, muted footnotes.
- **Rating Card (`244px`, bottom-right)**: Glass card, segmented `1–5` control, outline tags (16% accent tint when selected), inset `--surface-2` note input, quiet Reveal action with eye icon, inline semantic verdict chip, collapsed glass pill.
- **Compare Panel (`320px`, right, `top: 72px`)**: Glass sheet, `34/600` accuracy & hit-rate numerals separated by hairline, grouped inset rows with grade chip + `#perf` + match glyph, bottom-right glass launcher pill.
- **Grid Chips**: Top-left `blur(12px)` glass capsules (`11/600`), `pointer-events: none`.
- **Report (`max-width: 880px`)**: Sticky glass top bar, profile pill menu, `Blind | Revealed` segmented control, `Export` & `...` glass menus, 3 stat tiles, 52px-row comparison table, flat horizontal bars.

## 6. Do / Don't
- **Do**: Keep surfaces calm, use hairline separators, keep accent strictly for selection/actions/focus, maintain ≥4.5:1 contrast.
- **Don't**: Use purple/violet/indigo/pink-red, neon glows, colored shadows, decorative blobs, emoji icons, or large saturated buttons inside lists.
