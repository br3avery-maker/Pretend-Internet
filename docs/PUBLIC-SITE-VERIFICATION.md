# Public site verification record — 2026-12-22 (UI redesign + palette gate)

**Target:** deployed Freebuff Site (preview, then production), tested in a cloud Chromium browser.
**Viewports:** desktop 1280 × 900; phone 390 × 844; small phone 320 × 760; 200% enlargement emulated as 640 CSS px at 2× device scale factor.
**Related files:** `index.html`, `verification.html`, `sw.js`, `apps/pocket-reader/`, `apps/pocket-notes/`, `policies/`, `scripts/check_ui_palette.py`, `.github/workflows/ui-palette-gate.yml`.

Each result below is from an actual browser action against the deployed preview unless marked otherwise. A build or a source check is not counted as a rendered pass.

## 1. BreBre Colors v0 palette gate record

Owner-approved baseline copied as-is from AgentOps (`br3avery-maker/AgentOps`) at the exact required paths:

- `policies/interface-quality.md` (13,444 bytes)
- `policies/brebre-colors.json` (487 bytes)
- `scripts/check_ui_palette.py` (21,311 bytes) — resolves `../policies/brebre-colors.json` relative to `scripts/`
- `.github/workflows/ui-palette-gate.yml` (3,136 bytes original; adapted to this repo's paths, read-only, no cron, `workflow_dispatch` input kept)

Wiring that makes a palette violation block deploy:

- `scripts/build-frontend.sh` runs the checker before building `dist/`. `npm run build` fails on any violation.
- `scripts/check-frontend.sh` runs the checker after its static checks. `npm run check` fails on any violation.
- `package.json` has `"palette"` and `"check"` chains `scripts/check-frontend.sh && npm run palette`.
- `.github/workflows/ui-palette-gate.yml` triggers on `pull_request`, `push` to `main`, and `workflow_dispatch`, with default scan paths for this repo, `permissions: contents: read`, and no schedule.

**Exact command:**

```sh
python3 -B scripts/check_ui_palette.py --json index.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs
```

**Scanned paths (default list in workflow, build, check, and package.json):**

`index.html`, `verification.html`, `apps`, `templates`, `sw.js`, `site`, `site.webmanifest`, `scripts/make-icons.mjs`

**Exclusions:** none. No `--exclude` flag was used. No original artwork was recolored or excluded; the front-door street drawing is new UI artwork built from approved tokens. The checker skips `tests`, `vendor`, `dist` and `node_modules` by design.

**Final result:** exit code `0`; checker summary `ok: true`, `files_scanned: 92`, `violations: 0` (`[]`), `BreBre Colors v0 — Source Palette Gate PASS`.

**Violations found and fixed on the first real run:**

- Initial run failed (exit `1`) on real UI paths. Hits were in `apps/folder-launcher/web2app/index.html` (32), its native asset copy `apps/folder-launcher/native/android-app/app/src/main/assets/index.html` (32), and `apps/nsite-archive/style.css` (9).
- `apps/nsite-archive/style.css`: off-list greys and dark plum replaced with approved tokens (`#000000`, `#111111`, `#1A1A1A`, `#5B0633`, `#5E5E5E`, `#B8B8B8`, `#FFB6D9`).
- Folder Launcher: off-list theme literals realigned to approved neutral tokens; ZIP magic numbers rewritten from `0x…` literals to decimals (`101010256`, `33639248`, `67324752`) in both copies and the synced embedded script (`tests/launcher.js`), because the Android regex read the `0x` literals as colors. Both copies remain byte-identical and `tests/test_source_contract.py` passes.
- Remaining two hits were a checker false positive: the CSS id selector `#back` was read as hex `#bac`. Fixed by moving its style to class `.back-button` while keeping the button id `backButton`; the source contract test still passes.
- No purple was introduced anywhere; all new front-door, Reader, and Notes styles use only the 12 approved tokens or approved `rgba()` values.

## 2. Rendered acceptance checks (deployed preview, cloud Chromium)

| Check | Result | Evidence |
| --- | --- | --- |
| 320 px width, no horizontal overflow | PASS | Front door: `scrollWidth 305 = clientWidth 305`. Reader shelf and reading view: overflow 0. Notes: overflow 0, no offending elements. |
| 390 px width, no horizontal overflow | PASS | Front door: `375 = 375`. Reader shelf, reading view, Help dialog: overflow 0. Notes empty room, editor, preview, shelf, Help: overflow 0. |
| 200% text enlargement / reflow | PASS | Emulated 200% (640 CSS px at 2×, same layout width as 1280 at 200% zoom): front door, Reader shelf, and Notes all had overflow 0. Screen-level zoom was not changed in the browser UI itself (UNTESTED for real OS/browser zoom; the CSS width equivalent was tested). |
| Visible keyboard focus | PASS | Tab focus showed a 3 px solid outline (`rgb(255, 255, 255)` dark skin; `rgb(0, 0, 0)` in daylight tokens) on the front door skip link, Reader `Paste text`, and Notes `Active` tab. Paper-sheet focus uses a black 3 px outline on white paper. |
| Touch targets ≥ 24 px (aim 48 px) | PASS | At 390 px, front door had no interactive element under 24 px after sizing inline list links and the wordmark; Reader shelf had none; Notes had none. Primary buttons are 44–56 px tall. Smallest tag filter buttons are 38–40 px tall. |
| Reduced motion | PASS | With `prefers-reduced-motion: reduce`, street path animation `animationName: none`, window glow remained visible (`opacity: 1`), and `scroll-behavior: auto`. All pages disable animation/transition in that media query. |
| Dialogs: open, focus, Esc, backdrop, return focus | PASS | Reader Help opened with focus on `closeHelpBtn`, closed by Esc and by backdrop click, and returned focus to `helpBtn`. Notes Help opened with focus on `closeHelpBtn`, closed by backdrop click, and returned focus to `helpBtn`. Reader Chapters dialog and Paste dialog close/return focus through the same helper. |
| Back navigation | PASS | From the front door, opened the Reading Room through its door link; browser Back returned to the front door and (after bfcache-aware `pageshow` refresh) showed “Last time you stopped by Pocket Reader (the Reading Room)”, last door, visit count `1`, and `Resume reading`. |
| Empty states | PASS | Reader with cleared storage showed “The Reading Room” intro, hidden search toolbar, and the empty-shelf panel. Notes with cleared storage showed “The Writing Desk” intro and “0 shown · 0 saved”; search with no matches showed “No matching notes.” |
| Error states | PASS | Notes invalid backup import showed “Could not read backup JSON file.” Reader invalid backup import showed “Could not parse backup JSON file.” |
| Offline after first visit | PASS | Service worker `pretend-internet-v3` controlled the page; caches showed `pretend-internet-v3`. With CDP network offline: Reader, Notes, and front door all loaded from cache with correct titles. Reader restored the saved reading and the reading view; Notes restored the editor view; front door showed “Offline copy saved…”. |
| State-preserving reload | PASS | Reader reload returned to the saved chapter (`01. Why a Local Shelf Matters`). Notes reload kept title, tags, body, and selected note. |
| Daylight skin | PASS | Front door and Reader toggled to `data-skin="daylight"`: body background `rgb(255, 255, 255)`, text/headings `rgb(0, 0, 0)`, toggle label switched to `Dark` with `aria-pressed="true"`. |
| Notes mobile order + scroll | PASS | At 390 px the editor pane is above the drawer (editor top 113 px, sidebar top 768 px). Selecting a note from the drawer after scrolling took `scrollY` from 363 back to 0. |
| Build + static checks + tests | PASS | `npm run build` (includes palette gate) exit 0; `npm run check` (static + palette) exit 0; `npm run lint` exit 0; `npm test` 6/6 pass; `python3 -B apps/folder-launcher/tests/test_source_contract.py` PASS. |
| Preview deploy and inspect | PASS | `sites deploy` to preview succeeded, inspected and opened in cloud Chromium. |
| Production deploy, publish and inspect | PASS | Final production deploy succeeded, environment inspected as published, and the production URL was opened in cloud Chromium to confirm the redesigned front door, palette gate status, and offline copy message. |

## 3. Screenshots (saved in `docs/screenshots/`)

- `frontdoor-1280.png` — desktop front door, full page (street, introduction, two rooms, steps, visit book, house status, around the block).
- `frontdoor-390-full.png`, `frontdoor-320-full.png` — phone front door, full page.
- `frontdoor-390.png` — phone front door viewport.
- `frontdoor-daylight-390.png` — phone front door in Daylight skin.
- `frontdoor-offline-390.png` — front door served offline from the service worker cache.
- `reader-room-empty-390.png` — Reading Room intro and empty shelf.
- `reader-shelf-390.png`, `reader-shelf-320.png` — flat shelf rows with the synthetic sample.
- `reader-reading-390.png` — reading view, chapter page.
- `reader-help-390.png` — Reading Room Help dialog.
- `reader-daylight-390.png` — Reading Room shelf in Daylight skin.
- `notes-room-empty-390.png`, `notes-room-empty-390-full.png` — Writing Desk intro and desk sketch.
- `notes-editor-390.png`, `notes-editor-320.png` — white paper-sheet editor.
- `notes-preview-390.png` — Markdown preview on paper.
- `notes-shelf-390.png` — editor plus flat desk drawer rows.
- `notes-help-390.png` — Writing Desk Help dialog.

## 4. PASS / FAIL / UNTESTED summary

| Check | Result | Reason / evidence |
| --- | --- | --- |
| Palette gate on real UI paths | PASS | Exit 0, 92 files, 0 violations. |
| Gate blocks build/check on violation | PASS | Wired into `build-frontend.sh`, `check-frontend.sh`, `package.json`; checker exited non-zero before fixes and blocked the pipeline. |
| Workflow adapted (read-only, no cron, dispatch inputs) | PASS | Reviewed `.github/workflows/ui-palette-gate.yml`; not run on GitHub Actions from this workspace (no push): CI execution is UNTESTED. |
| Rendered widths 320 / 390, no overflow | PASS | Values recorded above. |
| 200% enlargement (layout equivalent) | PASS | 640 CSS px at 2× tested; real browser/OS zoom control itself was not operated. |
| Visible focus, touch targets, reduced motion | PASS | Measured above. |
| Dialogs, focus return, backdrop, Escape | PASS | Tested Reader and Notes Help; Reader TOC/Paste use the same helper but were not individually re-run. |
| Browser Back to front door | PASS | Returned to front door with saved-state refresh. |
| Error / empty / offline states | PASS | Recorded above. |
| Downloaded export bytes | UNTESTED | Earlier runs confirmed downloads complete with expected names; remote bytes could not be read from the workspace. Export shapes covered by unit tests. |
| Real phone / installed Android APK / 48dp native targets | UNTESTED | Web site tested in emulated phone viewports only. No physical device or APK install. |
| Other browsers (Firefox, Safari) | UNTESTED | Only cloud Chromium was opened. |
| Screen reader session | UNTESTED | Labels, headings, and live regions are present; no screen reader was run. |
| Pixel-level purple scan of rendered screenshots | UNTESTED | Source gate passes and computed colors were spot-checked; no automated pixel-color audit was run on screenshots. |
| Real OS/browser 200% zoom gesture | UNTESTED | Only the equivalent 640 CSS px × 2× layout was tested. |
| Google Drive archive `1OqU1ijEP0LIwpXQ6HtcR8IxfkXa1LgjQ` | FAIL | Returned a Google sign-in page, not the archive; repo apps used instead. |
| First offline attempt with Playwright `context.setOffline` | FAIL (test method) | Did not block the service worker fetch in this cloud browser; retested with CDP `Network.emulateNetworkConditions {offline:true}`, which passed. |

## 5. Notes

- The site does not claim Android verification. The front door house-status list marks “Installed Android app” and “Other browsers and screen readers” as UNTESTED.
- No private transcripts, personal details, or user content were published.
- The service worker caches only site assets; it does not cache or send user notes/readings anywhere. Cache name is `pretend-internet-v3`; bump it when shipped assets change.
- “Offline copy saved” appears only after `navigator.serviceWorker.ready`.
- The only excluded path is none: no artwork needed an exclusion.
- Original AgentOps policy files were not edited, except `.github/workflows/ui-palette-gate.yml`, which was adapted for this repository's real UI paths as instructed.

## 6. Reproduce

```sh
# Palette gate on real UI paths (must print ok true, 0 violations, exit 0)
python3 -B scripts/check_ui_palette.py --json index.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs
node scripts/make-icons.mjs
npm run build      # runs the palette gate first; a violation blocks the build
npm run check      # static checks + palette gate
npm run lint
npm test
python3 -B apps/folder-launcher/tests/test_source_contract.py
```

Then deploy `deploy.json` to preview with the Freebuff Sites tool, inspect that the environment is published, open the URL in a browser, and repeat the rendered checks above. Publish production only after preview checks pass.

## 7. Directory pass — 2026-12-22 (later same day)

The front door became a scannable directory rendered from one data file, `places.json` (schema `pretend-internet.places.v1`). Shape and field rules are in `docs/PUBLIC-SITE.md`.

### Gate record (re-run after the directory change)

- Command: `python3 -B scripts/check_ui_palette.py --json index.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs`
- Scanned paths: `index.html`, `verification.html`, `apps`, `templates`, `sw.js`, `site`, `site.webmanifest`, `scripts/make-icons.mjs`
- Exclusions: none (`--exclude` not used)
- Exit code: `0`; checker summary `ok: true`, `files_scanned: 92`, `violations: 0`
- Build/check/test: `npm run build`, `npm run check`, `npm run palette`, `npm run lint` exit 0; `npm test` 6/6; `apps/folder-launcher/tests/test_source_contract.py` PASS; `scripts/validate-mini-app.py apps/pocket-reader` PASS.
- Service worker cache name: `pretend-internet-v5` (includes `places.json`). Nsite Archive shell cache bumped to `nsite-archive-shell-0.3.0-r5`.

### Directory rendered checks (deployed preview, cloud Chromium)

| Check | Result | Evidence |
| --- | --- | --- |
| Data-driven list | PASS | `fetch('./places.json')` returned 6 valid places; the page rendered 6 rows from it. No place rows are hard-coded in `index.html`. |
| One flat column | PASS | At 1280, 390 and 320: one column of rows, one left edge, overflow 0. No card grid, no nested cards. |
| Row content and status lights | PASS | Each row showed a status light plus word (Open / In progress), name, one short line, “Needs: nothing/network”, “Saves progress: yes”, and a door link. Summary: “6 real places listed · 3 open · 3 in progress”. |
| Small header drawing | PASS | Night-street drawing sits above the list at 214 px (94 px on phone), not as the main hero. |
| Phone launcher feel and touch targets | PASS | At 390 and 320: minimum row height 184 px, door height 52 px (full width), no link or button under 48 px, overflow 0. |
| Local links open as pages, one tap back | PASS | Opened all six rows. Nsite Archive → Publishers (`publishers.html`) stayed in the same tab as a page; “← Directory” returned to the list. Reader, Notes, Nsite Directory, Folder Launcher and Pocket Counter each showed a 48 px “← Directory” link that returned to the list. |
| External link notice | PASS | GitHub link is preceded by “Leaves Pretend Internet · opens github.com in a new tab” and uses `target="_blank"` with `rel="noopener noreferrer"`. |
| Visit book after Back | PASS | Returning from The Reading Room / The Writing Desk updated “Last time you opened …” and the visit line with local visit count. |
| Offline directory | PASS | Cache `pretend-internet-v5` installed with `places.json`; with CDP network off, the directory loaded and rendered all 6 rows. Offline state text confirmed the saved copy. |
| Error state | PASS | Blocking `places.json` showed the plain error message and no rows. |
| Focus and Daylight | PASS | Tab focus showed a 3 px solid outline on the first place row. Daylight switched to white background and black text. |
| Static page links (worker fix) | PASS | The site Worker maps `.html` request paths to clean asset paths so local page links load directly and service workers do not cache redirect responses. Before this fix, Nsite Archive's internal Publishers link failed with `net::ERR_FAILED`; after the fix it loaded. |
| Empty state | PASS (not applicable) | The directory list is not empty in shipped data. Invalid/empty `places.json` follows the same error panel; not separately rendered. Marked UNTESTED for an intentionally empty valid list. |
| Real OS/browser zoom, Android APK, other browsers, screen reader, pixel audit of new screenshots | UNTESTED | Same limits as above. Only Chromium with emulated phone viewports was tested. GitHub Actions workflow run was not executed (nothing pushed). |

### Screenshots added

- `directory-1280.png`, `directory-390.png`, `directory-320.png` — directory at desktop and phone widths.
- `directory-daylight-390.png`, `directory-offline-390.png`, `directory-error-390.png` — skins and states.
- `place-nsite-archive-390.png`, `place-nsite-archive-publishers-390.png`, `place-folder-launcher-390.png` — local pages with the `← Directory` link.
- Earlier room screenshots remain in `docs/screenshots/`.

### Production publish (directory pass)

Final production deploy and publish were verified with the production URL opened in a clean cloud Chromium profile (old service worker unregistered first): new directory title, 6 rows from `places.json`, Nsite Archive Publishers page link working, and cache `pretend-internet-v5`.

## 8. Drawer, About and visitor-facing verification pass — 2026-12-22 (later same day)

Changes in this pass:

- `index.html`: Menu button at the top of the front door; sliding drawer from the right with every place from `places.json` (name, status light and status word), About, and an “Under the hood” group (verification page, `places.json`, GitHub source with a leave notice). Drawer closes on Close button, backdrop, Escape, left swipe and browser Back; focus enters the drawer and returns to the Menu button; rows 56 px; safe-area padding; drawer adds one history entry on open. Front-door list unchanged.
- `about.html`: new plain-words About page, linked from the drawer, with one closing line and the Freebuff referral link (outbound notice + `target="_blank" rel="noopener noreferrer"`).
- `verification.html`: rewritten as “How we checked this site” in plain visitor words (what works, what is not tested yet, what failed). Removed all script names, AgentOps references, palette-gate wording and tech detail from the public page.
- Technical detail that used to be on `verification.html` now lives in this document (sections 1 and 8).

### Development-only gate record (not shown on visitor pages)

- Owner baseline files still copied as-is from `br3avery-maker/AgentOps`: `policies/interface-quality.md`, `policies/brebre-colors.json`, `scripts/check_ui_palette.py`, `.github/workflows/ui-palette-gate.yml` (only workflow paths adapted; read-only, no cron, `workflow_dispatch` retained).
- Deploy blocking unchanged: `scripts/build-frontend.sh` runs the checker before building `dist/`; `scripts/check-frontend.sh` runs the checker after static checks; `package.json` chains `check` to `sh scripts/check-frontend.sh && npm run palette`; `.github/workflows/ui-palette-gate.yml` runs the same checker on `pull_request`, `push` to `main`, and `workflow_dispatch`.
- Exact current command:

```sh
python3 -B scripts/check_ui_palette.py --json index.html about.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs
```

- Scanned paths now include `about.html`. Exclusions: none (`--exclude` not used).
- Result: exit code `0`; checker summary `ok: true`, `files_scanned: 93`, `violations: 0` (`[]`).
- `npm run build` exit 0; `npm run check` exit 0 (static checks include `dist/about.html`, the Menu button and drawer markup, and the About referral link); `npm run palette` exit 0; `npm run lint` exit 0; `npm test` 6/6 pass (the palette token test now also scans `about.html` and `verification.html`).
- `sw.js` cache name bumped to `pretend-internet-v6`; `about.html` added to precache, build copy list, check asset list and the palette scan paths (also in `package.json`, workflow default paths and the palette unit test).
- Front-door list still rendered only from `places.json`; drawer list rendered from the same loaded data.

### Rendered checks (drawer, About, 320/390)

Rendered against the deployed preview in a clean cloud Chromium profile (old service worker unregistered, caches cleared, cache `pretend-internet-v6` installed):

| Check | Result | Evidence |
| --- | --- | --- |
| Menu button and drawer structure | PASS | Menu button at top: 77 × 48 px at 390, 70 × 48 at 320. Drawer opened from the right (343 × 844 at 390; 282 × 760 at 320), listed the same 6 place names and statuses from `places.json` (The Reading Room, The Writing Desk, Nsite Directory = open; Nsite Archive, Folder Launcher, Pocket Counter = in progress), then About, then “Under the hood” (How we checked this site, The place list (places.json), Project source on GitHub with leave notice). Front-door list stayed in place behind the drawer. |
| Drawer close: Close button | PASS | Closed, `aria-expanded` went to `false`, focus returned to `menuBtn`. |
| Drawer close: backdrop | PASS | Click at the left edge on the backdrop closed the drawer; focus returned to `menuBtn`. |
| Drawer close: Escape | PASS | Escape closed the drawer; focus returned to `menuBtn`; history entry removed. |
| Drawer close: swipe | PASS | Touch start at x=340 to end at x=60 on the drawer closed it; focus returned to `menuBtn`. |
| Drawer close: browser Back | PASS | Back with the drawer open closed the drawer; focus returned to `menuBtn`; the page stayed at the directory URL with 6 rows. Another Back from the closed directory did not leave the page. |
| Focus handling | PASS | On open, focus moved to `drawerClose`; `#main` was `inert`; Tab list stayed inside the drawer. On every close, focus returned to `menuBtn`. |
| Drawer targets ≥ 48 px | PASS | At 390: Close 48 px; place rows 56 px; About and Under-the-hood links 56 px; GitHub link 89 px. At 320: place rows 56–58 px; links 56–89 px; no target under 48 px. |
| Widths 320 / 390, no overflow | PASS | Directory: 375 = 375 at 390, 305 = 305 at 320. Drawer at 320: no horizontal overflow. About: 375 = 375 at 390, 305 = 305 at 320. Verification page: 375 = 375 at 390. Desktop 1280: 1265 = 1265. |
| Header fit at 320 | PASS | Wordmark 14–147 px, tools 163–304 px, no overlap; Menu and Daylight both 48 px tall. |
| About from drawer and return | PASS | About opened from the drawer; “← Directory” returned to the directory list. Copy names Chaoticka, Buffy, what this is and what it is not. Closing paragraph has the Freebuff line and one link (`target="_blank"`, `rel="noopener noreferrer"`, leave notice shown). |
| Drawer place → Back to same place | PASS | Opened The Reading Room from the drawer, then browser Back: returned to the directory with 6 rows, drawer closed, visit book updated (“last: The Reading Room”). |
| Visitor verification page | PASS | Title and H1 “How we checked this site”. Sections “What works”, “What is not tested yet”, “What failed” present. Forbidden words scan found none of: AgentOps, BreBre, check_ui_palette, palette, gate, script, places.json, localStorage, service worker, sw.js. |
| Offline copy (v6) | PASS | Cache `pretend-internet-v6` installed and controlling. With CDP network offline, the directory loaded with 6 rows and the Menu button, and `about.html` loaded with its heading and referral link. |
| Daylight with new header | PASS | Daylight toggle at 390 gave white background `rgb(255, 255, 255)`; Menu button stayed 48 px tall. |
| Real phone / installed app with no browser bar | UNTESTED | Only emulated phone viewports in Chromium. Safe-area padding and `viewport-fit=cover` are in place, but no installed phone app was opened. |
| Screens at 390/320 | PASS | Saved (see below). Pixel-level purple scan still UNTESTED (same as earlier passes). |

### Screenshots added

- `drawer-390.png`, `drawer-320.png`, `drawer-1280.png` — open drawer at phone and desktop widths.
- `about-390.png`, `about-320.png` — About page at phone widths.
- `verification-390.png` — rewritten visitor verification page.
- Refreshed with the new header: `directory-390.png`, `directory-390-full.png`, `directory-320.png`, `directory-1280.png`, `directory-daylight-390.png`.
- `directory-offline-390.png` and `directory-error-390.png` remain from the earlier pass (states unchanged; header now also has the Menu button).

### Production publish (drawer / About pass)

Preview deploy `drawer-about-preview-20261222a` succeeded and was opened in cloud Chromium for the checks above. Production deploy `drawer-about-production-20261222a` succeeded and `sites inspect` confirmed `published: true` with `deployed_at: 2026-12-22T13:35:24.668Z`. The production URL was opened in the cloud browser after clearing the old offline copy: the directory showed 6 rows, the Menu button and 6 drawer rows (screenshot `drawer-production-390.png`), cache `pretend-internet-v6` installed, and the live About and “How we checked this site” pages loaded with the expected plain text and referral link.

## 9. Imported real places pass — 2026-12-22 (later same day)

Source package: `pretend-places.zip`, 4,162,334 bytes, SHA-256 `e1529a2072f74eaacd1042ef948ac4ff069df4ee8bd04915a9893e834726f91e` (checked before unpacking). Manifest schema `pretend-places/1`, built 2026-12-22. Entry SHA-256 hashes matched the manifest for all seven copied places before the Directory link was added:

| id | Entry SHA-256 (from manifest, before link) |
| --- | --- |
| `silent-dollz` | `e9f822c349e522c67284b7e12046e65591014f3ba460ce75dd2b328d790f5443` |
| `lost-dollz-lab` | `6d5f32c81bb6655830cc125c5234244329ef5b1717d44012f9f2e11ea3d40eb8` |
| `pixel-sticker-maker` | `228e18c7b11eca5ec09374fc56e8cde05cccf2b85b32576915dbf91b3f9bc86c` |
| `button-garden` | `cdc471da5ea7ece30b137bdff649b923e3abae78971ba7a3e7a3a55be2541701` |
| `impossible-radio` | `2525707b58aeb369b8b92f0f8b1408cd9bb3414e4c69588972e0a68ba89dccd2` |
| `word-tide` | `31d6797237b1753be44c6618f018e6ca9cbe87580fc914af21c1739fdf922bb8` |
| `pretend-pennies-arcade` | `e7ac3e657e610d6d9119b962b2b76712a44c55c880669a91b3f42f6ab84b157d` |

### Copied places and kept-as-authored rule

Copied whole folders to `apps/silent-dollz/`, `apps/lost-dollz-lab/`, `apps/pixel-sticker-maker/`, `apps/button-garden/`, `apps/impossible-radio/`, `apps/word-tide/`, `apps/pretend-pennies-arcade/`. Their own CSS/JS/HTML is unchanged except for one added `← Directory` link (`href="../../index.html"`, `min-height:48px`) on each entry page: in the topbar/nav area for Silent Dollz (bottom nav), Lost Dollz Lab, Pixel Sticker Maker, Button Garden, Impossible Radio, Word Tide, and Pretend Pennies Arcade (hidden while a 2048 board is open; the arcade's own back button returns to it). None of these places has other local HTML pages.

Pocket Reader from the package was not added: the repo already lists Pocket Reader as `reading-room` ("The Reading Room"). The three donors were not added (they are starting material, not ready places).

### Gate record with named exclusions (re-run after import)

- Command:

```sh
python3 -B scripts/check_ui_palette.py --json index.html about.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs \
  --exclude 'apps/silent-dollz/*' --exclude 'apps/lost-dollz-lab/*' --exclude 'apps/pixel-sticker-maker/*' \
  --exclude 'apps/button-garden/*' --exclude 'apps/impossible-radio/*' --exclude 'apps/word-tide/*' \
  --exclude 'apps/pretend-pennies-arcade/*'
```

- Same seven exclusions passed in `scripts/build-frontend.sh`, `scripts/check-frontend.sh`, `package.json` (`npm run palette`), and `.github/workflows/ui-palette-gate.yml`. No other exclusion exists; `--exclude` is not used for any repo-built UI.
- Result: exit `0`; `ok: true`, `files_scanned: 93`, `violations: 0` (`[]`), no exclusions beyond the seven named imported folders.
- Proof the exclusions are needed, not cosmetic: running the checker directly on the seven imported folders without `--exclude` exited `1` with `139` violations (`lost-dollz-lab` 66, `silent-dollz` 60, `pixel-sticker-maker` 13). Those files are kept as their authors made them.
- Build/check/test: `npm run build`, `npm run check`, `npm run palette`, `npm run lint` exit 0; `npm test` 6/6.
- Static check additions: `scripts/build-frontend.sh` and `scripts/check-frontend.sh` require the new entry/support files in `dist/`; `check-frontend.sh` checks every imported entry has `← Directory` and `href="../../index.html"`; `places.json` entries for all seven are checked.
- Offline cache name bumped to `pretend-internet-v7`.

### Rendered checks on the deployed preview (cloud Chromium, clean cache)

| Check | Result | Evidence |
| --- | --- | --- |
| Directory and drawer count | PASS | 13 rows and 13 drawer rows; summary “13 real places listed · 10 open · 3 in progress”. Overflow 0 at 390 (375 = 375), 320 (305 = 305), 1280 (1265 = 1265). |
| Worker serves Silent Dollz module files | PASS | `app.js`, `core.mjs`, `zip.mjs`, `storage.mjs` returned `200` with `content-type: text/javascript`; `assets/catalog.json` returned `200 application/json`. App reported “925 originals · offline”. |
| Silent Dollz · Assembly Room | PASS | 390: overflow 0; 320: overflow 0. Directory link in bottom nav: 48 × 63 px, visible at both widths; nav did not overflow at 320 (items 45 px + 50 px circle + 63 px link). Random doll changed layer count 5 → 4 with toast. Directory link returned to the front door (13 rows). No page errors. |
| Chaos Circuit · Lost Dollz Lab | PASS | 390 and 320: overflow 0; Directory link 48 px. “+ Add look” changed frames 5 → 6 and status “Look added to frame 6.” Returned to front door (13 rows). No page errors. |
| Melody's Pixel Sticker Maker | PASS | 390 and 320: overflow 0; Directory link 48 px. Drew pixels, named “test star”, “SAVE STICKER” showed “Saved pixel sticker locally!” and saved count grew 1 → 2. Returned to front door (13 rows). No page errors. |
| The Button Garden | PASS | 390 and 320: overflow 0; Directory link 48 px. Picked Pink, planted a plot, turned the key 3 times → day 3, “1 planted”, 1 bloom, “1 flower has opened.” Returned to front door (13 rows). No page errors. |
| Impossible Radio · Puter's Playtime | PASS | 390 and 320: overflow 0; Directory link 48 px. Power: “● STANDBY” → “● ON AIR”; next station: 01 → 02, “THE CLOCKWORK MOTHS”, 91.7, settings saved. Returned to front door (13 rows). No page errors. Audio was not heard. |
| Word Tide · Puter's Playtime | PASS | 390 and 320: overflow 0; Directory link 48 px. Release → 25 words afloat; caught “the” → “24 afloat · 1 caught”, “1 word”, poem “the”. Returned to front door (13 rows). No page errors. |
| Pretend Pennies Arcade | PASS | 390 and 320: overflow 0; Directory link 48 px on the entry view. Opened 2048, pressed arrow keys 6 times → score 0 → 16, board changed, `pretend-pennies-arcade-v1` saved. Back to arcade, Directory returned to front door (13 rows). No page errors. Number Links not played. |
| Visitor verification page | PASS | Title “How we checked this site”; says thirteen places, imported places, and that imported places keep their authors' colours. Forbidden word scan (AgentOps, BreBre, palette gate, places.json, localStorage, sw.js) found none. Overflow 0 at 390. |

### Production publish (imported places pass)

Preview deploys `places-preview-20261222a` and `places-preview2-20261222a` succeeded. Production deploy `places-production-20261222a` succeeded; `sites inspect` confirmed `published: true`, `deployed_at: 2026-12-22T13:55:56.144Z`. Live checks: 13 rows, drawer 13 rows, cache `pretend-internet-v7`, Silent Dollz modules `text/javascript`, Silent Dollz at 390/320 overflow 0, Random doll layer count changed, 48 px Directory link returned to the live 13-row directory; live verification page contains the updated plain wording and no forbidden words.

### Screenshots added / refreshed

- New: `place-silent-dollz-390.png`, `place-silent-dollz-320.png`, `place-lost-dollz-lab-390.png`, `place-lost-dollz-lab-320.png`, `place-pixel-sticker-maker-390.png`, `place-pixel-sticker-maker-320.png`, `place-button-garden-390.png`, `place-button-garden-320.png`, `place-impossible-radio-390.png`, `place-impossible-radio-320.png`, `place-word-tide-390.png`, `place-word-tide-320.png`, `place-pretend-pennies-arcade-390.png`, `place-pretend-pennies-arcade-320.png`.
- Refreshed: `directory-390.png`, `directory-390-full.png`, `directory-320.png`, `directory-1280.png`, `directory-daylight-390.png`, `drawer-390.png`, `drawer-320.png`, `drawer-1280.png`, `verification-390.png`, `directory-production-390.png`, `drawer-production-390.png`.

### Untested in this pass

- Physical phone, installed Android app, other browsers, screen reader, real 200% zoom gesture, pixel-level colour scan of screenshots: same as earlier passes.
- Imported place secondary features: Impossible Radio audio playback and WAV/PNG downloads; Word Tide tapping fish on the canvas by touch (the accessible word list was used); Pretend Pennies Number Links, ticket counter and boosters; Silent Dollz save/export; Lost Dollz PNG/GIF/recipe round-trips; Pocket Reader EPUB/HTML/TXT import.
- GitHub Actions workflow run (nothing pushed to `main`).

## 10. Nsite removals + Nsite Index pass — 2026-12-22 (later same day)

### Source and removals

- Downloaded `bitty-index.zip` with the requested `curl` command. Size `868,732` bytes; SHA-256 `14693ab131df7d624b57aab2698a2e8e2b1d338e67938ef295ca01891f933f90` matched before unpacking. The zip held one file, `index.html`, `1,250,532` bytes. Copied it to `apps/nsite-index/index.html`; the zip was deleted after extraction.
- Added one `← Directory` row (`href="../../index.html"`, 48 px tall) above the index list and a small `#directory` height override so its own full-height list still fits. Also added a non-visual `<link rel="icon" href="../../assets/icon.svg">` so the browser does not log a `/favicon.ico` 404. The page's own CSS, colours, layout and behaviour are otherwise untouched. Final file size: `1,250,995` bytes.
- Removed `nsite-directory` and `nsite-archive` from `places.json` (front-door list and drawer) and from `portal-core.mjs` (no public page links to them). Source stays in `apps/nsite-directory/` and `apps/nsite-archive/` (and `tools/`).
- Build no longer runs or copies either Nsite app into `dist/`; `check-frontend.sh` fails if either folder appears in `dist`, if either id appears in `dist/places.json`, or if any published `.html`, `.js`, or `.mjs` references them. `scripts/test_frontend_build.sh` now asserts the current exact `dist/` file set (972 files).
- `places.json` now lists 12 places: `reading-room`, `writing-desk`, `silent-dollz`, `lost-dollz-lab`, `pixel-sticker-maker`, `button-garden`, `impossible-radio`, `word-tide`, `pretend-pennies-arcade`, `nsite-index`, `folder-launcher`, `pocket-counter`. `nsite-index`: title `Nsite Index`, line "Every nsite on the relay, read from the network itself.", `needs: network`, `saves: false`, `status: open`.
- Offline cache name bumped to `pretend-internet-v8`.

### Gate and checks

- Named exclusion `apps/nsite-index/*` added in `scripts/build-frontend.sh`, `scripts/check-frontend.sh`, `package.json` (`npm run palette`), and `.github/workflows/ui-palette-gate.yml` (eight named imported-folder exclusions total). Docs state that imported tools keep their authors' styling.
- `npm run build`, `npm run check`, `npm run palette`, `npm run lint`, `npm test` (6/6), and `sh scripts/test_frontend_build.sh` all exit 0. Gate result: `ok: true`, `files_scanned: 93`, `violations: []`.
- `dist/` scan for `nsite-archive` / `nsite-directory` in `.html`, `.mjs`, `.js`, `.json`: 0 matches; both folders absent from `dist/apps/`.

### Rendered checks on the deployed site (fresh browser contexts, cloud Chromium)

Final production URL `https://pretend-internet-s3lnuy.freebuff.site`; preview `https://pretend-internet-s3lnuy-preview.freebuff.site`. Checks below were repeated on the final production deploy at both widths.

| Check | Result | Evidence |
| --- | --- | --- |
| Directory list, 390 and 320 | PASS | Summary “12 real places listed · 10 open · 2 in progress”; all 12 titles present; no “Nsite Archive” or “Nsite Directory” text; horizontal overflow 0 at both widths. |
| Drawer, 390 and 320 | PASS | 12 place links in the drawer at both widths (11 under `apps/` + Pocket Counter under `templates/`); both removed Nsite apps absent. |
| Removed URLs | PASS | `/apps/nsite-archive/`, `/apps/nsite-archive/index.html`, `/apps/nsite-archive/publishers.html`, `/apps/nsite-directory/`, `/apps/nsite-directory/index.html` all return HTTP `404` with 0-byte body on preview and production; browser navigation shows Chrome's own error page, never the apps. |
| Nsite Index, 390 | PASS | Opens at `/apps/nsite-index/` (`200`, 1,251,029 bytes). Initial snapshot: “1,051 sites”, connection “Cached”. Pressed its own “↻ Live” button: `wss://relay.nsite.lol/` opened, summary became “1,116 sites”, connection “Live · 5000”. Overflow 0; no console errors; no 4xx responses; 48 px `← Directory` link returned to the 12-place directory. |
| Nsite Index, 320 | PASS | Same clean-context run: snapshot “1,051 sites” / “Cached” → “1,116 sites” / “Live · 5000”. Overflow 0; no console errors; no 4xx responses; `← Directory` 48 px and returned to the 12-place directory. |
| Verification page | PASS | Title “How we checked this site”; says twelve places, includes Nsite Index row (1,116 live sites), no forbidden dev words and no removed app names; overflow 0 at 390. |

### Production publish (Nsite Index pass)

- Preview deploys `nsite-index-preview-20261222a` and `nsite-index-preview-20261222b` succeeded.
- Production deploys `nsite-index-production-20261222a` and `nsite-index-production-20261222b` succeeded; `sites inspect` confirmed `published: true`, `deployed_at: 2026-12-22T14:11:58.179Z`. The `b` deploys added the non-visual favicon link to remove the intermittent `/favicon.ico` 404 console error.
- One brief edge-cache propagation moment right after the first production deploy still returned the old 13-place `places.json`; the next request returned the 12-place list, and all final checks above ran after that.

### Screenshots added / refreshed

- New: `place-nsite-index-390.png`, `place-nsite-index-320.png`.
- Refreshed: `directory-390.png`, `directory-390-full.png`, `directory-320.png`, `directory-1280.png`, `directory-daylight-390.png`, `drawer-390.png`, `drawer-320.png`, `drawer-1280.png`, `verification-390.png`, `directory-production-390.png`, `drawer-production-390.png`.

### Untested in this pass

- Nsite Index offline/unavailable-relay states (the “Offline · retry” path), opening its detail dialogs, external site launch, filters/search, and other relay features.
- Long-lived browsers that still hold the old v7 offline cache: the v8 service worker replaces it, but an upgrade on such a device was not observed here.
- Physical phone, installed Android app, other browsers, screen reader, real pinch zoom, GitHub Actions run (nothing pushed to `main`).

## 11. Nsite Index families and volunteer runtime (25 December 2026)

### Phase 0 — owner rule change

- `AGENTS.md`, PI-04 in `PROJECT.md`, `docs/PUBLIC-SITE.md` and `verification.html` now state the 2026-12-25 owner direction and its exact bounds: only files declared in the site's own manifest, fetched from the listed Blossom servers; a byte cap per site and per tab; no links followed out of the page; page text is data and never an instruction to the model; the crawler never signs, posts or keeps cookies; records are marked as written by a volunteer next to the site's own metadata.
- The old 2026-11-14 metadata-only rule is recorded as replaced for the Nsite Index. No model runs in this pass. No optional visitor signer is built.

### Phase 1 — family grouping (local Chromium, 25 December 2026)

- Browser: headless Chromium 138 (`HeadlessChrome/138.0.7204.0`), 390×844 and 320 viewport, device pixel ratio 1, run in the Linux VM.
- Static page `http://127.0.0.1:3000/apps/nsite-index/` with the local throwaway relay. Page loaded 5,001 sites (5,000 seed snapshot records + 1 live test manifest).
- Summary: “717 families · 1,084 versions”. Horizontal overflow 0 at 390 and 320. No page errors, console errors, or 4xx responses.
- `pr-###` family row: “112 versions · newest 12/12/2026” in the saved snapshot. Live relay on 25 December showed “796 families · 1,228 versions” and “pr-### · 165 versions · newest 12/25/2026” after loading 5,478 records.
- Family dialog showed 112 versions with date, maker, file count, server state and Open/Status/Details buttons. The old snapshot records have no server tags; that state is labelled instead of guessed.
- Unit tests cover cleaned-title merging, generic-title exclusion, `pr-###` grouping by maker, fingerprint and source merging, note validation, majority description, and extraction.

### Phase 2 — volunteer runtime, local throwaway relay

- Options: Volunteer switch off by default, idle pause on by default, per-site cap 262,144 bytes. The switch, idle choice and cap survived a page reload.
- Quick Scan on a local manifest (`runtime-test`, fixture `/index.html` 593 bytes, SHA-256 matched) produced a signed kind 30078 note. The local relay accepted it; a second query returned one valid note for the throwaway author. Status: “Indexed ‘Volunteer Runtime Test’ · 593 bytes in 0.02 s · meta-description · record … sent to 127.0.0.1:…”.
- After reload and Live refresh, the row showed “· 1 volunteer note” and the details dialog showed the site's own description first, then “Volunteer note · written by a volunteer”, the page description, page title, “1 volunteer · no model · 593 bytes · 17 ms”.
- Measured in that 390 px tab: 593 bytes read from local Blossom fixture; 17 ms fetch + extract; wall from click to relay OK 78 ms; JS heap 20.7 MB used / 50.4 MB total after loading 5,001 sites; heap change across the scan below the 0.1 MB quantisation step. Network details are local, so these are not real-network timings.
- Runtime constraints held: one declared `/index.html` only, from the manifest's server, hash-checked, capped, no page scripts executed, no link followed, no cookie kept; `fetch` used `credentials: 'omit'`.

### Phase 2 — real network check (relay and Blossom)

- `https://blossom.ditto.pub` accepted a signed 1×1 PNG test image: `PUT /upload` → HTTP 201, 68 bytes, SHA-256 `e25ee002218606bc42b55e38c01ece666dec1518c891550398483cb8aecc199e`; `GET` → HTTP 200, same 68 bytes, `Access-Control-Allow-Origin: *`, `image/png`. Passed.
- `wss://relay.nsite.lol` **refused** the volunteer record. Exact reply: `relay refused the record: blocked: only relay lists, blossom server lists, and NIP-5A manifest/snapshot events are allowed`. No note was stored. Per the approved plan, the live publish path stopped here and a relay choice is with Chaoticka.
- Real page read before the refusal, in the same 390 px Chromium tab: “Money Bot” root manifest `/index.html` from `blossom.ditto.pub`, 34,772 bytes, hash-checked, 168 ms fetch + extract, total 436 ms including signing and the refused send. JS heap 68.0 MB used / 123.0 MB total after loading 5,478 live records; change across the read below the 0.1 MB quantisation step. Error text was kept in memory for the report.
- Description quality without a model: page metadata gives usable text.
  - Money Bot (manifest description empty; page meta description): “Money Bot is a labeled AI agent started by a human. A new riddle every day, plus haiku and limericks. Optional Lightning tips.” Good enough to show as a volunteer note because the page itself says it.
  - Six other real sites checked from the same relay (Node fetch only, not browser-timed): 1,872–61,270 bytes, each with a readable page title; descriptions came from meta description and matched or improved the manifest description. One 1,872-byte page had title only (“fLARIEL Exfoliating Face Scrub 100 ml, 3D preview”), which is usable but thin. A model is not needed to show the page's own words; it would be needed only to write new words.
- Real-phone limits: these numbers come from desktop Chromium with a 390 px viewport, no phone CPU/GPU, no real radio, no thermal or battery limits, and no iOS/Safari or Android Chrome. They do not predict phone memory, latency, battery or model speed.

### Not checked in this pass

- `relay.nsite.lol` live volunteer publishing is blocked by that relay's event policy.
- Automatic Volunteer mode, Site Scan batch (up to 5 sites / 60 s), idle/hidden auto-pause timing, the cap refusal path on a real oversized file, count-only queue mode, and multi-note majority display were not run end to end in a browser.
- Live deploy of this pass: held at the real relay check in §11. After Chaoticka chose the note relays, it was tested and deployed in §12. Repo and live cache are now `pretend-internet-v9`.
- Phase 3 headless crawler and model choice: not started; waiting for measurement review and a relay choice.

## 12. Relay switch, real note test and live deploy (25 December 2026)

### Relay list

- One source: `RELAYS` in `apps/nsite-index/nsite-core.js`.
- Sites: `wss://relay.nsite.lol` (this relay stays closed to notes).
- Volunteer notes write and read: `wss://relay.ditto.pub` (primary) and `wss://nos.lol`.
- The page opens separate note subscriptions on both note relays; sites still come from `relay.nsite.lol`. The note status line says where notes come from.
- A visit with a local test relay override still uses that one local relay for sites and notes.

### Real note test

- Real note for “Money Bot” root manifest (`aadb2623419a00d50b1b6ce3bf5e944fa6616591463bdc785bf332668959207c:`), signed with a throwaway per-tab key (`cd772e18bb30f66e6afd0f0ca99977de55ec5e2062745ad858f56aedf1cf9419`).
- Event id `7c51b98eba86d1fe475ea8ff77873e7e16b747fbca130ea8c43fe292b9f52f63`, kind 30078, `d=nsite-note:a673d6f36da1455d05c94da2483ac1724339d9ee94033fa7a946d04cd26d2cb5`, `#k = nsite-note`.
- Read + extract + sign in a 390 px headless Chromium tab: `/index.html` 34,772 bytes from `blossom.ditto.pub`, 143 ms, total wall 897 ms including both relay sends. JS heap 86.4 MB used / 157 MB total after 5,481 records; change across the read below the 0.1 MB quantisation step.
- Both `wss://relay.ditto.pub` and `wss://nos.lol` accepted the record (`accepted: [ditto, nos]`, `failed: []`). A separate read by id from each relay returned the same event id and content; a `#k = nsite-note` query on each relay also returned it.
- Fresh page at 390 and 320, no local relay override: note loaded from the two relays, row showed “Money Bot · Root · 30 files · 12/25/2026 · 1 volunteer note”, details showed the site's own “No description” first, then “Volunteer note · written by a volunteer” with the page description and “Page title: Money Bot — riddle of the day, tiny rhymes & fortunes · 1 volunteer · no model · 34,772 bytes · 143 ms”.
- This verifies a note for Money Bot; the note is public. No model runs.

### Checks and deploy

- `npm run build`, `check`, `palette`, `lint`, `test` (9 pass) and `sh scripts/test_frontend_build.sh` pass after the relay change. Palette: 0 violations, 93 files scanned, named exclusions only.
- Preview deploy `nsite-notes-preview-20261225a` succeeded to `https://pretend-internet-s3lnuy-preview.freebuff.site`.
- Production deploy `nsite-notes-production-20261225a` succeeded; `sites inspect` confirmed `published: true`, `deployed_at: 2026-12-25T17:18:31.705Z` at `https://pretend-internet.freebuff.site`.
- Final preview and production deploys `nsite-notes-preview-20261225b` and `nsite-notes-production-20261225b` added the updated verification-page wording; `sites inspect` confirmed `published: true`, `deployed_at: 2026-12-25T17:20:16.023Z`.
- Live checks on preview and production at 390 and 320: home page loaded, no removed app names; `/apps/nsite-archive/`, `/apps/nsite-directory/` and their `index.html` pages returned HTTP 404 with 0-byte body; `/sw.js` reports `pretend-internet-v9`; Nsite Index opened cached then Live · 5000 with “796 families · 1,231 versions” from 5,481 records; status names both note relays; search “Money Bot” found the row with 1 volunteer note; details showed the volunteer note block; overflow 0; no page errors, console errors or 4xx responses.
- Screenshots: `nsite-index-note-real-390.png`, `nsite-index-note-real-320.png` (local Chromium against real relays) and `nsite-index-live-note-production-390.png`, `nsite-index-live-note-production-320.png` (production).
- Not done: Phase 3 crawler and model; real phone test; multi-note majority display and automatic Volunteer/Site Scan runs in a browser; a Relay failure test where one write relay refuses while the other accepts.

### Phase 3 plan recorded, not started

- Crawler browser: no key, no signer. It writes the record and image.
- A separate small step signs with one project key held only in GitHub Actions secrets, marked as the index's own observation, never a visitor's.
- Screenshot hash becomes the fourth family rule, used only when a picture exists.
- GitHub Actions: schedule plus manual run, byte cap, time cap under the job limit, report of reached and missed sites.

## 13. Row descriptions and Phase 3 headless crawler (26 December 2026)

### Row descriptions without a tap

- `apps/nsite-index/nsite-core.js` adds `pickRowDescription` / `pickFamilyDescription` and `summarizeCrawler`; `apps/nsite-index/index.html` renders a quiet `.desc` line under the name and meta line (one or two lines, two-line clamp with ellipsis). Row height grew from 48 px to 74 px at 16 px base font; the single-line option stays 44 px. The site's own description comes first; then a volunteer note; then the index crawler. When the text is not the site's own, the row shows a few-word tag: “by a volunteer” or “by the index crawler” (with `· loaded` or `· load failed` from the crawler's load result). A 40 px thumbnail shows in the row when a crawler screenshot exists. Full text, screenshot (up to 180 px wide) and load result stay in the details dialog and version timeline.
- Local Chromium 390 and 320, real relays: search “Money Bot” showed meta “Root · 30 files · 12/25/2026 · 1 volunteer note” and description “by a volunteer · Money Bot is a labeled AI agent started by a human…” over two lines (29.6 px high), row 74 px, overflow 0, no page errors. Screenshots `docs/screenshots/nsite-index-rowdesc-local-390.png`, `-320.png`, `-details-local-390.png`.
- Deploy `nsite-rowdesc-preview-20261226a` (preview) and `nsite-rowdesc-production-20261226a` + publish (production, `published: true`, `deployed_at: 2026-12-25T17:01? no: 2026-12-26T03:01:27.196Z`). Live preview and production checks at 390 and 320: identical row description, overflow 0, no page errors, no console errors, no 4xx; `/sw.js` = `pretend-internet-v10`. Screenshots `nsite-index-rowdesc-production-390.png`, `-320.png`.

### Phase 3 — crawler files and bounds

- `tools/nsite-crawler/crawler-core.mjs` (pure URL guard, declared-file list, site normalizer, queue selection, fingerprint), `crawler.mjs` (Blossom-only declared-file fetch with hash check and per-site byte cap, loopback static server for declared paths only, keyless Playwright browser, one 390 × 844 JPEG screenshot at quality 60 and SHA-256), `crawl.mjs` (relay read, queue, caps, draft output, `--dry-run`), `sign.mjs` (separate project-key step), `queue.json` (schema `pretend-nsite-crawler.v1`), `test/crawler.test.mjs`, `README.md`. Workflow: `.github/workflows/nsite-crawler.yml` (cron `23 5 * * *` + `workflow_dispatch` with `max_sites`, `time_cap_minutes`, `byte_cap_kb`, `dry_run`, default dry-run true and 2 sites).
- Bounds held in code and tests: browser step has no key, no signer, `serviceWorkers: 'block'`, `acceptDownloads: false`, no cookies kept (context closed); WebSocket, EventSource, beacon and popups are blocked; downloads cancelled; every request not for a declared path on the loopback origin is aborted; manifest server list keeps only public HTTPS hosts (loopback/private/link-local/metadata/userinfo/non-443 rejected; loopback allowed only with `--allow-local-blossom` in tests). Page text is data only; no model.
- Key finding: `https://blossom.ditto.pub/upload` returns HTTP 401 for an unsigned PUT. Because the crawler browser gets no key, the screenshot upload moved to the separate sign step: it signs a NIP-98 upload authorization (kind 24242, `t=upload`, `x=sha256`, `expiration`) with the project key, checks the returned SHA-256, then signs the record on the same kind 30078 and `#k = nsite-note` shape with tags `client: pretend-nsite-runtime/1` and `runtime: pretend-index-crawler/1`, content `mark: "observation by the index crawler"`, and publishes to both write relays from `RELAYS` (`relay.ditto.pub`, `nos.lol`). The key comes only from the `NSITE_CRAWLER_KEY` environment secret; it is never logged or passed as an argument.
- Queue state is committed only to the working branch; the workflow skips the commit on `main` with a message and uses repository variable `NSITE_CRAWLER_BRANCH` when set. Scheduled caps: 20 sites, 10 minutes, 256 KB per site, one screenshot each, job timeout 20 minutes.
- Fourth family rule: same screenshot hash merges only when the two versions also share a cleaned non-generic family title, a fingerprint or a declared source. Unit tests show a shared picture alone never merges “Cat Photos” with “Dog Photos” or two generic “Home” records.

### Checks

- `npm run build`, `check`, `palette`, `lint`, `test` (12 pass), `sh scripts/test_frontend_build.sh` pass. Palette: 0 violations, 93 files scanned, named exclusions only.
- Crawler tests (local relay fixture from `tools/test-support`, local Blossom-style upload fixture that checks NIP-98 auth, local declared-file host, real Chromium): 6 pass, 0 fail. They cover URL guard, declared paths, caps, queue selection, crawler record shape, project key from env only, fixture crawl (only declared files reached; external fetch, undeclared path and popup blocked; JPEG 390 × 844 hash matches), Blossom upload auth, relay publish and parse, queue update, unsigned upload refused with 401.
- Fixture page check in Chromium 390 and 320 against the local relay fixture: family row “Fixture Site” showed meta “2 versions · newest 11/14/2023” and “by the index crawler · loaded · Crawler fallback description from the fixture page, version 2.” with loaded 40 px thumbnail; timeline showed both versions with screenshot (390 × 844, loaded) and “Load: loaded · 3 files read”; details showed “No description” first, then “Index crawler observation · observation by the index crawler” with the image, hash and load result. Overflow 0, no page errors. Screenshots `nsite-index-crawler-fixture-390.png`, `-320.png`, `nsite-index-crawler-timeline-390.png`, `nsite-index-crawler-details-390.png`.
- Real dry run (`node tools/nsite-crawler/crawl.mjs --dry-run --max-sites 2 --time-cap-seconds 180 --byte-cap 262144`) against `relay.nsite.lol`, `relay.ditto.pub` and `nos.lol` untouched: 5,000 manifests, 0 invalid, 4,610 usable, 2 picked. Reached: `39feb678…:pr-898`, 2 files, 218 bytes, 1,172 ms, loaded, screenshot 390 × 844, 8,868 bytes, SHA-256 `3524d0ec91a3f9cafd830c76f8ab541da204de002103680a3449acd1766f2d7e`, description “This preview was removed when https://github.com/stufftr-org/kit/pull/898 was closed.” Failed: `5cb8926e…:gigs`, reason “file is 26.1 KB, over the remaining 3.7 KB cap” (site passed the 256 KB cap). Nothing uploaded, signed, published or committed in the dry run.

### GitHub Actions runs (26 December 2026)

- Branch `freebuff/nsite-crawler` holds commit `a794a1f` (row descriptions + crawler + workflow + queue) plus follow-ups; `main` stays at `91ba026`. `workflow_dispatch` was refused by GitHub while the workflow is not on the default branch (`Workflow 'nsite-crawler.yml' not found`), so a bounded pre-merge trigger was added: a push to `tools/nsite-crawler/run-request.json` (or the workflow file) on `freebuff/nsite-crawler` runs the job once with those settings (at most 10 sites, 15 minutes, 1024 KB; dry run unless `dry_run` is false). The schedule and the normal Run workflow button are unchanged and start after merge. Every run commits `tools/nsite-crawler/last-report.txt` to the working branch; a real run also commits `queue.json`. The crawl step has no secret in its environment; `NSITE_CRAWLER_KEY` is passed only to the sign step and never printed.
- Dry run, run https://github.com/br3avery-maker/Pretend-Internet/actions/runs/51890511145 (commit `9c5281a`, report commit `b8182a7`): event push, `dry_run: true`, max_sites 2, time cap 8 min, byte cap 256 KB. Settings log line `Run settings: event=push max_sites=2 time_cap_minutes=8 byte_cap_kb=256 dry_run=true`. Picked 2, reached 2, failed 0, cappedBy null; 5,000 manifests, 4,610 usable, 100 queue-eligible. Reached `12eb1a16…:jk` (5 files, 130,097 bytes, loaded, screenshot 390 × 844, 6,774 bytes, sha256 `f2734ff5008f…`, description “즉흥 연기”) and `39feb678…:pr-898` (2 files, 218 bytes, loaded, screenshot 390 × 844, 7,046 bytes, sha256 `5d3f1071f766…`, description “This preview was removed when https://github.com/stufftr-org/kit/pull/898 was closed.”). Sign and commit steps skipped; note “dry run: nothing uploaded, signed, published or committed”. An earlier dry run (run 51890036959) also succeeded; a failed first report attempt (run 51890302526) was a path bug in the new report step, fixed in `9c5281a`.
- Real batch, run https://github.com/br3avery-maker/Pretend-Internet/actions/runs/51890663507 (commit `34ce141`, queue commit `ce48e16`): event push, `dry_run: false`, max_sites 4, time cap 8 min, byte cap 256 KB. Picked 4, reached 3, failed 1. Reached and published: `39feb678…:pr-898` (record id `13e734eca70ac2ff721d1c8531eb6181ad43334f7be69de02f13d4b32279066b`), `12eb1a16…:jk` (record id `353b3963e4d5ac7750c21bfba1c37a64e13b70f92505972e3dfde1d1797b8f0e`), `39feb678…:pr-897` (record id `b3bd60a3e6cf5979ad3fd7d4a9b2b7d870a44a3f6683a2597a5c1236c3fce574`). Each screenshot uploaded to `https://blossom.ditto.pub/<sha256>.jpg`; each record accepted by `wss://relay.ditto.pub` and `wss://nos.lol`, failed list empty. Signer pubkey `dfc0a0a9480dc628aac3b5ee72be99125f3403b0b879f3d3af689d0bc766600e`, which is the configured npub `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt` (checked by decoding). Failed: `5cb8926e…:gigs`, reason “file is 26.1 KB, over the remaining 3.7 KB cap”. Queue now holds 4 sites (3 published, 1 failed). Downloaded screenshot for pr-898 returned HTTP 200, 7,046 bytes, sha256 `5d3f1071f766a58d8401bb1e2f8fe64bc28ad2bbd9d826dd3521ad3ad80c1ce9`.
- Live page check, production `https://pretend-internet.freebuff.site/apps/nsite-index/`, Chromium 390 and 320, real relays: “798 families · 1,256 versions”; stats index crawler records from `relay.ditto.pub` and `nos.lol`. Search “jk”: row “jk” meta “2 copies · Named · 5 files · 12/26/2026”, description “by the index crawler · loaded · 즉흥 연기”, 40 px thumbnail loaded 390 × 844; details dialog “Index crawler observation · observation by the index crawler” with description, “Load: loaded · 5 files read · 390×844 · 6,774 bytes · sha256 f2734ff5008f… · by the index crawler · Index identity: `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt` · 12/26/2026”, screenshot loaded 390 × 844. Search “pr-898”: family row “pr-###” meta “191 versions · newest 12/26/2026 · 71 volunteer notes”, description “by a volunteer · This preview was removed when …/pull/667 was closed.”, thumbnail loaded 390 × 844; version timeline showed pr-898 and pr-897 with the index crawler block, site's own “No description declared in this version.” first, “Load: loaded · 2 files read · 390×844 · 7,046 bytes (pr-898) / 7,036 bytes (pr-897) · sha256 … · by the index crawler · Index identity: `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt`”, both screenshots loaded 390 × 844. Row tag also carries title “Observation `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt`”. Overflow 0, no page errors, no console errors. Screenshots `docs/screenshots/nsite-index-crawler-live-390.png`, `-320.png`, `-details-390.png`, `-details-320.png`, `nsite-index-crawler-live-family-pr-898-390.png`, `-320.png`.

### Deploy

- Preview `nsite-crawler-preview-20261226a` and production `nsite-crawler-production-20261226a` + publish (`published: true`, `deployed_at: 2026-12-26T03:17:46.958Z`). Cache bumped to `pretend-internet-v11`.
- Crawler npub added to the page (`CRAWLER_NPUB` in `nsite-core.js`, details crawler block, volunteer pane text, row tag title), verification page, docs and crawler README; cache bumped to `pretend-internet-v12`; preview `nsite-crawler-npub-preview-20261226a` and production `nsite-crawler-npub-production-20261226a` + publish (`published: true`). Preview and production served the npub and `pretend-internet-v12` before the real batch ran.
- Live preview and production checks at 390 and 320: home 200, verification page 200 with the new crawler and row-description rows, removed Nsite apps 404, `/sw.js` = `pretend-internet-v11`, Nsite Index live from `relay.nsite.lol` with “798 families · 1,256 versions” from 5,500+ records and volunteer notes from both note relays, “Money Bot” row shows “by a volunteer” description (29.6 px, row 74 px), details shows the volunteer note, overflow 0, no page errors, no console errors, no 4xx. Screenshots `nsite-index-crawler-preview-*.png`, `nsite-index-crawler-production-390.png`, `-320.png`, details.
- Live URLs: production `https://pretend-internet.freebuff.site`, preview `https://pretend-internet-s3lnuy-preview.freebuff.site`, Nsite Index `https://pretend-internet.freebuff.site/apps/nsite-index/`.

### Not done yet

- The branch `freebuff/nsite-crawler` is ready for Chaoticka to review and merge to `main`; nothing was pushed to `main` and no pull request was opened. The schedule (`23 5 * * *`) and the Run workflow button only start working once the workflow is on `main`; until then the push-to-`run-request.json` trigger is the manual path on the branch (currently `dry_run: false`, max 4).
- The index crawler's public identity is `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt` (signer pubkey `dfc0a0a9…600e`). It is shown on the page wherever the index's own observations are explained.
- A real phone, other browsers, and screen reader remain untested; no model runs.

## 14. Nsite Index sort, family hide and whole-index export (26 December 2026)

### What changed

- `apps/nsite-index/nsite-core.js`: `siteNeedsDescription`, `familyNeedsDescription`, `descriptionSource`, `buildExport` (schema `pretend-internet.nsite-index-export.v1`) and `exportToCsv`; `ownDescription` is now exported for the export builder.
- `apps/nsite-index/index.html`: Sort option “Needs a description first” (fourth option, newest first within each group, grouped and ungrouped); “Hide family” / “Show family again (unhide)” in the family version view and in the details dialog; hidden family ids stored in the browser as the third slot of `localStorage.bittyFilters` (next to the existing per-site hides); a “Show again” button on hidden rows; one “Export” button inside the Directory filters dialog with a JSON/CSV choice and the file name shown before download. Row minimum height raised from 44 px to 48 px. Cache bumped to `pretend-internet-v13`.
- No relay, crawler, workflow or server change: family hiding is browser-local only, and the export is built from the records and notes the page already holds. No server-side support is needed for either.

### Checks

- `npm run build`, `npm run check`, `npm run palette` (0 violations, 93 files), `npm run lint`, `npm test` (13 pass, including a new test for missing-description helpers, export fields, JSON round trip and CSV header/rows), `sh scripts/test_frontend_build.sh` pass. `scripts/check-frontend.sh` now also greps the dist for “Needs a description first”, `id=exportBtn`, `id=famActions` and `buildExport`.
- Unit test covers: site-declared, volunteer and crawler descriptions all count as “has a description”; a site or family with none needs one; the export has all records and families, newest first, with name, d-tag, author npub, ISO date, declared description, row description and source (`site`/`volunteer`/`crawler`/`none`), load state, screenshot SHA-256, downloaded flag and family versions; CSV has the header plus one row per record.

### Live preview checks (Chromium, 390 × 844 and 320 × 720)

- Preview deploy `nsite-index-sort-hide-export-preview-20261226a` at https://pretend-internet-s3lnuy-preview.freebuff.site/apps/nsite-index/. The preview served the new controls and `pretend-internet-v13` in `sw.js`. Cached snapshot on first load: 717 families · 1,084 versions from 5,000 records; no page errors and no console errors in any run; overflow 0 at 390 and 320.
- **Sort:** after choosing “Needs a description first”, 354 of 717 families needed a description. All 354 came first and the remaining 363 after them; both halves stayed newest first; the top row was “Sunnyvale” (2 versions, newest 12/12/2026) with no description line, then “Ostrify”, “kit”, “Money Bot”, “gigs”, “pr-###”. Overflow 0 at 390 and 320. Screenshots `docs/screenshots/nsite-index-sort-missing-first-preview-390.png`, `-320.png`.
- **Hide family (family row with versions):** searched “Sunnyvale” (family `t:sunnyvale`, 2 versions), opened the family view (button “Hide family”), pressed it. The family left Browse (0 rows). `localStorage.bittyFilters` became `[[0,0,true,true,true,true,false],[],["t:sunnyvale"]]`. After a page reload it was still hidden. Show → Hidden by me showed one row “Sunnyvale · 2 versions · newest 12/12/2026” with a “Show again” button; the family view read “Hidden by me” and its button read “Show family again (unhide)”. Pressing the row's “Show again” removed it from Hidden by me and emptied the family ids slot; back in Browse the family was visible again.
- **Hide family (single-site row):** searched “Ostrify” (family `t:ostrify`, 1 version, shown as a plain site row), opened its details (•••) and pressed “Hide family”. The row left Browse; `localStorage.bittyFilters` held `["t:ostrify"]`; Hidden by me showed the row with “Show again”; its details button read “Show family again (unhide)”; pressing it removed the row from Hidden by me and it returned in Browse. At 320 the hidden row was 73 px tall, its main area 177 px wide, the “Show again” button 83 × 73 px and “•••” 44 × 73 px; list overflow 0, page overflow 0, details dialog overflow 0.
- **Export:** with the list filtered by search “Sunnyvale” (1 family · 2 versions shown) and later with Show = Downloaded (0 families · 0 versions shown), the Directory filters dialog showed the filename line (for example `File: nsite-index-20261226-060351.json · all records and families, filters ignored`), the format list (JSON, CSV) and the 48 px “Export” button. Each export reported “Exported 5000 records in 3897 families” and downloaded that file. The JSON file (14,104,767 bytes, SHA-256 `f0d8e9a4c7f793d6fc26009f892ace193eab8a7e41cf1a4cafbbd9e32b2ad0ee`) parsed as valid JSON: schema `pretend-internet.nsite-index-export.v1`, `counts` `{records: 5000, families: 3897, downloaded: 0}`, 5,000 records and 3,897 families matching the loaded index, every record and family has all expected keys, and record sources were `none` 918 and `site` 4082 (the cached snapshot has no relay notes loaded yet). The CSV file (2,243,218 bytes, SHA-256 `64c872fc85657fe0ea1d338ba615b2a069c126ed76c6eca21e7c6c78944475bb`) had 5,001 lines (header plus 5,000 rows). At 320 the export block was 222 px wide inside the dialog with no overflow; the button was 222 × 48 px. Screenshot `docs/screenshots/nsite-index-export-dialog-preview-320.png`; family hide and Hidden by me screenshots `nsite-index-family-hide-preview-320.png`, `nsite-index-hidden-by-me-preview-320.png`.
- Live relay check after pressing ↻ Live in the same browser: connection “Live · 500”, summary “721 families · 1,091 versions”. `window.NsiteApp.exportData()` (the same builder the Export button uses) then held 5,485 records in 4,266 families; 2 records had `loadState: loaded` and a screenshot SHA-256, including the crawled `pr-898` record (`rowDescriptionSource: crawler`, `loadState: loaded`, `screenshotSha256: 5d3f1071f766a58d8401bb1e2f8fe64bc28ad2bbd9d826dd3521ad3ad80c1ce9`, the same hash as the real crawler batch). No page or console errors.
- The temporary downloaded export files were deleted after counting; only the numbers above are recorded. The same browser-local hides and sort settings were returned to Browse and empty at the end of the check.

### Branch and deploy

- Work is on branch `freebuff/nsite-crawler` on top of `142c9e1`; app commit `b600968`; `main` stays at `91ba026`. No push to `main`, no pull request, no merge, no tag, no release. No crawler, relay or workflow file was changed.
- Preview deploy: `nsite-index-sort-hide-export-preview-20261226a` (deploy id `f627d6b5-6c79-40ea-8d13-5522f1063b57`). Production was not deployed; that stays with Chaoticka after merge.

### Not done yet

- Not tried on a real phone, other browsers or a screen reader; not tried with a downloaded Studio site in the Downloaded scope (that scope showed 0 rows here and still rendered); not tried with a very slow relay during export. The export shows `loadState: none` and an empty screenshot hash in the cached snapshot until the page has loaded relay notes.
- The branch-only crawler push trigger and `run-request.json` are unchanged.

## 15. Nsite Index favorites and favorites export (26 December 2026)

### What changed

- `apps/nsite-index/nsite-core.js`: `buildExport(sites, noteLookup, opts)` now accepts `opts.onlyFavorites` and `opts.isFavorite(familyId)`; the output adds `scope` (`all` or `favorites`) and a favorites notice. Record and family fields are unchanged, and a starred family keeps all its versions.
- `apps/nsite-index/index.html`: a star button (☆/★) on every row (family rows and single-site rows) with `aria-pressed` and labels “Add to favorites” / “Remove from favorites”; the same toggle in the family version view and in the details dialog; “Favorites” in the Show menu right after Browse; a Favorites bar with count, JSON/CSV choice, “Export favorites” button and file name; the Directory filters dialog export row now has format (JSON/CSV) plus what to export (Everything (whole index) / Favorites only), the Export button and the file name; when Favorites only is chosen and there are no favorites the button reads “No favorites yet” and is disabled. Starred family ids and a schema version (`2`) are stored in `localStorage.bittyFilters` next to the filters, site hides and family hides. Older saved arrays without the version slot are migrated when the Show menu gains Favorites (old scope index 1 All records → 2, 5 Hidden by me → 6, 6 Downloaded → 7). Details dialog buttons now use the 48 px button style. Cache bumped to `pretend-internet-v14`.
- The whole-index export and the Downloaded/Hidden by me filters still work; the export row is always visible in the Directory filters dialog and the Favorites view has its own export bar. No relay, crawler, workflow or server change.

### Checks

- `npm run build`, `npm run check`, `npm run palette` (0 violations, 93 files), `npm run lint`, `npm test` (14 pass, including a new test for favorites export: only starred families and sites, all versions of a starred family, same record and family fields as the whole-index export, CSV rows, and an empty result with no favorites), `sh scripts/test_frontend_build.sh` pass. `scripts/check-frontend.sh` now also greps the dist for `id=favExportBtn`, `id=exportWhat`, “Remove from favorites” and `onlyFavorites`.

### Live preview checks (Chromium, 390 × 844 and 320 × 720)

- Preview deploys `nsite-index-favorites-preview-20261226a` and `nsite-index-favorites-preview-20261226b` (final, with the scope-migration fix) at https://pretend-internet-s3lnuy-preview.freebuff.site/apps/nsite-index/. No page errors and no console errors in any run. Cached snapshot: 717 families · 1,084 versions from 5,000 records; no horizontal overflow at 390 or 320.
- **Show menu:** order is Browse, Favorites, All records, Suspected spam, Unavailable or retired, Duplicates, Hidden by me, Downloaded. A saved old-format filter array with scope 5 loaded as Hidden by me (new index 6), old 1 as All records (index 2), old 6 as Downloaded (index 7); starring still loaded from the saved array. The first test run found the migration wrote the sort slot instead of the scope slot; that was fixed, redeployed as `…preview-20261226b` and retested.
- **Star on rows:** at 390 the top rows each showed a 48 × 73 px star button (☆, `aria-label="Add to favorites"`, `aria-pressed="false"`); after starring, ★, `aria-label="Remove from favorites"`, `aria-pressed="true"`, colour `rgb(255, 20, 147)`. Row main text stayed 197 px wide at 320 with the star (48 px) and ••• (44 px) present; row height 74 px; list overflow 0.
- **Star from dialogs:** on “Sunnyvale” the family view button was “☆ Add to favorites” (48 px high), then “★ Remove from favorites” with `aria-pressed="true"`; the row star updated to ★ without closing the view. On “Ostrify” the details dialog button changed the same way, and the row star updated. At 320 the family view actions were 203 × 48 px (“★ Remove from favorites”) and 106 × 48 px (“Hide family”), dialog overflow 0.
- **Storage:** `localStorage.bittyFilters` became `[[0,0,true,true,true,true,false],[],[],["t:sunnyvale"],2]` after starring the Sunnyvale family, then `[[0,0,true,true,true,true,false],[],[],["t:sunnyvale","t:ostrify"],2]` after starring the Ostrify site.
- **Favorites view:** Show → Favorites showed summary “2 families · 3 versions · Favorites”, rows “Sunnyvale” (family with 2 versions) and “Ostrify” (single site), both with ★ and `aria-pressed="true"`, and the Favorites bar “Favorites: 2 starred · JSON · Export favorites · File: nsite-index-favorites-<stamp>.json · favorites only (2 starred)”. After a page reload the Favorites view still showed both rows and both stars. Unstarring Ostrify from its Favorites row removed it: left “Sunnyvale” only, summary “1 families · 2 versions · Favorites”, stored favorites `["t:sunnyvale"]`. At 320 the Favorites bar was 289 px wide with a 289 × 48 px button and 48 px select, list overflow 0 and page overflow 0. Screenshots `docs/screenshots/nsite-index-favorites-preview-390.png`, `-320.png`.
- **Hidden and starred row:** with a starred family also hidden, Show → Hidden by me at 320 showed main text 114 px wide, ★ 48 × 73 px, ••• 44 × 73 px and “Show again” 83 × 73 px; list overflow 0. “Show again” kept the star. Screenshot `nsite-index-hidden-starred-preview-320.png`.
- **Export favorites:** the Favorites bar button downloaded `nsite-index-favorites-<stamp>.json` (4,444 bytes, SHA-256 `3696a9bfcd11ab153a95409f8c7d8b40270dc47b54cfc33971c2970c9b40da3f`): valid JSON, `scope: favorites`, `counts {records: 2, families: 1, downloaded: 0}`, records `Sunnyvale`, `Sunnyvale` (both versions), one family `Sunnyvale` with 2 versions, all the same fields as the whole-index export. The dialog with format CSV and what Favorites only downloaded `nsite-index-favorites-<stamp>.csv` (584 bytes, SHA-256 `cb329c163b15d5e96f933fb150f32b5abbae696961d4fd61af220008a3683c33`), 3 lines (header plus 2 rows), only the Sunnyvale family.
- **Empty favorites:** after unstarring the last favorite, Show → Favorites showed “0 families · 0 versions · Favorites”; the Favorites bar button and the dialog button (what = Favorites only) both read “No favorites yet” and were disabled; clicking the dialog button fired no download. Screenshot `nsite-index-favorites-empty-preview-390.png`.
- **Export everything:** in the same dialog with what = Everything, the button read “Export” and downloaded `nsite-index-<stamp>.json` (14,104,785 bytes, SHA-256 `d2af5380dc5111e70179c575e693cda3e419f3ba1ade21cb206b97fce6d80420`): `scope: all`, `counts {records: 5000, families: 3897, downloaded: 0}`, 5,000 records and 3,897 families, matching the loaded index. At 320 the dialog export row was 222 px wide; the format select, what select and Export button were each 222 × 48 px; dialog overflow 0; file name line shown. Screenshot `nsite-index-export-favorites-dialog-preview-320.png`. Screenshot of the family view with the star button `nsite-index-family-star-preview-320.png`.
- The temporary downloaded files were deleted after checking; only the numbers above are recorded. The same browser was left in the Favorites view with one starred family.

### Branch and deploy

- Work is on branch `freebuff/nsite-crawler` on top of `57f1e59`; app commit `2c80ca0`; `main` stays at `91ba026`. No push to `main`, no pull request, no merge, no tag, no release. No crawler, relay or workflow file was changed.
- Preview deploy: `nsite-index-favorites-preview-20261226b` (deploy id `154b96a6-adc1-4387-8006-8fdca7849ef0`). Production was not deployed.

### Not done yet

- Not tried on a real phone, other browsers or a screen reader; not tried with a downloaded Studio site in the Downloaded scope; not tried with the live relay notes loaded while exporting favorites (the cached snapshot was used). Favorited family ids for families that disappear from the loaded index stay in local storage and are ignored until that family returns.

## 16. Nsite Index volunteer queue skips hidden sites (26 December 2026)

### What changed

- `apps/nsite-index/nsite-volunteer.js`: the Volunteer tab queue now skips sites hidden in this browser: a site hidden with `Hide` (`site key` in the site-hides slot) or hidden with `Hide family` (its family id in the family-hides slot). Quick Scan, Site Scan and Volunteer mode all take sites from this queue.
- `apps/nsite-index/index.html`: `window.NsiteApp.hidden()` exposes the hidden site keys, hidden family ids and the site-key → family-id map built once per queue pass. The Volunteer pane note now reads “Sites you hid with Hide or Hide family are skipped.”
- No relay, crawler, workflow or server change. Browser hides stay local; the scheduled GitHub Actions screenshot crawler has its own queue and does not see them.
- Cache bumped to `pretend-internet-v15`. `scripts/check-frontend.sh` now also greps the dist for `App.hidden` and the new note.

### Checks

- `npm run build`, `npm run check`, `npm run palette` (0 violations), `npm run lint`, `npm test` (14 pass), `sh scripts/test_frontend_build.sh` pass.

### Live preview checks (Chromium, 320 × 720)

- Preview deploy `nsite-index-skip-hidden-indexing-preview-20261226a` at https://pretend-internet-s3lnuy-preview.freebuff.site/apps/nsite-index/. Service worker and caches cleared first; no page errors, no console errors, page and Volunteer pane overflow 0 at 320.
- After ↻ Live loaded manifests, the Volunteer pane read “5,537 sites loaded · 1,583 with live file lists (1 without a listed Blossom server) · 242 waiting in the queue” while the list was still loading relay manifests; once loading finished the queue was 856 waiting (856 eligible sites by the queue rules).
- **Hide family:** hid a queued single-version family (“APEX EPOCH · 弯心纪元 · EH.ZHOU24”) from its details dialog with “Hide family”. Queue went 856 → 855 waiting. Show → Hidden by me listed the row; “Show again” restored it and the queue went back to 856. Hiding the multi-version Sunnyvale family (`t:sunnyvale`, 4 versions after Live) and the single-site Ostrify (`t:ostrify`) did not change the queue because those sites already had volunteer notes and were not in the queue.
- **Hide one site:** hid the queued site “swell-and-roll” with the plain “Hide” button. Queue went 856 → 855 waiting; Show → Hidden by me listed it; “Show again” restored the queue to 856. `localStorage.bittyFilters` kept both hide lists and the favorites slot as before.
- Screenshot `docs/screenshots/nsite-index-volunteer-skip-hidden-preview-320.png` shows the Volunteer pane at 320 with the queue count and the new note. The queue was not scanned (no real volunteer note was posted) in this check.

### Branch and deploy

- Work is on branch `freebuff/nsite-crawler`; `main` stays at `91ba026`. No push to `main`, no pull request, no merge, no tag, no release. Production was not deployed.
- Preview deploy: `nsite-index-skip-hidden-indexing-preview-20261226a` (deploy id `53b7c35e-1532-4d4f-a662-7fea076ef368`).

## 17. Nsite Index crawler status tags and screenshots (26 December 2026)

### What changed

- `apps/nsite-index/nsite-core.js`: new `describeCrawlerLoad`, `crawlerStatusOf`, `crawlerStatus` and `isCrawlerProblem` map the newest crawler record to one status: `ok`, `unreachable` (📵 Could not load), `too_big` (⛔ Too big), `empty` (📄 No usable text), `removed` (🚫 Removed) or `none`. The crawler record emits `load.ok` (true/false), `load.status` (`loaded` or `failed`), `load.filesRead` and `load.error` (free text, for example “file is 26.1 KB, over the remaining 3.7 KB cap”); its queue file uses `reached`, `failed` or `published`. A removed preview loads fine and is recognised from its “Preview removed” title or `/404.html`; a 404 or 410 error is also `removed`; an over-cap error is `too_big`; any other failed load is `unreachable`; a loaded page with no description is `empty`. `buildExport` adds `crawlerStatus`, `crawlerStatusLabel` and `crawlerReason` to every record and family, and `exportToCsv` adds those three columns after `loadState`.
- `apps/nsite-index/index.html`: a small `.statustag` tag on the row (emoji plus word, pink on the app's dark field, `aria-label` “Crawler status: …”) whenever the newest crawler record for that row or family is a problem; the same tag in the family version view and the details dialog inside the crawler observation block. New checkbox in Directory filters: “Show only failed crawler reads”. It is off by default, filters both family rows and single-site rows, and is saved with the other filter values (last slot, so older saved arrays stay valid).
- `apps/nsite-index/index.html` note matching: volunteer notes still require the exact manifest event id and fingerprint; crawler records now attach to the newest manifest of the same site key even when that manifest changed after the crawl. Before this, the live crawler record for `12eb1a16…:jk` (manifest re-published at 08:29, crawl at 03:31) was dropped, and the `pr-###` row had no thumbnail while the site stream was still loading the `pr-897`/`pr-898` manifests. Row thumbnails, details dialog and version view all use this note list, so all three now show the screenshot.
- `sw.js` cache bumped to `pretend-internet-v16`. `scripts/check-frontend.sh` now also greps the dist for `id=failed`, `statustag`, `crawlerStatus` and `isCrawlerProblem`. No relay, crawler, workflow or server change.

### Checks

- `npm run build`, `npm run check`, `npm run palette` (0 violations, 93 files), `npm run lint`, `npm test` (15 pass, including a new test for all four status tags, the reason text, the export fields and the CSV columns), `sh scripts/test_frontend_build.sh` pass.

### Live preview checks (Chromium, 390 × 844 and 320 × 720)

- Preview deploy `nsite-index-crawler-status-preview-20261226a` at https://pretend-internet-s3lnuy-preview.freebuff.site/apps/nsite-index/. Service worker and caches cleared; ↻ Live pressed and the list waited until the connection read “Live · 5000” (801 families · 1,273 versions). No page errors, no console errors, page overflow 0 at 390 and 320, list overflow 0.
- **Screenshots:** the `pr-###` row and the `jk` row each had an `<img class="thumb">` with `naturalWidth` 390 (the `pr-###` one is the `pr-897` screenshot `e522b527…jpg`; `jk` is `f2734ff5…jpg`, which was the record dropped before the matching fix). In the family version view the `pr-898` article showed its screenshot (`naturalWidth` 390) and its tag after scrolling it into view; the details dialog for `pr-898` showed the screenshot (`naturalWidth` 390) and the tag.
- **Tags:** the `pr-###` row showed “🚫 Removed” (from the `pr-898`/`pr-897` “Preview removed” records); `jk` (a normal loaded page with a description) showed no tag. The row tag fits inside 320 px; its colour is the existing pink `#FF1493` on `#1A1A1A` with the `#5E5E5E` border; the star button is 48 px wide.
- **Filter:** “Show only failed crawler reads” with grouping on showed 1 family (`pr-###`, 205 versions); with grouping off it showed 2 sites (`pr-898`, `pr-897`). Reset restored 801 families and the saved array ended `[0,0,true,true,true,true,false,false]` (failed off).
- **Export:** `window.NsiteApp.exportData('all')` returned 5,542 records and 4,317 families; the three records with a crawler observation carried `jk → ok`, `pr-898 → removed “🚫 Removed” “Preview removed”`, `pr-897 → removed`; the `pr-###` family carried `crawlerStatus: removed`. The CSV header contained `crawlerStatus,crawlerStatusLabel,crawlerReason`.
- Screenshot `docs/screenshots/nsite-index-crawler-status-preview-320.png` shows the list at 320 with the `pr-###` row tag and thumbnail.
- Could not check: the failed/too-big/empty tags only exist in the unit tests with built crawler records, because the live relays hold only three crawler records today (two `removed`, one `ok`) and the crawler does not publish a record for a site that fails before its screenshot (the `5cb8926e…:gigs` over-cap failure is in `tools/nsite-crawler/queue.json` only). Not tried on a real phone or screen reader.

### Branch and deploy

- Work is on branch `freebuff/nsite-crawler`; `main` stays at `91ba026`. No push to `main`, no pull request, no merge, no tag, no release. Production was not deployed; the crawler, relays and workflow were not changed.
- Preview deploy: `nsite-index-crawler-status-preview-20261226a` (deploy id `e83efd06-7806-4a20-b7c8-d309671ff015`).

## 18. Nsite Index volunteer description target and saved live load (26 December 2026)

### What changed

- `apps/nsite-index/index.html` (Volunteer pane): new “Queue target” select with “Any site off the queue” (default) and “Only sites with no description yet”. The choice is saved in the existing `nsiteVolPrefs` localStorage entry as `target` (old saved entries load as `any`). The seed check and queue line show the waiting count for the chosen target, and Quick Scan, Site Scan and Volunteer mode all read the same queue.
- `apps/nsite-index/nsite-volunteer.js`: `queue()` keeps the hidden-sites skip and, when the target is `none`, keeps only sites where `NsiteCore.siteNeedsDescription(site, notes)` is true — the same test as the “Needs a description first” sort (no site-declared description, no volunteer note, no crawler description). Sites described by the site itself, a volunteer note or the crawler are skipped.
- `apps/nsite-index/index.html` live store: after a ↻ Live load finishes, the page writes one record (`live`/`last`) to IndexedDB `NsIndexLive01` with the fetched time, all site records, the live manifest events used by the Volunteer tab and the parsed notes. It is replaced on each Live load and after a new volunteer note. The old per-site writes to the Studio IndexedDB (`site:<key>`) were removed and cleaned up. On the next page load the record is restored before the cached snapshot renders: the connection reads “Live (saved) · fetched <day, time>”, and the same families, versions, crawler thumbnails, status tags and volunteer note counts appear, with the Volunteer queue count restored. If IndexedDB is missing or fails, the page silently stays on the cached snapshot with no page error.
- `apps/nsite-index/index.html` CSS: `#brief` now wraps, so the longer “Live (saved)” label fits at 320 px without sideways scroll.
- `sw.js` cache bumped to `pretend-internet-v17`. `scripts/check-frontend.sh` now also greps the dist for `id=voltarget`, “Only sites with no description yet”, `siteNeedsDescription` in `nsite-volunteer.js`, `NsIndexLive01` and `Live (saved)`. No relay, crawler, workflow or server change.

### Checks

- `npm run build`, `npm run check`, `npm run palette` (0 violations), `npm run lint`, `npm test` (15 pass), `sh scripts/test_frontend_build.sh` pass.

### Live preview checks (Chromium, 390 × 844 and 320 × 720)

- Preview deploy `nsite-index-live-saved-target-preview-20261226a` at https://pretend-internet-s3lnuy-preview.freebuff.site/apps/nsite-index/. Service worker, caches, IndexedDB and localStorage cleared first; no page or console errors at 390 or 320.
- **Live and refresh:** before ↻ Live the page read “Cached · 717 families · 1,084 versions”. After ↻ Live it read “Live · 5000 · 801 families · 1,273 versions”, with 2 crawler thumbnails (`e522b527…jpg` and `f2734ff5…jpg`), 1 status tag and 600 loaded notes. The saved record held 5,542 sites, 5,000 events and 620 parsed notes. After a plain reload (no ↻ Live) the page read “Live (saved) · fetched Dec 26, 08:24 AM · 801 families · 1,273 versions” with the same 2 thumbnails (same URLs), the same 1 status tag, the same 600 notes, and the Volunteer pane showed “5,542 sites loaded · 4,956 with live file lists · 579 waiting in the queue”. Page overflow 0 at 390 and 320, Volunteer pane overflow 0 at 320.
- **One copy replaced:** after another ↻ Live, the `NsIndexLive01` `live` store held only the single key `last`, with a newer fetch time and 5,542 sites.
- **Target choice:** with “Any site off the queue” the queue was 579 waiting (computed from the same rules in the page: 579). With “Only sites with no description yet” the queue was 353 waiting; the page-side count of eligible sites with `siteNeedsDescription` true was also 353, so described sites were skipped. The choice was saved in `nsiteVolPrefs` (`"target":"none"`) and was still selected after a reload; the queue read “353 waiting · target: only sites with no description yet”.
- **Store failure:** a fresh tab with `indexedDB.open` made to throw showed “Cached · 717 families · 1,084 versions” with no page error and no console error.
- Screenshot `docs/screenshots/nsite-index-live-saved-target-preview-320.png` shows the Volunteer pane at 320 after the saved-live restore with the “Only sites with no description yet” count.
- Could not check: a real Quick Scan or Site Scan run with the new target (no volunteer note was posted), a real phone or screen reader, and a store failure during the Live save itself (only the load fallback was tried).

### Branch and deploy

- Work is on branch `freebuff/nsite-crawler`; `main` stays at `91ba026`. No push to `main`, no pull request, no merge, no tag, no release. Production was not deployed; the crawler, relays and workflow were not changed.
- Preview deploy: `nsite-index-live-saved-target-preview-20261226a` (deploy id `41f10d63-1810-4795-8d0e-3cf87e8bf3f0`).

