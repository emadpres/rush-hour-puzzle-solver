// Finds a board without printed markers: drawn with a pen, or with four pieces
// of paper around it that have a square with 1 to 4 dots. Runs in the vision
// worker, next to vision.js, so this is a classic script too.
//
// Two steps. First a rough guess of where the 6 x 6 grid is: from the dots, or
// from the drawn grid itself. Then the guess is lined up with the lines.

/* exported createPaper */
function createPaper(cv, { multiply, invert, project }) {
  const CORNERS = [[0, 0], [6, 0], [6, 6], [0, 6]];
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

    for (let i = 0; i < contours.size(); i++) {
      if (t[i * 4 + 2] < 0) continue; // nothing inside
      const contour = use(contours.get(i));
      if (contour.rows < 4) continue;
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
        // A grid: many holes of about 1/36.
        const cells = inside(i).map(shape).filter(({ area }) => area > 0.008 * size && area < 0.036 * size);
        if (cells.length < 9) continue;
        const points = fourCorners(use, contour, 0.9);
        if (points) into.grids.push({ points, cells: cells.length, size });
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

  const AROUND = 1; // squares around the grid that are looked at too

  /**
   * Where thin lines are, in a flat picture of the guess: brighter on both
   * sides means a dark line. `sign` is 1 for dark lines, -1 for light ones.
   * Looks close by for thin lines next to a car, and further for thick ones.
   * With `near`, only that close to where grid lines should be, in squares.
   */
  function lineMaps(flat, side, cell, sign, near = 1) {
    const d = flat.data;
    const [down, across] = [new Float32Array(side * side), new Float32Array(side * side)];
    const last = Math.max(3, Math.round(cell * 0.15));
    const isNear = Array.from({ length: side }, (_, i) => {
      const at = i / cell - AROUND;
      return Math.abs(at - Math.round(at)) <= near;
    });
    for (const step of new Set([Math.max(2, Math.round(cell * 0.075)), last])) {
      for (let y = last; y < side - last; y++) {
        for (let x = last; x < side - last; x++) {
          if (!isNear[x] && !isNear[y]) continue;
          const i = y * side + x;
          const here = d[i] * sign;
          if (isNear[x]) {
            const a = Math.min(d[i - step] * sign, d[i + step] * sign) - here;
            if (a > down[i]) down[i] = a;
          }
          if (isNear[y]) {
            const b = Math.min(d[i - step * side] * sign, d[i + step * side] * sign) - here;
            if (b > across[i]) across[i] = b;
          }
        }
      }
    }
    return { down, across };
  }

  /** The place and distance of 7 even lines, from how dark every column is. */
  function comb(profile, cell) {
    const strong = [...profile].sort((a, b) => a - b)[Math.floor(profile.length * 0.93)] || 1;
    const p = profile.map((v) => Math.min(1, v / strong));
    const at = (x) => {
      const i = Math.floor(x);
      return i < 0 || i >= p.length - 1 ? 0 : p[i] + (p[i + 1] - p[i]) * (x - i);
    };
    let best = { score: -Infinity, first: 0, step: cell };
    for (let step = cell * 0.76; step <= cell * 1.12; step += cell * 0.01) {
      for (let first = cell * (AROUND - 0.5); first <= cell * (AROUND + 1.1); first += cell * 0.03) {
        let score = -0.6 * (at(first - step) + at(first + 7 * step));
        for (let i = 0; i < 7; i++) {
          score += at(first + i * step) - (i < 6 ? 0.5 * at(first + (i + 0.5) * step) : 0);
        }
        // The guess is usually about right.
        score -= 0.4 * Math.abs(first + 3 * step - cell * (AROUND + 3)) / cell;
        if (score > best.score) best = { score, first, step };
      }
    }
    return best;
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
   * Moves a guess (homography from squares to pixels) onto the lines.
   * `cell` is how many pixels a square gets while looking. Returns
   * { surface, sure }, or null when there are no lines.
   */
  function snap(use, grey, guess, { cell = 32, sign = 1 } = {}) {
    const side = Math.round((6 + 2 * AROUND) * cell);
    const toFlat = [1 / cell, 0, -AROUND, 0, 1 / cell, -AROUND, 0, 0, 1]; // flat pixels to squares
    const flat = use(new cv.Mat());
    cv.warpPerspective(grey, flat, use(cv.matFromArray(3, 3, cv.CV_64F, multiply(guess, toFlat))),
      new cv.Size(side, side), cv.INTER_LINEAR | cv.WARP_INVERSE_MAP, cv.BORDER_REPLICATE);
    cv.GaussianBlur(flat, flat, new cv.Size(3, 3), 0);
    const maps = lineMaps(flat, side, cell, sign);

    // Where the 7 lines are roughly, each way.
    const [from, to] = [Math.round(cell * (AROUND + 0.6)), Math.round(cell * (AROUND + 5.4))];
    const profiles = [new Float32Array(side), new Float32Array(side)];
    for (let y = 0; y < side; y++) {
      for (let x = 0; x < side; x++) {
        if (y >= from && y < to) profiles[0][x] += Math.min(60, maps.down[y * side + x]);
        if (x >= from && x < to) profiles[1][y] += Math.min(60, maps.across[y * side + x]);
      }
    }
    const reach = Math.max(1, Math.round(cell * 0.1));
    const [right, below] = profiles.map((profile) => comb(profile.map((_, i) => {
      let sum = 0;
      for (let k = -reach; k <= reach; k++) sum += (profile[i + k] ?? 0) * (reach + 1 - Math.abs(k));
      return sum;
    }), cell));

    // From flat pixels to squares.
    let map = [1 / right.step, 0, -right.first / right.step, 0, 1 / below.step, -below.first / below.step, 0, 0, 1];
    const all = [...maps.down, ...maps.across].filter((v) => v > 3).sort((a, b) => a - b);
    const strong = all[Math.floor(all.length * 0.85)] ?? 0;
    if (strong < 8) return null;

    const PARTS = 36; // spots on every line
    let hits = null;
    for (const gate of [0.32, 0.24, 0.16, 0.12, 0.1]) {
      const back = invert(map);
      const spots = [];
      hits = [new Array(7).fill(0), new Array(7).fill(0)];
      for (const upright of [true, false]) {
        const values = upright ? maps.down : maps.across;
        for (let c = 0; c < 7; c++) {
          for (let n = 0; n < PARTS; n++) {
            const along = ((n + 0.5) * 6) / PARTS;
            const [a, b] = [c - gate, c + gate].map((v) => project(back, upright ? [v, along] : [along, v]));
            const steps = Math.ceil(far(a, b));
            let best = { value: strong * 0.3, x: 0, y: 0 };
            for (let i = 0; i <= steps; i++) {
              const x = a[0] + ((b[0] - a[0]) * i) / steps;
              const y = a[1] + ((b[1] - a[1]) * i) / steps;
              if (x < 1 || y < 1 || x > side - 2 || y > side - 2) continue;
              const [X, Y] = [Math.round(x), Math.round(y)];
              // Steadier along the line, and a bit less further away.
              const next = upright ? side : 1;
              const at = Y * side + X;
              const value = ((values[at] * 2 + values[at - next] + values[at + next]) / 4) *
                (1 - 0.35 * Math.abs((2 * i) / steps - 1));
              if (value > best.value) best = { value, x: X, y: Y };
            }
            if (best.x) spots.push({ ...best, upright, c, weight: Math.min(1, best.value / strong) });
          }
        }
      }
      if (spots.length < 60) return null;
      // Fit, then trust the spots less that don't agree.
      for (let round = 0; round < 4; round++) {
        const next = solveLines(spots);
        if (!next) return null;
        map = next;
        for (const spot of spots) {
          const seen = project(map, [spot.x, spot.y]);
          const off = (seen[spot.upright ? 0 : 1] - spot.c) / 0.05;
          spot.weight = Math.min(1, spot.value / strong) / (1 + off * off);
        }
      }
      for (const spot of spots) {
        const seen = project(map, [spot.x, spot.y]);
        if (Math.abs(seen[spot.upright ? 0 : 1] - spot.c) < 0.09) hits[spot.upright ? 0 : 1][spot.c] += 1 / PARTS;
      }
    }

    // Cars hide inner lines, but never the four outer ones.
    const outer = Math.min(hits[0][0], hits[0][6], hits[1][0], hits[1][6]);
    const good = hits.flat().filter((part) => part > 0.35).length;
    const surface = multiply(multiply(guess, toFlat), invert(map));
    const corners = CORNERS.map((c) => project(surface, c));
    if (!corners.flat().every(Number.isFinite) || !turnsRight(corners)) return null;
    const total = hits.flat().reduce((a, b) => a + b, 0);
    return { surface: surface.map((v) => v / surface[8]), sure: outer > 0.33 && good >= 9 && total > 6.5, total };
  }

  return {
    snap,

    /**
     * How much of each line between two squares can be seen, 0 to 1, and the
     * colour in the middle of every square: what car-reader.js needs.
     * `surface` is the homography from squares to pixels. `sign` is 1 for dark
     * lines and -1 for light ones, when that is known from before.
     */
    borders(use, colour, surface, { cell = 48, sign: known = 0 } = {}) {
      const side = Math.round((6 + 2 * AROUND) * cell);
      const toFlat = [1 / cell, 0, -AROUND, 0, 1 / cell, -AROUND, 0, 0, 1];
      const flat = use(new cv.Mat());
      cv.warpPerspective(colour, flat, use(cv.matFromArray(3, 3, cv.CV_64F, multiply(surface, toFlat))),
        new cv.Size(side, side), cv.INTER_LINEAR | cv.WARP_INVERSE_MAP, cv.BORDER_REPLICATE);
      const grey = use(new cv.Mat());
      cv.cvtColor(flat, grey, cv.COLOR_RGBA2GRAY);
      cv.GaussianBlur(grey, grey, new cv.Size(3, 3), 0);

      const pixel = (v) => Math.round((v + AROUND) * cell);
      const seen = (sign) => {
        const maps = lineMaps(grey, side, cell, sign, 0.24);
        // How strong the line is at spots along a border: the best near it.
        const along = (row, col, horizontal) => {
          const list = [];
          for (let t = 0.2; t <= 0.8; t += Math.max(0.03, 1 / cell)) {
            let best = 0;
            for (let u = -0.19; u <= 0.19; u += 0.8 / cell) {
              const [x, y] = horizontal ? [col + 1 + u, row + t] : [col + t, row + 1 + u];
              const at = pixel(y) * side + pixel(x);
              const next = horizontal ? side : 1;
              const values = horizontal ? maps.down : maps.across;
              best = Math.max(best, (values[at] * 2 + values[at - next] + values[at + next]) / 4);
            }
            list.push(best);
          }
          return list;
        };
        const right = Array.from({ length: 6 }, (_, row) => Array.from({ length: 5 }, (_, col) => along(row, col, true)));
        const below = Array.from({ length: 5 }, (_, row) => Array.from({ length: 6 }, (_, col) => along(row, col, false)));
        // Most borders are lines, so this is how strong a line is here.
        const middles = [...right.flat(), ...below.flat()]
          .map((list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)]).sort((a, b) => a - b);
        const strong = middles[Math.floor(middles.length * 0.7)];
        // The line around the grid is never covered, so it shows best whether
        // this board has dark lines or light ones.
        const around = [0, 1, 2, 3, 4, 5].flatMap((i) =>
          [along(i, -1, true), along(i, 5, true), along(-1, i, false), along(5, i, false)]).flat()
          .sort((a, b) => a - b);
        const part = (list) => Math.round((100 * list.filter((v) => v > 0.3 * strong).length) / list.length) / 100;
        return { sign, strong, outer: around[Math.floor(around.length / 2)], right: right.map((r) => r.map(part)), below: below.map((r) => r.map(part)) };
      };
      let best = seen(known || 1);
      if (!known) {
        const light = seen(-1);
        if (light.outer > best.outer) best = light;
      }
      const { sign, strong, right, below } = best;

      const d = flat.data;
      const colours = Array.from({ length: 36 }, (_, i) => {
        const [x, y] = [pixel((i % 6) + 0.5), pixel(Math.floor(i / 6) + 0.5)];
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
     * { dice, seen, surface, sure }
     *   dice     the 4 papers with dots, each with 4 corners in pixels, or null
     *   seen     the papers seen, also when some are missing
     *   surface  homography from squares to pixels, or null
     *   sure     whether it lies exactly on lines
     * `papers` is where the papers' corners are on the board, when that is
     * known from before: 4 lists of 4 corners in squares.
     */
    find(use, grey, { papers = null, cell = 32 } = {}) {
      const into = { dice: [], grids: [] };
      const scale = grey.cols / 540;
      const odd = (v) => 2 * Math.round((v * scale - 1) / 2) + 1;
      // The usual look, one for thick pens, and one that skips squared paper.
      for (const [reach, least] of [[31, 10], [61, 26], [21, 40]]) {
        shapes(use, grey, odd(reach), least, into);
      }
      const { four, seen } = chooseDice(into.dice);
      const dice = four && inOrder(use, four);

      const guesses = [];
      let known = null;
      if (dice) {
        if (papers) {
          const map = use(cv.findHomography(
            use(cv.matFromArray(16, 1, cv.CV_32FC2, papers.flat(2))),
            use(cv.matFromArray(16, 1, cv.CV_32FC2, dice.flat(2))), cv.RANSAC, 6 * scale));
          if (map.rows === 3) {
            known = [...map.data64F];
            const off = papers.flat().map((p, i) => far(project(known, p), dice.flat()[i]));
            // Somebody moved a paper.
            if (off.filter((v) => v < 5 * scale).length < 13) known = null;
          }
          if (known) guesses.push(known);
        }
        // The corners that face the middle are near the corners of the grid.
        const near = dice.map((points, i) => points[(i + 2) % 4]);
        const gap = 0.25;
        guesses.push(fourPoints(use, [[-gap, -gap], [6 + gap, -gap], [6 + gap, 6 + gap], [-gap, 6 + gap]], near));
      }
      // The grid itself. Its top is the side that is up in the picture.
      const grids = into.grids.sort((a, b) => b.cells - a.cells).slice(0, 2);
      for (const { points } of grids) {
        const sums = points.map(([x, y]) => x + y);
        let first = sums.indexOf(Math.min(...sums));
        // The dots know better which corner is the first, even one paper. But
        // only outside the grid: a square of the grid can look like one too.
        const toGrid = fourPoints(use, points, CORNERS);
        const outside = (v) => (v > -2.2 && v < -0.2) || (v > 6.2 && v < 8.2);
        const votes = [0, 0, 0, 0];
        for (const { id, middle, times } of toGrid ? seen : []) {
          const [x, y] = project(toGrid, middle);
          if (!outside(x) || !outside(y)) continue;
          const corner = y < 0 ? (x < 0 ? 0 : 1) : (x < 0 ? 3 : 2);
          votes[(corner - id + 4) % 4] += times;
        }
        if (Math.max(...votes) > 0) first = votes.indexOf(Math.max(...votes));
        guesses.push(fourPoints(use, CORNERS, [0, 1, 2, 3].map((i) => points[(first + i) % 4])));
      }

      let best = null;
      for (const guess of guesses) {
        if (!guess) continue;
        for (const sign of [1, -1]) {
          const found = snap(use, grey, guess, { cell, sign });
          if (found && (!best || found.sure > best.sure || (found.sure === best.sure && found.total > best.total))) {
            best = found;
          }
          if (found?.sure) break;
        }
        if (best?.sure) break;
      }
      const surface = best?.sure ? best.surface : dice ? guesses[0] : null;
      return { dice, seen: seen.map((one) => one.points), surface, sure: Boolean(best?.sure || known) };
    },
  };
}
