# Impossible Radio

A tiny, entirely offline generative sound instrument from Puter's Playtime.

Open `play.html` in a modern browser for the portable one-file version, or `index.html` for the editable multi-file source. Choose among five fictional stations, turn the receiver on, and adjust volume. Sound is synthesized in real time using Web Audio API; no prerecorded samples or external requests are used. Browser audio requires a user gesture. Export an eight-second WAV of any station, or a PNG frequency card.

## Files

- `play.html` — self-contained portable copy of the sketch
- `index.html` — semantic receiver and controls
- `src/style.css` — UI styling, using the BreBre Colors v0 tokens
- `src/stations.js` — station data and original broadcast lines
- `src/audio.js` — local synthesizer, real-time scheduler, offline WAV renderer
- `src/app.js` — receiver UI, animated scope, and PNG export
- `tests/smoke.py` — browser checks with Playwright
- `previews/` — browser screenshots, an exported card, and a sample WAV
- `TESTING.md` — test evidence and limitations

## Provenance and license

Created as a new self-contained experiment in Puter's Playtime, 2026-11-16 (Pacific). No inherited archive was modified, and no third-party media, samples, or code assets were incorporated. Original text, code, and generated art are dedicated to the public domain under CC0 1.0; see `LICENSE.txt`. This does not license the user's historical Playtime archives or external dependencies.

No analytics, remote calls, login, microphone, cookies, or server required. Local storage retains only selected station and volume. Export files remain on the device.

## Limitations

Audio is generated locally by a Web Audio-capable browser and must be started by a click. The frequency display is fictional; this is not an RF receiver. Some embedded WebViews may block file downloads or Web Audio. Mobile Chromium emulation is not physical Android testing.
