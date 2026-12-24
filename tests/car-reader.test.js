import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, toGrid } from "../grid.js";
import { PRINTED_MARKERS } from "../geometry.js";
import { PALETTE } from "../palette.js";
import { readCars } from "../car-reader.js";
import { loadVision, takePhoto } from "./scene.js";
import { drawBoard, EDGE } from "./drawing.js";
import { SAMPLE, HARD, randomNumbers } from "./boards.js";

const { cv, vision } = await loadVision();
const placesOf = (cars) => cars.map((c) => `${c.row}${c.col} ${c.len} ${c.horizontal}`).sort();

/** What a perfect camera would say about these cars. */
function perfect(cars) {
  const grid = toGrid(cars);
  const line = (a, b) => (a !== "." && a === b ? 0 : 1);
  return {
    right: grid.map((row) => [0, 1, 2, 3, 4].map((c) => line(row[c], row[c + 1]))),
    below: [0, 1, 2, 3, 4].map((r) => [...grid[r]].map((id, c) => line(id, grid[r + 1][c]))),
  };
}

test("reads cars from the missing lines alone", () => {
  for (const board of [SAMPLE, HARD]) {
    const { cars } = parseGrid(board);
    const found = readCars({ borders: perfect(cars) });
    assert.deepEqual(placesOf(found.cars), placesOf(cars));
    assert.deepEqual(found.doubtful, []);
    assert.deepEqual(parseGrid(toGrid(found.cars)).problems, [], "every car has its own id, and one is red");
  }
  assert.deepEqual(readCars({ borders: perfect([]) }), { cars: [], doubtful: [], plain: false, unsure: false });
});

test("says which squares to check", () => {
  const { cars } = parseGrid(SAMPLE);
  const half = perfect(cars);
  half.right[0][0] = 0.4; // the orange car
  const found = readCars({ borders: half });
  assert.equal(found.cars.length, cars.length);
  assert.deepEqual(found.doubtful, [[0, 0], [0, 1]]);

  // A missing line that can't be a car: four squares in a row.
  const odd = perfect([]);
  odd.right[4] = [0, 0, 0, 1, 1];
  assert.ok(readCars({ borders: odd }).doubtful.length >= 2);
});

test("the car next to the exit is the red one, the others keep their colours", () => {
  const { cars } = parseGrid(SAMPLE);
  const colours = Array.from({ length: 36 }, () => [236, 232, 224]);
  const grid = toGrid(cars);
  grid.forEach((row, r) => [...row].forEach((id, c) => {
    // In warm, dim light.
    const hex = PALETTE.find((entry) => entry.id === id)?.colour;
    if (hex) colours[r * 6 + c] = [1, 3, 5].map((i, k) => parseInt(hex.slice(i, i + 2), 16) * [0.95, 0.9, 0.82][k]);
  }));
  const found = readCars({ borders: perfect(cars), colours });
  assert.deepEqual(toGrid(found.cars), grid);
});

const PIECES = {
  "one pen, no colours": {},
  "cut out quickly": { sloppy: 1 },
  "ballpoint on squared paper": { pen: 0.035, paper: "squared" },
  "coloured paper without a line": { edge: false, colours: { R: [229, 50, 45], A: [255, 138, 31], B: [255, 210, 31], C: [158, 214, 43], D: [31, 143, 74], E: [37, 195, 184], F: [108, 197, 255], G: [47, 109, 240] } },
};
for (const [name, options] of Object.entries(PIECES)) {
  test(`reads paper cars from a photo: ${name}`, () => {
    const random = randomNumbers(40);
    const { cars } = parseGrid(SAMPLE);
    for (const angle of [82, 70, 60]) {
      const { ground } = drawBoard(cv, random, { ...options, cars });
      const photo = takePhoto(cv, {
        ground, edge: EDGE, angle, around: random() * 360, away: 18.5, width: 1080, tall: 1350, blur: 0.8,
      });
      const flat = vision.flatten(photo, PRINTED_MARKERS, { papers: null });
      const found = readCars(flat);
      assert.deepEqual(placesOf(found.cars), placesOf(cars), `${angle} degrees`);
      assert.equal(found.plain, !options.colours, "knows whether they have colours");
      ground.delete();
    }
  });
}

test("goes by the colours when the lines are too faint", () => {
  const { cars } = parseGrid(SAMPLE);
  const { ground } = drawBoard(cv, randomNumbers(8), { grid: false, corners: "loose", lines: [207, 183, 143] });
  const photo = takePhoto(cv, { cars, ground, edge: EDGE, angle: 80, away: 19, width: 1080, tall: 1350, blur: 0.8 });
  const grid = [[0, 0], [6, 0], [6, 6], [0, 6]].map((c) => photo.see([...c, 0]).map((v, k) => v / [1080, 1350][k]));
  const flat = vision.flatten(photo, {}, { grid, papers: null });
  assert.deepEqual(toGrid(readCars(flat).cars), toGrid(cars));
  ground.delete();
});

test("reads toy cars on the printed board, and an empty board", () => {
  const { cars } = parseGrid(SAMPLE);
  for (const around of [0, 120, 250]) {
    const photo = takePhoto(cv, { cars, angle: 70, around, width: 1080, tall: 1350, blur: 0.8 });
    const found = readCars(vision.flatten(photo, PRINTED_MARKERS, { height: 0.4 }));
    assert.deepEqual(toGrid(found.cars), toGrid(cars));
  }
  const empty = vision.flatten(takePhoto(cv, { width: 1080, tall: 1350 }), PRINTED_MARKERS, {});
  assert.deepEqual(readCars(empty), { cars: [], doubtful: [], plain: false, unsure: false });
});
