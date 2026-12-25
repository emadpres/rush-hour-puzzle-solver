// Drawn boards of other sizes than 6 x 6, and the arrow at the exit.

import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, toGrid } from "../grid.js";
import { PRINTED_MARKERS } from "../geometry.js";
import { readCars } from "../car-reader.js";
import { loadVision, takePhoto } from "./scene.js";
import { drawBoard, EDGE } from "./drawing.js";
import { SAMPLE, SHAPES, randomGrid, randomNumbers } from "./boards.js";

const { cv, vision } = await loadVision();
const placesOf = (cars) => cars.map((c) => `${c.row}${c.col} ${c.len} ${c.horizontal}`).sort();

// The board in the first photos of a real one: seven rows, torn paper cars.
const REAL = ["......", "..A...", "..A...", "RRA...", "...B..", "...B..", "...B.."];
const REAL_SHAPE = { rows: 7, cols: 6, exit: 3 };

/** A photo of a drawn board that fills the picture about as much as a person would. */
function photoOf(random, cars, shape, { drawing = {}, ...camera } = {}) {
  const { ground } = drawBoard(cv, random, { corners: null, arrow: true, shape, cars, ...drawing });
  const photo = takePhoto(cv, {
    ground, edge: EDGE, shape, away: 13.5 * Math.max(1, shape.rows / 6.4, shape.cols / 6), width: 1080, tall: 1350,
    blur: 0.8, ...camera,
  });
  ground.delete();
  return photo;
}

for (const shape of [{ rows: 6, cols: 6, exit: 2 }, ...SHAPES]) {
  test(`counts ${shape.rows} rows of ${shape.cols}, finds the exit and every car`, () => {
    const random = randomNumbers(shape.rows * 10 + shape.cols);
    for (const angle of [80, 62]) {
      const grid = randomGrid(random, Math.min(9, Math.round((shape.rows * shape.cols) / 6)), shape);
      const { cars } = parseGrid(grid, { exitRow: shape.exit });
      const photo = photoOf(random, cars, shape, { angle, around: (random() - 0.5) * 50 });
      const flat = vision.flatten(photo, PRINTED_MARKERS, { papers: null });
      const text = `${angle} degrees\n${grid.join("\n")}`;
      assert.ok(flat?.sure, text);
      assert.deepEqual({ rows: flat.rows, cols: flat.cols, exit: flat.exit }, shape, text);
      assert.equal(flat.width / flat.height, shape.cols / shape.rows);
      const found = readCars(flat, { exit: flat.exit });
      assert.deepEqual(placesOf(found.cars), placesOf(cars), text);
      assert.equal(found.cars.find((car) => car.id === "R").row, shape.exit);
    }
  });
}

test("torn paper cars that hide the lines next to them, on ruled paper", () => {
  const random = randomNumbers(4);
  const { cars } = parseGrid(REAL);
  for (const angle of [75, 58]) {
    for (const around of [-25, 20]) {
      const photo = photoOf(random, cars, REAL_SHAPE, { angle, around, drawing: { torn: true, paper: "ruled" } });
      const flat = vision.flatten(photo, PRINTED_MARKERS, { papers: null });
      assert.deepEqual([flat?.rows, flat?.cols, flat?.exit], [7, 6, 3], `${angle} ${around}`);
      const found = readCars(flat, { exit: flat.exit });
      assert.deepEqual(placesOf(found.cars), placesOf(cars), `${angle} ${around}`);
      assert.deepEqual(found.doubtful, [], "nothing to check");
      assert.ok(found.plain);
    }
  }
});

test("the arrow says which way round the board lies", () => {
  const { cars } = parseGrid(REAL);
  for (const around of [0, 90, 180, 270]) {
    const photo = photoOf(randomNumbers(6), cars, REAL_SHAPE, { angle: 78, around });
    const flat = vision.flatten(photo, PRINTED_MARKERS, { papers: null });
    assert.deepEqual([flat?.rows, flat?.cols, flat?.exit], [7, 6, 3], `from ${around} degrees`);
    assert.deepEqual(toGrid(readCars(flat, { exit: flat.exit }).cars, REAL_SHAPE).map((row) => row.replace(/[A-Q]/g, "x")),
      REAL.map((row) => row.replace(/[A-Q]/g, "x")), `from ${around} degrees`);
  }
});

test("a 6 x 6 board stays 6 x 6, on every kind of paper and without an arrow", () => {
  const random = randomNumbers(61);
  const { cars } = parseGrid(SAMPLE);
  for (const drawing of [{}, { paper: "squared", pen: 0.035 }, { paper: "lined" }, { paper: "ruled" }, { torn: true }, { sloppy: 0.8 }]) {
    for (const angle of [82, 60]) {
      const photo = photoOf(random, cars, { rows: 6, cols: 6, exit: 2 }, {
        angle, around: (random() - 0.5) * 40, drawing: { arrow: false, ...drawing },
      });
      const flat = vision.flatten(photo, PRINTED_MARKERS, { papers: null });
      const text = `${JSON.stringify(drawing)} ${angle}`;
      assert.deepEqual([flat?.rows, flat?.cols, flat?.exit], [6, 6, null], text);
      if (!drawing.torn) assert.deepEqual(placesOf(readCars(flat).cars), placesOf(cars), text);
    }
  }
});

test("takes the number of squares a person gives with the corners", () => {
  const { cars } = parseGrid(REAL);
  const { ground, grid } = drawBoard(cv, randomNumbers(3), { corners: null, shape: REAL_SHAPE, cars });
  const photo = takePhoto(cv, {
    ground, edge: EDGE, shape: REAL_SHAPE, away: 15, angle: 74, width: 1080, tall: 1350, blur: 0.8,
  });
  const corners = grid.map((c) => photo.see([...c, 0]).map((v, k) => v / [1080, 1350][k]));
  const flat = vision.flatten(photo, {}, { grid: corners, papers: null, shape: REAL_SHAPE });
  assert.deepEqual([flat.rows, flat.cols, flat.exit], [7, 6, null], "no arrow here");
  assert.deepEqual(placesOf(readCars(flat, { exit: 3 }).cars), placesOf(cars));
  ground.delete();
});
