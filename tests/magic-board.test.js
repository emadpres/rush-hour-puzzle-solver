import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, applyMove, toGrid, isSolved, shapeOf, STANDARD } from "../grid.js";
import { solve } from "../solver.js";
import { readCars } from "../car-reader.js";
import { cornersOf } from "../geometry.js";
import { createWatcher } from "../watcher.js";
import { createMagicBoard } from "../magic-board.js";
import { textOf } from "../lines.js";
import { project } from "../scene3d.js";
import { loadVision } from "./scene.js";
import { filmGame } from "./play.js";

const { cv, vision, tracker } = await loadVision();
const EASY = parseGrid(["......", "..A...", "RRAL.J", "...L.J", "......", "......"]).cars;
const FPS = 12;

/** Like vision-worker.js: follow, and now and then read the cars. */
function look(photo, read, options = {}) {
  const answer = tracker.step(photo, { board: true, ...options });
  const v = answer.view;
  return {
    ...answer,
    cars: read && v ? vision.read(photo, {
      surface: [v[0], v[1], v[3], v[4], v[5], v[7], v[8], v[9], v[11]], rows: answer.rows, cols: answer.cols,
    }) : null,
  };
}

const SIX = {
  name: "6 x 6", cars: EASY, shape: STANDARD, board: { paper: "squared" },
  script: [{ at: 1.5, move: { id: "L", delta: 1 } }, { at: 5, move: { id: "A", delta: -1 } }],
};
// Like the first real board: seven rows, torn paper cars, an arrow.
const SEVEN = {
  name: "7 rows of 6", cars: parseGrid(["......", "..A...", "..A...", "RRA...", "...B..", "...B..", "...B.."]).cars,
  shape: { rows: 7, cols: 6, exit: 3 }, board: { torn: true, arrow: true },
  script: [{ at: 1.5, move: { id: "A", delta: -1 } }, { at: 5, move: { id: "R", delta: 3 } }],
};
for (const { name, cars, shape, board, script } of [SIX, SEVEN]) test(`follows a drawn board and sees every move, with a hand in the way: ${name}`, () => {
  tracker.forget();
  const film = filmGame(cv, { cars, script, board, shape, camera: () => (shape.rows > 6 ? { away: 16.5 } : {}) });
  let known = cars;
  const watcher = createWatcher(known, shape);
  const seen = [];
  for (let i = 0; i < 8.5 * FPS; i++) {
    const t = i / FPS;
    const { photo, grid } = film.frame(t);
    const answer = look(photo, i % 4 === 0, shape === STANDARD ? {} : { shape });
    assert.ok(answer.view, `picture ${i}`);
    assert.deepEqual([answer.rows, answer.cols], [shape.rows, shape.cols]);
    grid.forEach((corner, k) => {
      const [u, v] = project(answer.view, [...cornersOf(shape)[k], 0]);
      const real = photo.see([...corner, 0]);
      const off = Math.hypot(u * photo.width - real[0], v * photo.height - real[1]);
      assert.ok(off < 9, `picture ${i}: ${off.toFixed(1)} pixels off`);
    });
    const change = answer.cars && watcher.see(readCars(answer.cars, { exit: shape.exit }), t * 1000);
    if (change) {
      seen.push(change.move);
      known = applyMove(known, change.move, shape);
      watcher.know(known);
    }
  }
  film.end();
  assert.deepEqual(seen, script.map(({ move }) => move));
});

test("finds the board again after it was covered, also with other cars on it", () => {
  tracker.forget();
  const film = filmGame(cv, { cars: EASY, script: [{ at: 3, move: { id: "J", delta: -2 } }] });
  let back = null;
  for (let i = 0; i < 8 * FPS; i++) {
    const t = i / FPS;
    const { photo, grid } = film.frame(t);
    const covered = t > 2.5 && t < 5.5; // the car is moved in the meantime
    if (covered) photo.data.fill(90);
    const { view, missing } = look(photo, false);
    if (t > 1 && !covered && t < 2.5) assert.ok(view);
    if (covered && t > 3) assert.ok(!view && missing);
    if (view && t > 5.5) {
      back ??= t;
      const [u, v] = project(view, [0, 0, 0]);
      const real = photo.see([...grid[0], 0]);
      assert.ok(Math.hypot(u * photo.width - real[0], v * photo.height - real[1]) < 9, "in the right place");
    }
  }
  film.end();
  assert.ok(back !== null && back < 7, `back after ${back}`);
});

// A game like player.js has, without a screen.
function gameOf(cars) {
  let now = cars;
  let plan = solve(cars).moves;
  const set = (next) => {
    now = next;
    plan = isSolved(now) ? [] : solve(now).moves;
  };
  return {
    cars: () => now, step: () => plan[0] ?? null, thinking: () => false, won: () => isSolved(now),
    shape: () => STANDARD, call: (car) => `car ${car.id}`, howTo: (car, delta) => `${delta}`,
    move: (step) => set(applyMove(now, step)), replace: set,
  };
}
const borders = (cars) => {
  const grid = toGrid(cars);
  const line = (a, b) => (a !== "." && a === b ? 0 : 1);
  return {
    strong: 100, colours: null,
    borders: {
      right: grid.map((row) => [0, 1, 2, 3, 4].map((c) => line(row[c], row[c + 1]))),
      below: [0, 1, 2, 3, 4].map((r) => [...grid[r]].map((id, c) => line(id, grid[r + 1][c]))),
    },
  };
};

test("shows the next car, thanks for it, and lets the red car go", () => {
  const game = gameOf(EASY);
  const magic = createMagicBoard(game);
  let real = EASY;
  let now = 0;
  const said = [];
  const watch = (seconds) => {
    let scene;
    for (const end = now + seconds * 1000; now < end; now += 100) {
      const answer = { view: [1], missing: false, cars: magic.wantsCars(now) ? borders(real) : null };
      magic.see(answer, now);
      scene = magic.scene(now);
      const text = scene.line && textOf(scene.line.parts);
      if (text && said.at(-1) !== text) said.push(text);
    }
    return scene;
  };
  let scene = watch(0.3);
  assert.equal(scene.frames.length, 0, "first it looks at the cars");
  while (!game.won()) {
    scene = watch(4);
    const step = game.step();
    assert.equal(scene.frames.length, 1);
    assert.equal(scene.frames[0].car.id, step.id, "the next car lights up");
    assert.match(magic.texts({ view: [1] }, now).say, new RegExp(`Move the car ${step.id}`));
    real = applyMove(real, step);
    watch(1.6);
  }
  scene = watch(1);
  assert.equal(scene.cars[0].id, "R");
  assert.ok(scene.cars[0].col > 5, "over the edge of the board");
  assert.equal(said.at(-1), "Freedom! Bye bye!");
  assert.ok(said.some((text) => /much better|Thank you/.test(text)));
  assert.equal(watch(6).cars.length, 0, "and gone");
});

test("makes a new plan after another move, and says when cars are missing", () => {
  const game = gameOf(EASY);
  const magic = createMagicBoard(game);
  let now = 0;
  const watch = (cars, seconds) => {
    for (const end = now + seconds * 1000; now < end; now += 100) {
      magic.see({ view: [1], cars: magic.wantsCars(now) ? borders(cars) : null }, now);
      magic.scene(now);
    }
  };
  watch(EASY, 3);
  const other = applyMove(EASY, { id: "J", delta: 1 });
  assert.notEqual(game.step().id, "J");
  watch(other, 2);
  assert.deepEqual(game.cars(), other);
  assert.match(magic.texts({ view: [1] }, now).say, /^Move the car/);
  watch(other.filter((car) => car.id !== "L"), 9);
  assert.match(magic.texts({ view: [1] }, now).say, /can't see all the cars/);
  assert.deepEqual(game.cars(), other, "it doesn't believe that a car is gone");
  watch(other, 1.5);
  assert.match(magic.texts({ view: [1] }, now).say, /^Move the car/);
});
