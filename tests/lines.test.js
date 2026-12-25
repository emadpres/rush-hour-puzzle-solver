import { test } from "node:test";
import assert from "node:assert/strict";
import { SENTENCES, createTalker, bothHints, characterOf, textOf } from "../lines.js";
import { callCar } from "../game.js";
import { parseGrid } from "../grid.js";
import { PALETTE } from "../palette.js";
import { spokenPart, tidy, TO_RECORD } from "../voices.js";
import { SAMPLE } from "./boards.js";

test("never says the same thing twice in a row", () => {
  const talker = createTalker();
  let last = null;
  for (const moment of ["which", "which", "better", "better", "other", "other", "wait", "wait", "which", "free"]) {
    const line = talker.next(moment);
    if (!line) continue;
    assert.notEqual(line.key, last);
    assert.equal(line.text, SENTENCES[line.key], "can be recorded");
    last = line.key;
  }
  assert.equal(talker.next("other").key, "other");
  assert.equal(talker.next("other"), null, "rather quiet than boring");
});

test("the second hint says how far, and may be repeated", () => {
  const talker = createTalker();
  const ask = (direction, squares) => talker.next("way", { direction, squares }).text;
  assert.equal(ask("left", 2), "Slide me two squares left.");
  assert.equal(ask("up", 1), "Push me one square up.");
  assert.equal(ask("down", 3), "Pull me three squares down.");
  assert.equal(ask("down", 3), "Pull me three squares down.");
  assert.equal(textOf(bothHints(0, "right", 1)), "Psst, over here! Slide me one square right.");
});

test("sentences are short enough to read and to record", () => {
  assert.equal(Object.keys(SENTENCES).length, 14);
  for (const text of Object.values(SENTENCES)) assert.ok(text.split(" ").length <= 5, text);
});

test("small cars sound high, trucks low, and all are different", () => {
  const cars = PALETTE.map(({ id }) => characterOf({ id, len: 2 }));
  const trucks = PALETTE.filter(({ id }) => id !== "R").map(({ id }) => characterOf({ id, len: 3 }));
  assert.ok(Math.min(...cars.map((c) => c.pitch)) > Math.max(...trucks.map((c) => c.pitch)));
  for (const { pitch, rate, speed } of [...cars, ...trucks]) {
    assert.ok(pitch >= 0.4 && pitch <= 2 && rate >= 0.7 && rate <= 1.4 && speed >= 0.6 && speed <= 1.6);
  }
  assert.ok(new Set(cars.map((c) => c.pitch)).size >= 9);
});

test("cars without colours are called by their place", () => {
  const { cars } = parseGrid(SAMPLE);
  const call = (id, plain) => callCar(cars.find((car) => car.id === id), cars, plain);
  assert.equal(call("A", false), "orange car");
  assert.equal(call("A", true), "short car in the top row");
  assert.equal(call("B", true), "long car in the right column");
  assert.equal(call("G", true), "long car in the bottom row");
  assert.equal(call("R", true), "red car in the third row");
  const two = parseGrid(["AA.BB.", "......", "RR....", "C.....", "C.....", "......"]).cars;
  const names = two.map((car) => callCar(car, two, true));
  assert.deepEqual(names.slice(0, 2), ["short car in the top row, on the left", "short car in the top row, on the right"]);
  assert.equal(new Set(names).size, names.length);
});

test("recordings lose the silence around the words", () => {
  const rate = 48000;
  const samples = new Float32Array(3 * rate).map((_, i) => {
    const t = i / rate;
    const spoken = (t > 0.8 && t < 1.3) || (t > 1.5 && t < 1.9); // two words
    return spoken ? 0.3 * Math.sin(i * 0.1) : 0.002 * Math.sin(i * 0.37);
  });
  const [from, length] = spokenPart(samples, rate);
  assert.ok(from > 0.7 && from <= 0.8, `starts at ${from}`);
  assert.ok(from + length >= 1.9 && from + length < 2.1, `ends at ${from + length}`);
  assert.deepEqual(spokenPart(new Float32Array(rate), rate), [0, 1], "nothing to cut in silence");
  assert.equal(TO_RECORD.length, 14);
});

test("a recording is cut to what was said, and quiet ones are made louder", () => {
  const rate = 24000;
  const speak = (loud) => Float32Array.from({ length: 3 * rate }, (_, i) =>
    (i > rate && i < 2 * rate ? loud * Math.sin(i / 9) : 0.0004 * Math.sin(i * 7)));
  for (const loud of [0.9, 0.1, 0.01]) {
    const kept = tidy({ samples: speak(loud), rate });
    assert.ok(kept.samples instanceof Int16Array);
    assert.ok(Math.abs(Math.max(...kept.samples) / 32767 - 0.8) < 0.01, `loud enough, from ${loud}`);
    const seconds = kept.samples.length / rate;
    assert.ok(seconds > 0.99 && seconds < 1.3, `${seconds} seconds`);
  }
  assert.equal(tidy({ samples: speak(0.001), rate }), null, "nobody said anything");
  assert.equal(tidy({ samples: new Float32Array(rate), rate }), null);
});
