import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, isSolved } from "../grid.js";
import { solve } from "../solver.js";
import {
  newGame, moreHelp, makeMove, undoMove, restart, freeRange, directionOf,
  nextUnused, carBetween,
} from "../game.js";
import { SAMPLE } from "./boards.js";

const cars = parseGrid(SAMPLE).cars;
const start = () => newGame(cars, solve(cars).moves);
const car = (id) => cars.find((c) => c.id === id);

test("following the plan solves the puzzle", () => {
  let game = start();
  while (game.plan.length > 0) game = makeMove(game, game.plan[0]);
  assert.ok(isSolved(game.cars));
  assert.equal(game.past.length, 8);
});

test("hints reveal one step at a time and count once per move", () => {
  let game = moreHelp(start());
  assert.deepEqual([game.hint, game.hintsUsed], [1, 1]);
  game = moreHelp(moreHelp(moreHelp(game)));
  assert.deepEqual([game.hint, game.hintsUsed], [3, 1]);
  game = makeMove(game, game.plan[0]);
  assert.deepEqual([game.hint, game.hintsUsed], [0, 1]);
});

test("another legal move asks for a new plan, and undo brings the old one back", () => {
  const game = start();
  const away = makeMove(game, { id: "F", delta: -1 });
  assert.equal(away.plan, null);
  const back = undoMove(away);
  assert.deepEqual(back.cars, game.cars);
  assert.deepEqual(back.plan, game.plan);
  assert.deepEqual(undoMove(game), game);
});

test("restart goes back to the first layout", () => {
  let game = start();
  for (let i = 0; i < 3; i++) game = makeMove(moreHelp(game), game.plan[0]);
  assert.deepEqual(restart(game), start());
});

test("freeRange stops at cars and at the edge", () => {
  assert.deepEqual(freeRange(cars, "A"), { min: 0, max: 3 });
  assert.deepEqual(freeRange(cars, "F"), { min: -3, max: 0 });
  assert.deepEqual(freeRange(cars, "R"), { min: 0, max: 0 });
});

test("directions follow the way a car points", () => {
  assert.equal(directionOf(car("A"), 1), "right");
  assert.equal(directionOf(car("A"), -1), "left");
  assert.equal(directionOf(car("B"), 1), "down");
  assert.equal(directionOf(car("B"), -1), "up");
});

test("nextUnused skips cars already on the board", () => {
  const ids = ["R", "A", "B", "C"];
  assert.equal(nextUnused(ids, [{ id: "R" }], "R"), "A");
  assert.equal(nextUnused(ids, [{ id: "R" }, { id: "A" }, { id: "C" }], "C"), "B");
  assert.equal(nextUnused(ids, ids.map((id) => ({ id })), "B"), "B");
});

test("carBetween accepts straight, free lines of 2 or 3", () => {
  assert.deepEqual(carBetween("H", [0, 2], [0, 3], cars),
    { id: "H", row: 0, col: 2, len: 2, horizontal: true });
  assert.deepEqual(carBetween("H", [3, 2], [1, 2], []),
    { id: "H", row: 1, col: 2, len: 3, horizontal: false });
  assert.equal(carBetween("H", [0, 2], [1, 3], []), null, "diagonal");
  assert.equal(carBetween("H", [0, 0], [0, 3], []), null, "too long");
  assert.equal(carBetween("H", [0, 2], [0, 2], []), null, "one cell");
  assert.equal(carBetween("H", [0, 1], [0, 2], cars), null, "car in the way");
});
