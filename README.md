# Car puzzle

A phone app for a sliding car puzzle on a real board, 6 × 6 squares or any other
size from 4 to 9 each way, also when it isn't square. Copy the cars into the app
and get hints, one step at a time, until the red car can drive out.
Everything runs on the phone, offline after the first load.

## Boards of any size

A board is `{ rows, cols, exit }`, see `grid.js`. `exit` is the row with the way
out, always on the right. 6 × 6 with the exit in the third row is the default,
and `tests/six.test.js` makes sure that its answers never change.

The camera counts the squares by itself and looks for a drawn arrow next to the
grid. Without an arrow it takes the row of the last board of that size, or the
one in the middle. In the app, tap next to a row to move the exit there, or
change the size in Settings under "My board" or right on the New puzzle page.
Boards above 8 x 8 need more trucks for the hard levels; one button does that.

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

## English and Persian

Settings starts with the two languages. A phone that is set to Persian starts in
Persian. The whole app changes: every screen, the drawing guide, what the cars
say, the papers to print and the board for a second screen. Words run from right
to left then, but the board doesn't turn: the exit is on the right in every
language. Each language keeps its own recordings.

The English sentences are in the code, as `t("Hold still.")`, and `fa.js` has the
Persian one for each. `npm test` fails when one is missing or no longer used. To
change a Persian sentence, edit it in `fa.js`, or in `tools/print.mjs` for the
papers, then run `node tools/print.mjs`.

## The camera

It works only on `https://` or on localhost. No picture ever leaves the phone.

A sheet of paper and a pen are enough: draw a grid with an arrow at the exit, and
the app finds it. For other boards, put a paper near each corner with a square and 1, 2,
3 or 4 dots in it. The app shows how, under "No board? Draw one". For any other
board, tap "Take it now" and drag four dots onto the corners.

With a printer, print `print/test-board.pdf` at 100%, or put the markers from
`print/corner-markers.pdf` on another board and use "Match printed markers" in
Settings (`-fa.pdf` for Persian). Or open `screen-board.html` on a laptop or tablet and point the phone
at that.

## Talking cars

The car of a hint opens its eyes and says it in a bubble, and out loud when the
sound is on. The voice is the phone's own (`speechSynthesis`), or 14 sentences
that somebody records in Settings, in any language. Recordings stay on the
phone, in IndexedDB. The app listens in two ways at once, with Web Audio and with
`MediaRecorder`, because neither works on every phone. On iPhones it sets
`navigator.audioSession.type`, or recordings would be mute in silent mode. The sentences are in `lines.js`.

## The magic window

While playing, tap "Magic window": the next car lights up on the real board, and
a 3D copy shows where it goes. The app sees by itself when a car was moved. It
follows the grid from picture to picture (`tracker.js`), reads the cars three
times a second (`car-reader.js`), and only believes a change that stays the same
while no hand is in the way (`watcher.js`).

To try things without a board, see "Magic window" in Settings. "Speed check" plays a short film and measures
how fast the phone follows a board. "On my table" puts a 3D puzzle on any table
that has something with a pattern on it. "Copy results" gives the numbers.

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
| `player.js`, `sheet.js` | Playing one puzzle: hints, own moves, the finish |
| `stepper.js` | A row with a number and buttons for less and more |
| `board-view.js`, `car-art.js`, `palette.js` | Draw the board and cars, handle touch |
| `grid.js`, `solver.js`, `game.js` | The rules, the solver and the hints. No browser code |
| `generator.js` | Makes puzzles and scores their difficulty. No browser code |
| `puzzle-maker.js`, `starters.js` | Keep puzzles ready; the first few ship with the app |
| `worker-client.js`, `puzzle-worker.js` | Run the solver and generator in Web Workers |
| `scanner.js`, `camera.js`, `guide.js` | Live camera view, advice and automatic photo |
| `vision.js`, `vision-worker.js`, `vision-client.js` | Find the board with OpenCV, in a Web Worker |
| `tracker.js`, `gravity.js` | Follow a board, or any table, from picture to picture |
| `magic-view.js`, `scene3d.js`, `lines.js` | The magic window with 3D cars; what the cars say and how they sound |
| `paper.js` | Find a board drawn with a pen, or four papers with dots around a board |
| `magic-board.js`, `watcher.js` | The magic window on a real board: what to show and say, and which car was moved |
| `car-reader.js` | Work out the cars from the grid lines they cover. No browser code |
| `corner-editor.js` | Four dots to drag onto the corners of the grid in a photo |
| `drawing-guide.js` | Shows how to draw a board |
| `matcher.js`, `geometry.js` | "Match printed markers" for other boards |
| `voices.js` | Speaks with the phone's voice or with recordings, and records them |
| `lib/opencv.js` | OpenCV.js 5.0.0, from `@techstark/opencv-js` 5.0.0-release.1 |
| `offline.js`, `sw.js`, `version.json` | Offline copy, status and "Reload everything" |
| `i18n.js`, `fa.js` | Chooses the language; every sentence in Persian |
| `store.js`, `history.js` | Remember the board, settings and finished puzzles on the phone |
| `tools/` | Write the release, the first puzzles and the printable PDFs |

## How difficulty is scored

A puzzle gets 1 point per move, 2 per step that looks backwards, 1 each time a
car has to be used again, and up to about 10 when few of the possible moves
help. The levels and their limits are at the top of `generator.js`.

The font is Overpass, under the SIL Open Font License (`fonts/LICENSE.txt`).
OpenCV is under the Apache License 2.0 (`lib/LICENSE.txt`).
