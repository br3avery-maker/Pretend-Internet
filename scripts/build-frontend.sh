#!/bin/sh
# Portable static frontend build for WebToApp: needs a shell, not the node command.
set -eu
cd "$(dirname "$0")/.."
# BreBre Colors v0 gate: an off-palette or purple source literal blocks the build.
# WebToApp may not expose python3; CI and npm run check still enforce the gate.
if command -v python3 >/dev/null 2>&1; then
  python3 -B scripts/check_ui_palette.py --json index.html about.html verification.html apps templates sw.js site site.webmanifest scripts/make-icons.mjs --exclude 'apps/silent-dollz/*' --exclude 'apps/lost-dollz-lab/*' --exclude 'apps/pixel-sticker-maker/*' --exclude 'apps/button-garden/*' --exclude 'apps/impossible-radio/*' --exclude 'apps/word-tide/*' --exclude 'apps/pretend-pennies-arcade/*' --exclude 'apps/nsite-index/*'
else
  printf '%s\n' 'NOTE: python3 not found; skipping source palette gate in build. Run npm run check or the CI workflow before deploy.' >&2
fi
for asset in \
  index.html \
  places.json \
  about.html \
  verification.html \
  portal-core.mjs \
  sw.js \
  site.webmanifest \
  assets/icon.svg \
  assets/icon-192.png \
  assets/icon-512.png \
  assets/fonts/bricolage-grotesque-latin.woff2 \
  assets/fonts/atkinson-regular-latin.woff2 \
  assets/fonts/atkinson-bold-latin.woff2 \
  templates/mini-app/index.html \
  templates/mini-app/skin.css \
  templates/mini-app/app.json \
  apps/pocket-reader/index.html \
  apps/pocket-reader/skin.css \
  apps/pocket-reader/reader-core.mjs \
  apps/pocket-reader/app.json \
  apps/pocket-notes/index.html \
  apps/pocket-notes/skin.css \
  apps/pocket-notes/notes-core.mjs \
  apps/pocket-notes/app.json \
  apps/folder-launcher/web2app/index.html \
  apps/nsite-index/index.html \
  apps/nsite-index/nsite-core.js \
  apps/nsite-index/nsite-volunteer.js \
  apps/silent-dollz/index.html \
  apps/silent-dollz/app.js \
  apps/silent-dollz/core.mjs \
  apps/silent-dollz/styles.css \
  apps/lost-dollz-lab/index.html \
  apps/pixel-sticker-maker/index.html \
  apps/pixel-sticker-maker/world.js \
  apps/button-garden/index.html \
  apps/button-garden/game.js \
  apps/button-garden/style.css \
  apps/impossible-radio/index.html \
  apps/word-tide/index.html \
  apps/pretend-pennies-arcade/index.html; do
  if [ ! -f "$asset" ]; then
    printf 'ERROR: required frontend asset missing: %s\n' "$asset" >&2
    exit 1
  fi
done
rm -rf dist
mkdir -p \
  dist/assets/fonts \
  dist/templates/mini-app \
  dist/apps/pocket-reader \
  dist/apps/pocket-notes \
  dist/apps/folder-launcher/web2app \
  dist/apps/nsite-index \
  dist/apps/silent-dollz \
  dist/apps/lost-dollz-lab \
  dist/apps/pixel-sticker-maker \
  dist/apps/button-garden \
  dist/apps/impossible-radio \
  dist/apps/word-tide \
  dist/apps/pretend-pennies-arcade
cp index.html places.json about.html verification.html portal-core.mjs sw.js site.webmanifest dist/
cp assets/icon.svg assets/icon-192.png assets/icon-512.png dist/assets/
cp assets/fonts/bricolage-grotesque-latin.woff2 assets/fonts/atkinson-regular-latin.woff2 assets/fonts/atkinson-bold-latin.woff2 dist/assets/fonts/
cp templates/mini-app/index.html templates/mini-app/skin.css templates/mini-app/app.json dist/templates/mini-app/
cp apps/pocket-reader/index.html apps/pocket-reader/skin.css apps/pocket-reader/reader-core.mjs apps/pocket-reader/app.json dist/apps/pocket-reader/
cp apps/pocket-notes/index.html apps/pocket-notes/skin.css apps/pocket-notes/notes-core.mjs apps/pocket-notes/app.json dist/apps/pocket-notes/
cp apps/folder-launcher/web2app/index.html dist/apps/folder-launcher/web2app/
cp apps/nsite-index/index.html apps/nsite-index/nsite-core.js apps/nsite-index/nsite-volunteer.js dist/apps/nsite-index/
cp -R apps/silent-dollz/. dist/apps/silent-dollz/
cp apps/lost-dollz-lab/index.html dist/apps/lost-dollz-lab/
cp apps/pixel-sticker-maker/index.html apps/pixel-sticker-maker/world.js dist/apps/pixel-sticker-maker/
cp apps/button-garden/index.html apps/button-garden/style.css apps/button-garden/game.js dist/apps/button-garden/
cp apps/impossible-radio/index.html dist/apps/impossible-radio/
cp apps/word-tide/index.html dist/apps/word-tide/
cp apps/pretend-pennies-arcade/index.html dist/apps/pretend-pennies-arcade/
printf '%s\n' 'Frontend build ready: dist/index.html, templates/mini-app/, and standalone apps/'
