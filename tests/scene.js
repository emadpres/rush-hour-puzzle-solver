// Draws a photo of the board with a virtual camera, for the camera tests.
// Positions are in squares, like in geometry.js, with z up from the board.

import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { PRINTED_MARKERS } from "../geometry.js";

const file = (name) => new URL(`../${name}`, import.meta.url);

/** OpenCV.js is a classic script, so Node can't simply import it. */
export async function loadVision() {
  const module = { exports: {} };
  new Function("module", "exports", "require", "__dirname", "__filename",
    readFileSync(file("lib/opencv.js"), "utf8"))(
    module, module.exports, createRequire(import.meta.url), ".", "opencv.js");
  const cv = await module.exports;
  const script = (value, ...names) =>
    new Function(`${names.map((name) => readFileSync(file(name), "utf8")).join("\n")}; return ${value};`)();
  const vision = script("createVision", "paper.js", "vision.js")(cv);
  const tracker = script("createTracker", "tracker.js")(cv, vision.findMarkers, vision.paper);
  return { cv, vision, tracker };
}

// The black and white squares inside markers 0 to 3 of DICT_4X4_50.
export const BITS = ["1011010100110010", "0000111110011010", "0011001100101101", "1001100101000110"];

const COLOURS = {
  A: [255, 138, 31], B: [255, 210, 31], C: [158, 214, 43], D: [31, 143, 74], E: [37, 195, 184],
  F: [108, 197, 255], G: [47, 109, 240], H: [140, 69, 216], I: [255, 127, 187], R: [229, 50, 45],
};
export const colourOf = (id) => COLOURS[id];

export const PIXELS = 60; // per square, on the flat board

function flatBoard(cv, markers, edge) {
  const size = (6 + 2 * edge) * PIXELS;
  const board = new cv.Mat(size, size, cv.CV_8UC4, new cv.Scalar(236, 228, 212, 255));
  const box = (x, y, w, h, c) => cv.rectangle(board,
    new cv.Point(Math.round((x + edge) * PIXELS), Math.round((y + edge) * PIXELS)),
    new cv.Point(Math.round((x + w + edge) * PIXELS) - 1, Math.round((y + h + edge) * PIXELS) - 1),
    new cv.Scalar(...c, 255), -1);
  for (let i = 0; i <= 6; i++) {
    box(i - 0.015, 0, 0.03, 6, [150, 145, 135]);
    box(0, i - 0.015, 6, 0.03, [150, 145, 135]);
  }
  for (const [id, [[x, y], [right]]] of Object.entries(markers)) {
    const cell = (right - x) / 6;
    box(x - 0.1, y - 0.1, right - x + 0.2, right - x + 0.2, [255, 255, 255]);
    box(x, y, right - x, right - x, [10, 10, 10]);
    [...BITS[id]].forEach((bit, i) => {
      if (bit === "1") box(x + cell * (1 + (i % 4)), y + cell * (1 + Math.floor(i / 4)), cell, cell, [255, 255, 255]);
    });
  }
  return board;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => a.map((v) => v / Math.hypot(...a));

/**
 * angle: 90 is straight above. around: where the camera stands, 0 is the
 * bottom side. away: distance in squares. zoom: the lens, as focal length
 * divided by the longer side of the whole 16:9 frame, of which the photo is
 * the middle. spin: the phone turned in the hand, in degrees. edge: how far
 * the board goes on around the grid. ground: a picture to use in place of the
 * board, PIXELS per square and `edge` squares wider than the grid, which has
 * the size `shape`.
 */
export function takePhoto(cv, {
  cars = [], angle = 80, around = 0, away = 17, zoom = 0.8, height = 0.4,
  width = 540, tall = 675, blur = 0, markers = PRINTED_MARKERS, hide = [], spin = 0, light = 1, edge = 1, ground = null,
  shape = { rows: 6, cols: 6 },
}) {
  const [cx, cy] = [shape.cols / 2, shape.rows / 2];
  const rad = (d) => (d * Math.PI) / 180;
  const [e, a, s] = [rad(Math.min(angle, 89.9)), rad(around), rad(spin)];
  const eye = [cx + away * Math.sin(a) * Math.cos(e), cy + away * Math.cos(a) * Math.cos(e), away * Math.sin(e)];
  const look = unit([cx - eye[0], cy - eye[1], -eye[2]]);
  // x is right, y is down and z is up, which is a left-handed system.
  let right = unit(cross(look, [0, 0, 1])).map((v) => -v);
  let down = cross(look, right).map((v) => -v);
  if (down[2] > 0) down = down.map((v) => -v);
  [right, down] = [
    right.map((v, i) => v * Math.cos(s) + down[i] * Math.sin(s)),
    down.map((v, i) => v * Math.cos(s) - right[i] * Math.sin(s)),
  ];
  const longSide = (Math.min(width, tall) * 16) / 9;
  const focal = zoom * longSide;
  const dot = (u, v) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
  const see = ([x, y, z]) => {
    const p = [x - eye[0], y - eye[1], z - eye[2]];
    const depth = dot(p, look);
    return [width / 2 + (focal * dot(p, right)) / depth, tall / 2 + (focal * dot(p, down)) / depth];
  };

  const visible = Object.fromEntries(Object.entries(markers).filter(([id]) => !hide.includes(Number(id))));
  const board = ground ?? flatBoard(cv, visible, edge);
  const photo = new cv.Mat(tall, width, cv.CV_8UC4, new cv.Scalar(104, 98, 92, 255));
  const [right_, bottom] = [shape.cols + edge, shape.rows + edge];
  const corners = [[-edge, -edge], [right_, -edge], [right_, bottom], [-edge, bottom]];
  const from = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap(([x, y]) => [(x + edge) * PIXELS, (y + edge) * PIXELS]));
  const to = cv.matFromArray(4, 1, cv.CV_32FC2, corners.flatMap(([x, y]) => see([x, y, 0])));
  const map = cv.getPerspectiveTransform(from, to);
  cv.warpPerspective(board, photo, map, new cv.Size(width, tall), cv.INTER_AREA,
    cv.BORDER_TRANSPARENT, new cv.Scalar());

  const fill = (points, colour) => {
    const mat = cv.matFromArray(points.length, 1, cv.CV_32SC2, points.flatMap((p) => see(p).map(Math.round)));
    cv.fillConvexPoly(photo, mat, new cv.Scalar(...colour, 255), cv.LINE_AA);
    mat.delete();
  };
  const boxes = cars.map((car) => {
    const x = car.col + 0.09;
    const y = car.row + 0.09;
    return { car, x, y, X: car.col + (car.horizontal ? car.len : 1) - 0.09, Y: car.row + (car.horizontal ? 1 : car.len) - 0.09 };
  }).sort((p, q) => Math.hypot((q.x + q.X) / 2 - eye[0], (q.y + q.Y) / 2 - eye[1]) -
    Math.hypot((p.x + p.X) / 2 - eye[0], (p.y + p.Y) / 2 - eye[1]));
  for (const { car, x, y, X, Y } of boxes) {
    const colour = COLOURS[car.id];
    const side = colour.map((v) => v * 0.6);
    const wall = (p, q) => fill([[...p, 0], [...q, 0], [...q, height], [...p, height]], side);
    if (eye[1] > Y) wall([x, Y], [X, Y]);
    if (eye[1] < y) wall([x, y], [X, y]);
    if (eye[0] > X) wall([X, y], [X, Y]);
    if (eye[0] < x) wall([x, y], [x, Y]);
    fill([[x, y, height], [X, y, height], [X, Y, height], [x, Y, height]], colour);
  }
  if (blur > 0) cv.GaussianBlur(photo, photo, new cv.Size(0, 0), blur);

  const data = new Uint8ClampedArray(photo.data);
  if (light !== 1) for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] *= light;
  for (const mat of [photo, from, to, map]) mat.delete();
  if (!ground) board.delete();
  // The way up, as the camera sees it: x right, y down, z away from it.
  const up = [right[2], down[2], look[2]];
  return { data, width, height: tall, longSide, see, up };
}
