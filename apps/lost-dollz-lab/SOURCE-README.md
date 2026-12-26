# Lost Dollz Lab — a Surprise Foundry gift

**Open `Lost-Dollz-Lab.html` in a browser.** It is self-contained, offline, touch-friendly, and has no server or network dependencies. If your file manager previews HTML as text, choose *Open with browser*. The included source and previews are optional; the single HTML file is all you need to play.

## What can I do?

- Choose from five ear styles and ten facial expressions recovered from an existing Chaos Circuit Dollz atlas.
- Change pose variant, add or replace frames, rearrange or remove frames, play and pause an animation, and generate random eight-frame mood mixes.
- Export an animated GIF (up to 60 frames), export a transparent PNG sticker, and save/open a portable JSON recipe.
- Change animation timing and your preview backdrop. The backdrop is display-only; the PNG and GIF have transparent backgrounds.

## Provenance / scope

The artwork comes from the user's existing ChatGPT Library artifact `Chaos Circuit Dollz face and ear atlas.png` (`libfile_a32525ee1a448191946627066504de1c`), copied unchanged to `sources/`. A deterministic normalization stage alpha-crops each atlas cell and re-centers it to a shared baseline, producing 105 frames in `derived/sprite-cells.png` (see `derived/cell-map.json`). The browser app composites an ear cell with a face cell; it does not generate new characters or pretend to complete the unrelated 14-layer Dollz prompt specification. The earlier `dollz-spec.json` is included as **interest/reference context, not as implemented behavior**.

All HTML, UI logic, GIF encoding, and derived sprite-cell layout were created for this Surprise Foundry session; the original atlas is kept byte-exact. No redistribution license is asserted for the original artwork.

## Verification and limitations

The HTML was loaded in Chromium through Playwright `set_content` because direct file and localhost navigation are restricted in the test environment. On a 390px mobile viewport, the test exercised loading 5 ear styles / 10 expressions / 5 initial frames, adding a sixth frame, pausing, PNG export, GIF export, recipe export and import, invalid-recipe rejection, randomization, and 1280px desktop rendering. Both the PNG and GIF were reopened with Pillow, and the GIF decoded through all six frames. No JavaScript page errors were reported in that test. Screenshots are included as `demo/` evidence. **An Android file-manager launch and browser localStorage persistence across full page reload were not independently tested.** JSON save/reload was tested.

### Controls

Tap an ear or expression, then **+ Add look**. **MIX ME** builds a randomized mood strip. Use **Ⅱ Pause** to inspect the selected look. **↓ GIF** exports the animation and **↓ PNG** exports the current sticker. Use **Save recipe / Open recipe** to move your setup between devices without a server.

**No original project is overwritten, uploaded publicly, or modified.**
