# BlindReel

BlindReel is a Manifest V3 Chrome extension for desktop `instagram.com` that hides all engagement metrics (likes, comments, shares, saves, and views) so you can rate reels on quality alone, then reveal the numbers in a profile report to see how your taste compares.

## Load Unpacked
1. Open `chrome://extensions` in Chrome.
2. Enable **Developer mode** (top right).
3. Click **Load unpacked** and select this folder.

## Features & Testing
1. **Blind mode**:
   - Open `https://www.instagram.com/` and click the BlindReel icon.
   - Toggle **Blind mode** on — metrics hide immediately across the Home feed, `/reels/`, profile/explore grids, and `/p/` or `/reel/` permalinks without refreshing.
   - Like, comment, share, and save buttons remain clickable; toggling off restores everything cleanly.
2. **Blind rating & silent capture**:
   - Open a profile (e.g. `https://www.instagram.com/<username>/reels/`), scroll so view counts on grid tiles are captured, then open a reel and rate it `1–5` (or press keys `1–5` when not typing), toggle quality tags (`Hook`, `Pacing`, `Audio`, `Caption`, `Visuals`), and add an optional note.
   - Changes auto-save locally; navigating next/previous updates the rating card smoothly without flickering, navigating back to the profile grid shows your score badge on rated tiles (never on comments), and revisiting/reloading pre-fills your rating.
   - Click **Reveal** on the rating card (enabled after rating) to see that reel's views, likes, comments, performance rank, and match verdict inline.
   - On a profile with 3+ rated reels, click the bottom-right **Compare** pill to open the in-Instagram comparison panel, reveal post-rating grid chips (`You 4 · #2`), or jump to the full report.
3. **Report & reveal**:
   - In the popup on a profile with at least 1 rated reel, click **Open report** (or **Backup / all profiles** at the bottom).
   - View **Your ranking** with real numbers hidden by default, then click **Reveal numbers** to switch to the comparison table (with **By your score** / **By performance** sort), **Reviewer accuracy**, **Performance breakdown** (score-tier & tag performance), and **What works**.
4. **Export & backup**:
   - Open **Export ▾** for **Copy report** (Markdown summary), **Download CSV**, **Backup (JSON)**, and **Import backup** (merges without overwriting newer `updatedAt` entries).
   - Open **⋯** for **Clean up empty profiles** and **Clear this profile's data** (two-step confirm).

## Known Limitations
- **Desktop only**: Built for `https://www.instagram.com/*` on desktop browsers.
- **Views from grid tiles**: View counts are captured primarily from profile/Reels grid tiles as they scroll into view (and from reel pages when shown); if you rate reels without scrolling the profile's Reels tab, views may be empty.
- **Hidden likes stay empty**: If a creator hides like counts, `likes` remains `null` (`—` in the UI) rather than guessing.
- **English-only selectors**: Icon `aria-label`s (`Like`, `Comment`, `Share`, `Save`, `Play`, `View`) and phrases (`likes`, `views`, `comments`, `Liked by`) assume an English Instagram UI.
- **Instagram DOM changes**: Instagram frequently updates its markup; if a metric stops hiding or capturing, it is usually a selector or label mismatch.

## Where to Fix Selectors
All DOM selectors, `aria-label` patterns, and text/regex matchers live in [`content/selectors.js`](content/selectors.js). Most Instagram markup updates can be fixed by editing a single entry there.

## First commit
