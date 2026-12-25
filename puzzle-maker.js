// Keeps a few puzzles of every level ready, and makes new ones in the
// background, so a new puzzle appears at once.

import { LEVELS } from "./generator.js";
import { STARTERS } from "./starters.js";
import { parseGrid, sameShape, shapeOf, toShape, STANDARD, ESCAPING } from "./grid.js";
import { createWorker } from "./worker-client.js";
import { load, save } from "./store.js";

const READY = 5; // puzzles per level
const SEARCH = 15000; // longest search for one puzzle, in milliseconds
const TRIES = 3; // on a big board: that many searches without a puzzle, then it says so
const BIG = 49; // squares
const SMALL = 30; // squares: such a board is searched through quickly
const SIZES = 5; // boards of that many sizes are remembered
export const MANY_TRUCKS = 12; // fill even a big board

/** `cars` with more trucks, so that a big board is less empty. */
export function withMoreTrucks(cars) {
  let missing = MANY_TRUCKS - cars.filter((car) => car.len === 3).length;
  return cars.map((car) => (car.id !== ESCAPING && car.len === 2 && missing-- > 0 ? { ...car, len: 3 } : car));
}

export function createPuzzleMaker(settings) {
  const run = createWorker();
  const listeners = new Set();
  const shape = () => toShape(settings.get().board.shape);
  const nameOf = ({ rows, cols, exit }) => `${rows}x${cols}x${exit}`;
  const usable = (stock) => Array.isArray(stock) && stock.every(({ size, levels }) => size && levels);
  let stock = load("puzzles", null); // [{ size, levels, started }], the last used first
  if (!usable(stock)) stock = [];
  let wanted = "easy"; // filled first
  let working = null; // the level that is being searched
  let failed = {}; // level -> searches without a puzzle, for these cars and size
  let round = 0; // changes when the list of cars or the board changes

  /** The puzzles that are ready for this size: level -> list. */
  function ready() {
    const size = nameOf(shape());
    let own = stock.find((entry) => entry.size === size);
    if (!own) {
      own = { size, levels: {} };
      for (const { id } of LEVELS) own.levels[id] = [];
    }
    // The first ones for the usual board come with the app.
    if (size === nameOf(STANDARD) && !own.started && LEVELS.every(({ id }) => own.levels[id].length === 0)) {
      own.started = true;
      for (const { id } of LEVELS) own.levels[id] = structuredClone(STARTERS[id]).filter(fits);
    }
    if (stock[0] !== own) stock = [own, ...stock.filter((entry) => entry !== own)].slice(0, SIZES);
    return own.levels;
  }
  const keep = () => save("puzzles", stock);

  /** Can this puzzle be built with the cars in Settings? */
  function fitsCars(puzzle) {
    const owned = new Map(settings.get().cars.map((car) => [car.id, car.len]));
    return parseGrid(puzzle.grid).cars.every((car) => owned.get(car.id) === car.len);
  }
  const fits = (puzzle) => sameShape(shapeOf(puzzle.grid), shape()) && fitsCars(puzzle);

  const missing = (id) => READY - ready()[id].length;
  const squares = () => shape().rows * shape().cols;
  const isSmall = () => squares() < SMALL;
  const isImpossible = (id) => (failed[id] ?? 0) >= (squares() > BIG ? TRIES : 1);

  async function fill() {
    if (working || document.hidden) return;
    // One failed search is enough for a level that nobody is waiting for.
    const level = LEVELS.map((entry) => entry.id)
      .filter((id) => !isImpossible(id) && missing(id) > 0 && (id === wanted || !failed[id]))
      .sort((a, b) => (b === wanted) - (a === wanted) || missing(b) - missing(a))[0];
    if (!level) return;

    working = level;
    const thisRound = round;
    let puzzles = null;
    try {
      puzzles = await run({
        type: "make", owned: settings.get().cars, level, ms: isSmall() ? SEARCH / 4 : SEARCH, shape: shape(),
      });
    } catch {
      // Cancelled, or treated like a search that found nothing.
      if (!cancelled) puzzles = [];
    }
    working = null;
    cancelled = false;
    if (puzzles && thisRound === round) {
      if (!puzzles.some((puzzle) => puzzle.level === level) && ready()[level].length === 0) {
        failed[level] = (failed[level] ?? 0) + 1;
      }
      for (const { cars, ...puzzle } of puzzles) {
        if (missing(puzzle.level) > 0) ready()[puzzle.level].push(puzzle);
      }
      keep();
      for (const listener of listeners) listener();
    }
    setTimeout(fill, puzzles ? 150 : 0);
  }

  let cancelled = false;
  function cancel() {
    if (!working || cancelled) return;
    cancelled = true;
    run.cancel();
  }

  setTimeout(fill, 1500); // let the app start first
  document.addEventListener("visibilitychange", fill);

  return {
    fits,
    /** A new puzzle, or null while none is ready. */
    take(level) {
      wanted = level;
      const puzzle = ready()[level].shift() ?? null;
      keep();
      // Don't let somebody wait for a level that nobody asked for.
      if (!puzzle && !isImpossible(level) && working !== level) cancel();
      fill();
      return puzzle;
    },
    isImpossible,
    isSmall,
    /** Whether it has searched for this level for a while already. */
    isTaking: (level) => (failed[level] ?? 0) > 0,
    tryAgain(level) {
      delete failed[level];
      fill();
    },
    /** Call this after the cars or the board in Settings changed. */
    changed() {
      round++;
      failed = {};
      for (const { levels } of stock) {
        for (const { id } of LEVELS) levels[id] = (levels[id] ?? []).filter(fitsCars);
      }
      keep();
      cancel();
      fill();
    },
    onReady: (listener) => listeners.add(listener),
  };
}
