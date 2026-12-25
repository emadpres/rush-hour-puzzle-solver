// The state of one puzzle being played. No browser features here.
//
// Game: {
//   shape,      how big the board is, see grid.js
//   start,      cars at the beginning
//   cars,       cars now
//   plan,       moves still to go, or null when they must be worked out again
//   hint,       0 = nothing shown, 1 = which car, 2 = where to, 3 = move shown
//   past,       earlier states, for Undo
//   hintsUsed,  how many moves needed a hint
//   solution,   the shortest solution from the start
// }

import { applyMove, isSolved, ESCAPING, STANDARD } from "./grid.js";
import { nameOf } from "./palette.js";
import { t, count } from "./i18n.js";

export const MAX_HINT = 3;

export function newGame(cars, moves, shape = STANDARD) {
  return {
    shape, start: cars, solution: moves, cars, plan: moves, hint: 0, past: [], hintsUsed: 0,
  };
}

/** Shows a little more about the next move. */
export function moreHelp(game) {
  if (!game.plan?.length || game.hint === MAX_HINT) return game;
  return {
    ...game,
    hint: game.hint + 1,
    hintsUsed: game.hintsUsed + (game.hint === 0 ? 1 : 0),
  };
}

/**
 * Makes a move. If it is the planned one, the plan continues. Any other move
 * is fine too, but then `plan` becomes null and the solver has to run again.
 */
export function makeMove(game, move) {
  const cars = applyMove(game.cars, move, game.shape);
  const next = game.plan?.[0];
  const planned = next && next.id === move.id && next.delta === move.delta;
  return {
    ...game,
    cars,
    plan: isSolved(cars, game.shape) ? [] : planned ? game.plan.slice(1) : null,
    hint: 0,
    past: [...game.past, { cars: game.cars, plan: game.plan }],
  };
}

export function undoMove(game) {
  const before = game.past.at(-1);
  if (!before) return game;
  return { ...game, ...before, hint: 0, past: game.past.slice(0, -1) };
}

/** Starts the same puzzle from the beginning. */
export function restart(game) {
  return newGame(game.start, game.solution, game.shape);
}

export function directionOf(car, delta) {
  if (car.horizontal) return delta < 0 ? "left" : "right";
  return delta < 0 ? "up" : "down";
}

const ROWS = [t("first row"), t("second row"), t("third row"), t("fourth row"), t("fifth row"),
  t("sixth row"), t("seventh row"), t("eighth row"), t("ninth row")];
const COLUMNS = [t("first column"), t("second column"), t("third column"), t("fourth column"), t("fifth column"),
  t("sixth column"), t("seventh column"), t("eighth column"), t("ninth column")];
const nameLine = (names, i, count, first, last) => (i === 0 ? first : i === count - 1 ? last : names[i]);

/**
 * How to call a car in a sentence. `plain` is for cars without colours, like
 * white paper: then its length and place must do, "short car in the top row".
 */
export function callCar(car, cars, plain = false, { rows, cols } = STANDARD) {
  if (!plain) return nameOf(car);
  const line = (c) => (c.horizontal ? c.row : c.col);
  const place = car.horizontal ? nameLine(ROWS, car.row, rows, t("top row"), t("bottom row"))
    : nameLine(COLUMNS, car.col, cols, t("left column"), t("right column"));
  if (car.id === ESCAPING) return t("red car in the {place}", { place });
  const name = car.len === 3 ? t("long car in the {place}", { place }) : t("short car in the {place}", { place });
  // Two cars of the same length in one line: which of the two?
  const twin = cars.find((other) => other.id !== car.id && other.horizontal === car.horizontal &&
    line(other) === line(car) && other.len === car.len);
  if (!twin) return name;
  if (car.horizontal) return car.col < twin.col ? t("{name}, on the left", { name }) : t("{name}, on the right", { name });
  return car.row < twin.row ? t("{name}, at the top", { name }) : t("{name}, at the bottom", { name });
}

/** "2 squares left" */
export function howFar(car, delta) {
  const squares = count(Math.abs(delta), "square");
  return {
    left: t("{squares} left", { squares }), right: t("{squares} right", { squares }),
    up: t("{squares} up", { squares }), down: t("{squares} down", { squares }),
  }[directionOf(car, delta)];
}

/** How far a car can slide each way: { min, max } as deltas, e.g. -2 and 1. */
export function freeRange(cars, id, shape = STANDARD) {
  const reach = (step) => {
    let delta = 0;
    for (;;) {
      try {
        applyMove(cars, { id, delta: delta + step }, shape);
      } catch {
        return delta;
      }
      delta += step;
    }
  };
  return { min: reach(-1), max: reach(1) };
}

/** The next unused car, so entering a board needs fewer taps. */
export function nextUnused(ids, cars, current) {
  const used = new Set(cars.map((car) => car.id));
  const from = ids.indexOf(current) + 1;
  const order = [...ids.slice(from), ...ids.slice(0, from)];
  return order.find((id) => !used.has(id)) ?? current;
}

/**
 * The car covering two cells and everything between them, or null when they
 * are not in one line, not 2 or 3 long, or something is in the way.
 */
export function carBetween(id, [r1, c1], [r2, c2], cars) {
  const horizontal = r1 === r2;
  if (!horizontal && c1 !== c2) return null;
  const len = Math.abs(horizontal ? c1 - c2 : r1 - r2) + 1;
  if (len < 2 || len > 3) return null;
  const car = { id, row: Math.min(r1, r2), col: Math.min(c1, c2), len, horizontal };
  const covers = (other, row, col) =>
    other.horizontal
      ? row === other.row && col >= other.col && col < other.col + other.len
      : col === other.col && row >= other.row && row < other.row + other.len;
  for (let i = 0; i < len; i++) {
    const row = car.row + (horizontal ? 0 : i);
    const col = car.col + (horizontal ? i : 0);
    if (cars.some((other) => other.id !== id && covers(other, row, col))) return null;
  }
  return car;
}
