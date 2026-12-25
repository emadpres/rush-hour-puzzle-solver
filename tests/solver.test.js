import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, applyMove, toGrid, isSolved, shapeOf } from "../grid.js";
import { solve } from "../solver.js";
import { SAMPLE, HARD, BLOCKED, SHAPES, randomGrid, randomNumbers } from "./boards.js";

function carsOf(grid) {
  const { cars, problems } = parseGrid(grid, { exitRow: shapeOf(grid).exit });
  assert.deepEqual(problems, []);
  return cars;
}

// applyMove throws on any illegal move, so this proves the solution is legal.
function assertFreesTheCar(cars, moves, shape) {
  const end = moves.reduce((now, move) => applyMove(now, move, shape), cars);
  assert.ok(isSolved(end, shape), "the escaping car should be at the exit");
}

// A slow, simple solver that shares no search code with solver.js. It tries
// every move through applyMove and returns only the number of moves, null when
// there is no solution, or undefined when it gives up on a very open board.
function fewestMovesTheSlowWay(cars, shape, limit = 1500) {
  let layer = [cars];
  const seen = new Set([toGrid(cars, shape).join("")]);
  for (let moves = 0; layer.length > 0; moves++) {
    if (layer.some((layout) => isSolved(layout, shape))) return moves;
    if (seen.size > limit) return undefined;
    const next = [];
    for (const layout of layer) {
      for (const { id } of layout) {
        for (const direction of [-1, 1]) {
          for (let distance = 1; distance < 9; distance++) {
            let after;
            try {
              after = applyMove(layout, { id, delta: direction * distance }, shape);
            } catch {
              break;
            }
            const key = toGrid(after, shape).join("");
            if (seen.has(key)) continue;
            seen.add(key);
            next.push(after);
          }
        }
      }
    }
    layer = next;
  }
  return null;
}

test("solves the sample board in 8 moves", () => {
  const cars = carsOf(SAMPLE);
  const { status, moves } = solve(cars);
  assert.equal(status, "solved");
  assert.equal(moves.length, 8);
  assertFreesTheCar(cars, moves);
});

test("solves the hard board in 51 moves", () => {
  const cars = carsOf(HARD);
  const { status, moves } = solve(cars);
  assert.equal(status, "solved");
  assert.equal(moves.length, 51);
  assertFreesTheCar(cars, moves);
});

test("recognises a board without a solution", () => {
  assert.deepEqual(solve(carsOf(BLOCKED)), { status: "unsolvable" });
});

test("a car already at the exit needs no moves", () => {
  const cars = carsOf(["......", "......", "....RR", "......", "......", "......"]);
  assert.deepEqual(solve(cars), { status: "solved", moves: [] });
});

test("an open road takes one move", () => {
  const cars = carsOf(["......", "......", "RR....", "......", "......", "......"]);
  assert.deepEqual(solve(cars), { status: "solved", moves: [{ id: "R", delta: 4 }] });
});

test("does not change the cars it is given", () => {
  const cars = carsOf(SAMPLE);
  const before = structuredClone(cars);
  solve(cars);
  assert.deepEqual(cars, before);
});

test("refuses cars without a horizontal escaping car", () => {
  assert.throws(() => solve([]), /escaping car/);
});

test("2,000 random boards: every solution is legal and frees the car", () => {
  const random = randomNumbers(1);
  let solved = 0;
  for (let i = 0; i < 2000; i++) {
    const grid = randomGrid(random, 5 + Math.floor(random() * 8));
    const cars = carsOf(grid);
    const result = solve(cars);
    if (result.status === "unsolvable") continue;
    solved++;
    assertFreesTheCar(cars, result.moves);
  }
  assert.ok(solved > 500, `only ${solved} boards had a solution`);
});

test("random boards: agrees with a slow, separate solver", () => {
  const random = randomNumbers(2);
  let solvable = 0;
  let unsolvable = 0;
  for (let i = 0; i < 150; i++) {
    const cars = carsOf(randomGrid(random, 9 + Math.floor(random() * 4)));
    const expected = fewestMovesTheSlowWay(cars);
    if (expected === undefined) continue;
    const result = solve(cars);
    assert.equal(result.moves?.length ?? null, expected, toGrid(cars).join("\n"));
    if (expected === null) unsolvable++;
    else solvable++;
  }
  assert.ok(solvable > 20 && unsolvable > 20,
    `the boards should be a mix, not ${solvable} solvable and ${unsolvable} not`);
});

test("boards of other sizes: legal, frees the car, and as short as the slow solver", () => {
  const random = randomNumbers(5);
  for (const shape of SHAPES) {
    const name = `${shape.rows} x ${shape.cols}`;
    let compared = 0;
    let gaveUp = 0;
    for (let i = 0; i < 60; i++) {
      const grid = randomGrid(random, Math.min(16, Math.round((shape.rows * shape.cols) / 3.6)), shape);
      const cars = carsOf(grid);
      const result = solve(cars, shape);
      if (result.status === "solved") assertFreesTheCar(cars, result.moves, shape);
      if (result.status === "too-big") gaveUp++;
      const expected = fewestMovesTheSlowWay(cars, shape);
      if (expected === undefined) continue;
      assert.equal(result.moves?.length ?? null, expected, grid.join("\n"));
      compared++;
    }
    assert.ok(compared > 8, `${name}: only ${compared} compared`);
    assert.ok(gaveUp < (shape.rows * shape.cols > 42 ? 4 : 1), `${name}: gave up on ${gaveUp}`);
  }
});

test("finds a way on a huge board, where nobody can try every layout", () => {
  const cars = carsOf([
    "A...B...C", "A...B...C", ".DD....EE", "F...G....", "FRR.G..H.", "F......H.", "...II....", "J...KK..L", "J.......L",
  ]);
  const { status, moves } = solve(cars, { rows: 9, cols: 9, exit: 4 });
  assert.equal(status, "solved");
  assertFreesTheCar(cars, moves, { rows: 9, cols: 9, exit: 4 });
  assert.ok(moves.length <= 5, `${moves.length} moves`);
});

test("a red car that is walled in for good: says so at once", () => {
  const shape = { rows: 9, cols: 9, exit: 4 };
  const wall = carsOf(["........A", "........A", "........A", "........B", "RR......B", "........B", "........C", "CC......C", "........C"]
    .map((line) => line.replace("CC", "DD")));
  const inFront = carsOf([".........", ".........", ".........", ".........", "RR...AA..", ".........", ".........", ".........", "........."]);
  for (const cars of [wall, inFront]) {
    const start = performance.now();
    assert.deepEqual(solve(cars, shape), { status: "unsolvable" });
    assert.ok(performance.now() - start < 100);
  }
});
