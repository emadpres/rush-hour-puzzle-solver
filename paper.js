// Finds a board without printed markers: drawn with a pen, or with four pieces
// of paper around it that have a square with 1 to 4 dots. Runs in the vision
// worker, next to vision.js, so this is a classic script too.
//
// Three steps. First a rough guess of where the grid is: from the dots, or from
// the drawn grid itself. Then the guess is lined up with the lines, and that
// also tells how many rows and columns there are. Last, an arrow next to the
// grid says where the exit is.

/* exported createPaper */
function createPaper(cv, { multiply, invert, project }) {
  const UNIT = [[0, 0], [1, 0], [1, 1], [0, 1]]; // the corners of any grid
  const COUNTS = [4, 5, 6, 7, 8, 9]; // rows or columns a board can have
  const LEFT = 0.45; // how much leftover lines count, see comb()
  const PLAY = 0.012; // how far a line may be off, in parts of the whole grid
  const LIKELY = 0.06; // for the number of squares that is expected
  const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const middleOf = (points) => [0, 1].map((k) => points.reduce((sum, p) => sum + p[k], 0) / points.length);
  const turnsRight = (points) => points.every((a, i) => {
    const [b, c] = [points[(i + 1) % points.length], points[(i + 2) % points.length]];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0;
  });

  /** The homography from 4 points to 4 others, or null. */
  function fourPoints(use, from, to) {
    const map = use(cv.getPerspectiveTransform(use(cv.matFromArray(4, 1, cv.CV_32FC2, from.flat())),
      use(cv.matFromArray(4, 1, cv.CV_32FC2, to.flat()))));
    const list = [...map.data64F];
    return list.every(Number.isFinite) ? list : null;
  }

  // ------------------------------------------------------------ first guess

  /** The four corners of a shape that is nearly a square, clockwise, or null. */
  function fourCorners(use, contour, least) {
    const hull = use(new cv.Mat());
    cv.convexHull(contour, hull);
    if (cv.contourArea(contour) < least * cv.contourArea(hull)) return null;
    const round = cv.arcLength(hull, true);
    const shape = use(new cv.Mat());
    for (const part of [0.03, 0.05, 0.08]) {
      cv.approxPolyDP(hull, shape, part * round, true);
      if (shape.rows === 4) break;
    }
    if (shape.rows !== 4) return null;
    const d = shape.data32S;
    const points = [0, 1, 2, 3].map((i) => [d[2 * i], d[2 * i + 1]]);
    if (!turnsRight(points)) points.reverse();
    if (!turnsRight(points)) return null;
    const sides = points.map((p, i) => far(p, points[(i + 1) % 4]));
    return Math.min(...sides) > 0.4 * Math.max(...sides) ? points : null;
  }

  /**
   * Looks at the dark lines in one way: squares with dots, and whole grids.
   * `reach` is how far around a pixel "dark" is compared, `least` is how much
   * darker it must be.
   */
  function shapes(use, grey, reach, least, into) {
    const dark = use(new cv.Mat());
    cv.adaptiveThreshold(grey, dark, 255, cv.ADAPTIVE_THRESH_MEAN_C, cv.THRESH_BINARY_INV, reach, least);
    const contours = use(new cv.MatVector());
    const tree = use(new cv.Mat());
    cv.findContours(dark, contours, tree, cv.RETR_TREE, cv.CHAIN_APPROX_SIMPLE);
    const t = tree.data32S;
    const inside = (i) => {
      const list = [];
      for (let k = t[i * 4 + 2]; k >= 0; k = t[k * 4]) list.push(k);
      return list;
    };
    const sheet = grey.cols * grey.rows;

    const hole = (i) => { // a light area inside something dark
      let depth = 0;
      for (let k = t[i * 4 + 3]; k >= 0; k = t[k * 4 + 3]) depth++;
      return depth % 2 === 1;
    };
    const shape = (i) => {
      const contour = use(contours.get(i));
      const { width, height } = cv.boundingRect(contour);
      return { area: cv.contourArea(contour), round: Math.min(width, height) / Math.max(width, height) };
    };

    const strokes = [];
    for (let i = 0; i < contours.size(); i++) {
      const contour = use(contours.get(i));
      if (contour.rows < 4) continue;
      const box = cv.boundingRect(contour);
      const long = Math.max(box.width, box.height);
      if (long > 0.03 * grey.rows && long < 0.7 * grey.rows && !hole(i)) strokes.push({ sheet: t[i * 4 + 3], box, contour });
      if (t[i * 4 + 2] < 0) continue; // nothing inside
      const size = cv.contourArea(contour);
      if (size < sheet * 0.0004) continue;

      if (size < sheet * 0.05) {
        // The inside of a square with 1 to 4 round dots. Its line may touch
        // the grid, so only the inside counts.
        if (!hole(i)) continue;
        const dots = inside(i).map(shape).filter(({ area }) => area > 0.005 * size);
        if (dots.length < 1 || dots.length > 4) continue;
        if (dots.some((dot) => dot.area > 0.2 * size || dot.round < 0.4)) continue;
        // Dots drawn by one person are about the same size.
        const areas = dots.map((dot) => dot.area);
        if (Math.max(...areas) > 5 * Math.min(...areas)) continue;
        const points = fourCorners(use, contour, 0.82);
        if (points) into.dice.push({ id: dots.length - 1, points, middle: middleOf(points), size });
      } else if (size > sheet * 0.08 && !hole(i)) {
        // A grid: many holes that are a small part of it.
        const cells = inside(i).map(shape).filter(({ area }) => area > 0.004 * size && area < 0.07 * size);
        if (cells.length < 9) continue;
        const points = fourCorners(use, contour, 0.9);
        if (points) into.grids.push({ points, cells: cells.length, size });
      }
    }
    if (into.grids.length === 0) groups(use, strokes, into);
  }

  /**
   * Cars can hide so many lines that the grid falls apart into pieces. Then
   * this looks for pen strokes on one sheet that are close together and fill an
   * area with four corners. `strokes` is [{ sheet, box, contour }].
   */
  function groups(use, strokes, into) {
    const bySheet = new Map();
    for (const stroke of strokes) {
      if (!bySheet.has(stroke.sheet)) bySheet.set(stroke.sheet, []);
      bySheet.get(stroke.sheet).push(stroke);
    }
    const long = ({ box }) => Math.max(box.width, box.height);
    for (const all of bySheet.values()) {
      if (all.length < 6 || all.length > 400) continue;
      const usual = all.map(long).sort((a, b) => a - b)[Math.floor(all.length * 0.6)];
      const left = new Set(all.filter((one) => long(one) > 0.42 * usual)); // no arrow, no specks
      const gap = 0.3 * usual;
      while (left.size > 5) {
        const [first] = left;
        left.delete(first);
        const group = [first];
        for (let i = 0; i < group.length; i++) {
          const a = group[i].box;
          for (const other of left) {
            const b = other.box;
            if (b.x - a.x - a.width > gap || a.x - b.x - b.width > gap ||
                b.y - a.y - a.height > gap || a.y - b.y - b.height > gap) continue;
            left.delete(other);
            group.push(other);
          }
        }
        if (group.length < 6) continue;
        const dots = group.flatMap(({ contour }) => [...contour.data32S]);
        const hull = use(new cv.Mat());
        cv.convexHull(use(cv.matFromArray(dots.length / 2, 1, cv.CV_32SC2, dots)), hull);
        const size = cv.contourArea(hull);
        const filled = group.reduce((sum, { box }) => sum + box.width * box.height, 0);
        if (size < into.least || filled < 0.35 * size) continue;
        const points = fourCorners(use, hull, 0.9);
        const four = points && Math.abs(points.reduce((sum, [x, y], i) => {
          const [u, v] = points[(i + 1) % 4];
          return sum + x * v - y * u;
        }, 0)) / 2;
        if (four > 0.88 * size && four < 1.12 * size) into.loose.push({ points, size, strokes: group.length });
      }
    }
  }

  /** The 4 papers that belong together: 1, 2, 3, 4 clockwise and about as big. */
  function chooseDice(dice) {
    const byId = [0, 1, 2, 3].map((id) => {
      const list = [];
      for (const one of dice) {
        if (one.id !== id) continue;
        const same = list.find((other) => far(other.middle, one.middle) < Math.sqrt(one.size) * 0.4);
        if (same) same.times++;
        else list.push({ ...one, times: 1 });
      }
      return list.sort((a, b) => b.times - a.times).slice(0, 4);
    });
    let best = null;
    for (const a of byId[0]) for (const b of byId[1]) for (const c of byId[2]) for (const d of byId[3]) {
      const four = [a, b, c, d];
      if (!turnsRight(four.map((one) => one.middle))) continue;
      const sizes = four.map((one) => one.size);
      if (Math.max(...sizes) > 4.5 * Math.min(...sizes)) continue;
      const times = four.reduce((sum, one) => sum + one.times, 0);
      if (!best || times > best.times) best = { four, times };
    }
    const seen = byId.map((list) => list[0]).filter(Boolean);
    return { four: best?.four ?? null, seen };
  }

  /**
   * Corners of the squares in a fixed order: clockwise from the one that is
   * top left on the board, however the paper lies.
   */
  function inOrder(use, four) {
    const toBoard = fourPoints(use, four.map((one) => one.middle), [[0, 0], [1, 0], [1, 1], [0, 1]]);
    return four.map(({ points }) => {
      const flat = points.map((p) => project(toBoard, p));
      const first = flat.reduce((best, p, i) => (p[0] + p[1] < flat[best][0] + flat[best][1] ? i : best), 0);
      return [0, 1, 2, 3].map((i) => points[(first + i) % 4]);
    });
  }

  // ----------------------------------------------- lining up with the lines

  /**
   * Where thin lines are, in a flat picture: brighter on both sides means a
   * dark line. `sign` is 1 for dark lines, -1 for light ones. `cell` is about
   * how many pixels a square has: it looks close by for thin lines next to a
   * car, and further for thick ones. With `near`, only that close to where grid
   * lines should be, in squares, when the grid starts at (cell, cell).
   */
  function lineMaps(flat, cell, sign, near = 1) {
    const { data: d, cols: w, rows: h } = flat;
    const [down, across] = [new Float32Array(w * h), new Float32Array(w * h)];
    const last = Math.max(3, Math.round(cell * 0.15));
    const isNear = Array.from({ length: Math.max(w, h) }, (_, i) =>
      Math.abs(i / cell - Math.round(i / cell)) <= near);
    for (const step of new Set([Math.max(2, Math.round(cell * 0.075)), last])) {
      for (let y = last; y < h - last; y++) {
        for (let x = last; x < w - last; x++) {
          if (!isNear[x] && !isNear[y]) continue;
          const i = y * w + x;
          const here = d[i] * sign;
          if (isNear[x]) {
            const a = Math.min(d[i - step] * sign, d[i + step] * sign) - here;
            if (a > down[i]) down[i] = a;
          }
          if (isNear[y]) {
            const b = Math.min(d[i - step * w] * sign, d[i + step * w] * sign) - here;
            if (b > across[i]) across[i] = b;
          }
        }
      }
    }
    return { down, across };
  }

  /** The value that `part` of all values are below. Quicker than sorting them. */
  function level(each, part) {
    const FINE = 16; // steps between two shades of grey
    const counts = new Uint32Array(256 * FINE);
    let total = 0;
    each((value) => {
      counts[Math.max(0, Math.min(counts.length - 1, Math.round(value * FINE)))]++;
      total++;
    });
    let left = total * part;
    for (let i = 0; i < counts.length; i++) if ((left -= counts[i]) < 0) return i / FINE;
    return 0;
  }

  /**
   * Finds even lines in a profile, which says how dark every column (or row) of
   * a flat picture is, and how many there are. The guess says that the first
   * one is at `from` and the last one `unit` further. `trust` is how much that
   * counts. Of nearly equal counts, one that is `expected` wins. Returns
   * { first, step, count } with `count` squares.
   */
  function comb(profile, from, unit, counts, trust, expected) {
    const strong = Float32Array.from(profile).sort()[Math.floor(profile.length * 0.93)] || 1;
    const p = Float32Array.from(profile, (v) => Math.min(1, v / strong));
    // Paper isn't flat and people don't draw evenly, so a line may be a bit off.
    const play = Math.round(unit * PLAY);
    const wide = p.map((_, i) => Math.max(...p.subarray(Math.max(0, i - play), i + play + 1)));
    const rate = (count, first, last) => {
      const step = (last - first) / count;
      let lines = 0;
      let gaps = 0;
      for (let i = 0; i <= count; i++) lines += wide[(first + i * step + 0.5) | 0];
      for (let i = 0; i < count; i++) gaps += p[(first + (i + 0.5) * step + 0.5) | 0];
      const beyond = (wide[Math.round(first - step)] ?? 0) + (wide[Math.round(last + step)] ?? 0);
      // Lines where they should be, nothing in between, and nothing beyond.
      return lines / (count + 1) - (0.6 * gaps) / count - 0.45 * beyond -
        (trust * (Math.abs(first - from) + Math.abs(last - from - unit))) / unit;
    };
    let best = { score: -Infinity };
    const look = (count, first, last, reach, jump) => {
      for (let a = -reach; a <= reach + 1e-9; a += jump) {
        for (let b = -reach; b <= reach + 1e-9; b += jump) {
          const [f, l] = [first + a * unit, last + b * unit];
          const score = rate(count, f, l);
          if (score > best.score) best = { score, count, first: f, last: l };
        }
      }
    };
    // Strong lines that would be left over, in between, speak against a count.
    const leftOver = ({ count, first, last }) => {
      const step = (last - first) / count;
      let [rest, all] = [0, 0];
      for (let x = Math.ceil(first); x < last; x++) {
        const place = (x - first) / step;
        const strength = p[x] * p[x] || 0;
        all += strength;
        if (Math.abs(place - Math.round(place)) > 0.25) rest += strength;
      }
      return all > 0 ? rest / all : 0;
    };
    const each = counts.map((count) => {
      best = { score: -Infinity };
      look(count, from + 0.05 * unit, from + 0.95 * unit, 0.15, 0.01);
      return { ...best, score: best.score - LEFT * leftOver(best) + (expected.includes(count) ? LIKELY : 0) };
    });
    best = each.reduce((a, b) => (b.score > a.score ? b : a));
    best.score = -Infinity;
    look(best.count, best.first, best.last, 0.01, 0.002);
    return { first: best.first, step: (best.last - best.first) / best.count, count: best.count };
  }

  /** Solves for the homography that puts all spots on their lines. */
  function solveLines(spots) {
    // For a spot (x, y) on the line u = c: h0 x + h1 y + h2 - c (h6 x + h7 y + 1) = 0
    const A = Array.from({ length: 8 }, () => new Float64Array(9));
    for (const { x, y, upright, c, weight } of spots) {
      const row = new Float64Array(9);
      const k = upright ? 0 : 3;
      row[k] = x;
      row[k + 1] = y;
      row[k + 2] = 1;
      row[6] = -c * x;
      row[7] = -c * y;
      row[8] = c;
      for (let i = 0; i < 8; i++) {
        if (row[i] === 0) continue;
        for (let j = 0; j < 9; j++) A[i][j] += weight * row[i] * row[j];
      }
    }
    for (let i = 0; i < 8; i++) A[i][i] += 1e-9;
    for (let col = 0; col < 8; col++) {
      let pivot = col;
      for (let row = col + 1; row < 8; row++) if (Math.abs(A[row][col]) > Math.abs(A[pivot][col])) pivot = row;
      if (Math.abs(A[pivot][col]) < 1e-12) return null;
      [A[col], A[pivot]] = [A[pivot], A[col]];
      for (let row = 0; row < 8; row++) {
        if (row === col) continue;
        const factor = A[row][col] / A[col][col];
        for (let j = col; j < 9; j++) A[row][j] -= factor * A[col][j];
      }
    }
    return [...A.map((row, i) => row[8] / row[i]), 1];
  }

  /**
   * Moves a guess onto the lines and counts them. The guess is a homography
   * from the unit square, whose corners are the corners of the grid, to pixels.
   *   detail  pixels for the whole grid while looking
   *   sign    1 for dark lines, -1 for light ones
   *   shape   { rows, cols } when they are known
   *   trust   how good the guess is, see comb()
   *   expected  numbers of rows or columns that are more likely than others
   *   wary    a second try: not sure when there are strokes further out
   * Returns { surface, rows, cols, sure, total }, or null without lines.
   * `surface` is the homography from squares to pixels.
   */
  function snap(use, grey, guess, { detail = 192, sign = 1, shape = null, trust = 0.35, wary = false, expected = [] } = {}) {
    const cell = detail / 6; // about, for how thick lines are
    const edge = Math.round(detail * 0.17);
    const side = detail + 2 * edge;
    const toUnit = [1 / detail, 0, -edge / detail, 0, 1 / detail, -edge / detail, 0, 0, 1];
    const flat = use(new cv.Mat());
    cv.warpPerspective(grey, flat, use(cv.matFromArray(3, 3, cv.CV_64F, multiply(guess, toUnit))),
      new cv.Size(side, side), cv.INTER_LINEAR | cv.WARP_INVERSE_MAP, cv.BORDER_REPLICATE);
    cv.GaussianBlur(flat, flat, new cv.Size(3, 3), 0);
    const maps = lineMaps(flat, cell, sign);

    // How dark the pen is. Lines that are printed on the paper are much paler,
    // and must not count as much. The outer part may be table.
    const pen = level((add) => {
      for (let y = edge; y < side - edge; y += 2) {
        for (let x = edge; x < side - edge; x++) add(Math.max(maps.down[y * side + x], maps.across[y * side + x]));
      }
    }, 0.94);

    // How many lines there are, and where they are roughly, each way.
    const [from, to] = [Math.round(edge + detail * 0.1), Math.round(edge + detail * 0.9)];
    const profiles = [new Float32Array(side), new Float32Array(side)];
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        if (y >= from && y < to) profiles[0][x] += Math.min(pen, maps.down[y * side + x]);
        if (x >= from && x < to) profiles[1][y] += Math.min(pen, maps.across[y * side + x]);
      }
    }
    const reach = Math.max(1, Math.round(cell * 0.1));
    const [right, below] = profiles.map((profile, k) => comb(profile.map((_, i) => {
      let sum = 0;
      for (let n = -reach; n <= reach; n++) sum += (profile[i + n] ?? 0) * (reach + 1 - Math.abs(n));
      return sum;
    }), edge, detail, shape ? [k === 0 ? shape.cols : shape.rows] : COUNTS, trust, expected));
    const [cols, rows] = [right.count, below.count];

    // From flat pixels to squares.
    let map = [1 / right.step, 0, -right.first / right.step, 0, 1 / below.step, -below.first / below.step, 0, 0, 1];
    const strong = level((add) => {
      for (const map of [maps.down, maps.across]) for (let i = 0; i < map.length; i++) if (map[i] > 3) add(map[i]);
    }, 0.85);
    if (strong < 8) return null;

    const PARTS = 36; // spots on every line
    // Not the pale lines that paper has, and not only the grain of the table.
    const usual = Math.min(strong, pen * 1.5);
    const weakest = Math.max(pen * 0.4, Math.min(pen * 0.6, strong * 0.3));
    let hits = null;
    let typical = 0; // how strong the lines of this grid are

    /** The best spot of a line near one place, or null. */
    function spotNear(back, upright, c, along, gate) {
      const values = upright ? maps.down : maps.across;
      const [a, b] = [c - gate, c + gate].map((v) => project(back, upright ? [v, along] : [along, v]));
      const steps = Math.ceil(far(a, b));
      let best = { value: weakest, x: 0, y: 0 };
      for (let i = 0; i <= steps; i++) {
        const x = a[0] + ((b[0] - a[0]) * i) / steps;
        const y = a[1] + ((b[1] - a[1]) * i) / steps;
        if (!(x >= 1 && y >= 1 && x <= side - 2 && y <= side - 2)) continue;
        const [X, Y] = [Math.round(x), Math.round(y)];
        // Steadier along the line, and a bit less further away.
        const next = upright ? side : 1;
        const at = Y * side + X;
        const value = ((values[at] * 2 + values[at - next] + values[at + next]) / 4) *
          (1 - 0.35 * Math.abs((2 * i) / steps - 1));
        if (value > best.value) best = { value, x: X, y: Y };
      }
      return best.x ? best : null;
    }

    /**
     * Tells whether a column (or row) of squares has another brightness than the
     * others, so that it lies on the table and not on the board.
     */
    function offBoard(back) {
      const brightness = (x, y) => {
        const spots = [[0.5, 0.5], [0.3, 0.3], [0.7, 0.3], [0.7, 0.7], [0.3, 0.7]].map(([u, v]) => {
          const [a, b] = project(back, [x + u, y + v]).map((at) => Math.max(0, Math.min(side - 1, Math.round(at))));
          return flat.data[b * side + a];
        });
        return median(spots);
      };
      const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)];
      const range = (count) => Array.from({ length: count }, (_, i) => i);
      const usual = median(range(rows).flatMap((y) => range(cols).map((x) => brightness(x, y))));
      return (upright, i) => {
        const its = median(upright ? range(rows).map((y) => brightness(i, y)) : range(cols).map((x) => brightness(x, i)));
        return its < 0.75 * usual || its > 1.33 * usual;
      };
    }
    // The last ones still leave room for paper that isn't flat.
    for (const gate of [0.32, 0.24, 0.18, 0.16, 0.15]) {
      const back = invert(map);
      const spots = [];
      hits = [new Array(cols + 1).fill(0), new Array(rows + 1).fill(0)];
      for (const upright of [true, false]) {
        const [lines, length] = upright ? [cols, rows] : [rows, cols];
        for (let c = 0; c <= lines; c++) {
          for (let n = 0; n < PARTS; n++) {
            const best = spotNear(back, upright, c, ((n + 0.5) * length) / PARTS, gate);
            if (best) spots.push({ ...best, upright, c, weight: Math.min(1, best.value / usual) });
          }
        }
      }
      if (spots.length < 60) return null;
      typical = spots.map((spot) => spot.value).sort((a, b) => a - b)[Math.floor(spots.length / 2)];
      // Fit, then trust the spots less that don't agree.
      for (let round = 0; round < 4; round++) {
        const next = solveLines(spots);
        if (!next) return null;
        map = next;
        for (const spot of spots) {
          const seen = project(map, [spot.x, spot.y]);
          const off = (seen[spot.upright ? 0 : 1] - spot.c) / 0.05;
          spot.weight = Math.min(1, spot.value / usual) / (1 + off * off);
        }
      }
      for (const spot of spots) {
        const seen = project(map, [spot.x, spot.y]);
        if (Math.abs(seen[spot.upright ? 0 : 1] - spot.c) < 0.13) hits[spot.upright ? 0 : 1][spot.c] += 1 / PARTS;
      }
    }

    // Nothing at all on an outer line? Then the grid is smaller than that.
    if (!shape && !wary) {
      const none = (line) => (line < 0.1 ? 1 : 0);
      const [l, r, t, b] = [hits[0][0], hits[0][cols], hits[1][0], hits[1][rows]].map(none);
      const smaller = { cols: cols - l - r, rows: rows - t - b };
      if (l + r + t + b > 0 && smaller.cols >= 4 && smaller.rows >= 4) {
        const surface = multiply(multiply(guess, toUnit), invert(map));
        const inner = multiply(surface, [smaller.cols, 0, l, 0, smaller.rows, t, 0, 0, 1]);
        return snap(use, grey, inner, { detail, sign, trust: 1.2, wary: true, expected });
      }
    }

    // One more line, a square further out? Then the grid is bigger than that.
    const back = invert(map);
    const beyond = (upright, c, length, part = 0.6) => {
      // As strong as the others, or it's printed, or the grain of the table.
      let seen = 0;
      for (let n = 0; n < PARTS; n++) {
        const spot = spotNear(back, upright, c, ((n + 0.5) * length) / PARTS, 0.18);
        if (spot?.value > 0.55 * typical) seen++;
      }
      return seen / PARTS > part;
    };
    if (!shape) {
      // A square with another brightness lies on the table, where the grain of
      // the wood can look like a line.
      const off = offBoard(back);
      const more = (count, upright, i, line, length) =>
        (count < 9 && beyond(upright, line, length) && !off(upright, i) ? 1 : 0);
      let add = [more(cols, true, -1, -1, rows), more(cols, true, cols, cols + 1, rows),
        more(rows, false, -1, -1, cols), more(rows, false, rows, rows + 1, cols)];
      // Two trucks could look like a table too. So squares are only taken away
      // when that leads to the size that is expected.
      const fewer = [off(true, 0), off(true, cols - 1), off(false, 0), off(false, rows - 1)]
        .map((yes, k) => add[k] - (yes ? 1 : 0));
      if (expected.includes(cols + fewer[0] + fewer[1]) && expected.includes(rows + fewer[2] + fewer[3])) add = fewer;
      const other = { cols: cols + add[0] + add[1], rows: rows + add[2] + add[3] };
      if (add.some((n) => n !== 0) && other.cols <= 9 && other.rows <= 9) {
        const surface = multiply(multiply(guess, toUnit), back);
        const moved = multiply(surface, [other.cols, 0, -add[0], 0, other.rows, -add[2], 0, 0, 1]);
        return snap(use, grey, moved, { detail, sign, shape: other, trust: 1.2 });
      }
    }

    // Cars hide inner lines, but never the four outer ones.
    const outside = wary && (beyond(true, -1, rows, 0.25) || beyond(true, cols + 1, rows, 0.25) ||
      beyond(false, -1, cols, 0.25) || beyond(false, rows + 1, cols, 0.25));
    // A board of another size must be seen more clearly.
    const likely = shape || (expected.includes(rows) && expected.includes(cols));
    const outer = Math.min(hits[0][0], hits[0][cols], hits[1][0], hits[1][rows]);
    const count = cols + rows + 2;
    const good = hits.flat().filter((part) => part > 0.35).length / count;
    const total = hits.flat().reduce((a, b) => a + b, 0) / count;
    const surface = multiply(multiply(guess, toUnit), back);
    const corners = cornersOf({ rows, cols }).map((c) => project(surface, c));
    if (!corners.flat().every(Number.isFinite) || !turnsRight(corners)) return null;
    return {
      surface: surface.map((v) => v / surface[8]), rows, cols, total,
      sure: good > 0.64 && !outside && (likely ? outer > 0.33 && total > 0.46 : outer > 0.45 && total > 0.58),
    };
  }

  const cornersOf = ({ rows, cols }) => [[0, 0], [cols, 0], [cols, rows], [0, rows]];
  /** From the unit square to pixels, for a board that is already known. */
  const asGuess = (surface, { rows, cols }) => multiply(surface, [cols, 0, 0, 0, rows, 0, 0, 0, 1]);

  // ------------------------------------------------------------- the exit

  /**
   * Looks for one dark mark, like an arrow, just outside the grid. Returns
   * { side, lane }: "right", "bottom", "left" or "top", and which row or column
   * it is next to. Null when there is none, or more than one.
   */
  function findMark(use, grey, { surface, rows, cols }) {
    const cell = 24;
    const [w, h] = [(cols + 2) * cell, (rows + 2) * cell];
    const flat = use(new cv.Mat());
    cv.warpPerspective(grey, flat,
      use(cv.matFromArray(3, 3, cv.CV_64F, multiply(surface, [1 / cell, 0, -1, 0, 1 / cell, -1, 0, 0, 1]))),
      new cv.Size(w, h), cv.INTER_AREA | cv.WARP_INVERSE_MAP, cv.BORDER_REPLICATE);
    const d = flat.data;
    const middle = (list) => list.sort((a, b) => a - b)[list.length >> 1];

    // How bright the paper is and how dark the pen, near every side.
    const marks = [];
    const inkOf = (spots) => middle(spots.map(([x, y]) => {
      let darkest = 255;
      for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) darkest = Math.min(darkest, d[(y + v) * w + x + u]);
      return darkest;
    }));
    const paperOf = (spots) => middle(spots.map(([x, y]) => {
      const list = [];
      for (let v = -3; v <= 3; v++) for (let u = -3; u <= 3; u++) list.push(d[(y + v) * w + x + u]);
      return middle(list);
    }));
    for (const side of ["right", "bottom", "left", "top"]) {
      const upright = side === "right" || side === "left";
      const lanes = upright ? rows : cols;
      const line = side === "right" ? cols : side === "bottom" ? rows : 0;
      const out = side === "right" || side === "bottom" ? 1 : -1;
      // (away from the grid, along it) in squares, to pixels
      const spot = (away, along) => (upright ? [line + out * away, along] : [along, line + out * away])
        .map((v) => Math.round((v + 1) * cell));
      const each = (f) => Array.from({ length: lanes }, (_, i) => f(i + 0.5));
      const ink = inkOf(each((along) => spot(0, along)));
      const paper = paperOf(each((along) => spot(-0.5, along)));
      if (paper - ink < 25) continue;
      const limit = ink + 0.4 * (paper - ink);

      // The table around the paper has dark spots too, so first see how far
      // the paper goes next to every row.
      const [near, wide, long] = [Math.round(0.12 * cell), Math.round(0.8 * cell), lanes * cell];
      const value = (a, l) => {
        const [x, y] = spot(a / cell, l / cell);
        return d[y * w + x];
      };
      const ends = each((along) => {
        for (let a = near; a < wide; a++) {
          const across = Array.from({ length: cell - 4 }, (_, k) => value(a, (along - 0.5) * cell + 2 + k));
          if (middle(across) < paper - 0.25 * (paper - ink)) return a;
        }
        return wide;
      });
      // Dark spots that hang together.
      const dark = new Uint8Array(wide * long);
      for (let l = 0; l < long; l++) {
        const lane = Math.floor(l / cell);
        const end = Math.min(...[lane - 1, lane, lane + 1].map((i) => ends[i] ?? wide)) + 1;
        for (let a = near; a < end; a++) if (value(a, l) < limit) dark[l * wide + a] = 1;
      }
      for (let start = 0; start < dark.length; start++) {
        if (!dark[start]) continue;
        const heap = [start];
        dark[start] = 0;
        let [size, sum, least, most, reach, closest] = [0, 0, long, 0, 0, wide];
        while (heap.length) {
          const i = heap.pop();
          const [a, l] = [i % wide, Math.floor(i / wide)];
          size++;
          sum += l;
          [least, most, reach, closest] = [Math.min(least, l), Math.max(most, l), Math.max(reach, a), Math.min(closest, a)];
          for (const [u, v] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
            const [p, q] = [a + u, l + v];
            if (p < 0 || q < 0 || p >= wide || q >= long || !dark[q * wide + p]) continue;
            dark[q * wide + p] = 0;
            heap.push(q * wide + p);
          }
        }
        const part = size / (cell * cell);
        const tall = (most - least + 1) / cell;
        const deep = (reach - closest + 1) / cell;
        // As big as somebody draws an arrow.
        if (part < 0.012 || part > 0.3 || tall > 0.7 || tall < 0.1 || deep < 0.1) continue;
        if (part / (tall * deep) < 0.2) continue;
        marks.push({ side, lane: Math.floor(sum / size / cell), part });
      }
    }
    // Most people hold the board with the exit on the right, so look there first.
    for (const sides of [["right"], ["bottom", "left", "top"]]) {
      const list = marks.filter(({ side }) => sides.includes(side)).sort((a, b) => b.part - a.part);
      if (list.length && (list[1]?.part ?? 0) < 0.55 * list[0].part) return list[0];
      if (list.length > 1) return null;
    }
    return null;
  }

  /** The same board, seen so that the side with the arrow is on the right. */
  function turnTo({ side, lane }, board) {
    const { surface, rows, cols } = board;
    const turned = {
      right: { map: null, rows, cols, exit: lane },
      bottom: { map: [0, -1, cols, 1, 0, 0, 0, 0, 1], rows: cols, cols: rows, exit: cols - 1 - lane },
      left: { map: [-1, 0, cols, 0, -1, rows, 0, 0, 1], rows, cols, exit: rows - 1 - lane },
      top: { map: [0, 1, 0, -1, 0, rows, 0, 0, 1], rows: cols, cols: rows, exit: lane },
    }[side];
    return {
      ...board, rows: turned.rows, cols: turned.cols, exit: turned.exit,
      surface: turned.map ? multiply(surface, turned.map) : surface,
    };
  }

  return {
    /** Lines up a board that is already known, see snap(). */
    adjust(use, grey, { surface, rows, cols }) {
      return snap(use, grey, asGuess(surface, { rows, cols }), { shape: { rows, cols }, trust: 1.2 });
    },

    /**
     * How much of each line between two squares can be seen, 0 to 1, and the
     * colour in the middle of every square: what car-reader.js needs.
     * `board` is { surface, rows, cols }, with the homography from squares to
     * pixels. `sign` is 1 for dark lines and -1 for light ones, when that is
     * known from before.
     */
    borders(use, colour, { surface, rows, cols }, { cell = 48, sign: known = 0 } = {}) {
      const side = (cols + 2) * cell; // one square more on every side
      const toFlat = [1 / cell, 0, -1, 0, 1 / cell, -1, 0, 0, 1];
      const list = (length, f) => Array.from({ length }, (_, i) => f(i));
      const flat = use(new cv.Mat());
      cv.warpPerspective(colour, flat, use(cv.matFromArray(3, 3, cv.CV_64F, multiply(surface, toFlat))),
        new cv.Size(side, (rows + 2) * cell), cv.INTER_LINEAR | cv.WARP_INVERSE_MAP, cv.BORDER_REPLICATE);
      const grey = use(new cv.Mat());
      cv.cvtColor(flat, grey, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(grey, grey, new cv.Size(3, 3), 0);

      const pixel = (v) => Math.round((v + 1) * cell);
      const seen = (sign) => {
        const maps = lineMaps(grey, cell, sign, 0.24);
        // How strong the line is at spots along a border: the best near it.
        const along = (row, col, horizontal) => {
          const samples = [];
          for (let t = 0.2; t <= 0.8; t += Math.max(0.03, 1 / cell)) {
            let best = 0;
            for (let u = -0.19; u <= 0.19; u += 0.8 / cell) {
              const [x, y] = horizontal ? [col + 1 + u, row + t] : [col + t, row + 1 + u];
              const at = pixel(y) * side + pixel(x);
              const next = horizontal ? side : 1;
              const values = horizontal ? maps.down : maps.across;
              best = Math.max(best, (values[at] * 2 + values[at - next] + values[at + next]) / 4);
            }
            samples.push(best);
          }
          return samples;
        };
        const right = list(rows, (row) => list(cols - 1, (col) => along(row, col, true)));
        const below = list(rows - 1, (row) => list(cols, (col) => along(row, col, false)));
        // Most borders are lines, so this is how strong a line is here.
        const middles = [...right.flat(), ...below.flat()]
          .map((samples) => [...samples].sort((a, b) => a - b)[samples.length >> 1]).sort((a, b) => a - b);
        const strong = middles[Math.floor(middles.length * 0.7)];
        // The line around the grid is never covered, so it shows best whether
        // this board has dark lines or light ones.
        const around = [
          ...list(rows, (i) => [along(i, -1, true), along(i, cols - 1, true)]),
          ...list(cols, (i) => [along(-1, i, false), along(rows - 1, i, false)]),
        ].flat(2).sort((a, b) => a - b);
        const part = (samples) =>
          Math.round((100 * samples.filter((v) => v > 0.3 * strong).length) / samples.length) / 100;
        return { sign, strong, outer: around[Math.floor(around.length / 2)], right: right.map((r) => r.map(part)), below: below.map((r) => r.map(part)) };
      };
      let best = seen(known || 1);
      if (!known) {
        const light = seen(-1);
        if (light.outer > best.outer) best = light;
      }
      const { sign, strong, right, below } = best;

      const d = flat.data;
      const colours = list(rows * cols, (i) => {
        const [x, y] = [pixel((i % cols) + 0.5), pixel(Math.floor(i / cols) + 0.5)];
        const r = Math.round(cell * 0.18);
        // The middle value, so a pen line through the square doesn't count.
        return [0, 1, 2].map((k) => {
          const values = [];
          for (let v = y - r; v <= y + r; v++) {
            for (let u = x - r; u <= x + r; u++) values.push(d[(v * side + u) * 4 + k]);
          }
          return values.sort((a, b) => a - b)[values.length >> 1];
        });
      });
      return { sign, strong, borders: { right, below }, colours };
    },

    /**
     * Looks for a board without printed markers in a grey picture:
     * { dice, seen, surface, rows, cols, exit, sure }
     *   dice     the 4 papers with dots, each with 4 corners in pixels, or null
     *   seen     the papers seen, also when some are missing
     *   surface  homography from squares to pixels, or null
     *   exit     the row with the arrow, or null when there is none
     *   sure     whether it lies exactly on lines
     * `papers` is { corners, rows, cols }: where the papers' corners are on the
     * board, 4 lists of 4 corners in squares, when that is known from before.
     * `shape` is { rows, cols } when only such a board will do, `expect` when
     * it is just likely.
     */
    find(use, grey, { papers = null, detail = 192, shape = null, expect = null } = {}) {
      const expected = shape ?? expect ?? { rows: 6, cols: 6 };
      const into = { dice: [], grids: [], loose: [], least: grey.cols * grey.rows * 0.08 };
      const scale = grey.cols / 540;
      const odd = (v) => 2 * Math.round((v * scale - 1) / 2) + 1;
      // The usual look, one for thick pens, and one that skips squared paper.
      for (const [reach, least] of [[31, 10], [61, 26], [21, 40]]) {
        shapes(use, grey, odd(reach), least, into);
      }
      // Strong printed lines can tie everything together. A pen is stronger.
      if (into.grids.length === 0 && into.dice.length === 0) shapes(use, grey, odd(21), 85, into);
      const { four, seen } = chooseDice(into.dice);
      const dice = four && inOrder(use, four);

      const guesses = []; // { map, trust, sided }: `sided` when it knows the first corner
      let known = null;
      if (dice) {
        if (papers) {
          const map = use(cv.findHomography(
            use(cv.matFromArray(16, 1, cv.CV_32FC2, papers.corners.flat(2))),
            use(cv.matFromArray(16, 1, cv.CV_32FC2, dice.flat(2))), cv.RANSAC, 6 * scale));
          if (map.rows === 3) {
            const surface = [...map.data64F];
            const off = papers.corners.flat().map((p, i) => far(project(surface, p), dice.flat()[i]));
            // Otherwise somebody moved a paper.
            if (off.filter((v) => v < 5 * scale).length >= 13) known = { ...papers, surface, exit: null };
          }
          if (known) guesses.push({ map: asGuess(known.surface, papers), trust: 1.2, sided: true });
        }
        // The corners that face the middle are near the corners of the grid.
        const near = dice.map((points, i) => points[(i + 2) % 4]);
        const gap = 0.04;
        guesses.push({
          map: fourPoints(use, [[-gap, -gap], [1 + gap, -gap], [1 + gap, 1 + gap], [-gap, 1 + gap]], near),
          trust: 0.35, sided: true,
        });
      }
      // The grid itself. Its top is the side that is up in the picture.
      const grids = into.grids.length ? into.grids.sort((a, b) => b.cells - a.cells).slice(0, 3)
        : into.loose.sort((a, b) => b.strokes - a.strokes).slice(0, 2);
      for (const { points } of grids) {
        const sums = points.map(([x, y]) => x + y);
        let first = sums.indexOf(Math.min(...sums));
        // The dots know better which corner is the first, even one paper. But
        // only outside the grid: a square of the grid can look like one too.
        const toGrid = fourPoints(use, points, UNIT);
        const outside = (v) => (v > -0.37 && v < -0.03) || (v > 1.03 && v < 1.37);
        const votes = [0, 0, 0, 0];
        for (const { id, middle, times } of toGrid ? seen : []) {
          const [x, y] = project(toGrid, middle);
          if (!outside(x) || !outside(y)) continue;
          const corner = y < 0 ? (x < 0 ? 0 : 1) : (x < 0 ? 3 : 2);
          votes[(corner - id + 4) % 4] += times;
        }
        const sided = Math.max(...votes) > 0;
        if (sided) first = votes.indexOf(Math.max(...votes));
        guesses.push({
          map: fourPoints(use, UNIT, [0, 1, 2, 3].map((i) => points[(first + i) % 4])), trust: 1.2, sided,
        });
      }

      let best = null;
      // Dark lines first, for every guess: between the printed lines of squared
      // paper there are light ones too.
      for (const sign of [1, -1]) {
        for (const { map, trust, sided } of guesses) {
          if (!map) continue;
          const found = snap(use, grey, map, { detail, sign, trust, expected: [expected.rows, expected.cols] });
          if (found && (!best || found.sure > best.sure || (found.sure === best.sure && found.total > best.total))) {
            best = { ...found, sided };
          }
          if (found?.sure) break;
        }
        if (best?.sure) break;
      }
      const answer = { dice, seen: seen.map((one) => one.points), exit: null, sure: Boolean(best?.sure || known) };
      if (best?.sure) {
        const mark = findMark(use, grey, best);
        // Dots already say which way round the board lies, even one paper.
        const board = mark && (!best.sided || mark.side === "right") ? turnTo(mark, best) : { ...best, exit: null };
        if (!shape || (board.rows === shape.rows && board.cols === shape.cols)) return { ...answer, ...board, sure: true };
        return { ...answer, surface: null, rows: 0, cols: 0, sure: false };
      }
      if (known) return { ...answer, ...known };
      if (dice && !shape) {
        const { rows, cols } = expected; // the person can change it
        const { map } = guesses[0];
        return { ...answer, surface: multiply(map, [1 / cols, 0, 0, 0, 1 / rows, 0, 0, 0, 1]), rows, cols };
      }
      return { ...answer, surface: null, rows: 0, cols: 0, sure: false };
    },

    /** The row with the arrow on a board that is known, or null. */
    exitOf(use, grey, board) {
      const mark = findMark(use, grey, board);
      return mark?.side === "right" ? mark.lane : null;
    },
  };
}
