import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, applyMove, toGrid, isSolved } from "../grid.js";
import { solve } from "../solver.js";
import { SAMPLE, HARD, BLOCKED, randomGrid, randomNumbers } from "./boards.js";

function carsOf(grid) {
  const { cars, problems } = parseGrid(grid);
  assert.deepEqual(problems, []);
  return cars;
}

// applyMove throws on any illegal move, so this proves the solution is legal.
function assertFreesTheCar(cars, moves) {
  const end = moves.reduce(applyMove, cars);
  assert.ok(isSolved(end), "the escaping car should be at the exit");
}

// A slow, simple solver that shares no search code with solver.js. It tries
// every move through applyMove and returns only the number of moves, null when
// there is no solution, or undefined when it gives up on a very open board.
function fewestMovesTheSlowWay(cars, limit = 1500) {
  let layer = [cars];
  const seen = new Set([toGrid(cars).join("")]);
  for (let moves = 0; layer.length > 0; moves++) {
    if (layer.some(isSolved)) return moves;
    if (seen.size > limit) return undefined;
    const next = [];
    for (const layout of layer) {
      for (const { id } of layout) {
        for (const direction of [-1, 1]) {
          for (let distance = 1; distance < 6; distance++) {
            let after;
            try {
              after = applyMove(layout, { id, delta: direction * distance });
            } catch {
              break;
            }
            const key = toGrid(after).join("");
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
