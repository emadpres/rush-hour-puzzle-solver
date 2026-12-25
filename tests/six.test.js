// The 6 x 6 board is the foundation: whatever is added for other sizes, these
// answers must stay exactly the same. The fingerprints were made with version
// 0.9.0, the last one that only knew 6 x 6.

import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { parseGrid } from "../grid.js";
import { solve } from "../solver.js";
import { makePuzzles, rate } from "../generator.js";
import { DEFAULT_CARS } from "../palette.js";
import { loadVision, takePhoto } from "./scene.js";
import { drawBoard, EDGE } from "./drawing.js";
import { SAMPLE, randomGrid, randomNumbers } from "./boards.js";

const print = (what) => createHash("sha256").update(typeof what === "string" ? what : JSON.stringify(what)).digest("hex").slice(0, 16);

test("solves 1,500 boards move for move as before", () => {
  const random = randomNumbers(606);
  const answers = Array.from({ length: 1500 }, () => solve(parseGrid(randomGrid(random, 5 + Math.floor(random() * 8))).cars));
  assert.equal(print(answers), "a28ae548fd7e543f");
});

test("scores boards and makes puzzles as before", () => {
  const random = randomNumbers(607);
  const scores = Array.from({ length: 200 }, () => rate(parseGrid(randomGrid(random, 9)).cars));
  assert.equal(print(scores), "22323cfe46d87154");
  const puzzles = ["easy", "medium", "hard", "expert"].map((level) =>
    makePuzzles(DEFAULT_CARS, level, { ms: 60000, random: randomNumbers(608) }));
  assert.equal(print(puzzles), "39e60c9b24b8f8ee");
});

test("the drawings in the camera tests are the same as before", async () => {
  const { cv } = await loadVision();
  const kinds = [{}, { sloppy: 1 }, { paper: "squared", pen: 0.035 }, { corners: null }, { corners: "loose", grid: false }];
  const pictures = kinds.map((kind, i) => {
    const { ground } = drawBoard(cv, randomNumbers(i), { ...kind, cars: parseGrid(SAMPLE).cars });
    const { data } = takePhoto(cv, { ground, edge: EDGE, angle: 70, around: 20 * i, away: 18, blur: 0.4 });
    ground.delete();
    return print(Buffer.from(data).toString("base64"));
  });
  assert.equal(print(pictures), "02de23288141a3cd");
});
