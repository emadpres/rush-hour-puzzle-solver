import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, applyMove, toGrid, isSolved } from "../grid.js";
import { SAMPLE, HARD } from "./boards.js";

const codes = (grid, settings) =>
  parseGrid(grid, settings).problems.map((problem) => problem.code);

// The sample board with some rows replaced.
const withRows = (changes) => SAMPLE.map((row, i) => changes[i] ?? row);

test("reads the sample board", () => {
  const { cars, problems } = parseGrid(SAMPLE);
  assert.deepEqual(problems, []);
  assert.equal(cars.length, 8);
  assert.deepEqual(cars.find((car) => car.id === "R"),
    { id: "R", row: 2, col: 1, len: 2, horizontal: true });
  assert.deepEqual(cars.find((car) => car.id === "B"),
    { id: "B", row: 0, col: 5, len: 3, horizontal: false });
});

test("a grid survives being read and drawn again", () => {
  for (const grid of [SAMPLE, HARD]) {
    assert.deepEqual(toGrid(parseGrid(grid).cars), grid);
  }
});

test("reports a grid of the wrong size", () => {
  assert.deepEqual(codes(SAMPLE.slice(1)), ["wrong-size"]);
  assert.deepEqual(codes(withRows({ 0: "AA" })), ["wrong-size"]);
  assert.deepEqual(codes(undefined), ["wrong-size"]);
});

test("reports unknown characters with their cell", () => {
  const { problems } = parseGrid(withRows({ 0: "AA.?.B" }));
  assert.deepEqual(problems, [{ code: "unknown-character", cells: [[0, 3]] }]);
});

test("reports cells that don't form a car", () => {
  const broken = {
    "one cell": { 0: "A....B" },
    "gap in the line": { 0: "A.A..B" },
    "four cells": { 0: "AAAA.B" },
    "bent": { 0: "AA...B", 1: "CA.D.B" },
    "two cars with one colour": { 0: "AA.AAB" },
  };
  for (const [name, rows] of Object.entries(broken)) {
    const { problems } = parseGrid(withRows(rows));
    assert.deepEqual(problems.map((p) => [p.code, p.id]), [["not-a-car", "A"]], name);
    assert.ok(problems[0].cells.length > 0, name);
  }
});

test("reports a missing or misplaced escaping car", () => {
  assert.deepEqual(codes(withRows({ 2: "C..D.B" })), ["no-escaping-car"]);
  assert.deepEqual(codes(withRows({ 1: "CRRD.B", 2: "C..D.B" })), ["escaping-car-wrong-row"]);
  assert.deepEqual(codes(withRows({ 2: "CR.D.B", 3: "CR.D.." })), ["escaping-car-vertical"]);
});

test("the exit row can be changed in the settings", () => {
  const moved = withRows({ 1: "CRRD.B", 2: "C..D.B" });
  assert.deepEqual(codes(moved, { exitRow: 1 }), []);
  assert.deepEqual(codes(SAMPLE, { exitRow: 1 }), ["escaping-car-wrong-row"]);
});

test("compares lengths with the listed cars", () => {
  assert.deepEqual(codes(SAMPLE, { cars: [{ id: "A", len: 2 }] }), []);
  assert.deepEqual(codes(SAMPLE, { cars: [{ id: "A", len: 3 }] }), ["wrong-length"]);
});

test("applyMove moves one car and leaves the input alone", () => {
  const { cars } = parseGrid(SAMPLE);
  const after = applyMove(cars, { id: "A", delta: 3 });
  assert.equal(toGrid(after)[0], "...AAB");
  assert.deepEqual(toGrid(cars), SAMPLE);
});

test("applyMove refuses illegal moves", () => {
  const { cars } = parseGrid(SAMPLE);
  const refused = [
    [{ id: "A", delta: 4 }, /blocked/],
    [{ id: "A", delta: -1 }, /leave the board/],
    [{ id: "F", delta: -4 }, /blocked/],
    [{ id: "R", delta: 3 }, /blocked/], // would have to jump over D
    [{ id: "Z", delta: 1 }, /no car Z/],
    [{ id: "A", delta: 0 }, /can't move/],
    [{ id: "A", delta: 0.5 }, /can't move/],
  ];
  for (const [move, message] of refused) {
    assert.throws(() => applyMove(cars, move), message, JSON.stringify(move));
  }
});

test("isSolved is true only at the exit", () => {
  assert.equal(isSolved(parseGrid(SAMPLE).cars), false);
  assert.equal(isSolved([{ id: "R", row: 2, col: 4, len: 2, horizontal: true }]), true);
});
