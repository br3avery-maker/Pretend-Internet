#!/bin/sh
# Static smoke check only: no browser or Android behavior is verified here.
set -eu
cd "$(dirname "$0")/.."
for asset in \
  dist/index.html \
  dist/places.json \
  dist/about.html \
  dist/verification.html \
  dist/portal-core.mjs \
  dist/sw.js \
  dist/site.webmanifest \
  dist/assets/icon.svg \
  dist/assets/icon-192.png \
  dist/assets/fonts/bricolage-grotesque-latin.woff2 \
  dist/assets/fonts/atkinson-regular-latin.woff2 \
  dist/assets/fonts/atkinson-bold-latin.woff2 \
  dist/templates/mini-app/index.html \
  dist/templates/mini-app/skin.css \
  dist/templates/mini-app/app.json \
  dist/apps/pocket-reader/index.html \
  dist/apps/pocket-reader/skin.css \
  dist/apps/pocket-reader/reader-core.mjs \
  dist/apps/pocket-reader/app.json \
  dist/apps/pocket-notes/index.html \
  dist/apps/pocket-notes/skin.css \
  dist/apps/pocket-notes/notes-core.mjs \
  dist/apps/pocket-notes/app.json \
  dist/apps/folder-launcher/web2app/index.html \
  dist/apps/nsite-index/index.html \
  dist/apps/nsite-index/nsite-core.js \
  dist/apps/nsite-index/nsite-volunteer.js \
  dist/apps/silent-dollz/index.html \
  dist/apps/silent-dollz/app.js \
  dist/apps/silent-dollz/core.mjs \
  dist/apps/silent-dollz/zip.mjs \
  dist/apps/silent-dollz/storage.mjs \
  dist/apps/silent-dollz/styles.css \
  dist/apps/lost-dollz-lab/index.html \
  dist/apps/pixel-sticker-maker/index.html \
  dist/apps/pixel-sticker-maker/world.js \
  dist/apps/button-garden/index.html \
  dist/apps/button-garden/game.js \
  dist/apps/button-garden/style.css \
  dist/apps/impossible-radio/index.html \
  dist/apps/word-tide/index.html \
  dist/apps/pretend-pennies-arcade/index.html; do
  if [ ! -s "$asset" ]; then
    printf 'FAIL: missing or empty output: %s\n' "$asset" >&2
    exit 1
  fi
done
grep -Fq 'id="placeList"' dist/index.html
grep -Fq './places.json' dist/index.html
grep -Fq 'id="menuBtn"' dist/index.html
grep -Fq 'id="drawer"' dist/index.html
grep -Fq 'href="./about.html"' dist/index.html
grep -Fq '← Directory' dist/about.html
grep -Fq 'freebuff.com/year/wfBnUU_s8bTqPVeA' dist/about.html
grep -Fq '"schema": "pretend-internet.places.v1"' dist/places.json
for entry in \
  './apps/pocket-reader/index.html' \
  './apps/pocket-notes/index.html' \
  './apps/folder-launcher/web2app/index.html' \
  './apps/nsite-index/index.html' \
  './apps/silent-dollz/index.html' \
  './apps/lost-dollz-lab/index.html' \
  './apps/pixel-sticker-maker/index.html' \
  './apps/button-garden/index.html' \
  './apps/impossible-radio/index.html' \
  './apps/word-tide/index.html' \
  './apps/pretend-pennies-arcade/index.html' \
  './templates/mini-app/index.html'; do
  grep -Fq "\"entry\": \"$entry\"" dist/places.json || {
    printf 'FAIL: places.json missing real entry: %s\n' "$entry" >&2
    exit 1
  }
done
grep -Fq '← Directory' dist/apps/pocket-reader/index.html
grep -Fq '← Directory' dist/apps/pocket-notes/index.html
grep -Fq 'dirLink' dist/apps/folder-launcher/web2app/index.html
for imported in \
  silent-dollz \
  lost-dollz-lab \
  pixel-sticker-maker \
  button-garden \
  impossible-radio \
  word-tide \
  pretend-pennies-arcade \
  nsite-index; do
  grep -Fq '← Directory' "dist/apps/$imported/index.html" || {
    printf 'FAIL: imported place missing Directory link: %s\n' "$imported" >&2
    exit 1
  }
  grep -Fq 'href="../../index.html"' "dist/apps/$imported/index.html" || {
    printf 'FAIL: imported place Directory link has wrong target: %s\n' "$imported" >&2
    exit 1
  }
done
grep -Fq 'src="./nsite-core.js"' dist/apps/nsite-index/index.html
grep -Fq 'src="./nsite-volunteer.js"' dist/apps/nsite-index/index.html
grep -Fq 'id=famDialog' dist/apps/nsite-index/index.html
grep -Fq 'id=volpane' dist/apps/nsite-index/index.html
grep -Fq 'CRAWLER_MARK' dist/apps/nsite-index/nsite-core.js
grep -Fq 'pickRowDescription' dist/apps/nsite-index/nsite-core.js
grep -Fq 'Index crawler observation' dist/apps/nsite-index/index.html
grep -Fq 'by the index crawler' dist/apps/nsite-index/nsite-core.js
grep -Fq 'npub1mlq2p22gphrz32krkhh8905ezf0ngqashpul85a0dzwsh3mxvq8qg8f2rt' dist/apps/nsite-index/nsite-core.js
grep -Fq 'Needs a description first' dist/apps/nsite-index/index.html
grep -Fq 'id=exportBtn' dist/apps/nsite-index/index.html
grep -Fq 'id=famActions' dist/apps/nsite-index/index.html
grep -Fq 'buildExport' dist/apps/nsite-index/nsite-core.js
grep -Fq 'id=favExportBtn' dist/apps/nsite-index/index.html
grep -Fq 'id=exportWhat' dist/apps/nsite-index/index.html
grep -Fq 'Remove from favorites' dist/apps/nsite-index/index.html
grep -Fq 'App.hidden' dist/apps/nsite-index/nsite-volunteer.js
grep -Fq 'Sites you hid with Hide or Hide family are skipped' dist/apps/nsite-index/index.html
grep -Fq 'onlyFavorites' dist/apps/nsite-index/nsite-core.js
grep -Fq 'id=failed' dist/apps/nsite-index/index.html
grep -Fq 'statustag' dist/apps/nsite-index/index.html
grep -Fq 'crawlerStatus' dist/apps/nsite-index/nsite-core.js
grep -Fq 'isCrawlerProblem' dist/apps/nsite-index/nsite-core.js
grep -Fq 'id=voltarget' dist/apps/nsite-index/index.html
grep -Fq 'Only sites with no description yet' dist/apps/nsite-index/index.html
grep -Fq 'siteNeedsDescription' dist/apps/nsite-index/nsite-volunteer.js
grep -Fq 'NsIndexLive01' dist/apps/nsite-index/index.html
grep -Fq 'Live (saved)' dist/apps/nsite-index/index.html
grep -Fq 'id="help"' dist/templates/mini-app/index.html
grep -Fq '[data-skin="daylight"]' dist/templates/mini-app/skin.css
grep -Fq '"status": "wip"' dist/templates/mini-app/app.json
grep -Fq '#ff1493' dist/index.html
grep -Fq 'id="helpModal"' dist/apps/pocket-reader/index.html
grep -Fq 'id="helpModal"' dist/apps/pocket-notes/index.html
# Removed from the public site: these folders must stay out of dist and places.json.
if [ -e dist/apps/nsite-archive ] || [ -e dist/apps/nsite-directory ]; then
  printf 'FAIL: removed Nsite app folder still present in dist\n' >&2
  exit 1
fi
if grep -Fq 'nsite-archive' dist/places.json || grep -Fq 'nsite-directory' dist/places.json; then
  printf 'FAIL: removed Nsite app still listed in places.json\n' >&2
  exit 1
fi
if grep -RIlE 'nsite-archive|nsite-directory' dist --include='*.html' --include='*.mjs' --include='*.js' 2>/dev/null | grep -q .; then
  printf 'FAIL: a published file still references a removed Nsite app\n' >&2
  exit 1
fi
# BreBre Colors v0 gate: an off-palette or purple source literal fails the check.
python3 -B scripts/check_ui_palette.py --json index.html about.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs --exclude 'apps/silent-dollz/*' --exclude 'apps/lost-dollz-lab/*' --exclude 'apps/pixel-sticker-maker/*' --exclude 'apps/button-garden/*' --exclude 'apps/impossible-radio/*' --exclude 'apps/word-tide/*' --exclude 'apps/pretend-pennies-arcade/*' --exclude 'apps/nsite-index/*'
printf '%s\n' 'PASS: static frontend files, entry links, drawer, About, Help, skins, PI-06 palette and BreBre Colors v0 gate (not an Android test)'
