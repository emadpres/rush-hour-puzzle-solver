// Notices what happens on the real board, from cars that are read again and
// again in the live picture. No browser features here.
//
// Hands get in the way all the time, and a car that is being pushed is in
// between two squares. So a change only counts when the same thing is seen
// clearly for a while.

import { STANDARD, ESCAPING, applyMove, isSolved } from "./grid.js";

const CALM = 500; // milliseconds a move must be seen the same way
const SURE = 2500; // the same for anything stranger than one move

const placeOf = (car) => `${car.horizontal ? "h" : "v"}${car.len} ${car.row} ${car.col}`;
const lane = (car) => (car.horizontal ? `h${car.len} ${car.row}` : `v${car.len} ${car.col}`);

/**
 * What changed between the cars we know and the cars that are seen. The ids of
 * `seen` mean nothing. Returns one of:
 *   { type: "same" }
 *   { type: "move", move: { id, delta } }   one car moved, and it could
 *   { type: "out" }                         the red car has left the board
 *   { type: "other", cars }                 anything else that makes sense
 *   { type: "unclear" }
 */
export function compare(known, seen, shape = STANDARD) {
  const left = new Map(seen.map((car) => [placeOf(car), car]));
  const gone = known.filter((car) => !left.delete(placeOf(car)));
  const fresh = [...left.values()];
  if (gone.length === 0 && fresh.length === 0) return { type: "same" };
  if (gone.length === 1 && fresh.length === 0 && gone[0].id === ESCAPING) return { type: "out" };

  // Cars stay in their row or column, so that tells which one is which. Two
  // alike in one lane can't pass each other.
  const pairs = [];
  for (const name of new Set(gone.map(lane))) {
    const byPlace = (a, b) => a.row - b.row || a.col - b.col;
    const [before, after] = [known, seen].map((list) => list.filter((car) => lane(car) === name).sort(byPlace));
    if (before.length !== after.length) return { type: "unclear" };
    before.forEach((car, i) => pairs.push([car, after[i]]));
  }
  if (known.length !== seen.length) return { type: "unclear" };
  const moved = pairs.filter(([a, b]) => placeOf(a) !== placeOf(b));
  if (moved.length === 1) {
    const [[a, b]] = moved;
    const move = { id: a.id, delta: a.horizontal ? b.col - a.col : b.row - a.row };
    try {
      applyMove(known, move, shape);
      return { type: "move", move };
    } catch {
      // It jumped over another car, so somebody lifted it.
    }
  }
  const now = new Map(pairs.map(([a, b]) => [a.id, b]));
  return { type: "other", cars: known.map((car) => ({ ...car, ...now.get(car.id), id: car.id })) };
}

/**
 * see(reading, now) takes what readCars() gave and returns what changed, once,
 * or null. After that, tell it with know() what the board is now.
 */
export function createWatcher(cars, shape = STANDARD) {
  let known = cars;
  let last = null; // { key, since, times }
  let good = -Infinity; // when the board last looked like we think it is
  let started = null;

  return {
    know(next) {
      known = next;
      last = null;
      started = null;
    },
    /** How long the board has not looked like we think it is. */
    puzzled: (now) => (started === null ? 0 : now - Math.max(good, started)),
    /** Whether it was seen the way we think it is. */
    agrees: () => good > -Infinity,
    see({ cars: seen, doubtful, unsure }, now) {
      started ??= now;
      // A hand over the board, or a car between two squares.
      if (unsure || doubtful.length > 0) {
        last = null;
        return null;
      }
      const key = seen.map(placeOf).sort().join("|");
      if (last?.key !== key) {
        last = { key, since: now, times: 1 };
        return null;
      }
      last.times++;
      const change = compare(known, seen, shape);
      if (change.type === "same") good = now;
      if (change.type === "same" || change.type === "unclear") return null;
      const wait = change.type === "move" ? CALM : SURE;
      if (last.times < 3 || now - last.since < wait) return null;
      last = null;
      // Without the red car the game must have been won, or it was picked up.
      if (change.type === "out") {
        const red = known.find((car) => car.id === ESCAPING);
        const cleared = red && isSolved(known.map((car) =>
          (car === red ? { ...car, col: shape.cols - car.len } : car)), shape) && pathIsFree(known, red, shape);
        return cleared ? change : null;
      }
      return change;
    },
  };
}

function pathIsFree(cars, red, shape) {
  try {
    const delta = shape.cols - red.len - red.col;
    if (delta > 0) applyMove(cars, { id: red.id, delta }, shape);
    return true;
  } catch {
    return false;
  }
}
