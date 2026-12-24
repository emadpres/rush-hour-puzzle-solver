# Car puzzle

A phone app for a sliding car puzzle on a real 6 × 6 board. Copy the cars into
the app and get hints, one step at a time, until the red car can drive out.
Everything runs on the phone, offline after the first load.

Finished so far: the solver, entering a board by hand, hints, and offline use.
Still to come: new puzzles, the camera, and reading the cars.

## Run it on a computer

```
npm start        then open http://localhost:8000
npm test         needs Node 22 or newer, nothing to install
```

Offline saving is off on localhost, so your changes always show. To test it
there, open http://localhost:8000/?offline

## Put it online with GitHub Pages

1. Create a repository on GitHub and push this folder's contents to `main`.
   `index.html` must be at the top level.
2. In the repository, open Settings, then Pages. Under "Build and deployment",
   choose "Deploy from a branch", then `main` and `/ (root)`.
3. After a minute or two the app is at `https://<name>.github.io/<repository>/`.

On a free GitHub plan the repository has to be public.

## Publish a change

```
npm run release  gives it the next version number
npm test
```

Then commit and push. Don't skip the release step: phones check every file
against the checksums in `sw.js` and refuse files that don't match, so they
would stay on the old version.

## Files

| File | What it does |
| --- | --- |
| `app.js` | Starts the app, switches tabs, shows the offline badge |
| `solve-tab.js`, `puzzle-tab.js`, `settings-tab.js` | The three tabs |
| `board-view.js`, `car-art.js`, `palette.js` | Draw the board and cars, handle touch |
| `grid.js`, `solver.js`, `game.js` | The rules, the solver and the hints. No browser code |
| `solver-client.js`, `puzzle-worker.js` | Run the solver in a Web Worker |
| `offline.js`, `sw.js`, `version.json` | Offline copy, status and "Reload everything" |
| `store.js` | Remembers the board and settings on the phone |
| `tools/release.mjs` | Writes the version and checksums |

The font is Overpass, under the SIL Open Font License (`fonts/LICENSE.txt`).
