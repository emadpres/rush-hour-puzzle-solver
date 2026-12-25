import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid } from "../grid.js";
import { PRINTED_MARKERS, cornersOf, fourPoints, apply, isConvex, measureMarkers } from "../geometry.js";
import { createGuide, angleLimit } from "../guide.js";
import { loadVision, takePhoto, colourOf } from "./scene.js";
import { SAMPLE } from "./boards.js";

const SIX = { rows: 6, cols: 6 };
const CORNERS = cornersOf(SIX);
const { cv, vision } = await loadVision();
const cars = parseGrid(SAMPLE).cars;

const near = (a, b, limit, message) =>
  assert.ok(Math.abs(a - b) <= limit, `${message}: ${a} is not within ${limit} of ${b}`);

// How many squares of the flattened photo have the wrong colour in the middle.
function wrongSquares(flat) {
  let wrong = 0;
  for (let row = 0; row < 6; row++) {
    for (let col = 0; col < 6; col++) {
      const i = ((row * 100 + 50) * flat.width + col * 100 + 50) * 4;
      const id = SAMPLE[row][col];
      const want = id === "." ? [236, 228, 212] : colourOf(id);
      if (Math.hypot(...want.map((v, k) => v - flat.data[i + k])) > 40) wrong++;
    }
  }
  return wrong;
}

test("finds the board and the camera angle from every side", () => {
  for (const angle of [85, 65, 55]) {
    for (const around of [0, 40, 130, 250]) {
      const photo = takePhoto(cv, { cars, angle, around, spin: around / 3 });
      const view = vision.look(photo, PRINTED_MARKERS);
      const where = `angle ${angle}, around ${around}`;
      assert.ok(Object.keys(view.found).length >= 3, where);
      near(view.angle, angle, 2.5, where);
      CORNERS.forEach((corner, i) => {
        const [x, y] = photo.see([...corner, 0]);
        near(view.grid[i][0] * photo.width, x, 2.5, where);
        near(view.grid[i][1] * photo.height, y, 2.5, where);
      });
    }
  }
});

test("an unknown lens changes the angle only a little", () => {
  for (const zoom of [0.65, 1.05]) {
    const view = vision.look(takePhoto(cv, { cars, angle: 60, around: 30, zoom, away: 21 * zoom }), PRINTED_MARKERS);
    near(view.angle, 60, 7, `zoom ${zoom}`);
  }
});

test("sees nothing without markers, and ignores strange ones", () => {
  const nothing = vision.look(takePhoto(cv, { hide: [0, 1, 2, 3] }), PRINTED_MARKERS);
  assert.deepEqual([nothing.found, nothing.grid, nothing.angle], [{}, null, null]);
  const { 0: only } = PRINTED_MARKERS;
  assert.deepEqual(Object.keys(vision.look(takePhoto(cv, {}), { 0: only }).found), ["0"]);
});

test("the photo from above has every car in its square, at the allowed angles", () => {
  for (const height of [0, 0.4, 0.6, 0.8]) {
    for (const around of [0, 45, 160, 290]) {
      for (const zoom of [0.65, 0.8, 1.05]) {
        const photo = takePhoto(cv, {
          cars, height, around, zoom, away: 21 * zoom, angle: angleLimit(height), width: 1080, tall: 1350,
        });
        const flat = vision.flatten(photo, PRINTED_MARKERS, { height });
        assert.equal(wrongSquares(flat), 0, `height ${height}, around ${around}, zoom ${zoom}`);
      }
    }
  }
});

test("one hidden marker is fine, two are not", () => {
  const photo = (hide) => takePhoto(cv, { cars, hide, width: 1080, tall: 1350 });
  assert.equal(wrongSquares(vision.flatten(photo([2]), PRINTED_MARKERS, { height: 0.4 })), 0);
  assert.equal(vision.flatten(photo([1, 2]), PRINTED_MARKERS), null);
});

test("a board with markers in odd places works after matching", () => {
  // Turned, shifted and of different sizes, like stickers on a bought set.
  const odd = {
    0: [[-1.4, -0.9], [-0.7, -1], [-0.6, -0.3], [-1.3, -0.2]],
    1: [[6.3, -1.2], [7.2, -1.2], [7.2, -0.3], [6.3, -0.3]],
    2: [[6.5, 6.2], [7.3, 6.2], [7.3, 7], [6.5, 7]],
    3: [[-1.1, 6.4], [-0.4, 6.4], [-0.4, 7.1], [-1.1, 7.1]],
  };
  const upright = Object.fromEntries(Object.entries(odd).map(([id, [[x, y], [right]]]) => {
    const size = right - x;
    return [id, [[x, y], [x + size, y], [x + size, y + size], [x, y + size]]];
  }));
  const empty = takePhoto(cv, { markers: upright, edge: 2, angle: 78, around: 20, width: 1080, tall: 1350, away: 20 });
  const seen = vision.look(empty, PRINTED_MARKERS);
  const pixels = Object.fromEntries(Object.entries(seen.found).map(([id, c]) =>
    [id, c.map(([x, y]) => [x * empty.width, y * empty.height])]));
  const measured = measureMarkers(CORNERS.map((c) => empty.see([...c, 0])), pixels, SIX);
  for (const id of [0, 1, 2, 3]) near(measured[id][0][0], upright[id][0][0], 0.05, `marker ${id}`);

  const photo = takePhoto(cv, { cars, markers: upright, edge: 2, angle: 60, around: 70, width: 1080, tall: 1350, away: 20 });
  assert.equal(wrongSquares(vision.flatten(photo, measured, { height: 0.4 })), 0);
});

test("fourPoints and isConvex", () => {
  const to = [[100, 80], [410, 120], [380, 400], [60, 370]];
  const map = fourPoints(CORNERS, to);
  CORNERS.forEach((corner, i) => apply(map, corner).forEach((v, k) => near(v, to[i][k], 1e-6, "corner")));
  assert.equal(isConvex(to), true);
  assert.equal(isConvex([to[0], to[2], to[1], to[3]]), false);
  assert.equal(measureMarkers([to[0], to[2], to[1], to[3]], {}, SIX), null);
});

// ------------------------------------------------------------------ guidance

const viewOf = (photo) => ({ ...vision.look(photo, PRINTED_MARKERS), shape: photo.height / photo.width });

function adviceFor(options, guide = createGuide({ limit: 55 })) {
  const view = viewOf(takePhoto(cv, { cars, ...options }));
  let result;
  for (let i = 0; i < 3; i++) result = guide.update(view, i * 100);
  return result.code;
}

test("says the right thing for each kind of bad view", () => {
  assert.equal(adviceFor({ hide: [0, 1, 2, 3] }), "search");
  assert.equal(adviceFor({ hide: [0, 1] }), "partial");
  assert.equal(adviceFor({ away: 24 }), "closer");
  assert.equal(adviceFor({ angle: 40 }), "higher");
  assert.equal(adviceFor({ angle: 80 }), "ready");
});

test("takes the photo only after a good view held still for half a second", () => {
  const guide = createGuide({ limit: 55 });
  const good = viewOf(takePhoto(cv, { cars, angle: 80 }));
  const captures = [0, 120, 240, 360, 480, 600, 720].map((now) => guide.update(good, now).capture);
  assert.deepEqual(captures, [false, false, false, false, false, false, true]);
});

test("moving the phone starts the half second again", () => {
  const guide = createGuide({ limit: 55 });
  const here = viewOf(takePhoto(cv, { cars, angle: 80 }));
  const there = viewOf(takePhoto(cv, { cars, angle: 80, around: 8 }));
  for (const now of [0, 120, 240, 360, 480]) guide.update(here, now);
  assert.equal(guide.update(there, 600).good, 0);
  assert.equal(guide.update(there, 720).capture, false);
  assert.equal(guide.update(there, 1240).capture, true);
});

test("one odd look doesn't change the advice", () => {
  const guide = createGuide({ limit: 55 });
  const low = viewOf(takePhoto(cv, { cars, angle: 40 }));
  const none = viewOf(takePhoto(cv, { hide: [0, 1, 2, 3] }));
  guide.update(low, 0);
  assert.equal(guide.update(low, 100).code, "higher");
  assert.equal(guide.update(none, 200).code, "higher");
  assert.equal(guide.update(low, 300).code, "higher");
});
