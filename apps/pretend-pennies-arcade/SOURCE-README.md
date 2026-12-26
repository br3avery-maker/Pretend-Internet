# Pretend Pennies Arcade

A small, offline arcade made for Melody. Play **Melody’s 2048** with a swipe or **Melody’s Number Links** by dragging through a chain. Two games, separate saves, shared Pretend Pennies. No sign-in, crypto, mining, networking, or external assets.

Open `index.html` in a modern browser. In Number Links, start with two matching tiles, then link an equal tile or one twice as big. Diagonals count. The ticket counter sells Undo and Number Links Shuffle. Entering the same mode resumes the saved board; starting a new run doesn't reset the other board or best score.

## Build and test

- `python3 build-web.py` creates the offline HTML in `release/`. It should match the checked-in `index.html` byte for byte.
- `node --test tests/*.test.cjs` runs the core, visual-rule, and packaging checks. Run the web build first.
- Browser checks use Playwright Core 1.51.1 and a compatible Chromium. Set `PLAYWRIGHT_CORE` and `CHROMIUM` to their absolute paths, create `.toolchain/`, then run `node tests/browser.cjs` and `node tests/touch-controls.cjs`.
- For Android, use SDK API 34, Build Tools 34.0.0 and Java 17+ with a JDK. Set `ANDROID_HOME` and run `bash build-android.sh`. Preserve your own APK signing key for updates. No signing key or APK is committed.
- The APK wrapper has no internet permission. The matching browser build passed offline Chromium checks; installation on a physical Android phone was not tested for this revision.

The repository ships its own SVG tile marks. It does not redistribute private Playroom brush masks. See the [license](LICENSE), [third-party notices](THIRD_PARTY_NOTICES.md) and [AI development note](AI-DEVELOPMENT.md).
