import { test } from "node:test";
import assert from "node:assert/strict";
import { LEVELS, levelOf, makePuzzles, rate, solutionWorks } from "../generator.js";
import { STARTERS } from "../starters.js";
import { DEFAULT_CARS } from "../palette.js";
import { MANY_TRUCKS, withMoreTrucks } from "../puzzle-maker.js";
import { parseGrid, shapeOf, STANDARD } from "../grid.js";
import { solve } from "../solver.js";
import { SAMPLE, BLOCKED, SHAPES, randomNumbers } from "./boards.js";

const carsOf = (rows) => parseGrid(rows).cars;

function assertGood(puzzle, owned, shape = STANDARD) {
  const text = puzzle.grid.join("\n");
  const { cars, problems } = parseGrid(puzzle.grid, { exitRow: shape.exit });
  assert.deepEqual(problems, [], text);
  assert.deepEqual(shapeOf(puzzle.grid), shape);
  assert.ok(solutionWorks({ cars, solution: puzzle.solution }, shape), text);
  assert.equal(puzzle.solution.length, puzzle.moves, text);
  assert.equal(solve(cars, shape).moves.length, puzzle.moves, text);
  assert.equal(levelOf(puzzle), puzzle.level, text);
  for (const car of cars) {
    assert.ok(owned.some(({ id, len }) => id === car.id && len === car.len), text);
  }
}

for (const { id } of LEVELS) {
  test(`${id}: 20 puzzles are solvable, in the level and all different`, () => {
    const random = randomNumbers(id.length);
    const seen = new Set();
    for (let i = 0; i < 20; i++) {
      const puzzle = makePuzzles(DEFAULT_CARS, id, { ms: 60000, random })
        .find((p) => p.level === id);
      assert.ok(puzzle);
      assertGood(puzzle, DEFAULT_CARS);
      seen.add(puzzle.grid.join(""));
    }
    assert.equal(seen.size, 20);
  });
}

test("the puzzles that ship with the app are good", () => {
  for (const { id } of LEVELS) {
    assert.equal(STARTERS[id].length, 5);
    for (const puzzle of STARTERS[id]) {
      assert.equal(puzzle.level, id);
      assertGood(puzzle, DEFAULT_CARS);
    }
  }
});

test("uses only the cars it is given", () => {
  const owned = [{ id: "R", len: 2 }, { id: "A", len: 3 }, { id: "B", len: 2 },
    { id: "C", len: 2 }, { id: "D", len: 3 }, { id: "E", len: 2 }, { id: "F", len: 2 }];
  const puzzle = makePuzzles(owned, "medium", { ms: 60000, random: randomNumbers(3) })
    .find((p) => p.level === "medium");
  assertGood(puzzle, owned);
});

test("gives up in time when the cars can't make the level", () => {
  const owned = [{ id: "R", len: 2 }, { id: "A", len: 2 }];
  const start = performance.now();
  const puzzles = makePuzzles(owned, "expert", { ms: 300 });
  assert.ok(!puzzles.some((p) => p.level === "expert"));
  assert.ok(performance.now() - start < 1500);
  assert.deepEqual(makePuzzles([{ id: "A", len: 2 }], "easy", { ms: 300 }), []);
});

test("equally long puzzles can differ in difficulty", () => {
  const plain = rate(carsOf([".BDDD.", ".B.EHI", "RRAEHI", "F.ACCG", "F.A..G", "......"]));
  const tricky = rate(carsOf(["..CDEE", "..CD.F", ".GRRJF", ".GA.J.", "..AKHH", "II.KBB"]));
  assert.equal(plain.moves, 10);
  assert.equal(tricky.moves, 10);
  assert.equal(levelOf(plain), "medium");
  assert.equal(levelOf(tricky), "hard");
});

test("rate agrees with the solver and handles boards without a solution", () => {
  assert.equal(rate(carsOf(SAMPLE)).moves, 8);
  assert.equal(rate(carsOf(BLOCKED)), null);
});

for (const shape of SHAPES) {
  test(`makes puzzles for ${shape.rows} rows of ${shape.cols}`, () => {
    // Tiny boards don't have room for the hard ones.
    const levels = shape.rows * shape.cols < 30 ? ["easy"] : LEVELS.map(({ id }) => id);
    const random = randomNumbers(shape.rows * shape.cols);
    for (const level of levels) {
      const puzzle = makePuzzles(DEFAULT_CARS, level, { ms: 60000, random, shape }).find((p) => p.level === level);
      assert.ok(puzzle, level);
      assertGood(puzzle, DEFAULT_CARS, shape);
    }
  });
}

test("the biggest board needs more trucks for the hard levels", () => {
  const shape = { rows: 9, cols: 9, exit: 4 };
  const cars = withMoreTrucks(DEFAULT_CARS);
  assert.equal(cars.filter((car) => car.len === 3).length, MANY_TRUCKS);
  assert.equal(cars.find((car) => car.id === "R").len, 2, "the red car stays short");
  assert.deepEqual(withMoreTrucks(cars), cars);
  for (const level of ["hard", "expert"]) {
    const puzzle = makePuzzles(cars, level, { ms: 60000, random: randomNumbers(9), shape }).find((p) => p.level === level);
    assert.ok(puzzle, level);
    assertGood(puzzle, cars, shape);
  }
});
