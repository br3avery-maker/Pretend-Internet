# Pretend Internet public site

The public directory for Pretend Internet. It is a static site rendered from one data file, `places.json`. Twelve real places are listed today: the repo's **The Reading Room** (Pocket Reader), **The Writing Desk** (Pocket Notes), **Folder Launcher** (web fallback) and **Pocket Counter**, plus eight imported places and tools: **Silent Dollz · Assembly Room**, **Chaos Circuit · Lost Dollz Lab**, **Melody's Pixel Sticker Maker**, **The Button Garden**, **Impossible Radio · Puter's Playtime**, **Word Tide · Puter's Playtime**, **Pretend Pennies Arcade** and **Nsite Index**. The site adds the directory entry point, a sliding menu drawer, a plain About page, a shared offline cache, install metadata, and a plain-words page that says how the site was checked.

**Removed from the public site at Chaoticka's request:** Nsite Archive and Nsite Directory are no longer listed, linked, built, or served. Their source stays in the repository at `apps/nsite-archive/` and `apps/nsite-directory/` (plus the related `tools/` folders), but the folders are not copied into `dist/`, so their old URLs return 404 on the deployed site.

## What is here

- `index.html` — the directory: a small night-street header above one flat list of places. Each row shows a status light with an honest word, the place name, one short line, what it needs, whether it saves progress, and a large door link. It also shows a local visit book and the offline-copy state. A Menu button at the top opens a sliding drawer with the same place list, About, and an “Under the hood” group.
- `places.json` — the single source of truth for the directory list (the front-door list and the drawer list both render from it).
- `about.html` — a plain About page: what this is, who made it, what it is not, and one closing line with one Freebuff link.
- `verification.html` — the public “How we checked this site” page in plain words (what works, what is not tested yet, what failed). Technical detail lives in `docs/PUBLIC-SITE-VERIFICATION.md`, which is not served.
- `sw.js` — service worker. Pre-caches the directory, `places.json`, About, the verification page, fonts, icons and the two rooms so they work offline after the first visit. Cache name is `pretend-internet-v12`.
- `site.webmanifest`, `assets/icon.svg`, `assets/icon-192.png`, `assets/icon-512.png` — install metadata and icons.
- `assets/fonts/` — self-hosted Bricolage Grotesque and Atkinson Hyperlegible (SIL Open Font License).
- `apps/pocket-reader/` — Pocket Reader, presented as **The Reading Room**.
- `apps/pocket-notes/` — Pocket Notes, presented as **The Writing Desk**.
- `apps/folder-launcher/web2app/`, `templates/mini-app/` — the other repo places in the list. Each local page has a one-tap `← Directory` link.
- `apps/silent-dollz/`, `apps/lost-dollz-lab/`, `apps/pixel-sticker-maker/`, `apps/button-garden/`, `apps/impossible-radio/`, `apps/word-tide/`, `apps/pretend-pennies-arcade/` — seven imported places from the `pretend-places` package (manifest schema `pretend-places/1`, built 2026-12-22). Their files are kept as their authors made them. The only change to each entry page is one added `← Directory` link (48 px tall) back to the front door; their own colours and styles were not rewritten.
- `apps/nsite-index/index.html`, `nsite-core.js`, `nsite-volunteer.js` — **Nsite Index**, imported from `bitty-index.zip` (868,732 bytes, SHA-256 `14693ab131df7d624b57aab2698a2e8e2b1d338e67938ef295ca01891f933f90`), and extended at Chaoticka's direction. The live list reads relay metadata and groups versions into families by cleaned title (stripping `pr-NNN` and trailing version numbers, with generic titles excluded from title-only merging), by file fingerprint, by declared source, and by the screenshot hash when one exists and the versions also share a family title, fingerprint or source. Each row shows a quiet one- or two-line description under the name, cut with an ellipsis; the site's own description comes first, then a volunteer note, then the index crawler, with a few-word source tag (“by a volunteer”, “by the index crawler”) when the text is not the site's own. The full text and the crawler screenshot stay in the details dialog and version timeline. One row opens a version timeline with date, maker, file count, server count and a link. The **Volunteer** tab is an opt-in runtime, off by default. It reads only `/index.html` when that file is declared in the site's manifest, from the Blossom servers that manifest lists, with a byte cap per site. It runs no page scripts, follows no links and sends no visitor signer. It signs a volunteer note with a throwaway key kept in that tab and posts it as a kind 30078 Nostr event tagged `nsite-note`; notes are shown marked “written by a volunteer” next to the site's own metadata. The Volunteer queue has a saved target choice: “Any site off the queue” (default) or “Only sites with no description yet”, which uses the same missing-description test as the “Needs a description first” sort and skips sites already described by the site itself, a volunteer note or the crawler; the waiting count follows the chosen target and Quick Scan, Site Scan and Volunteer mode all use it. A ↻ Live load is saved as one copy in the browser's IndexedDB (`NsIndexLive01`), replaced on each Live load; the next page load shows it at once as “Live (saved)” with the fetch time, including volunteer notes, crawler tags and thumbnails, so a refresh no longer drops the live list. If the store is unavailable the page falls back to the saved snapshot silently. No model runs in this pass. Bitty's own design and colours stay; additions use the same palette. The `← Directory` link row and its height rule stay too.
- `apps/nsite-directory/`, `apps/nsite-archive/` — source kept in the repo, **not** built or served on the public site.
- `policies/interface-quality.md`, `policies/brebre-colors.json`, `scripts/check_ui_palette.py`, `.github/workflows/ui-palette-gate.yml` — the owner-approved AgentOps interface policy and BreBre Colors v0 gate, copied as-is (only the workflow paths are adapted). The gate scans `index.html`, `about.html`, `verification.html`, `apps`, `templates`, `sw.js`, `site`, `site.webmanifest` and `scripts/make-icons.mjs`. It has eight explicit, named exclusions, one per imported place or tool folder (see “Palette gate exclusions” below); everything else is scanned and no other exclusion exists.
- `site/worker.mjs`, `deploy.json` — the small Worker that serves `dist/` through the Freebuff Sites asset binding. It maps `.html` request paths to the clean asset path so local page links load directly and service workers do not cache redirects.

The directory itself (front door, menu drawer, About page, verification page) uses only the approved BreBre palette: black, deeppink, light pink, white and neutral greys. No purple. It needs no account, key, relay or backend.

### Imported places are kept as their authors made them

The imported places and tools are other people's work. Chaoticka's rule is not to recolour original work, so their own colours, fonts, and styles stay as delivered. They are not converted to the directory palette. Each entry page gained one plain `← Directory` link. Nsite Index also gained a small height rule so its own list still fits under that row, and then, at Chaoticka's direction, version grouping and the Volunteer tab. Those additions use Bitty's existing palette variables and 48 px targets. Imported tools keep their authors' styling. The palette gate therefore excludes the eight imported folders by name (listed under “Palette gate exclusions”), not by a hidden skip rule.

### Palette gate exclusions

These eight explicit `--exclude` globs are passed to `scripts/check_ui_palette.py` in `scripts/build-frontend.sh`, `scripts/check-frontend.sh`, `package.json` (`npm run palette`), and `.github/workflows/ui-palette-gate.yml`:

| Exclusion glob | Reason |
| --- | --- |
| `apps/silent-dollz/*` | Imported place; kept as the author made it |
| `apps/lost-dollz-lab/*` | Imported place; kept as the author made it |
| `apps/pixel-sticker-maker/*` | Imported place; kept as the author made it |
| `apps/button-garden/*` | Imported place; kept as the author made it |
| `apps/impossible-radio/*` | Imported place; kept as the author made it |
| `apps/word-tide/*` | Imported place; kept as the author made it |
| `apps/pretend-pennies-arcade/*` | Imported place; kept as the author made it |
| `apps/nsite-index/*` | Imported tool (Nsite Index); keeps Bitty's styling |

No other exclusion is used. All repo-built UI (directory, About, verification page, Reader, Notes, Folder Launcher, Pocket Counter template) is still scanned. The removed Nsite Archive and Nsite Directory source folders remain in `apps/` and are still scanned by the gate, though they are not built or served.

## Places data file (`places.json`)

Path: repository root, `places.json`. It is copied to `dist/places.json` and precached by the service worker.

Shape:

```json
{
  "schema": "pretend-internet.places.v1",
  "places": [
    {
      "id": "reading-room",
      "title": "The Reading Room",
      "line": "A quiet chair for your own pages, with chapters that remember where you stopped.",
      "entry": "./apps/pocket-reader/index.html",
      "needs": "nothing",
      "saves": true,
      "status": "open"
    }
  ]
}
```

Field rules (checked by `index.html` before it renders a row):

| Field | Type | Rule |
| --- | --- | --- |
| `id` | string | Unique, lowercase letters, digits and hyphens only. Used for the row's stable identity and visit book. |
| `title` | string | The place name shown in the row. |
| `line` | string | One short, warm line that says what the place is for. |
| `entry` | string | Relative path to a local `.html` page, starting with `./`. Example: `./apps/pocket-notes/index.html`. |
| `needs` | string | One of `nothing`, `server`, `network`. |
| `saves` | boolean | `true` if the place keeps progress or data locally or on export; `false` if it keeps nothing. |
| `status` | string | One of `open`, `in progress`, `broken`. Shown as both a status light and a word, never color alone. |

The top-level `schema` string is `pretend-internet.places.v1`.

**Add a place:** add its folder and entry page to this repository, then add one object to `places` in `places.json`. Do not add a row for a place whose page does not exist yet. The directory has no “coming soon” rows.

### Current list

| id | Place | Needs | Saves | Status |
| --- | --- | --- | --- | --- |
| `reading-room` | The Reading Room | nothing | yes | open |
| `writing-desk` | The Writing Desk | nothing | yes | open |
| `silent-dollz` | Silent Dollz · Assembly Room | server | yes | open |
| `lost-dollz-lab` | Chaos Circuit · Lost Dollz Lab | nothing | yes | open |
| `pixel-sticker-maker` | Melody's Pixel Sticker Maker | nothing | yes | open |
| `button-garden` | The Button Garden | nothing | yes | open |
| `impossible-radio` | Impossible Radio · Puter's Playtime | nothing | yes | open |
| `word-tide` | Word Tide · Puter's Playtime | nothing | yes | open |
| `pretend-pennies-arcade` | Pretend Pennies Arcade | nothing | yes | open |
| `nsite-index` | Nsite Index | network | no | open |
| `folder-launcher` | Folder Launcher (web fallback) | nothing | yes | in progress |
| `pocket-counter` | Pocket Counter | nothing | yes | in progress |

There are no fake doors and no “more coming” rows. All seven imported places were opened on the deployed site and their main action worked, so they are listed as `open`. `needs` values come from the package manifest mapped to the allowed values: Silent Dollz uses ES modules and needs a static host (`server`); the rest need nothing beyond the page. Nsite Index is listed as `needs: network`, `saves: false`, `status: open` because it reads the relay live and saves nothing of its own. Its Volunteer tab keeps one throwaway key and its saved switches in the tab's own storage; it saves no site content.

**Not added:** The package's eighth place, Pocket Reader, is the same app already listed as The Reading Room, so it was kept and not duplicated. The three donors (`mini-app`, `here-you-go`, `static-sites-index`) are starting material, not ready places, so they were not added.

## Menu drawer and About

- The Menu button at the top of `index.html` opens a drawer from the right side. It lists every place from `places.json` with the same name, status light and status word, then About, then a small “Under the hood” group (how we checked this site, the place list, and the project source on GitHub with a leave notice).
- The front-door list stays as it is; the drawer is an addition.
- The drawer closes on the Close button, the backdrop, Escape, a left swipe, and browser Back. Focus moves into the drawer on open and returns to the Menu button on close. Drawer rows are 56 px tall. The drawer uses `env(safe-area-inset-*)` padding so it sits right in an installed phone app with no browser bar.
- Opening the drawer adds one history entry; closing it removes that entry, so Back from a closed drawer does not leave the page.

## Links inside a place

- Local pages open in the same world (same tab, same site). Every directory entry opens a real local page.
- Every local place page has a one-tap `← Directory` link back to `index.html`, at least 48 px tall on phone. For imported places the link is `../../index.html` on their entry page. They have no other local HTML pages.
- A link that leaves the world must say so before it opens. The directory labels its GitHub link with “Leaves Pretend Internet · opens github.com in a new tab” before the link text.
- No local place page currently has an outbound link.

## Run locally

```sh
npm run dev
```

Open `http://127.0.0.1:3000/`. No install step is needed for the static site.

## Build and check

```sh
node scripts/make-icons.mjs   # only when changing the icon
npm run build                 # writes dist/ (runs palette gate first when python3 exists)
npm run check                 # static file, places.json and link checks, then the palette gate
npm run palette               # BreBre Colors v0 checker only (includes about.html)
npm run lint
npm test
```

`scripts/check-frontend.sh` checks that `dist/places.json` exists, has the `pretend-internet.places.v1` schema, and contains the entry path for each listed real place. It also checks that local pages have their `← Directory` link, that the Menu button and drawer are present, and that `about.html` has the referral link.

## Deploy

The Freebuff Site for this project uses `deploy.json`.

Before any deploy, run the palette gate and require exit 0 with 0 violations:

```sh
python3 -B scripts/check_ui_palette.py --json index.html about.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs --exclude 'apps/silent-dollz/*' --exclude 'apps/lost-dollz-lab/*' --exclude 'apps/pixel-sticker-maker/*' --exclude 'apps/button-garden/*' --exclude 'apps/impossible-radio/*' --exclude 'apps/word-tide/*' --exclude 'apps/pretend-pennies-arcade/*' --exclude 'apps/nsite-index/*'
```

The gate is wired into `scripts/check-frontend.sh`, `npm run check`, `.github/workflows/ui-palette-gate.yml`, and `scripts/build-frontend.sh` (when `python3` exists). If `python3` is missing, for example on WebToApp, the build prints a note; CI or `npm run check` remains the deploy gate.

Use the Freebuff Sites tools from an agent session instead: `sites deploy` with `manifestPath: "deploy.json"`, then `sites set_published` with `published: true` after checking the preview. Deploy preview first, run the rendered checks in [PUBLIC-SITE-VERIFICATION.md](PUBLIC-SITE-VERIFICATION.md), then publish production.

Site ID: `3d7a6a52-6f2f-4c1e-9f47-0b8f3f7c9a21` (also in `SITE-ID.txt`).

- Preview: https://pretend-internet-s3lnuy-preview.freebuff.site
- Production: https://pretend-internet-s3lnuy.freebuff.site

## Trade-offs and scope

- The Google Drive archive at file id `1OqU1ijEP0LIwpXQ6HtcR8IxfkXa1LgjQ` asked for Google sign-in, so it was not used. The site uses the repository's real apps of the same family.
- There is no universal shell, wallet, Nostr layer, login or backend.
- Nostr Hub is not listed yet. It is a real repo app, but it needs a relay network and signing provider, and its pages are not part of the static site build yet.
- Only Chromium was tested. Android APK, physical phones, screen readers and other browsers remain untested. See [PUBLIC-SITE-VERIFICATION.md](PUBLIC-SITE-VERIFICATION.md).
- Imported places were tested for opening, their main action, no page errors, no sideways scrolling at 390 and 320, and the `← Directory` link. Other features of those places were not exercised here (for example radio audio and downloads, Number Links and the ticket counter, EPUB/HTML import in Pocket Reader). The full list is in [PUBLIC-SITE-VERIFICATION.md](PUBLIC-SITE-VERIFICATION.md).
- The package zip is not committed. Only the seven place folders and their supporting files are copied into `apps/`.
- `scripts/check-frontend.sh` checks that every imported entry page in `dist/` has the `← Directory` link to `../../index.html`. It also fails if `dist/apps/nsite-archive` or `dist/apps/nsite-directory` exists, if either is named in `dist/places.json`, or if any published `.html`, `.js`, or `.mjs` file still references them.
- `apps/nsite-archive` and `apps/nsite-directory` are kept as source in the repo but are excluded in the build, so the old URLs return 404.
- `scripts/test_frontend_build.sh` expects the current `dist/` file set (no removed Nsite apps; includes `nsite-core.js` and `nsite-volunteer.js`).
- `tools/nsite-crawler/` is an operator tool, not part of `dist/`. Its own tests run with `node --test tools/nsite-crawler/test/crawler.test.mjs` after `npm ci --prefix tools/test-support` and `npm ci --prefix tools/nsite-crawler`.

## Nsite Index reading bounds (owner direction, 2026-12-25)

- Only files declared in a site's own manifest may be read, and only from the Blossom servers that manifest lists. The volunteer tab reads only `/index.html`.
- There is a byte cap per site and per tab. The default cap is 256 KB per site; a visitor can raise it.
- No links are followed out of the page. Page scripts are not run; the HTML is read as text in the tab.
- Page text is data and never an instruction to the model. No model runs in this pass.
- The headless screenshot crawler lives in `tools/nsite-crawler/` and runs in `.github/workflows/nsite-crawler.yml` on a schedule and by manual run. Its browser gets no key, no signer and keeps no cookies; it loads only declared files from the listed Blossom servers, blocks popups, downloads, permissions, external requests and private-network addresses, takes one fixed-size 390 × 844 screenshot and writes a draft record. A separate step in the same job signs and publishes with one project key from GitHub Actions secrets, marked as the index's own observation, never a visitor or volunteer claim. The index crawler's public identity is `npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt`; the page shows it wherever the index's own observations are explained. See `tools/nsite-crawler/README.md`.
- Every volunteer record is marked “written by a volunteer”, and every crawler record is marked “observation by the index crawler”; both are shown next to the site's own metadata, never in place of it.
- Visiting the page does not crawl anything. Indexing starts only after the visitor turns on the Volunteer switch or presses a scan button.

### Sort, family hide and index export (26 December 2026)

- **Needs a description first** is the fourth option in the Sort menu. A family or site counts as missing a description when it shows no site-declared description and no volunteer or crawler row description. Within that order the list stays newest first. It works for grouped family rows and for single-site rows. The helper functions live in `apps/nsite-index/nsite-core.js` (`siteNeedsDescription`, `familyNeedsDescription`).
- **Hide a whole family.** The family version view and every details dialog have a “Hide family” button; a hidden family disappears from Browse and appears under Show → Hidden by me with a “Show again” button on the row and a “Show family again (unhide)” button in the family view and details. It works for family rows with versions and for single-site rows. The hidden family ids are stored only in this browser, as the third slot of `localStorage.bittyFilters`, next to the existing per-site hides. Nothing is hidden on a relay or on a server.
- **Export the whole index.** One “Export” button sits in the Directory filters dialog (open Filters from Browse). It downloads what the page already holds as JSON or CSV, shows the file name before download, and ignores the search and all filters. Each record and family carries name, d-tag, author npub, date, versions, declared description, row description and its source (`site`, `volunteer`, `crawler` or `none`), load state, screenshot SHA-256 and a `downloaded` flag. The schema is `pretend-internet.nsite-index-export.v1`; `buildExport` and `exportToCsv` live in `nsite-core.js`. The Downloaded filter still works and is not changed by an export.
- **Favorites (26 December 2026).** Every row has a star button (☆ off, ★ on; `aria-pressed`, labels “Add to favorites” and “Remove from favorites”). The family version view and the details dialog have the same toggle, so a family can be starred wherever it is opened. “Favorites” in the Show menu sits after Browse and lists only starred families and sites. Starred family ids are kept only in this browser as the fourth slot of `localStorage.bittyFilters`, next to the site hides and family hides; the saved array now carries version 2, and older saved filter arrays are migrated when the Show menu gains Favorites. Nothing changes on a relay or server.
- **Export favorites and export everything.** The Directory filters dialog has one format choice (JSON or CSV), one what-to-export choice (Everything (whole index) or Favorites only), the Export button and the file name line. The Favorites view also shows its own “Export favorites” bar with JSON/CSV and the file name. “Export favorites” writes only the starred families and sites with the same fields; a starred family exports all its versions. If there are no favorites, the button reads “No favorites yet” and is disabled, so it never downloads an empty file. `buildExport` takes `onlyFavorites` and `isFavorite` and adds `scope` (`all` or `favorites`); the favorites file is named `nsite-index-favorites-<stamp>.{json,csv}`.
- **Hidden sites are skipped by indexing (26 December 2026).** The Volunteer tab queue (Quick Scan, Site Scan and Volunteer mode) now leaves out every site you hid, from both `Hide` (one site) and `Hide family` (all versions). The queue count drops while a hidden site is hidden and returns after “Show again”. The volunteer pane says “Sites you hid with Hide or Hide family are skipped.” Hidden ids stay only in this browser (`localStorage.bittyFilters`); the GitHub Actions screenshot crawler cannot read them, so its own queue is unchanged.
- **Crawler status tags (26 December 2026).** When the newest index crawler record for a row is not a normal good read, the row shows a small tag with an emoji and a plain word: 📵 Could not load, ⛔ Too big (over the byte cap), 📄 No usable text (loaded but no description), 🚫 Removed (a “Preview removed” page or a 404 page on the host). The same tag is in the family version view and the details dialog, with an `aria-label` of the plain word. The export gains `crawlerStatus` (`ok`, `unreachable`, `too_big`, `empty`, `removed` or `none`), `crawlerStatusLabel` and `crawlerReason` on every record and family, and three CSV columns. A new checkbox in Directory filters, “Show only failed crawler reads”, limits the list to rows with one of those four problems; it is off by default and saved with the other filters. The crawler record gives `load.ok` (true/false), `load.status` (`loaded` or `failed`), `load.filesRead` and `load.error` (free-text reason); its queue file uses `reached`, `failed` or `published`.
- **Crawler screenshots attach by site (26 December 2026).** Crawler records now attach to the newest manifest of the same site key even when that manifest was published after the crawl, so older crawler screenshots and tags are no longer dropped. Volunteer notes still require the exact manifest they were written for. Row thumbnails, the details dialog and the version view show the crawler screenshot once its manifest is loaded; the row thumbnail comes from the newest crawler record in the family.

### Relay list for volunteer notes (25 December 2026)

The relay addresses live in one place: `RELAYS` in `apps/nsite-index/nsite-core.js`.

- Sites (manifest and snapshot events): `wss://relay.nsite.lol`.
- Volunteer notes, write and read: `wss://relay.ditto.pub` (primary) and `wss://nos.lol` (second target).
- `wss://relay.nsite.lol` stays closed to notes. Its reply to a note is: `blocked: only relay lists, blossom server lists, and NIP-5A manifest/snapshot events are allowed`.
- On 25 December 2026 a real note for “Money Bot” was accepted by both `relay.ditto.pub` and `nos.lol`, and both relays returned it by id and in a `#k = nsite-note` query. A fresh page at 390 and 320 pixels wide loaded the note from the two relays and showed it marked “written by a volunteer”.
- `https://blossom.ditto.pub` accepted a signed 1×1 PNG test upload (`HTTP 201`) and returned the same bytes on `GET` (`HTTP 200`, `Access-Control-Allow-Origin: *`).
