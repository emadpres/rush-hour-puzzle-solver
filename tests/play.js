// A filmed game on a drawn board: a hand comes in, pushes a paper car, and goes
// away again, while the camera moves a little all the time.

import { applyMove, STANDARD } from "../grid.js";
import { takePhoto } from "./scene.js";
import { drawBoard, EDGE } from "./drawing.js";
import { randomNumbers } from "./boards.js";

const PUSH = 1.6; // seconds a hand is there

/**
 * script: [{ at: seconds, move: { id, delta } }]. frame(t) gives
 * { photo, cars, hand }: `cars` as they stand at that time, with the pushed one
 * in between. Call end() afterwards.
 */
export function filmGame(cv, {
  cars, script, seed = 5, board = {}, camera = () => ({}), width = 432, tall = 670, shape = STANDARD,
}) {
  const noise = randomNumbers(seed + 1);
  let drawn = { key: null, ground: null, grid: null };

  function groundFor(now) {
    const key = JSON.stringify(now);
    if (drawn.key !== key) {
      drawn.ground?.delete();
      drawn = { key, ...drawBoard(cv, randomNumbers(seed), { corners: null, ...board, shape, cars: now }) };
    }
    return drawn;
  }

  return {
    frame(t) {
      let now = cars;
      let hand = null;
      for (const { at, move } of script) {
        if (t < at) break;
        const part = Math.min(1, Math.max(0, (t - at - 0.4) / (PUSH - 0.8)));
        const before = now.find((car) => car.id === move.id);
        const way = Math.round(part * 40) / 40 * move.delta;
        const pushed = before.horizontal ? { ...before, col: before.col + way } : { ...before, row: before.row + way };
        now = part >= 1 ? applyMove(now, move, shape) : now.map((car) => (car === before ? pushed : car));
        if (t < at + PUSH) {
          const come = Math.min(1, (t - at) / 0.4, (at + PUSH - t) / 0.4);
          hand = [pushed.col + (pushed.horizontal ? pushed.len / 2 : 0.5),
            pushed.row + (pushed.horizontal ? 0.5 : pushed.len / 2) + (1 - come) * 9];
        }
      }
      const { ground, grid } = groundFor(now);
      const photo = takePhoto(cv, {
        ground, edge: EDGE, shape, width, tall, blur: 0.4, away: width > tall ? 16 : 14.5,
        angle: 60 + 6 * Math.sin(t * 0.5) + 0.3 * Math.sin(t * 11),
        around: 12 * Math.sin(t * 0.37) + 0.3 * Math.sin(t * 13), spin: 3 * Math.sin(t * 0.6), ...camera(t),
      });
      const { data } = photo;
      if (hand) {
        // A fingertip on the car and an arm that comes from the near side.
        const spot = (x, y) => photo.see([x, y, 0]);
        const [tip, wrist] = [spot(hand[0], hand[1]), spot(hand[0] + 0.8, 12)];
        const thick = Math.hypot(spot(1, 3)[0] - spot(0, 3)[0], spot(1, 3)[1] - spot(0, 3)[1]);
        const [dx, dy] = [wrist[0] - tip[0], wrist[1] - tip[1]];
        for (let y = 0; y < tall; y++) {
          for (let x = 0; x < width; x++) {
            const u = Math.max(0, Math.min(1, ((x - tip[0]) * dx + (y - tip[1]) * dy) / (dx * dx + dy * dy)));
            const off = Math.hypot(x - tip[0] - u * dx, y - tip[1] - u * dy);
            if (off > thick * (0.32 + Math.min(0.75, u * 2.2))) continue;
            const i = (y * width + x) * 4;
            const shade = 1 - 0.25 * (off / thick);
            [data[i], data[i + 1], data[i + 2]] = [214 * shade, 160 * shade, 132 * shade];
          }
        }
      }
      for (let i = 0; i < data.length; i++) if (i % 4 !== 3) data[i] += (noise() + noise() - 1) * 10;
      return { photo, cars: now, hand: hand !== null, grid };
    },
    end() {
      drawn.ground?.delete();
      drawn = { key: null, ground: null, grid: null };
    },
  };
}
