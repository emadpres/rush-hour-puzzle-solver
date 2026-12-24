// Makes new puzzles and scores how hard they are. No browser features here.
//
// The idea: scatter some cars at random, explore every layout that can be
// reached from there, and work out how far each one is from the exit. One
// random start then offers easy and hard puzzles at the same time.

import { SIZE, ESCAPING, DEFAULT_EXIT_ROW, toGrid, applyMove } from "./grid.js";

/**
 * A puzzle belongs to a level when from <= score < to and it needs at least
 * `moves` moves. `cars` is how many cars to try, fewest and most.
 */
export const LEVELS = [
  { id: "easy", name: "Easy", from: 0, to: 10, moves: 3, cars: [4, 8] },
  { id: "medium", name: "Medium", from: 10, to: 20, moves: 5, cars: [6, 11] },
  { id: "hard", name: "Hard", from: 20, to: 32, moves: 8, cars: [9, 13] },
  { id: "expert", name: "Expert", from: 32, to: Infinity, moves: 12, cars: [10, 13] },
];

/** The level of a puzzle, or null when it is tricky but too short. */
export function levelOf({ score, moves }) {
  const level = LEVELS.find((entry) => score >= entry.from && score < entry.to);
  return moves >= level.moves ? level.id : null;
}

// Very open boards take long to search and rarely make good puzzles.
const MOST_LAYOUTS = 5000;

// How many changes to a promising board may fail before starting afresh.
const PATIENCE = 40;

// ---------------------------------------------------------------- exploring

/**
 * Finds every layout reachable from these cars, and the number of moves from
 * each one to the exit. The first layout (index 0) is the one given.
 * Returns null when there are too many layouts.
 *
 * {
 *   positions[i]  one number per car: its column if horizontal, else its row
 *   next[i]       flat list of [layout, car, layout, car, ...]
 *   distance[i]   moves to the exit, or -1 when it can't be reached
 * }
 */
function explore(cars, limit) {
  const count = cars.length;
  const target = cars.findIndex((car) => car.id === ESCAPING);
  const weight = cars.map((_, i) => SIZE ** i);
  const cell = (i, along) => cars[i].horizontal
    ? cars[i].row * SIZE + along
    : along * SIZE + cars[i].col;

  const start = cars.map((car) => (car.horizontal ? car.col : car.row));
  const positions = [start];
  const keys = [start.reduce((sum, at, i) => sum + at * weight[i], 0)];
  const found = new Map([[keys[0], 0]]);
  const next = [];
  const board = new Uint8Array(SIZE * SIZE);

  for (let here = 0; here < positions.length; here++) {
    const at = positions[here];
    board.fill(0);
    for (let i = 0; i < count; i++) {
      for (let j = 0; j < cars[i].len; j++) board[cell(i, at[i] + j)] = 1;
    }
    const links = [];
    for (let i = 0; i < count; i++) {
      for (const step of [-1, 1]) {
        const edge = step < 0 ? at[i] : at[i] + cars[i].len - 1;
        for (let far = 1; ; far++) {
          const along = edge + step * far;
          if (along < 0 || along >= SIZE || board[cell(i, along)]) break;
          const key = keys[here] + step * far * weight[i];
          let there = found.get(key);
          if (there === undefined) {
            there = positions.length;
            if (there >= limit) return null;
            found.set(key, there);
            keys.push(key);
            const moved = at.slice();
            moved[i] += step * far;
            positions.push(moved);
          }
          links.push(there, i);
        }
      }
    }
    next.push(links);
  }

  // Every move can be undone, so walking back from all solved layouts at once
  // gives the distance of each layout to its nearest exit.
  const goal = SIZE - cars[target].len;
  const distance = new Int16Array(positions.length).fill(-1);
  const queue = [];
  positions.forEach((at, i) => {
    if (at[target] === goal) {
      distance[i] = 0;
      queue.push(i);
    }
  });
  for (let i = 0; i < queue.length; i++) {
    const links = next[queue[i]];
    for (let j = 0; j < links.length; j += 2) {
      if (distance[links[j]] === -1) {
        distance[links[j]] = distance[queue[i]] + 1;
        queue.push(links[j]);
      }
    }
  }
  return { cars, target, positions, next, distance };
}

const layoutAt = ({ cars, positions }, index) => cars.map((car, i) =>
  car.horizontal ? { ...car, col: positions[index][i] } : { ...car, row: positions[index][i] });

// ------------------------------------------------------------------ scoring

/** Cars standing between the escaping car and the exit. */
function blockers({ cars, target }, at) {
  const red = cars[target];
  return cars.filter((car, i) =>
    !car.horizontal &&
    car.col >= at[target] + red.len &&
    at[i] <= red.row && at[i] + car.len > red.row).length;
}

/**
 * Walks one shortest solution and scores it:
 *   1 point per move
 *   2 per step that looks backwards: the escaping car retreats, or another
 *     car moves into its way
 *   1 per time a car has to be used again later
 *   up to about 10 when only few of the possible moves really help
 */
function score(map, index) {
  const { cars, target, positions, next, distance } = map;
  const moves = distance[index];
  const solution = [];
  const used = [];
  let backwards = 0;
  let surprise = 0;

  for (let here = index; distance[here] > 0; ) {
    const links = next[here];
    let good = 0;
    let pick = -1;
    for (let j = 0; j < links.length; j += 2) {
      if (distance[links[j]] === distance[here] - 1) {
        good++;
        if (pick === -1) pick = j;
      }
    }
    surprise += Math.log2(links.length / 2 / good);

    const there = links[pick];
    const car = links[pick + 1];
    const before = positions[here];
    const after = positions[there];
    if ((car === target && after[car] < before[car]) ||
        blockers(map, after) > blockers(map, before)) backwards++;
    solution.push({ id: cars[car].id, delta: after[car] - before[car] });
    if (used.at(-1) !== car) used.push(car);
    here = there;
  }

  const returns = used.length - new Set(used).size;
  const choice = moves === 0 ? 0 : Math.max(0, 4 * (surprise / moves - 1));
  const total = moves + 2 * backwards + returns + choice;
  return {
    moves, backwards, returns,
    choice: Math.round(choice * 10) / 10,
    score: Math.round(total * 10) / 10,
    solution,
  };
}

/** Scores a layout. Returns null if it can't be solved or is too open. */
export function rate(cars, limit = 200000) {
  const map = explore(cars, limit);
  return map && map.distance[0] >= 0 ? score(map, 0) : null;
}

// ------------------------------------------------------------------- making

const below = (random, n) => Math.floor(random() * n);

function shuffled(list, random) {
  const result = [...list];
  for (let i = result.length - 1; i > 0; i--) {
    const j = below(random, i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

/** Places as many of `wanted` as fit, at random, next to the cars given. */
function scatter(cars, wanted, count, exitRow, random) {
  const placed = [...cars];
  const board = new Uint8Array(SIZE * SIZE);
  const cellsOf = (car) => Array.from({ length: car.len }, (_, i) =>
    car.horizontal ? car.row * SIZE + car.col + i : (car.row + i) * SIZE + car.col);
  for (const car of placed) for (const cell of cellsOf(car)) board[cell] = 1;

  for (const { id, len } of shuffled(wanted, random)) {
    if (placed.length >= count) break;
    for (let attempt = 0; attempt < 12; attempt++) {
      const horizontal = random() < 0.45;
      const along = below(random, SIZE - len + 1);
      const lane = below(random, SIZE);
      // A second horizontal car in the exit row could never get out of the way.
      if (horizontal && lane === exitRow) continue;
      const car = horizontal
        ? { id, row: lane, col: along, len, horizontal }
        : { id, row: along, col: lane, len, horizontal };
      const cells = cellsOf(car);
      if (cells.some((cell) => board[cell])) continue;
      for (const cell of cells) board[cell] = 1;
      placed.push(car);
      break;
    }
  }
  return placed;
}

/**
 * Leaves out cars that never move and make no difference, so the real board
 * is quicker to set up.
 */
function tidy(cars, rating) {
  for (const { id } of cars) {
    if (id === ESCAPING || rating.solution.some((move) => move.id === id)) continue;
    const fewer = cars.filter((car) => car.id !== id);
    const again = rate(fewer, MOST_LAYOUTS);
    if (again && again.moves === rating.moves && again.score >= rating.score - 1 &&
        levelOf(again) === levelOf(rating)) {
      return tidy(fewer, again);
    }
  }
  return { cars, rating };
}

/**
 * Looks for a puzzle of one level, for at most `ms` milliseconds.
 *
 * Returns a list, because the same search often finds puzzles of other levels
 * on the way, at most one of each.
 * The list has no puzzle of the wanted level when time ran out.
 *
 * Puzzle: { level, score, moves, backwards, returns, choice, solution, cars, grid }
 */
export function makePuzzles(owned, wanted, {
  ms = 1000, exitRow = DEFAULT_EXIT_ROW, random = Math.random, now = () => performance.now(),
} = {}) {
  if (!owned.some((car) => car.id === ESCAPING)) return [];
  const level = LEVELS.find((entry) => entry.id === wanted);
  const [fewest, most] = level.cars;
  const red = owned.find((car) => car.id === ESCAPING);
  const others = owned.filter((car) => car !== red);
  const puzzles = new Map();
  const end = now() + ms;

  let best = null; // the hardest board so far, when none is hard enough yet
  let stuck = 0;

  while (now() < end && !puzzles.has(wanted)) {
    // Either a fresh start, or the best board with one or two cars replaced.
    let cars;
    if (best && stuck < PATIENCE) {
      const keep = shuffled(best.cars.filter((car) => car.id !== ESCAPING), random)
        .slice(1 + below(random, 2));
      const kept = [best.cars.find((car) => car.id === ESCAPING), ...keep];
      const spare = others.filter((car) => !keep.some((k) => k.id === car.id));
      cars = scatter(kept, spare, best.cars.length + below(random, 2), exitRow, random);
      stuck++;
    } else {
      const count = fewest + below(random, most - fewest + 1);
      const start = {
        id: ESCAPING, len: red.len, horizontal: true,
        row: exitRow, col: below(random, SIZE - red.len),
      };
      cars = scatter([start], others, count, exitRow, random);
      best = null;
      stuck = 0;
    }
    const map = explore(cars, MOST_LAYOUTS);
    if (!map) continue;

    // Try one random layout for each distance from the exit.
    const byDistance = new Map();
    map.distance.forEach((distance, index) => {
      if (distance < LEVELS[0].moves) return;
      if (!byDistance.has(distance)) byDistance.set(distance, []);
      byDistance.get(distance).push(index);
    });
    for (const layouts of shuffled([...byDistance.values()], random)) {
      const index = layouts[below(random, layouts.length)];
      const rating = score(map, index);
      if (rating.score < level.from && rating.score > (best?.score ?? 0)) {
        best = { cars: layoutAt(map, index), score: rating.score };
        stuck = 0;
      }
      const found = levelOf(rating);
      if (!found || puzzles.has(found)) continue;
      const neat = tidy(layoutAt(map, index), rating);
      puzzles.set(found, { level: found, ...neat.rating, cars: neat.cars, grid: toGrid(neat.cars) });
    }
  }
  return [...puzzles.values()];
}

/** True when replaying the solution is legal and ends at the exit. */
export function solutionWorks({ cars, solution }) {
  try {
    const red = solution.reduce(applyMove, cars).find((car) => car.id === ESCAPING);
    return red.col + red.len === SIZE;
  } catch {
    return false;
  }
}
