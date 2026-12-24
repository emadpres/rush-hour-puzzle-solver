import { test } from "node:test";
import assert from "node:assert/strict";
import { upFromSensor } from "../gravity.js";

// Looking down at a table, tilted 30 degrees away from straight down.
const LOW = 9.8 * Math.sin(Math.PI / 6);
const HIGH = 9.8 * Math.cos(Math.PI / 6);
const WANT = [0, -0.5, -0.866];

const close = (a, b, message) =>
  a.forEach((v, i) => assert.ok(Math.abs(v - b[i]) < 0.01, `${message}: ${a.map((n) => n.toFixed(2))}`));

test("straight down, on Android and on an iPad", () => {
  close(upFromSensor([0, 0, 9.8], 0), [0, 0, -1], "Android");
  close(upFromSensor([0, 0, -9.8], 0), [0, 0, -1], "iPad");
});

test("held upright", () => {
  close(upFromSensor([0, LOW, HIGH], 0), WANT, "Android");
  close(upFromSensor([0, -LOW, -HIGH], 0), WANT, "iPad");
});

test("held sideways, both ways round, whatever the browser calls it", () => {
  // Turned left, the device's right side points up. Turned right, its left.
  for (const angle of [90, 270]) {
    for (const side of [LOW, -LOW]) {
      close(upFromSensor([side, 0, HIGH], angle), WANT, `Android ${angle}`);
      close(upFromSensor([-side, 0, -HIGH], angle), WANT, `iPad ${angle}`);
    }
  }
});

test("an iPad held sideways that says its screen isn't turned", () => {
  // Measured on a real one.
  close(upFromSensor([-6.6, 0.1, -7.2], 0), [0.01, -0.676, -0.737], "iPad");
  close(upFromSensor([6.6, 0.1, -7.2], 0), [-0.01, -0.676, -0.737], "iPad, the other way round");
});

test("on an iPad, the shape of the picture tells how it is held", () => {
  close(upFromSensor([-7, -0.3, -6.7], 0, true), [-0.031, -0.722, -0.691], "measured on a real one");
  // The screen is locked upright, but the iPad is held sideways.
  close(upFromSensor([-7, -0.3, -6.7], 0, false), [0.722, -0.031, -0.691], "locked");
  close(upFromSensor([0.4, -1, -9.7], 0, false), [-0.041, -0.102, -0.994], "almost straight down");
});

test("almost straight down, it takes what the browser says", () => {
  close(upFromSensor([0.5, 0.6, 9.75], 0), [0.051, -0.061, -0.997], "0");
  close(upFromSensor([0.5, 0.6, 9.75], 90), [-0.061, -0.051, -0.997], "90");
});

test("upside down", () => {
  close(upFromSensor([0, -LOW, HIGH], 180), WANT, "Android");
  close(upFromSensor([0, -LOW, HIGH], 0), WANT, "Android, not reported");
});
