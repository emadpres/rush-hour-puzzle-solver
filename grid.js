// Turns a text grid into cars, checks it, and applies moves.
// No browser features here, so the tests run in Node.
//
// Shape: { rows, cols, exit }  how big the board is, and the row with the exit,
//        from 0. The exit is always on the right side.
// Grid:  one string per row. "." = empty, "R" = escaping car, A-Z = other cars.
// Car:   { id, row, col, len, horizontal }  row and col are the top-left cell, from 0.
// Move:  { id, delta }  negative = left or up, positive = right or down.

export const STANDARD = { rows: 6, cols: 6, exit: 2 };
export const LEAST = 4; // rows or columns
export const MOST = 9;
export const EMPTY = ".";
export const ESCAPING = "R";

/** The row that has the exit on most boards of this height. */
export const usualExit = (rows) => Math.floor((rows - 1) / 2);

/** Makes sense of a shape that was saved or guessed. */
export function toShape(value) {
  const whole = (v, least, most) => Number.isInteger(v) && v >= least && v <= most;
  if (!whole(value?.rows, LEAST, MOST) || !whole(value?.cols, LEAST, MOST)) return STANDARD;
  const { rows, cols, exit } = value;
  return { rows, cols, exit: whole(exit, 0, rows - 1) ? exit : usualExit(rows) };
}

/** One row, column or exit row more or less, inside the limits. */
export function changeShape(shape, key, by) {
  const next = { ...shape, [key]: shape[key] + by };
  if (toShape(next)[key] !== next[key]) return shape;
  if (key !== "rows") return next;
  // The exit stays in the middle if it was there, and never falls off.
  const middle = shape.exit === usualExit(shape.rows);
  return { ...next, exit: middle ? usualExit(next.rows) : Math.min(shape.exit, next.rows - 1) };
}

export const sameShape = (a, b) => a.rows === b.rows && a.cols === b.cols && a.exit === b.exit;

/** The shape of a puzzle: its exit is in the row of the escaping car. */
export function shapeOf(grid) {
  const exit = grid.findIndex((line) => line.includes(ESCAPING));
  return { rows: grid.length, cols: grid[0].length, exit: exit < 0 ? usualExit(grid.length) : exit };
}

/**
 * Reads a grid and reports everything that is wrong with it.
 *
 * `settings` is optional: { exitRow, cars: [{ id, len }] }. Without `exitRow`
 * it is the usual one for this height. When `cars` is given, each car's length
 * is compared with the listed one.
 *
 * Returns { cars, problems }. The layout may go to the solver only when
 * `problems` is empty. Each problem is { code, id?, cells: [[row, col], ...] },
 * so the app can highlight the cells.
 */
export function parseGrid(grid, settings = {}) {
  const [rows, cols] = [grid?.length, grid?.[0]?.length];
  const rightShape =
    Array.isArray(grid) &&
    grid.every((line) => typeof line === "string" && line.length === cols) &&
    [rows, cols].every((n) => n >= LEAST && n <= MOST);
  if (!rightShape) {
    return { cars: [], problems: [{ code: "wrong-size", cells: [] }] };
  }

  const exitRow = settings.exitRow ?? usualExit(rows);
  const problems = [];
  const cellsById = new Map();
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const id = grid[row][col];
      if (id === EMPTY) continue;
      if (!/^[A-Z]$/.test(id)) {
        problems.push({ code: "unknown-character", cells: [[row, col]] });
        continue;
      }
      if (!cellsById.has(id)) cellsById.set(id, []);
      cellsById.get(id).push([row, col]);
    }
  }

  const cars = [];
  for (const [id, cells] of cellsById) {
    const car = toCar(id, cells);
    if (!car) {
      problems.push({ code: "not-a-car", id, cells });
      continue;
    }
    cars.push(car);

    const listed = settings.cars?.find((c) => c.id === id);
    if (listed && listed.len !== car.len) {
      problems.push({ code: "wrong-length", id, cells });
    }
  }

  const escapingCells = cellsById.get(ESCAPING);
  const escaping = cars.find((car) => car.id === ESCAPING);
  if (!escapingCells) {
    problems.push({ code: "no-escaping-car", cells: [] });
  } else if (escaping && !escaping.horizontal) {
    problems.push({ code: "escaping-car-vertical", id: ESCAPING, cells: escapingCells });
  } else if (escaping && escaping.row !== exitRow) {
    problems.push({ code: "escaping-car-wrong-row", id: ESCAPING, cells: escapingCells });
  }

  return { cars, problems };
}

// Cells arrive in reading order, so the first is the top-left one.
// Returns null unless they form one straight, unbroken line of 2 or 3.
function toCar(id, cells) {
  const len = cells.length;
  if (len < 2 || len > 3) return null;
  const [row, col] = cells[0];
  if (cells.every(([r, c], i) => r === row && c === col + i)) {
    return { id, row, col, len, horizontal: true };
  }
  if (cells.every(([r, c], i) => c === col && r === row + i)) {
    return { id, row, col, len, horizontal: false };
  }
  return null;
}

/** The cells a car covers, as [row, col] pairs. */
export function carCells({ row, col, len, horizontal }) {
  return Array.from({ length: len }, (_, i) =>
    horizontal ? [row, col + i] : [row + i, col]
  );
}

/** Draws cars back into a text grid. */
export function toGrid(cars, shape = STANDARD) {
  const rows = Array.from({ length: shape.rows }, () => Array(shape.cols).fill(EMPTY));
  for (const car of cars) {
    for (const [row, col] of carCells(car)) rows[row][col] = car.id;
  }
  return rows.map((row) => row.join(""));
}

/**
 * Returns new cars with one move made. The input is not changed.
 * Throws if the car doesn't exist, would leave the board, or would hit a car
 * anywhere along the way.
 */
export function applyMove(cars, { id, delta }, { rows, cols } = STANDARD) {
  const car = cars.find((c) => c.id === id);
  if (!car) throw new Error(`There is no car ${id}`);
  if (!Number.isInteger(delta) || delta === 0) {
    throw new Error(`Car ${id} can't move by ${delta}`);
  }

  const taken = new Set();
  for (const other of cars) {
    if (other === car) continue;
    for (const [row, col] of carCells(other)) taken.add(row * cols + col);
  }

  const step = Math.sign(delta);
  let moved = car;
  for (let i = 0; i < Math.abs(delta); i++) {
    moved = moved.horizontal
      ? { ...moved, col: moved.col + step }
      : { ...moved, row: moved.row + step };
    for (const [row, col] of carCells(moved)) {
      if (row < 0 || row >= rows || col < 0 || col >= cols) {
        throw new Error(`Car ${id} would leave the board`);
      }
      if (taken.has(row * cols + col)) {
        throw new Error(`Car ${id} is blocked`);
      }
    }
  }
  return cars.map((c) => (c === car ? moved : c));
}

/** True when the escaping car has reached the exit on the right side. */
export function isSolved(cars, { cols } = STANDARD) {
  const car = cars.find((c) => c.id === ESCAPING);
  return Boolean(car) && car.horizontal && car.col + car.len === cols;
}
