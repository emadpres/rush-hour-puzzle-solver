// Finds the shortest solution with breadth-first search (BFS).
// No browser features here, so the tests run in Node.

import { STANDARD, ESCAPING, carCells } from "./grid.js";

// No 6 x 6 board has more layouts than this: the richest one has 541,934. Big
// boards with few cars can have many millions, so there it gives up earlier.
const mostLayouts = ({ rows, cols }) => (rows * cols > 42 ? 250000 : 600000);

/**
 * Returns { status: "solved", moves } with the fewest possible moves, or
 * { status: "unsolvable" }. One move slides one car any distance.
 *
 * A big board can have too many layouts to look at all of them. Then the moves
 * still lead out, but there may be a shorter way, or the answer is
 * { status: "too-big" }.
 *
 * Expects cars that passed parseGrid without problems.
 */
export function solve(cars, shape = STANDARD) {
  const target = cars.findIndex((car) => car.id === ESCAPING);
  if (target === -1 || !cars[target].horizontal) {
    throw new Error("solve() needs a horizontal escaping car");
  }
  if (isWalledIn(cars, cars[target], shape)) return { status: "unsolvable" };
  const everything = search(cars, cars.map((_, i) => i), target, shape);
  if (everything.status === "unsolvable") return { status: "unsolvable" };
  if (everything.status === "solved") return everything;

  // Start with the red car alone, while all others stand still. As long as
  // that isn't enough, the cars that were in the way may move too.
  let moving = [target];
  for (;;) {
    const answer = search(cars, moving, target, shape);
    if (answer.status === "solved") return answer;
    if (answer.status === "too-big") break;
    if (answer.inTheWay.size === 0) return { status: "unsolvable" };
    moving = [...moving, ...answer.inTheWay];
  }
  // Last, look at the layouts first that seem to be nearest to the exit.
  return search(cars, moving, target, shape, { hurry: true });
}

/** True when a row or column is so full that the red car can never pass. */
function isWalledIn(cars, red, { rows, cols }) {
  if (cars.some((car) => car.horizontal && car.row === red.row && car.col > red.col)) return true;
  for (let col = red.col + red.len; col < cols; col++) {
    const lane = cars.filter((car) => !car.horizontal && car.col === col).sort((a, b) => a.row - b.row);
    const all = lane.reduce((sum, car) => sum + car.len, 0);
    // The first few cars above the red car's row, all others below it.
    let above = 0;
    const fits = () => above <= red.row && all - above <= rows - red.row - 1;
    if (!fits() && !lane.some((car) => { above += car.len; return fits(); })) return true;
  }
  return false;
}

/**
 * The shortest solution as a list of moves, or null when there is none, or none
 * was found among the first `most` layouts. For making puzzles.
 */
export function quickSolution(cars, shape, most) {
  const target = cars.findIndex((car) => car.id === ESCAPING);
  if (isWalledIn(cars, cars[target], shape)) return null;
  return search(cars, cars.map((_, i) => i), target, shape, { most }).moves ?? null;
}

/**
 * Tries every layout that can be reached when only the cars in the list
 * `moving` move. `inTheWay` in the answer has the others that stopped them.
 * It goes through the layouts in the order they were found, which gives the
 * fewest moves, or with `hurry` takes the most promising ones first.
 *
 * A car never leaves its own row or column, so a whole layout is described by
 * one number per car: its column if horizontal, its row if vertical. Those
 * numbers are packed into a single integer, one digit per car, which
 * makes "have we seen this layout?" a fast Map lookup.
 */
function search(cars, moving, target, shape, { hurry = false, most = mostLayouts(shape) } = {}) {
  const { rows, cols } = shape;
  const count = moving.length;
  const base = Math.max(rows, cols);
  if (base ** count > Number.MAX_SAFE_INTEGER) return { status: "too-big" };
  const mine = moving.map((i) => cars[i]);
  const red = moving.indexOf(target);
  const weight = mine.map((_, i) => base ** i);
  const end = mine.map((car) => (car.horizontal ? cols : rows)); // of its lane
  const lane = mine.map((car) => (car.horizontal ? car.row : car.col));
  const start = mine.map((car) => (car.horizontal ? car.col : car.row));
  const goal = cols - mine[red].len;

  const cellAt = (i, along) =>
    mine[i].horizontal ? lane[i] * cols + along : along * cols + lane[i];

  // The cars that stand still: their number in `cars` plus 2, else 0.
  const still = new Uint8Array(rows * cols);
  cars.forEach((car, n) => {
    if (moving.includes(n)) return;
    for (const [row, col] of carCells(car)) still[row * cols + col] = n + 2;
  });
  const inTheWay = new Set();

  // Every layout found, in the order it was found. `from` points to the
  // layout before it, so the solution can be read backwards at the end.
  const startKey = start.reduce((key, at, i) => key + at * weight[i], 0);
  const keys = [startKey];
  const from = [-1];
  const movedCar = [-1];
  const movedBy = [0];
  const seen = new Set(keys);

  const at = new Array(count);
  const board = new Uint8Array(rows * cols);

  // Only for `hurry`: layouts to look at, by how much work they seem to be.
  const waiting = [[0]];
  let least = 0;
  const depth = [0];
  function promising() {
    while (least < waiting.length && !waiting[least]?.length) least++;
    return waiting[least]?.pop() ?? keys.length;
  }

  for (let n = 0; ; n++) {
    const current = hurry ? promising() : n;
    if (current >= keys.length) break;
    const key = keys[current];
    for (let i = 0, rest = key; i < count; i++) {
      at[i] = rest % base;
      rest = (rest - at[i]) / base;
    }

    if (at[red] === goal) {
      return { status: "solved", moves: readMoves(current) };
    }
    if (keys.length > most) return { status: "too-big" };

    board.set(still);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < mine[i].len; j++) board[cellAt(i, at[i] + j)] = 1;
    }

    for (let i = 0; i < count; i++) {
      // Slide left or up, one cell at a time, until something is in the way.
      let to = at[i] - 1;
      for (; to >= 0 && !board[cellAt(i, to)]; to--) visit(current, key, i, to - at[i]);
      if (to >= 0) meet(board[cellAt(i, to)]);
      // Slide right or down.
      const last = at[i] + mine[i].len - 1;
      for (to = last + 1; to < end[i] && !board[cellAt(i, to)]; to++) visit(current, key, i, to - last);
      if (to < end[i]) meet(board[cellAt(i, to)]);
    }
  }
  return { status: "unsolvable", inTheWay };

  function meet(what) {
    if (what > 1) inTheWay.add(what - 2);
  }

  function visit(current, key, car, delta) {
    const next = key + delta * weight[car];
    if (seen.has(next)) return;
    seen.add(next);
    keys.push(next);
    from.push(current);
    movedCar.push(car);
    movedBy.push(delta);
    if (!hurry) return;
    depth.push(depth[current] + 1);
    at[car] += delta;
    const work = Math.min(400, depth[current] + 1 + 4 * toDo());
    at[car] -= delta;
    (waiting[work] ??= []).push(keys.length - 1);
    least = Math.min(least, work);
  }

  /** About how many moves it takes to clear the way for the red car. */
  function toDo() {
    let sum = 0;
    for (let i = 0; i < count; i++) {
      const { len, horizontal } = mine[i];
      const row = mine[red].row;
      if (horizontal || lane[i] < at[red] + mine[red].len || at[i] > row || at[i] + len <= row) continue;
      // It can go up or down. Cars that are in the way there must go first.
      const up = row - len < 0 ? 9 : others(i, row - len, at[i]);
      const down = row + len >= rows ? 9 : others(i, at[i] + len, row + len + 1);
      sum += 1 + Math.min(up, down);
    }
    return sum;
  }

  function others(i, from, to) {
    let sum = 0;
    for (let along = from; along < to; along++) if (board[cellAt(i, along)]) sum++;
    return sum;
  }

  function readMoves(index) {
    const moves = [];
    for (let i = index; from[i] !== -1; i = from[i]) {
      moves.push({ id: mine[movedCar[i]].id, delta: movedBy[i] });
    }
    return moves.reverse();
  }
}
