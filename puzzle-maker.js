// Keeps a few puzzles of every level ready, and makes new ones in the
// background, so a new puzzle appears at once.

import { LEVELS } from "./generator.js";
import { STARTERS } from "./starters.js";
import { parseGrid, sameShape, shapeOf, toShape, STANDARD } from "./grid.js";
import { createWorker } from "./worker-client.js";
import { load, save } from "./store.js";

const READY = 5; // puzzles per level
const SEARCH = 15000; // longest search for one puzzle, in milliseconds

export function createPuzzleMaker(settings) {
  const run = createWorker();
  const listeners = new Set();
  let ready = load("ready", null) ?? structuredClone(STARTERS);
  let wanted = "easy"; // filled first
  let impossible = new Set(); // levels these cars can't make
  let working = false;
  let round = 0; // changes when the list of cars or the board changes
  const shape = () => toShape(settings.get().board.shape);

  for (const { id } of LEVELS) ready[id] ??= [];

  /** Can this puzzle be built with the cars and the board in Settings? */
  function fits(puzzle) {
    if (!sameShape(shapeOf(puzzle.grid), shape())) return false;
    const owned = new Map(settings.get().cars.map((car) => [car.id, car.len]));
    return parseGrid(puzzle.grid).cars.every((car) => owned.get(car.id) === car.len);
  }

  const missing = (id) => READY - ready[id].length;

  async function fill() {
    if (working || document.hidden) return;
    const level = [wanted, ...LEVELS.map((entry) => entry.id)]
      .filter((id) => !impossible.has(id) && missing(id) > 0)
      .sort((a, b) => (b === wanted) - (a === wanted) || missing(b) - missing(a))[0];
    if (!level) return;

    working = true;
    const thisRound = round;
    let puzzles = [];
    try {
      puzzles = await run({ type: "make", owned: settings.get().cars, level, ms: SEARCH, shape: shape() });
    } catch {
      // Treated like a search that found nothing.
    }
    working = false;
    if (thisRound === round) {
      if (!puzzles.some((puzzle) => puzzle.level === level) && ready[level].length === 0) {
        impossible.add(level);
      }
      for (const { cars, ...puzzle } of puzzles) {
        if (missing(puzzle.level) > 0) ready[puzzle.level].push(puzzle);
      }
      save("ready", ready);
      for (const listener of listeners) listener();
    }
    setTimeout(fill, 150);
  }

  function tidyReady() {
    for (const { id } of LEVELS) ready[id] = ready[id].filter(fits);
    const empty = LEVELS.every(({ id }) => ready[id].length === 0);
    if (empty && sameShape(shape(), STANDARD)) {
      for (const { id } of LEVELS) ready[id] = STARTERS[id].filter(fits);
    }
    save("ready", ready);
  }

  tidyReady();
  setTimeout(fill, 1500); // let the app start first
  document.addEventListener("visibilitychange", fill);

  return {
    fits,
    /** A new puzzle, or null while none is ready. */
    take(level) {
      wanted = level;
      const puzzle = ready[level].shift() ?? null;
      save("ready", ready);
      fill();
      return puzzle;
    },
    isImpossible: (level) => impossible.has(level),
    /** Call this after the cars or the board in Settings changed. */
    changed() {
      round++;
      impossible = new Set();
      tidyReady();
      fill();
    },
    onReady: (listener) => listeners.add(listener),
  };
}
