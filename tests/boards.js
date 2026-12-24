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

/** A random valid grid with the escaping car in the third row. */
export function randomGrid(random, wanted) {
  const rows = Array.from({ length: 6 }, () => Array(6).fill("."));
  const below = (n) => Math.floor(random() * n);
  const place = (id, row, col, len, horizontal) => {
    const cells = Array.from({ length: len }, (_, i) =>
      horizontal ? [row, col + i] : [row + i, col]
    );
    if (cells.some(([r, c]) => rows[r][c] !== ".")) return false;
    for (const [r, c] of cells) rows[r][c] = id;
    return true;
  };

  place("R", 2, below(4), 2, true);
  const letters = "ABCDEFGHIJKLM";
  let placed = 0;
  for (let i = 0; i < 100 && placed < wanted; i++) {
    const len = random() < 0.3 ? 3 : 2;
    const horizontal = random() < 0.5;
    const along = below(7 - len);
    const lane = below(6);
    const [row, col] = horizontal ? [lane, along] : [along, lane];
    if (place(letters[placed], row, col, len, horizontal)) placed++;
  }
  return rows.map((row) => row.join(""));
}
