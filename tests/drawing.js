// Draws a board the way a person does with a pen: wobbly lines, uneven squares,
// and corner squares with 1 to 4 dots. For takePhoto({ ground, edge: EDGE }).

import { PIXELS } from "./scene.js";

export const EDGE = 3;

/**
 * options: {
 *   shape    { rows, cols, exit }, 6 x 6 if left out
 *   arrow    draws an arrow at the exit
 *   pen      width of the lines, in squares
 *   ink      [r, g, b]
 *   sloppy   0 is a ruler, 1 is a quick drawing
 *   paper    "white", "squared", "lined", or "ruled" with a thin line through
 *            the middle of every row
 *   grid     false for a sheet without the grid
 *   corners  "sheet" next to the grid, "loose" on their own papers, or null
 *   busy     other things lie on the table
 *   cars     pieces of paper that lie on the grid
 *   edge     false for pieces without a line around the edge
 *   torn     pieces torn out by hand, so wide that they hide lines next to them
 *   colours  id -> [r, g, b] for coloured pieces
 * }
 * Returns { ground, grid }: `grid` is where the 4 corners were really drawn,
 * in squares. Delete `ground` afterwards.
 */
export function drawBoard(cv, random, {
  pen = 0.07, ink = [45, 45, 70], sloppy = 0.5, paper = "white", grid = true, corners = "sheet", busy = false,
  lines = [70, 65, 60], cars = [], edge = true, colours = null, shape = { rows: 6, cols: 6, exit: 2 }, arrow = false,
  torn = false,
} = {}) {
  const { rows, cols } = shape;
  const [size, tall] = [cols, rows].map((n) => (n + 2 * EDGE) * PIXELS);
  const ground = new cv.Mat(tall, size, cv.CV_8UC4, new cv.Scalar(150, 112, 80, 255));
  const px = (v) => (v + EDGE) * PIXELS;
  const point = ([x, y]) => new cv.Point(Math.round(px(x) * 16), Math.round(px(y) * 16));
  const about = (by) => (random() + random() + random() - 1.5) * by;
  const box = (x, y, w, h, c) => cv.rectangle(ground, new cv.Point(Math.round(px(x)), Math.round(px(y))),
    new cv.Point(Math.round(px(x + w)), Math.round(px(y + h))), new cv.Scalar(...c, 255), -1);
  const thick = (w) => Math.max(1, Math.round(w * PIXELS));
  const stroke = (a, b, w, colour) =>
    cv.line(ground, point(a), point(b), new cv.Scalar(...colour, 255), thick(w), cv.LINE_AA, 4);

  // A line drawn by hand: a little bent, and it shakes.
  function draw(a, b, w = pen, colour = ink) {
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const side = [-(b[1] - a[1]) / length, (b[0] - a[0]) / length];
    const bow = about(0.05 * sloppy) * Math.min(1, length / 3);
    const steps = Math.max(4, Math.round(length * 5));
    let last = a;
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const off = bow * Math.sin(Math.PI * t) + (i < steps ? about(0.012 * sloppy) : 0);
      const next = [0, 1].map((k) => a[k] + (b[k] - a[k]) * t + side[k] * off);
      stroke(last, next, w * (0.9 + random() * 0.2), colour);
      last = next;
    }
  }

  for (let i = 0; i < 260; i++) {
    const c = about(16);
    box(random() * 12 - 3, random() * 12 - 3, 1 + random() * 5, 0.02 + random() * 0.04, [150 + c, 112 + c, 80 + c]);
  }
  if (busy) {
    for (let i = 0; i < 16; i++) {
      box(random() * 12 - 3, random() * 12 - 3, 0.3 + random() * 1.5, 0.3 + random() * 1.5,
        [random() * 255, random() * 255, random() * 255]);
    }
  }

  // The sheet, or a wooden board without dark lines.
  const sheet = corners === "loose" ? 0.15 : 1.7;
  box(-sheet, -sheet, cols + 2 * sheet, rows + 2 * sheet, grid ? [240, 238, 232] : [214, 190, 150]);
  const print = [178, 196, 214];
  if (paper === "squared") {
    for (let v = -sheet; v < cols + sheet; v += 0.25) box(v + 0.06, -sheet, 0.02, rows + 2 * sheet, print);
    for (let v = -sheet; v < rows + sheet; v += 0.25) box(-sheet, v + 0.06, cols + 2 * sheet, 0.02, print);
  } else if (paper === "lined") {
    for (let v = -sheet; v < rows + sheet; v += 0.4) box(-sheet, v + 0.1, cols + 2 * sheet, 0.02, print);
  }

  if (paper === "ruled") {
    for (let v = 0.5 - Math.ceil(sheet); v < rows + sheet - 0.02; v += 0.5) {
      if (v > -sheet) box(-sheet, v - 0.01, cols + 2 * sheet, 0.02, [150, 165, 190]);
    }
  }

  const uneven = () => about(0.1 * sloppy);
  const outline = [[0, 0], [cols, 0], [cols, rows], [0, rows]];
  const real = outline.map((c) => c.map((v) => v + uneven()));
  if (grid) {
    const mix = (a, b, t) => [0, 1].map((k) => a[k] + (b[k] - a[k]) * t);
    const over = () => (random() < 0.5 * sloppy ? random() * 0.012 : 0); // drawn a bit too far
    // Column i and row i are uneven in the same way, except for the outer ones.
    const shift = (i, n, by) => (i === 0 || i === n ? i / n : i / n + by);
    for (let i = 0; i <= Math.max(rows, cols); i++) {
      const inner = i > 0 && (i < rows || i < cols);
      const off = inner ? [uneven() / 7, uneven() / 7] : [0, 0];
      if (i <= cols) {
        const [t, u] = off.map((by) => shift(i, cols, by));
        const [top, bottom] = [mix(real[0], real[1], t), mix(real[3], real[2], u)];
        draw(mix(top, bottom, -over()), mix(top, bottom, 1 + over()));
      }
      if (i <= rows) {
        const [t, u] = off.map((by) => shift(i, rows, by));
        const [left, right] = [mix(real[0], real[3], t), mix(real[1], real[2], u)];
        draw(mix(left, right, -over()), mix(left, right, 1 + over()));
      }
    }
  } else {
    // Pale grooves, like on a bought board.
    for (let i = 0; i <= Math.max(rows, cols); i++) {
      if (i <= cols) stroke([i, 0], [i, rows], 0.03, lines);
      if (i <= rows) stroke([0, i], [cols, i], 0.03, lines);
    }
    real.splice(0, 4, ...outline);
  }

  for (const car of cars) {
    // A piece cut out by hand, not quite straight, and laid down by a child.
    const long = car.len - 0.2 + about(0.1 * sloppy);
    const wide = (torn ? 1.06 : 0.8) + about(0.12 * sloppy);
    const rim = torn ? 0.16 : pen * 0.8; // from the edge to the line around it
    const [w, h] = car.horizontal ? [long, wide] : [wide, long];
    const middle = [car.col + (car.horizontal ? car.len : 1) / 2 + about(0.12 * sloppy),
      car.row + (car.horizontal ? 1 : car.len) / 2 + about(0.12 * sloppy)];
    const turn = about(0.12 * sloppy);
    const at = ([u, v]) => [
      middle[0] + u * Math.cos(turn) - v * Math.sin(turn), middle[1] + u * Math.sin(turn) + v * Math.cos(turn)];
    const shape = (less, colour) => {
      const around = torn
        ? Array.from({ length: 28 }, (_, i) => {
          const [side, t] = [Math.floor(i / 7), (i % 7) / 3.5 - 1];
          return [[t, -1], [1, t], [-t, 1], [-1, -t]][side];
        }) : [[-1, -1], [1, -1], [1, 1], [-1, 1]];
      const rough = torn ? 0.05 : 0.03 * sloppy;
      const points = around.map(([u, v]) => at([u * (w / 2 - less) + about(rough), v * (h / 2 - less) + about(rough)]));
      const mat = cv.matFromArray(points.length, 1, cv.CV_32SC2, points.flat().map((v) => Math.round(px(v))));
      cv.fillConvexPoly(ground, mat, new cv.Scalar(...colour, 255), cv.LINE_AA);
      mat.delete();
      return points;
    };
    shape(-0.012, [206, 204, 198]); // its shadow
    shape(0, colours?.[car.id] ?? [244, 243, 238]);
    if (edge) {
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) =>
        at([u * (w / 2 - rim) + about(0.03 * sloppy), v * (h / 2 - rim) + about(0.03 * sloppy)]));
      for (let i = 0; i < 4; i++) draw(c[i], c[(i + 1) % 4]);
    }
  }

  if (arrow) {
    const [x, y] = [cols + 0.2 + about(0.08), shape.exit + 0.5 + about(0.2 * sloppy)];
    draw([x, y], [x + 0.42, y + about(0.05)], pen * 1.2);
    draw([x + 0.25, y - 0.16], [x + 0.45, y], pen * 1.2);
    draw([x + 0.25, y + 0.16], [x + 0.45, y], pen * 1.2);
  }

  if (corners) {
    outline.forEach(([x, y], k) => {
      const [dx, dy] = [x ? 1 : -1, y ? 1 : -1];
      const loose = corners === "loose";
      const half = loose ? 0.38 : 0.45;
      const gap = loose ? 0.35 + random() * 0.3 : 0.22 + about(0.12 * sloppy);
      const middle = [x + dx * (gap + half), y + dy * (gap + half)];
      const turn = loose ? about(0.4) : about(0.08 * sloppy);
      const at = ([u, v]) => [
        middle[0] + u * Math.cos(turn) - v * Math.sin(turn), middle[1] + u * Math.sin(turn) + v * Math.cos(turn)];
      const square = (h, wobble) => [[-h, -h], [h, -h], [h, h], [-h, h]]
        .map((c) => at(c.map((v) => v + about(wobble * sloppy))));
      if (loose) {
        const shape = cv.matFromArray(4, 1, cv.CV_32SC2, square(0.55, 0.1).flat().map((v) => Math.round(px(v))));
        cv.fillConvexPoly(ground, shape, new cv.Scalar(244, 243, 238, 255));
        shape.delete();
      }
      const c = square(half, 0.12);
      for (let i = 0; i < 4; i++) draw(c[i], c[(i + 1) % 4]);
      const d = half * 0.4;
      const dots = [[[0, 0]], [[-d, 0], [d, 0]], [[-d, d * 0.8], [d, d * 0.8], [0, -d]],
        [[-d, -d], [d, -d], [d, d], [-d, d]]][k];
      for (const dot of dots) {
        cv.circle(ground, point(at(dot.map((v) => v + about(0.05 * sloppy)))),
          Math.round((0.06 + random() * 0.025) * PIXELS * 16), new cv.Scalar(...ink, 255), -1, cv.LINE_AA, 4);
      }
    });
  }
  return { ground, grid: real };
}
