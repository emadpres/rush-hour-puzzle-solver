// Decides what to tell the person holding the phone, and when to take the
// photo. No browser features here.

import { t } from "./i18n.js";

/** The least steep camera angle that still reads well, for this car height. */
export function angleLimit(height) {
  if (height <= 0.45) return 55;
  return height <= 0.65 ? 65 : 78;
}

export const ADVICE = {
  search: t("Point the camera at the board."),
  partial: t("Show all four corners of the board."),
  closer: t("Come a little closer."),
  higher: t("Hold the phone higher, above the board."),
  steady: t("Hold still."),
  ready: t("Perfect, hold still…"),
};

const HOLD = 500; // milliseconds a view must stay good before the photo
const CRISP = 0.45; // see crispness in vision.js; lower is clearly blurred
const SMALLEST = 0.42; // side of the grid, as part of the picture's width
const MOVED = 0.03; // of the grid's side, between two looks

/**
 * options: {
 *   limit    smallest angle, see angleLimit
 *   strict   all 4 markers needed, angle ignored: for "Match printed markers"
 * }
 * update(view, now) takes what vision.look returned, plus `shape`, the
 * picture's height divided by its width. It returns { code, good, capture }:
 * `good` goes from 0 to 1 while the view stays good.
 */
export function createGuide({ limit = 55, strict = false } = {}) {
  let last = null; // marker positions in the look before
  let goodSince = null;
  let highEnough = false;
  let shown = "search";
  let pending = null;

  function judge(view) {
    const ids = Object.keys(view.found);
    if (ids.length === 0) return "search";
    if (ids.length < (strict ? 4 : 3)) return "partial";

    const flat = ([x, y]) => [x, y * view.shape]; // same scale both ways
    const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const grid = view.grid?.map(flat);
    if (!grid) return "partial";
    // Everything on the grid must be inside the picture.
    if (view.grid.some(([x, y]) => x < 0.005 || x > 0.995 || y < 0.005 || y > 0.995)) return "partial";

    const side = Math.min(...grid.map((corner, i) => far(corner, grid[(i + 1) % 4])));
    const longest = Math.max(...grid.map((corner, i) => far(corner, grid[(i + 1) % 4])));
    if (longest < SMALLEST) return "closer";

    if (!strict) {
      // A little slack once it is high enough, so the advice doesn't flicker.
      highEnough = view.angle >= limit - (highEnough ? 2 : 0);
      if (!highEnough) return "higher";
    }

    const before = last;
    last = view.found;
    const moved = !before || ids.some((id) => before[id] &&
      view.found[id].some((c, i) => far(flat(c), flat(before[id][i])) > MOVED * side));
    if (moved || view.crisp < CRISP) return "steady";
    return "ready";
  }

  return {
    update(view, now) {
      const code = judge(view);
      if (code !== "ready") goodSince = null;
      else goodSince ??= now;
      const held = goodSince === null ? 0 : now - goodSince;

      // Say something new only after seeing it twice. Good news comes at once.
      if (code === shown || code === "ready" || code === pending) {
        shown = code;
        pending = null;
      } else {
        pending = code;
      }
      return { code: shown, good: Math.min(1, held / HOLD), capture: held >= HOLD };
    },
  };
}
