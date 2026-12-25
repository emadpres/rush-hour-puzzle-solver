import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid } from "../grid.js";
import { PRINTED_MARKERS, cornersOf, measureMarkers } from "../geometry.js";
import { createGuide } from "../guide.js";
import { loadVision, takePhoto } from "./scene.js";
import { drawBoard, EDGE } from "./drawing.js";
import { SAMPLE, randomNumbers } from "./boards.js";

const { cv, vision } = await loadVision();
const cars = parseGrid(SAMPLE).cars;
const SIX = { rows: 6, cols: 6 };
const CORNERS = cornersOf(SIX);

/** The worst corner, in squares, or null when the board wasn't found. */
function cornersOff(photo, grid, seen) {
  if (!seen) return null;
  const real = grid.map((c) => photo.see([...c, 0]));
  const cell = Math.hypot(real[1][0] - real[0][0], real[1][1] - real[0][1]) / 6;
  return Math.max(...real.map(([x, y], i) =>
    Math.hypot(x - seen[i][0] * photo.width, y - seen[i][1] * photo.height))) / cell;
}

const KINDS = {
  "felt pen": {},
  "quick and sloppy": { sloppy: 1 },
  "ballpoint on squared paper": { pen: 0.035, paper: "squared" },
  "only the grid": { corners: null },
  "messy table": { busy: true },
  "papers around a drawn board": { corners: "loose" },
};
for (const [name, options] of Object.entries(KINDS)) {
  test(`finds a hand-drawn board: ${name}`, () => {
    const random = randomNumbers(31);
    let found = 0;
    let photos = 0;
    for (let i = 0; i < 5; i++) {
      const { ground, grid } = drawBoard(cv, random, options);
      for (const angle of [84, 66]) {
        const photo = takePhoto(cv, {
          cars: i % 2 ? cars : [], ground, edge: EDGE, angle, height: 0.03, blur: 0.4,
          light: i === 3 ? 0.5 : 1, away: options.corners === null ? 13.5 : 19,
          // Without corners the exit must be on the right.
          around: (random() - 0.5) * (options.corners === null ? 50 : 360),
        });
        const view = vision.look(photo, PRINTED_MARKERS, null);
        photos++;
        const off = cornersOff(photo, grid, view.grid);
        if (off === null) continue;
        assert.ok(off < 0.25, `board ${i}, ${angle} degrees: ${off.toFixed(2)} squares off`);
        assert.ok(view.drawn && Math.abs(view.angle - angle) < 8, `angle ${view.angle} for ${angle}`);
        found++;
      }
      ground.delete();
    }
    assert.ok(found >= photos - 1, `found ${found} of ${photos}`);
  });
}

test("the photo from above fits the drawn lines", () => {
  const random = randomNumbers(12);
  const { ground, grid } = drawBoard(cv, random, { sloppy: 0.3 });
  const photo = takePhoto(cv, {
    cars, ground, edge: EDGE, angle: 68, around: 20, away: 18, height: 0.02, width: 1080, tall: 1350, blur: 0.8,
  });
  const flat = vision.flatten(photo, PRINTED_MARKERS, { height: 0.4, papers: null });
  assert.ok(flat.sure);
  assert.equal(flat.dice.length, 4);
  assert.ok(cornersOff(photo, grid, flat.grid) < 0.12);
  // The red car covers the two squares in the middle of its row.
  const red = cars.find((car) => car.id === "R");
  for (const col of [red.col, red.col + 1]) {
    const i = (Math.round((red.row + 0.5) * 100) * 600 + Math.round((col + 0.5) * 100)) * 4;
    assert.ok(flat.data[i] > 150 && flat.data[i + 1] < 110, "red");
  }
  ground.delete();
});

test("remembers where papers lie around a board without dark lines", () => {
  const random = randomNumbers(8);
  const { ground } = drawBoard(cv, random, { grid: false, corners: "loose", lines: [205, 182, 143] });
  const photoOf = (more) => takePhoto(cv, {
    cars, ground, edge: EDGE, away: 19, width: 1080, tall: 1350, blur: 0.8, ...more,
  });
  const first = photoOf({ angle: 80, around: 10 });
  const flat = vision.flatten(first, PRINTED_MARKERS, { papers: null });
  assert.ok(flat && !flat.sure, "it can only guess");
  assert.ok(cornersOff(first, CORNERS, flat.grid) < 0.8, "a useful first guess");

  // A person shows the corners.
  const grid = CORNERS.map((c) => first.see([...c, 0]).map((v, k) => v / [1080, 1350][k]));
  const shown = vision.flatten(first, {}, { grid, papers: null });
  assert.ok(shown.sure);
  const papers = { corners: Object.values(measureMarkers(grid, shown.dice, SIX)), ...SIX };

  const next = photoOf({ angle: 63, around: 200 });
  const again = vision.flatten(next, PRINTED_MARKERS, { papers });
  assert.ok(again.sure);
  assert.ok(cornersOff(next, CORNERS, again.grid) < 0.12);
  // From another board, the papers lie differently.
  const other = drawBoard(cv, randomNumbers(99), { grid: false, corners: "loose", lines: [205, 182, 143] });
  const elsewhere = takePhoto(cv, { ground: other.ground, edge: EDGE, away: 19, width: 1080, tall: 1350 });
  const moved = vision.flatten(elsewhere, PRINTED_MARKERS, { papers });
  assert.ok(!moved.sure || cornersOff(elsewhere, CORNERS, moved.grid) < 0.12, "never a wrong one");
  ground.delete();
  other.ground.delete();
});

test("doesn't see boards that aren't there", () => {
  const random = randomNumbers(21);
  for (let i = 0; i < 12; i++) {
    const { ground } = drawBoard(cv, random, {
      grid: false, corners: null, busy: true, lines: [214, 190, 150], paper: ["white", "squared", "lined"][i % 3],
    });
    const view = vision.look(takePhoto(cv, { ground, edge: EDGE, angle: 60 + 2 * i, around: 30 * i, away: 15 }),
      PRINTED_MARKERS, null);
    assert.equal(view.grid, null, `table ${i}`);
    ground.delete();
  }
});

test("printed markers still come first, and Match only takes those", () => {
  const photo = takePhoto(cv, { cars });
  assert.equal(vision.look(photo, PRINTED_MARKERS, null).drawn, false);
  const { ground } = drawBoard(cv, randomNumbers(2));
  const drawn = takePhoto(cv, { ground, edge: EDGE, away: 18 });
  assert.deepEqual(vision.look(drawn, PRINTED_MARKERS).found, {});
  assert.equal(vision.flatten(drawn, PRINTED_MARKERS), null);
  ground.delete();
});

test("asks to hold still when the picture is blurred", () => {
  const { ground } = drawBoard(cv, randomNumbers(2));
  const adviceFor = (blur, options) => {
    const guide = createGuide();
    const view = { ...vision.look(takePhoto(cv, { blur, ...options }), PRINTED_MARKERS, null), shape: 1.25 };
    return [0, 100, 200].map((now) => guide.update(view, now).code).at(-1);
  };
  for (const options of [{}, { ground, edge: EDGE, away: 18 }]) {
    assert.equal(adviceFor(0.4, options), "ready");
    assert.equal(adviceFor(2.2, options), "steady");
  }
  ground.delete();
});
