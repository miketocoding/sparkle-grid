# Sparkle Grid

A relaxing puzzle game for phones. Each level is a pixel-art picture made of round gems, but every gem starts in the wrong spot. Move them home until the picture is right. There are no timers, no move limits and no fail screen.

It is a static site with no backend, accounts, ads, analytics, cookies or third-party code. Progress stays in your browser's `localStorage`. Once installed it works offline.

## How to play

- Every cell shows the color it needs as a colored square behind its gem. At the start, no gem is in its right cell.
- Tap a misplaced gem. It lifts, along with every connected, misplaced gem of the same color. Gems connect in all eight directions, diagonals included.
- Tap an empty cell that needs that color. The lifted gems fill it and the connected empty cells of that color, starting where you tapped. Gems that don't fit stay lifted, so you can tap another empty spot of that color.
- Or tap an empty spot in the **tray** at the bottom to park the lifted gems. It holds 20. If they don't all fit, the rest stay lifted. Tap a tray gem to lift every tray gem of that color (this switches away from any gems lifted on the board).
- Gems in their right cell lock in place. Tapping a locked gem or a cell of the wrong color does nothing.
- To put lifted gems back where they came from, tap them again or tap a different group.
- Undo is unlimited, and Restart starts the picture over.
- The moon button switches to **night mode** for playing in bed with the lights low: dark, warm colors, softer shine and quieter chimes. The sun button switches back. Until you choose, the game follows your phone's dark mode setting.
- Pinch to zoom the picture, drag to pan, and tap the corner button to fit it again. On desktop, use the mouse wheel.

## Develop

Needs Node 22 or newer.

```sh
npm install
npm run dev        # http://localhost:5173 (also on your LAN, for testing on a phone)
npm test           # unit tests (Vitest)
npm run build      # type-check + production build into dist/
npm run preview    # serve dist/ (service worker active) on :4173
```

To test on a real phone, run `npm run dev`, then open the `Network:` URL it prints on a phone on the same Wi-Fi. The service worker only runs in a production build, so use `npm run build && npm run preview` to test offline mode and installing.

### Project layout

```
src/core/       game rules: pure TypeScript, no DOM, fully unit-tested
  puzzle.ts     lift, drop, tray, undo, save format
  scramble.ts   the starting layout: the same picture in the wrong colors
  board.ts      picture to board, connected regions
src/render/     canvas drawing (one canvas), camera (zoom/pan), bead sprites, day/night themes
src/input/      Pointer Events: taps, pinch, pan, wheel zoom
src/audio/      Web Audio chimes (synthesized, no files)
src/storage/    localStorage save/load
src/levels/     catalog.ts (order and seeds) and pictures/*.json
src/dev/        level maker (dev.html)
scripts/        picture and icon generators
tests/          unit tests
```

### How levels stay solvable

The start recolors the picture: each color's area takes another color's gems, so the board still looks like the picture, in the wrong colors. Every cell is covered, no gem is in its right cell, and each color has exactly as many gems as cells.

Because gem and cell counts match, a level can never get stuck. With k gems in the tray, exactly k cells are empty, and the gem each empty cell needs is either misplaced on the board or in the tray. So there is always a move that places a gem, and when the tray is empty the board is full and any misplaced group can be parked. The tests play every level to the end with a simple player to check this.

One rule limits pictures: no color may cover more than half the picture, or there are not enough other cells to hide all its gems in.

### Testing any level

Levels normally unlock one after another. To open them all on a device, tap the **Sparkle Grid** title in the gallery 5 times quickly. A note at the top of the gallery shows while it's on; tap **Turn off** there, or tap the title 5 times again. It's saved on that device only and never touches finished levels.

### Adding a picture

1. Open `dev.html` (http://localhost:5173/dev.html, or `/dev.html` on your deployed site).
2. Paint a grid, or load a small PNG and press **Quantize** to reduce it to N colors.
3. Press **Check & preview start** to check the picture's colors and see its scrambled start, then **Download** the JSON.
4. Save it to `src/levels/pictures/`, then add an entry to `LEVELS` in `src/levels/catalog.ts`. The first 12 levels ramp up gently; after that, easier and harder levels alternate so a long level is followed by a breather. Put it where it fits. Try a few seeds and keep the one whose start has the fewest single gems.
5. Add the level's layout fingerprint to `LAYOUTS` in `tests/scramble.test.ts` (the failing test prints it), then run `npm test` to confirm it's valid and can be finished.

The format is `{ "id", "name", "palette": ["#hex", ...], "grid": [[index or null, ...], ...] }`. Pictures can be up to 28 wide and 34 tall (`MAX_W`/`MAX_H` in `src/core/constants.ts`) and don't have to be square. Keep pictures to about 450 gems so a level doesn't drag. Keep colors clearly different (the level maker warns below ΔE 30), especially colors that touch, and keep every color under half the picture.

If you change the scramble in a way that changes existing starts, bump `GENERATOR_VERSION` in `src/core/constants.ts`. Saved half-finished levels are then discarded instead of loading a layout that no longer matches.

## Deploy to GitHub Pages

The build uses relative paths, so it works under any repository name.

1. Create a repository on GitHub and push this project to its `main` branch:
   ```sh
   git remote add origin https://github.com/<you>/sparkle-grid.git
   git push -u origin main
   ```
2. On GitHub, open **Settings → Pages**. Under **Build and deployment → Source**, choose **GitHub Actions**.
3. The included workflow (`.github/workflows/deploy.yml`) runs the tests, builds, and publishes `dist/` on every push to `main`. Watch it in the **Actions** tab.
4. The game is live at `https://<you>.github.io/sparkle-grid/`, and the level maker at `…/sparkle-grid/dev.html`.

Each deploy changes the service worker's cache version. Players get the new version the next time they open the game after it has loaded once in the background, which usually means the second launch.

## Add it to your home screen

Open the game once while online so it can save itself for offline play.

**iPhone / iPad (Safari)**
1. Open the game URL in **Safari**. Other browsers on iOS 16.4+ also work through their own Share menu.
2. Tap the **Share** button (a square with an arrow pointing up).
3. Scroll down and tap **Add to Home Screen**, then **Add**.
4. Launch it from the new icon. It opens full screen, without browser bars, and works offline.

**Android (Chrome)**
1. Open the game URL in **Chrome**.
2. Tap the **⋮** menu, then **Add to Home screen** or **Install app**. Chrome may also offer an install banner.
3. Confirm **Install**. Launch it from the icon or the app drawer. It runs full screen in portrait and works offline.

Progress is stored per browser. An installed iPhone app keeps its own storage, separate from Safari tabs.

## Privacy

- No network requests except loading the game's own files from the same site.
- No cookies, analytics, ads, accounts, fonts, CDNs or third-party scripts.
- No browser permissions are requested.
- Saves are kept only in this browser's `localStorage`. To erase them, clear the site's data.
