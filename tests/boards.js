// Boards shared by the tests.

export const SAMPLE = [
  "AA...B",
  "C..D.B",
  "CRRD.B",
  "C..D..",
  "E...FF",
  "E.GGG.",
];

export const HARD = [
  "GBB.L.",
  "GHI.LM",
  "GHIRRM",
  "CCCJ.M",
  "..KJDD",
  "EEKFF.",
];

// A and B fill the whole fourth column, so nothing can ever pass.
export const BLOCKED = [
  "...A..",
  "...A..",
  "RR.A..",
  "...B..",
  "...B..",
  "...B..",
];

/** Repeatable random numbers, so a failing test can be run again. */
export function randomNumbers(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Boards that aren't 6 x 6. The first one is the real board from the photos. */
export const SHAPES = [
  { rows: 7, cols: 6, exit: 3 }, { rows: 5, cols: 7, exit: 1 }, { rows: 4, cols: 4, exit: 0 },
  { rows: 6, cols: 8, exit: 5 }, { rows: 8, cols: 8, exit: 3 },
];

/** A random valid grid with the escaping car in the row with the exit. */
export function randomGrid(random, wanted, shape = { rows: 6, cols: 6, exit: 2 }) {
  const rows = Array.from({ length: shape.rows }, () => Array(shape.cols).fill("."));
  const below = (n) => Math.floor(random() * n);
  const place = (id, row, col, len, horizontal) => {
    const cells = Array.from({ length: len }, (_, i) =>
      horizontal ? [row, col + i] : [row + i, col]
    );
    if (cells.some(([r, c]) => rows[r][c] !== ".")) return false;
    for (const [r, c] of cells) rows[r][c] = id;
    return true;
  };

  place("R", shape.exit, below(shape.cols - 2), 2, true);
  const letters = "ABCDEFGHIJKLMNOPQSTUVWXYZ";
  let placed = 0;
  for (let i = 0; i < 100 && placed < wanted; i++) {
    const len = random() < 0.3 ? 3 : 2;
    const horizontal = random() < 0.5;
    const along = below((horizontal ? shape.cols : shape.rows) + 1 - len);
    const lane = below(horizontal ? shape.rows : shape.cols);
    const [row, col] = horizontal ? [lane, along] : [along, lane];
    if (place(letters[placed], row, col, len, horizontal)) placed++;
  }
  return rows.map((row) => row.join(""));
}
