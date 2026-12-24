// Finds the shortest solution with breadth-first search (BFS).
// No browser features here, so the tests run in Node.

import { SIZE, ESCAPING } from "./grid.js";

/**
 * Returns { status: "solved", moves } with the fewest possible moves, or
 * { status: "unsolvable" }. One move slides one car any distance.
 *
 * Expects cars that passed parseGrid without problems.
 *
 * A car never leaves its own row or column, so a whole layout is described by
 * one number per car: its column if horizontal, its row if vertical. Those
 * numbers are packed into a single integer, one base-6 digit per car, which
 * makes "have we seen this layout?" a fast Map lookup.
 */
export function solve(cars) {
  const target = cars.findIndex((car) => car.id === ESCAPING);
  if (target === -1 || !cars[target].horizontal) {
    throw new Error("solve() needs a horizontal escaping car");
  }

  const count = cars.length;
  const weight = cars.map((_, i) => SIZE ** i);
  const lane = cars.map((car) => (car.horizontal ? car.row : car.col));
  const start = cars.map((car) => (car.horizontal ? car.col : car.row));
  const goal = SIZE - cars[target].len;

  const cellAt = (i, along) =>
    cars[i].horizontal ? lane[i] * SIZE + along : along * SIZE + lane[i];

  // Every layout found, in the order it was found. `from` points to the
  // layout before it, so the solution can be read backwards at the end.
  const startKey = start.reduce((key, at, i) => key + at * weight[i], 0);
  const keys = [startKey];
  const from = [-1];
  const movedCar = [-1];
  const movedBy = [0];
  const seen = new Set(keys);

  const at = new Array(count);
  const board = new Uint8Array(SIZE * SIZE);

  for (let current = 0; current < keys.length; current++) {
    const key = keys[current];
    for (let i = 0, rest = key; i < count; i++) {
      at[i] = rest % SIZE;
      rest = (rest - at[i]) / SIZE;
    }

    if (at[target] === goal) {
      return { status: "solved", moves: readMoves(current) };
    }

    board.fill(0);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < cars[i].len; j++) board[cellAt(i, at[i] + j)] = 1;
    }

    for (let i = 0; i < count; i++) {
      // Slide left or up, one cell at a time, until something is in the way.
      for (let to = at[i] - 1; to >= 0 && !board[cellAt(i, to)]; to--) {
        visit(current, key, i, to - at[i]);
      }
      // Slide right or down.
      const last = at[i] + cars[i].len - 1;
      for (let to = last + 1; to < SIZE && !board[cellAt(i, to)]; to++) {
        visit(current, key, i, to - last);
      }
    }
  }
  return { status: "unsolvable" };

  function visit(current, key, car, delta) {
    const next = key + delta * weight[car];
    if (seen.has(next)) return;
    seen.add(next);
    keys.push(next);
    from.push(current);
    movedCar.push(car);
    movedBy.push(delta);
  }

  function readMoves(index) {
    const moves = [];
    for (let i = index; from[i] !== -1; i = from[i]) {
      moves.push({ id: cars[movedCar[i]].id, delta: movedBy[i] });
    }
    return moves.reverse();
  }
}
