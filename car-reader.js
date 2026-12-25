// Works out which cars stand on the board from the lines that can be seen. No
// browser features here.
//
// A car covers the grid line between its own squares. So where a line is
// missing, the two squares belong to one car. That needs no colours at all. If
// there are colours they help: two different ones are never the same car.
//
// `borders` comes from vision.flatten(): how much of each line between two
// squares can be seen, 0 to 1. borders.right[row][col] is between (row, col)
// and (row, col + 1), borders.below[row][col] between (row, col) and
// (row + 1, col). `colours` is the colour in the middle of all squares, row by
// row.

import { usualExit, ESCAPING, carCells } from "./grid.js";
import { PALETTE } from "./palette.js";

const UNSURE = 0.3; // a line that is seen this much, up to 1 minus this
const FAINT = 8; // lines weaker than this say nothing, out of 255
const TOO_MANY = 14; // doubtful squares; then it's better to start by hand

const table = (rows, cols, f) =>
  Array.from({ length: rows }, (_, r) => Array.from({ length: cols }, (_, c) => f(r, c)));

/**
 * Without lines, colours must do: squares of the same colour next to each
 * other are one car. The colour that most squares have is the board.
 */
function bordersFromColours(colours, rows, cols) {
  const same = (a, b) => difference(colours[a], colours[b]) < 0.13;
  const cells = colours.map((_, i) => i);
  const alike = cells.map((a) => cells.filter((b) => same(a, b)));
  const board = new Set(alike.reduce((most, list) => (list.length > most.length ? list : most)));
  const line = (a, b) => (!board.has(a) && !board.has(b) && same(a, b) ? 0 : 1);
  return {
    right: table(rows, cols - 1, (r, c) => line(r * cols + c, r * cols + c + 1)),
    below: table(rows - 1, cols, (r, c) => line(r * cols + c, (r + 1) * cols + c)),
  };
}

/**
 * Returns { cars, doubtful, plain, unsure }. `doubtful` is a list of [row, col] to
 * check. `plain` is true for cars without colours, like white paper. When it
 * would only be a guess there are no cars, and `unsure` is true. `strong` is how
 * strong the lines are. `exit` is the row with the exit.
 */
export function readCars({ borders, colours = null, strong = 255 }, { exit = null } = {}) {
  const [rows, cols] = [borders.right.length, borders.below[0].length];
  const nothing = { cars: [], doubtful: [], plain: false, unsure: true };
  if (strong < FAINT) {
    if (!colours) return nothing;
    borders = bordersFromColours(colours, rows, cols);
  }
  // What is gained by taking a line as missing: 1 when nothing is seen of it.
  const gain = (row, col, horizontal) => {
    const seen = horizontal ? borders.right[row][col] : borders.below[row][col];
    const apart = colours ? difference(colours[row * cols + col],
      colours[horizontal ? row * cols + col + 1 : (row + 1) * cols + col]) : 0;
    return 1 - 2 * Math.max(seen, Math.min(1, Math.max(0, (apart - 0.12) / 0.12)));
  };

  const possible = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (const horizontal of [true, false]) {
        let sum = 0;
        for (const len of [2, 3]) {
          const [r, c] = horizontal ? [row, col + len - 2] : [row + len - 2, col];
          if (horizontal ? c + 1 >= cols : r + 1 >= rows) break;
          const more = gain(r, c, horizontal);
          sum += more;
          if (more <= -0.6 || sum <= 0) break; // clearly a line
          const car = { row, col, len, horizontal };
          possible.push({ car, sum, cells: carCells(car).map(([y, x]) => y * cols + x) });
        }
      }
    }
  }

  // The set of cars that explains the missing lines best, without overlaps.
  const chosen = best(possible);
  const cells = new Set();
  for (const { car } of chosen) {
    for (let i = 0; i < car.len - 1; i++) {
      const [row, col] = car.horizontal ? [car.row, car.col + i] : [car.row + i, car.col];
      if (gain(row, col, car.horizontal) < 1 - 2 * UNSURE) carCells(car).forEach(([r, c]) => cells.add(r * cols + c));
    }
  }

  // Missing lines that no car explains. A line along the side of a car doesn't
  // count: a piece of paper is often a bit too wide, and covers it. But without
  // the line at its end, nobody knows how long the car is.
  const owner = new Map(chosen.flatMap((one) => one.cells.map((cell) => [cell, one])));
  const hidden = (row, col, horizontal) => gain(row, col, horizontal) > 1 - 2 * (1 - UNSURE);
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      for (const [horizontal, other] of [[true, [row, col + 1]], [false, [row + 1, col]]]) {
        if (other[0] >= rows || other[1] >= cols) continue;
        const [a, b] = [row * cols + col, other[0] * cols + other[1]];
        const beside = [a, b].some((cell) => owner.has(cell) && owner.get(cell).car.horizontal !== horizontal);
        const inside = owner.has(a) && owner.get(a) === owner.get(b);
        if (inside || beside) continue;
        if (hidden(row, col, horizontal)) [a, b].forEach((cell) => cells.add(cell));
      }
    }
  }
  // Four squares without any line in between could be two cars lying, or two
  // cars standing.
  for (let row = 0; row + 1 < rows; row++) {
    for (let col = 0; col + 1 < cols; col++) {
      const four = [[row, col], [row, col + 1], [row + 1, col], [row + 1, col + 1]].map(([r, c]) => r * cols + c);
      if (hidden(row, col, true) && hidden(row + 1, col, true) &&
          hidden(row, col, false) && hidden(row, col + 1, false)) four.forEach((cell) => cells.add(cell));
    }
  }
  if (cells.size > TOO_MANY) return nothing;
  const { painted, plain } = paint(chosen.map(({ car }) => car), colours, cols, exit ?? usualExit(rows));
  return {
    cars: painted,
    plain,
    unsure: false,
    doubtful: [...cells].sort((a, b) => a - b).map((cell) => [Math.floor(cell / cols), cell % cols]),
  };
}

function best(possible) {
  // Cars that don't touch each other's squares can be decided on their own.
  const groups = [];
  for (const one of possible) {
    const touching = groups.filter((group) => group.some((other) => other.cells.some((c) => one.cells.includes(c))));
    for (const group of touching) groups.splice(groups.indexOf(group), 1);
    groups.push([...touching.flat(), one]);
  }
  return groups.flatMap((group) => {
    const sorted = group.sort((a, b) => b.sum - a.sum).slice(0, 18);
    let top = { sum: 0, list: [] };
    const go = (i, sum, list, taken) => {
      if (sum > top.sum + 1e-9) top = { sum, list };
      if (i >= sorted.length) return;
      const rest = sorted.slice(i).reduce((total, one) => total + one.sum, 0);
      if (sum + rest <= top.sum) return;
      const one = sorted[i];
      if (!one.cells.some((c) => taken.has(c))) {
        go(i + 1, sum + one.sum, [...list, one], new Set([...taken, ...one.cells]));
      }
      go(i + 1, sum, list, taken);
    };
    go(0, 0, [], new Set());
    return top.list;
  });
}

// ----------------------------------------------------------------- colours

/**
 * 0 for the same colour, about 1 for very different ones. The same colour in a
 * shadow is darker, but still the same.
 */
function difference(a, b) {
  const [brightA, brightB] = [a, b].map((c) => Math.max(...c, 12));
  const tint = Math.max(...a.map((v, k) => Math.abs(v / brightA - b[k] / brightB)));
  const ratio = Math.min(brightA, brightB) / Math.max(brightA, brightB);
  return Math.max(tint, 0.9 * (0.62 - ratio));
}

const PLAIN = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "O", "M", "L", "N"];
const rgbOf = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/**
 * Red, green and blue as three numbers that suit comparing: two for the
 * tint, whatever the light, and one for how bright it is. `white` is how
 * bright white paper is in this photo.
 */
function look([r, g, b], white) {
  const most = Math.max(r, g, b, 1);
  return [(r - (g + b) / 2) / most, ((g - b) * 0.866) / most, 0.6 * Math.min(1, most / white)];
}
const isPlain = ([x, y, bright]) => Math.hypot(x, y) < 0.2 && bright > 0.6 * 0.72;

/**
 * Gives every car an id. The one in the exit row that is next to the exit must
 * be the red one, whatever it looks like. The others get the colour they have,
 * and plain paper simply gets different ones. Returns { painted, plain }.
 */
function paint(cars, colours, cols, exit) {
  const inExitRow = cars.filter((car) => car.horizontal && car.row === exit);
  const escaping = inExitRow.sort((a, b) => b.col - a.col)[0];
  const free = new Set(PLAIN);
  const ids = new Map(escaping ? [[escaping, ESCAPING]] : []);
  let without = 0; // cars that have no colour

  if (colours) {
    const brightest = colours.map((c) => Math.max(...c)).sort((a, b) => b - a);
    const white = Math.max(40, brightest[4]);
    const wishes = [];
    const plain = [];
    for (const car of cars) {
      if (car === escaping) continue;
      const seen = carCells(car).map(([row, col]) => colours[row * cols + col]);
      const its = look([0, 1, 2].map((k) => seen.reduce((sum, c) => sum + c[k], 0) / seen.length), white);
      if (isPlain(its)) {
        plain.push(car);
        continue;
      }
      for (const { id, colour } of PALETTE) {
        if (!free.has(id)) continue;
        const other = look(rgbOf(colour), 247);
        wishes.push({ car, id, far: Math.hypot(...its.map((v, k) => v - other[k])) });
      }
    }
    without = plain.length;
    // One white car among coloured ones really is the white one.
    if (plain.length === 1 && cars.length > 3) {
      ids.set(plain[0], "L");
      free.delete("L");
    }
    for (const { car, id } of wishes.sort((a, b) => a.far - b.far)) {
      if (ids.has(car) || !free.has(id)) continue;
      ids.set(car, id);
      free.delete(id);
    }
  }
  const painted = [...cars].sort((a, b) => a.row - b.row || a.col - b.col).map((car) => {
    if (!ids.has(car)) {
      const [id] = free;
      ids.set(car, id);
      free.delete(id);
    }
    return { id: ids.get(car), ...car };
  });
  return { painted, plain: without > cars.length / 2 };
}
