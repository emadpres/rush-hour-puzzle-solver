import { test } from "node:test";
import assert from "node:assert/strict";
import { parseGrid } from "../grid.js";
import { PRINTED_MARKERS } from "../geometry.js";
import { project } from "../scene3d.js";
import { loadVision, takePhoto, PIXELS } from "./scene.js";
import { SAMPLE, randomNumbers } from "./boards.js";

const { cv, tracker } = await loadVision();
const cars = parseGrid(SAMPLE).cars;
const WIDTH = 432;
const TALL = 540;
const CORNERS = [[0, 0], [6, 0], [6, 6], [0, 6]];

// Hand-held: slow movement with a little shaking.
const held = (t) => ({
  width: WIDTH, tall: TALL,
  angle: 62 + 8 * Math.sin(t * 1.1) + 0.3 * Math.sin(t * 11),
  around: 14 * Math.sin(t * 0.8) + 0.3 * Math.sin(t * 13),
  away: 17 + 1.5 * Math.sin(t * 0.7), spin: 5 * Math.sin(t * 0.9),
});

function spoil(photo, random, hands = []) {
  const { data } = photo;
  for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] += (random() - 0.5) * 14;
  for (const corner of hands) {
    const [cx, cy] = photo.see([...corner, 0]);
    for (let y = Math.max(0, Math.round(cy - 45)); y < Math.min(TALL, cy + 45); y++) {
      for (let x = Math.max(0, Math.round(cx - 45)); x < Math.min(WIDTH, cx + 45); x++) {
        const i = (y * WIDTH + x) * 4;
        [data[i], data[i + 1], data[i + 2]] = [205, 150, 120];
      }
    }
  }
  return photo;
}

const inPicture = (view, point) => {
  const [u, v] = project(view, point);
  return [u * WIDTH, v * TALL];
};
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

// A table with printed paper on it, `edge` squares wider than the grid.
function paperTable(random) {
  const edge = 4;
  const size = (6 + 2 * edge) * PIXELS;
  const ground = new cv.Mat(size, size, cv.CV_8UC4, new cv.Scalar(160, 120, 85, 255));
  const box = (x, y, w, h, c) => cv.rectangle(ground,
    new cv.Point(Math.round(x), Math.round(y)), new cv.Point(Math.round(x + w), Math.round(y + h)),
    new cv.Scalar(...c, 255), -1);
  const start = 2.2 * PIXELS;
  box(start, start, 520, 640, [240, 238, 230]);
  for (let line = 0; line < 60; line++) {
    for (let word = 0; word < 18; word++) {
      if (random() < 0.75) box(start + 30 + word * 26, start + 60 + line * 9, 6 + random() * 17, 3, [60, 60, 70]);
    }
  }
  return { ground, edge };
}

test("stays on the board, also when hands cover two corners", () => {
  tracker.forget();
  const random = randomNumbers(4);
  for (let i = 0; i < 120; i++) {
    const hands = i > 40 && i < 90 ? [[6.5, 6.5], [-0.5, 6.5]] : [];
    const photo = spoil(takePhoto(cv, { cars, ...held(i / 30) }), random, hands);
    const { view, kind } = tracker.step(photo, { markers: PRINTED_MARKERS });
    assert.equal(kind, "markers", `picture ${i}`);
    for (const corner of CORNERS) {
      const off = far(inPicture(view, [...corner, 0]), photo.see([...corner, 0]));
      assert.ok(off < 4, `picture ${i}: ${off.toFixed(1)} pixels off`);
    }
  }
});

test("things stand up from the board, not down into it", () => {
  tracker.forget();
  const photo = takePhoto(cv, { cars, ...held(0), angle: 60 });
  const { view } = tracker.step(photo, { markers: PRINTED_MARKERS });
  for (const corner of CORNERS) {
    assert.ok(far(inPicture(view, [...corner, 1]), photo.see([...corner, 1])) < 4);
  }
});

test("puts the board on a table without markers and stays there", () => {
  tracker.forget();
  const random = randomNumbers(8);
  const table = paperTable(random);
  let placed = null;
  let calm = 0; // pictures since it knew how the table lies
  for (let i = 0; i < 150; i++) {
    const photo = spoil(takePhoto(cv, { ...table, ...held(i / 30) }), random);
    const { view, kind, settled } = tracker.step(photo, { markers: PRINTED_MARKERS, up: i === 2 ? photo.up : null });
    if (i < 2) {
      assert.equal(view, null);
      continue;
    }
    assert.equal(kind, "table", `picture ${i}`);
    if (i === 2) {
      // Upright, in the middle, not mirrored, and standing up.
      const [a, b, , d] = CORNERS.map((c) => inPicture(view, [...c, 0]));
      const [middle, above] = [[3, 3, 0], [3, 3, 1]].map((p) => inPicture(view, p));
      assert.ok(a[0] < b[0] && a[1] < d[1], "the first corner is top left");
      assert.ok(far(middle, [WIDTH / 2, TALL / 2]) < 2, "in the middle");
      assert.ok(above[1] < middle[1], "height goes up in the picture");
    }
    if (i > 2 && settled) calm++;
    if (i === 2 || calm === 12) {
      // Remember which real spots the corners were put on.
      placed = CORNERS.map((c) => spotAt(photo, inPicture(view, [...c, 0])));
    }
    CORNERS.forEach((corner, k) => {
      const off = far(inPicture(view, [...corner, 0]), photo.see([...placed[k], 0]));
      assert.ok(off < 6, `picture ${i}: ${off.toFixed(1)} pixels off`);
    });
  }
  assert.ok(calm > 60, `only calm for ${calm} pictures`);
  table.ground.delete();
});

// The spot on the table that is seen at a pixel, by Newton's method.
function spotAt(photo, [u, v]) {
  let [x, y] = [3, 3];
  for (let i = 0; i < 40; i++) {
    const [f, fx, fy] = [[x, y, 0], [x + 0.01, y, 0], [x, y + 0.01, 0]].map(photo.see);
    const [a, b, c, d] = [fx[0] - f[0], fy[0] - f[0], fx[1] - f[1], fy[1] - f[1]].map((n) => n / 0.01);
    const det = a * d - b * c;
    x += (d * (u - f[0]) - b * (v - f[1])) / det;
    y += (a * (v - f[1]) - c * (u - f[0])) / det;
  }
  return [x, y];
}

test("says so when there is nothing to hold on to", () => {
  tracker.forget();
  const ground = new cv.Mat(840, 840, cv.CV_8UC4, new cv.Scalar(200, 200, 200, 255));
  const photo = takePhoto(cv, { ground, edge: 4, ...held(0) });
  const { view, kind } = tracker.step(photo, { markers: null, up: photo.up });
  assert.deepEqual([view, kind], [null, null]);
  ground.delete();
});

test("lets go when the picture jumps to something else", () => {
  tracker.forget();
  tracker.step(takePhoto(cv, { cars, ...held(0) }), { markers: PRINTED_MARKERS });
  const nothing = takePhoto(cv, { hide: [0, 1, 2, 3], ...held(0), away: 60 });
  tracker.step(nothing, { markers: PRINTED_MARKERS });
  assert.equal(tracker.step(nothing, { markers: PRINTED_MARKERS }).view, null);
});

// ------------------------------------------------------- how the table lies

// The angle between the real and the drawn way up, as the camera sees them.
function degreesOff(view, photo, zoom, width, tall) {
  const f = zoom * photo.longSide;
  const [x, y, z] = [view[2] * width, view[6] * tall, view[10]];
  const up = [(x - (width / 2) * z) / f, (y - (tall / 2) * z) / f, z];
  const size = Math.hypot(...up);
  const dot = up.reduce((sum, v, i) => sum + (v / size) * photo.up[i], 0);
  return (Math.acos(Math.min(1, dot)) * 180) / Math.PI;
}

test("works out how the table lies without a motion sensor", () => {
  const ideas = {
    "far off": ([x, y, z]) => [-y, x, z],
    "a usual guess": () => [0, -0.5, -0.87],
  };
  const random = randomNumbers(5);
  const table = paperTable(random);
  for (const [name, idea] of Object.entries(ideas)) {
    for (const [zoom, width, tall] of [[0.7, 432, 670], [0.9, 576, 432]]) {
      const what = `${name}, lens ${zoom}`;
      tracker.forget();
      let answer;
      let calm = 0; // pictures since it knew
      for (let i = 0; i < 240; i++) {
        const t = i / 30;
        const photo = spoil(takePhoto(cv, {
          ...table, width, tall, zoom, away: 21 * zoom,
          angle: 52 + 8 * Math.sin(t * 0.9), around: 30 * Math.sin(t * 0.7), spin: 4 * Math.sin(t),
        }), random);
        answer = tracker.step(photo, { up: i === 2 ? idea(photo.up) : null, sensed: false });
        if (i < 2) continue;
        if (i === 2) assert.ok(!answer.settled, "it can't know after one picture");
        if (answer.settled) calm++;
        if (calm > 12) {
          const off = degreesOff(answer.view, photo, zoom, width, tall);
          assert.ok(off < 8, `${what}, picture ${i}: ${off.toFixed(1)} degrees off`);
        }
      }
      assert.ok(calm > 12, `${what}: only sure to ${answer.spread.toFixed(1)} degrees`);
      assert.ok(Math.abs(answer.lens - zoom) < 0.12, `${what}: thinks ${answer.lens.toFixed(2)}`);
    }
  }
  table.ground.delete();
});

test("believes the motion sensor more than the pictures", () => {
  const random = randomNumbers(5);
  const table = paperTable(random);
  // What the pictures say is right here, so a bent sensor shows who wins.
  for (const [bend, most] of [[0, 3.5], [0.04, 3.5], [0.7, 0.5]]) {
    tracker.forget();
    let answer;
    for (let i = 0; i < 150; i++) {
      const t = i / 30;
      const photo = spoil(takePhoto(cv, {
        ...table, width: WIDTH, tall: TALL, angle: 52 + 8 * Math.sin(t * 0.9), around: 30 * Math.sin(t * 0.7),
      }), random);
      const [x, y, z] = photo.up;
      const up = [x, y * Math.cos(bend) - z * Math.sin(bend), y * Math.sin(bend) + z * Math.cos(bend)];
      answer = tracker.step(photo, { up: i === 2 ? up : null });
      if (i === 2) assert.ok(answer.settled, "no need to wait");
    }
    assert.ok(answer.used <= most, `sensor bent ${bend}: used ${answer.used.toFixed(1)} degrees`);
    if (bend === 0.7) assert.ok(answer.corrected > 25, "but it reports what the pictures say");
  }
  table.ground.delete();
});

test("lies still on the table during a long walk around it", () => {
  tracker.forget();
  const random = randomNumbers(3);
  const table = paperTable(random);
  let placed = null;
  for (let i = 0; i < 700; i++) {
    const t = i / 30;
    const photo = spoil(takePhoto(cv, {
      ...table, width: WIDTH, tall: TALL, angle: 52 + 13 * Math.sin(t * 0.8),
      around: 55 * Math.sin(t * 0.5), away: 17 + 4 * Math.sin(t * 0.45), spin: 9 * Math.sin(t * 0.8),
    }), random);
    const { view, settled } = tracker.step(photo, { up: i === 2 ? photo.up : null });
    if (i === 100) {
      assert.ok(settled);
      placed = CORNERS.map((c) => spotAt(photo, inPicture(view, [...c, 0])));
    }
    if (i > 100 && i % 10 === 0) {
      CORNERS.forEach((corner, k) => {
        const off = far(inPicture(view, [...corner, 0]), photo.see([...placed[k], 0]));
        assert.ok(off < 6, `picture ${i}: ${off.toFixed(1)} pixels off`);
      });
    }
  }
  table.ground.delete();
});

test("finds the table again by itself, but not another one", () => {
  tracker.forget();
  const random = randomNumbers(6);
  const table = paperTable(random);
  const other = paperTable(randomNumbers(77));
  const plain = new cv.Mat(840, 840, cv.CV_8UC4, new cv.Scalar(120, 110, 100, 255));
  const step = (i, { ground, edge }, more = {}, up = false) => {
    const photo = spoil(takePhoto(cv, { ground, edge, ...held(i / 30), ...more }), random);
    return { photo, ...tracker.step(photo, { markers: PRINTED_MARKERS, up: up ? photo.up : null }) };
  };
  let answer;
  for (let i = 0; i < 90; i++) answer = step(i, table, {}, i === 2);
  const placed = CORNERS.map((c) => spotAt(answer.photo, inPicture(answer.view, [...c, 0])));

  for (let i = 90; i < 110; i++) answer = step(i, { ground: plain, edge: 4 });
  assert.equal(answer.view, null);
  assert.ok(answer.missing, "it looks for the table");
  for (let i = 110; i < 140; i++) answer = step(i, other);
  assert.equal(answer.view, null, "another magazine is not the same");

  // Back, but from the side.
  let waited = 0;
  do answer = step(140 + waited, table, { around: 35, away: 19 });
  while (!answer.view && ++waited < 40);
  assert.ok(answer.view, "found it");
  assert.ok(!answer.missing && answer.settled);
  CORNERS.forEach((corner, k) => {
    const off = far(inPicture(answer.view, [...corner, 0]), answer.photo.see([...placed[k], 0]));
    assert.ok(off < 6, `${off.toFixed(1)} pixels off`);
  });
  for (const { ground } of [table, other]) ground.delete();
  plain.delete();
});
