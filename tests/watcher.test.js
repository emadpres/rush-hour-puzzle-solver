import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid, applyMove } from "../grid.js";
import { compare, createWatcher } from "../watcher.js";
import { SAMPLE } from "./boards.js";

const { cars } = parseGrid(SAMPLE);
// What the camera sees has other ids, in another order.
const seenAs = (list) => list.map((car, i) => ({ ...car, id: String.fromCharCode(65 + ((i * 5) % 26)) })).reverse();
const clear = (list) => ({ cars: seenAs(list), doubtful: [], unsure: false });

test("tells which car moved, whatever it is called", () => {
  assert.deepEqual(compare(cars, seenAs(cars)), { type: "same" });
  for (const move of [{ id: "A", delta: 1 }, { id: "E", delta: -1 }, { id: "G", delta: 1 }]) {
    let next;
    try {
      next = applyMove(cars, move);
    } catch {
      continue;
    }
    assert.deepEqual(compare(cars, seenAs(next)), { type: "move", move });
  }
});

test("two cars moved, one lifted over another, one missing", () => {
  const two = applyMove(applyMove(cars, { id: "A", delta: 1 }), { id: "G", delta: 1 });
  const change = compare(cars, seenAs(two));
  assert.equal(change.type, "other");
  assert.deepEqual(change.cars, two, "and every car keeps its id");

  const lifted = cars.map((car) => (car.id === "R" ? { ...car, col: 4 } : car)).filter((car) => car.id !== "B");
  assert.equal(compare(cars.filter((car) => car.id !== "B"), seenAs(lifted)).type, "other");
  assert.equal(compare(cars, seenAs(cars.filter((car) => car.id !== "A"))).type, "unclear");
  assert.equal(compare(cars, seenAs(cars.filter((car) => car.id !== "R"))).type, "out");
});

test("waits until the hand is gone and the car lies still", () => {
  const watcher = createWatcher(cars);
  const moved = applyMove(cars, { id: "A", delta: 1 });
  const hand = { cars: [], doubtful: [], unsure: true };
  const between = { cars: seenAs(cars.slice(1)), doubtful: [[0, 0], [0, 1]], unsure: false };
  const events = [];
  let now = 0;
  const show = (reading, times) => {
    for (let i = 0; i < times; i++) {
      const event = watcher.see(reading, now);
      if (event) events.push({ now, ...event });
      now += 300;
    }
  };
  show(clear(cars), 4);
  show(hand, 2);
  show(between, 3);
  show(clear(moved), 1); // a glimpse
  show(hand, 1);
  assert.deepEqual(events, []);
  show(clear(moved), 5);
  assert.equal(events.length, 1);
  assert.deepEqual(events[0].move, { id: "A", delta: 1 });
  watcher.know(moved);
  show(clear(moved), 5);
  assert.equal(events.length, 1, "said once");
});

test("the red car is only out when its way was free", () => {
  const without = (list) => clear(list.filter((car) => car.id !== "R"));
  const watch = (list) => {
    const watcher = createWatcher(list);
    let found = null;
    for (let now = 0; now < 5000; now += 300) found ??= watcher.see(without(list), now);
    return found;
  };
  assert.equal(watch(cars), null, "somebody picked it up");
  const free = parseGrid(["AA....", "......", "RR....", "...B..", "...B..", "......"]).cars;
  assert.equal(watch(free).type, "out");
});
