// Follows a flat surface from picture to picture, so that things drawn on it
// seem to stand there. Runs inside vision-worker.js, and in Node for the
// tests. A classic script, like vision.js.
//
// It holds on to small points in the picture: the corners of the markers and
// the crossings of the grid when the board is there, or any corners and spots
// on the table otherwise. Optical flow finds each point again in the next
// picture, and together they tell how the surface lies.
//
// Positions on the surface are in squares, like in geometry.js. On a table
// without a board the same 6 x 6 grid is simply imagined there. How the table
// lies is first taken from the motion sensor, and then worked out from the
// pictures themselves while the camera moves, together with the lens.

/* exported createTracker */
function createTracker(cv, findMarkers, paper = null) {
  const MOST = 90; // points to follow
  const FEWEST = 10; // fewer than this is lost
  const CELLS = [7, 9]; // points are spread over this many parts of the picture
  const FIND_MARKERS_EVERY = 10; // pictures
  const FIND_BOARD_EVERY = 4;
  const REFILL_EVERY = 12;
  const LINE_UP_EVERY = 6;
  const MOST_KEPT = 12; // pictures of the table to line up with
  const USUAL_LENS = 0.78; // fits most phones and tablets: 0.72 to 0.84
  const MOST_VIEWS = 24;
  const IDEAS = 5;
  const ENOUGH = 40; // views after the angle is settled, then it is left alone
  // How far off the first idea of the table may be, in radians.
  const [GUESSED, SENSED, TRUSTED] = [0.6, 0.15, 0.03];

  let before = null; // the last picture, in grey
  // { on, at, fixed }: `at` is where a point is in the picture now. `on` is
  // where it is on the board, in squares, or for a table where it was in the
  // first picture.
  let points = [];
  let surface = null; // homography from `on` to `at`
  let table = null; // see "how the table lies"
  let views = []; // the surface from clearly different sides
  let lens = USUAL_LENS; // focal length divided by the longer side of the frame
  let kept = []; // { grey, surface, spots }, see "lining up with kept pictures"
  let missing = 0; // how many pictures ago the table was lost, or 0
  let kind = null; // "markers", "table" or "board": a drawn one
  let size = { rows: 6, cols: 6 }; // of the board
  let adrift = 0; // how often in a row lining up with kept pictures failed
  let count = 0;

  function tidily(work) {
    const made = [];
    try {
      return work((object) => {
        made.push(object);
        return object;
      });
    } finally {
      for (const object of made) object.delete();
    }
  }

  const project = (m, [x, y]) => {
    const w = m[6] * x + m[7] * y + m[8];
    return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
  };
  const multiply = (a, b) => a.map((_, i) => {
    const row = Math.floor(i / 3) * 3;
    const col = i % 3;
    return a[row] * b[col] + a[row + 1] * b[col + 3] + a[row + 2] * b[col + 6];
  });
  function invert([a, b, c, d, e, f, g, h, i]) {
    const [A, B, C] = [e * i - f * h, f * g - d * i, d * h - e * g];
    const det = a * A + b * B + c * C;
    return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d]
      .map((v) => v / det);
  }
  const cross = (a, b) =>
    [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const length = (a) => Math.hypot(...a);
  const unit = (a) => a.map((v) => v / length(a));

  const lensOf = (picture, strength = lens) => {
    const f = strength * (picture.longSide ?? Math.max(picture.width, picture.height));
    return [f, 0, picture.width / 2, 0, f, picture.height / 2, 0, 0, 1];
  };

  function forget() {
    before?.delete();
    before = null;
    letGo();
    count = 0;
  }

  function letGo() {
    points = [];
    surface = null;
    kind = null;
    table = null;
    views = [];
    missing = 0;
    dropKept();
  }

  /** Out of sight. Markers are found again, all else by the kept pictures. */
  function lose() {
    if (kind === "markers") {
      letGo();
      return;
    }
    points = [];
    surface = null;
    missing = 1;
  }

  // ------------------------------------------------------ following points

  /** Finds the points again. Drops those that don't lead back to their start. */
  function follow(use, grey) {
    if (!before || points.length === 0) return;
    const n = points.length;
    const [from, to, back, found, foundBack, error] =
      [use(cv.matFromArray(n, 1, cv.CV_32FC2, points.flatMap((p) => p.at))),
        ...Array.from({ length: 5 }, () => use(new cv.Mat()))];
    const area = new cv.Size(15, 15);
    cv.calcOpticalFlowPyrLK(before, grey, from, to, found, error, area, 3);
    cv.calcOpticalFlowPyrLK(grey, before, to, back, foundBack, error, area, 3);
    const t = to.data32F;
    const b = back.data32F;
    points = points.flatMap((point, i) => {
      const same = Math.hypot(b[2 * i] - point.at[0], b[2 * i + 1] - point.at[1]) < 0.8;
      const inside = t[2 * i] > 2 && t[2 * i + 1] > 2 &&
        t[2 * i] < grey.cols - 2 && t[2 * i + 1] < grey.rows - 2;
      return found.data[i] && foundBack.data[i] && same && inside
        ? [{ ...point, at: [t[2 * i], t[2 * i + 1]] }] : [];
    });
  }

  /** Works out how the surface lies from the points, ignoring odd ones. */
  function fit(use) {
    if (points.length < 4) return null;
    const n = points.length;
    const on = use(cv.matFromArray(n, 1, cv.CV_32FC2, points.flatMap((p) => p.on)));
    const at = use(cv.matFromArray(n, 1, cv.CV_32FC2, points.flatMap((p) => p.at)));
    const agree = use(new cv.Mat());
    const map = use(cv.findHomography(on, at, cv.RANSAC, 2.5, agree));
    if (map.rows !== 3) return null;
    const agreed = points.filter((_, i) => agree.data[i]);
    const needed = kind === "markers" ? 7 : FEWEST;
    if (agreed.length < needed || agreed.length < n * 0.35) return null;
    points = agreed;
    return [...map.data64F];
  }

  // -------------------------------------------------------- finding points

  function useMarkers(found, markers) {
    const ids = Object.keys(found);
    if (ids.length < 2) return false;
    const corners = ids.flatMap((id) =>
      found[id].map((at, i) => ({ on: markers[id][i], at, fixed: true })));
    if (ids.length < 3) {
      if (kind !== "markers") return false;
      // Too few to start from, but good to steady the points we have.
      points = [...corners, ...points.filter((p) => !p.fixed)];
      return true;
    }
    points = corners;
    kind = "markers";
    return true;
  }

  // Grid crossings are known exactly, so they hold the board when hands cover
  // the markers.
  function addCrossings(grey) {
    points = points.filter((p) => p.fixed);
    for (let x = 0; x <= size.cols; x++) {
      for (let y = 0; y <= size.rows; y++) {
        const at = project(surface, [x, y]);
        if (at[0] > 8 && at[1] > 8 && at[0] < grey.cols - 8 && at[1] < grey.rows - 8) {
          points.push({ on: [x, y], at, fixed: false });
        }
      }
    }
  }

  /** The strongest corner in every part of the picture that has too few. */
  function addSpots(use, grey) {
    const [across, down] = CELLS;
    const wide = grey.cols / across;
    const tall = grey.rows / down;
    const cellOf = ([x, y]) => Math.min(down - 1, Math.floor(y / tall)) * across +
      Math.min(across - 1, Math.floor(x / wide));
    const have = new Array(across * down).fill(0);
    for (const { at } of points) have[cellOf(at)]++;
    if (points.length >= MOST) return;

    const strength = use(new cv.Mat());
    cv.cornerMinEigenVal(grey, strength, 5, 3);
    const s = strength.data32F;
    const cols = grey.cols;
    const best = have.map(() => ({ value: 0, x: 0, y: 0 }));
    let strongest = 0;
    for (let y = 10; y < grey.rows - 10; y += 2) {
      for (let x = 10; x < cols - 10; x += 2) {
        const value = s[y * cols + x];
        const cell = best[cellOf([x, y])];
        if (value > cell.value) Object.assign(cell, { value, x, y });
        if (value > strongest) strongest = value;
      }
    }
    const back = invert(surface);
    best.map((spot, cell) => ({ ...spot, cell }))
      .filter(({ value, cell }) => have[cell] < 2 && value > Math.max(strongest * 0.004, 0.00002))
      .sort((a, b) => b.value - a.value)
      .slice(0, MOST - points.length)
      .forEach(({ x, y }) => {
        if (points.some(({ at }) => Math.hypot(at[0] - x, at[1] - y) < 9)) return;
        points.push({ on: project(back, [x, y]), at: [x, y], fixed: false });
      });
  }

  // --------------------------------------- lining up with kept pictures

  // Following from picture to picture creeps: every step is off by a hair, and
  // that adds up. So a few pictures are kept, and the table is lined up with
  // the best one of them again and again. They also help to find the table
  // again after it was out of sight.

  /** How useful a kept picture is for this view: 1 is best, 0 is useless. */
  function usefulness(picture, view, cols, rows) {
    const back = multiply(picture.surface, invert(view));
    let inside = 0;
    let stretch = 0;
    for (let i = 0; i < 25; i++) {
      const x = ((i % 5) + 0.5) * (cols / 5);
      const y = (Math.floor(i / 5) + 0.5) * (rows / 5);
      const [a, b, c] = [[x, y], [x + 4, y], [x, y + 4]].map((spot) => project(back, spot));
      if (a[0] < 8 || a[1] < 8 || a[0] > picture.grey.cols - 8 || a[1] > picture.grey.rows - 8) continue;
      const area = ((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])) / 16;
      if (!(area > 0)) continue;
      inside++;
      stretch += Math.abs(Math.log2(area));
    }
    return inside === 0 ? 0 : inside / 25 - (0.12 * stretch) / inside;
  }

  // clone() shares the pixels, and they stay until both are deleted.
  function dropKept() {
    for (const { grey, spots } of kept) {
      grey.delete();
      spots?.keys.delete();
      spots?.codes.delete();
    }
    kept = [];
    adrift = 0;
  }

  function keep(grey) {
    if (kept.length < MOST_KEPT) kept.push({ grey: grey.clone(), surface, spots: null });
  }

  /** Takes out the creeping. Returns whether it could line up. */
  function lineUp(use, grey) {
    // The oldest ones have crept the least.
    const scores = kept.map((picture, i) => usefulness(picture, surface, grey.cols, grey.rows) - 0.01 * i);
    const score = Math.max(...scores);
    const best = kept[scores.indexOf(score)];
    let done = false;
    if (score > 0.3) {
      const turned = use(new cv.Mat());
      const over = multiply(surface, invert(best.surface));
      // Not smoothed: that's four times faster, and over all points as exact.
      cv.warpPerspective(best.grey, turned, use(cv.matFromArray(3, 3, cv.CV_64F, over)),
        new cv.Size(grey.cols, grey.rows), cv.INTER_NEAREST);
      const back = invert(over);
      const seen = points.filter(({ at }) => {
        const [x, y] = project(back, at);
        return x > 10 && y > 10 && x < best.grey.cols - 10 && y < best.grey.rows - 10;
      });
      const pairs = seen.length < FEWEST ? [] : match(use, grey, turned, seen.map((p) => p.at));
      if (pairs.length >= FEWEST && pairs.length > seen.length * 0.3) {
        const flat = (k) => use(cv.matFromArray(pairs.length, 1, cv.CV_32FC2, pairs.flatMap((pair) => pair[k])));
        const agree = use(new cv.Mat());
        const fix = use(cv.findHomography(flat(1), flat(0), cv.RANSAC, 1.5, agree));
        const right = agree.data.reduce((sum, v) => sum + v, 0);
        if (fix.rows === 3 && right >= FEWEST && right > pairs.length * 0.5) {
          surface = multiply([...fix.data64F], surface);
          const home = invert(surface);
          points = points.map((point) => ({ ...point, on: project(home, point.at) }));
          done = true;
        }
      }
    }
    if (score < 0.62) keep(grey);
    return done;
  }

  /** Follows spots from one picture to another: a list of [from, to]. */
  function match(use, one, two, spots) {
    const [to, back, found, foundBack, error] = Array.from({ length: 5 }, () => use(new cv.Mat()));
    const from = use(cv.matFromArray(spots.length, 1, cv.CV_32FC2, spots.flat()));
    const area = new cv.Size(17, 17);
    cv.calcOpticalFlowPyrLK(one, two, from, to, found, error, area, 2);
    cv.calcOpticalFlowPyrLK(two, one, to, back, foundBack, error, area, 2);
    const [t, b] = [to.data32F, back.data32F];
    return spots.flatMap(([x, y], i) =>
      (found.data[i] && foundBack.data[i] && Math.hypot(b[2 * i] - x, b[2 * i + 1] - y) < 0.5
        ? [[[x, y], [t[2 * i], t[2 * i + 1]]]] : []));
  }

  // Spots that are easy to recognise, with a code for how each one looks.
  function describe(grey) {
    const finder = new cv.ORB(600);
    const all = new cv.Mat();
    const keys = new cv.KeyPointVector();
    const codes = new cv.Mat();
    finder.detectAndCompute(grey, all, keys, codes);
    finder.delete();
    all.delete();
    return { keys, codes };
  }

  /** Looks for the lost table in this picture, with one kept picture at a time. */
  function search(use, grey) {
    const picture = kept[(missing * 5 + kept.length - 1) % kept.length];
    picture.spots ??= describe(picture.grey);
    const now = describe(grey);
    use(now.keys);
    use(now.codes);
    if (now.codes.rows < 20 || picture.spots.codes.rows < 20) return false;
    const matcher = use(new cv.BFMatcher(cv.NORM_HAMMING, false));
    const matches = use(new cv.DMatchVectorVector());
    matcher.knnMatch(picture.spots.codes, now.codes, matches, 2);
    const [from, to] = [[], []];
    for (let i = 0; i < matches.size(); i++) {
      const pair = matches.get(i);
      if (pair.size() === 2 && pair.get(0).distance < 0.75 * pair.get(1).distance) {
        const [a, b] = [picture.spots.keys.get(pair.get(0).queryIdx).pt, now.keys.get(pair.get(0).trainIdx).pt];
        from.push(a.x, a.y);
        to.push(b.x, b.y);
      }
      pair.delete();
    }
    const n = from.length / 2;
    if (n < 15) return false;
    const agree = use(new cv.Mat());
    const map = use(cv.findHomography(use(cv.matFromArray(n, 1, cv.CV_32FC2, from)),
      use(cv.matFromArray(n, 1, cv.CV_32FC2, to)), cv.RANSAC, 3, agree));
    const right = agree.data.reduce((sum, v) => sum + v, 0);
    if (map.rows !== 3 || right < 15 || right < n * 0.4) return false;

    surface = multiply([...map.data64F], picture.surface);
    if (usefulness(picture, surface, grey.cols, grey.rows) > 0.2) {
      addSpots(use, grey);
      // Only believe it when the pictures really line up.
      if (points.length >= FEWEST * 1.5 && lineUp(use, grey)) {
        missing = 0;
        return true;
      }
    }
    points = [];
    surface = null;
    return false;
  }

  // --------------------------------------------------------------- placing

  /** The board on a table with this way up, in the middle of the picture. */
  function lay(up, strength, picture) {
    const right = unit([1, 0, 0].map((v, i) => v - up[i] * up[0]));
    const towards = cross(right, up); // down the board, to the person
    const f = lensOf(picture, strength);
    const away = (f[0] * 8) / (0.8 * Math.min(picture.width, picture.height)); // fills 80% of it
    const origin = [0, 0, away].map((v, i) => v - 3 * right[i] - 3 * towards[i]);
    return [
      right[0], towards[0], origin[0], right[1], towards[1], origin[1], right[2], towards[2], origin[2]];
  }

  /**
   * Imagines the board on the table in the middle of the picture. `up` is the
   * way up as the camera sees it: x right, y down, z away from the camera.
   * `sensed` says whether that was measured, or is only a usual way to look.
   */
  function placeOnTable(use, grey, picture, up, sensed) {
    letGo();
    surface = [1, 0, 0, 0, 1, 0, 0, 0, 1];
    addSpots(use, grey);
    if (points.length < FEWEST * 1.5) {
      letGo();
      return;
    }
    kind = "table";
    keep(grey);
    const from = up[2] < -0.35 ? up : USUAL_UP;
    table = {
      first: from, up: from, shown: from,
      lens, shownLens: lens, spread: 90, picture: { ...picture, data: null },
      sensed: sensed && from === up,
      doubt: sensed && from === up ? SENSED : GUESSED, // of the first idea
      ideas: [], settled: sensed && from === up, learned: 0, turning: false,
    };
  }

  const USUAL_UP = unit([0, -0.5, -0.87]);
  const OTHER_STARTS = [USUAL_UP, [0, -0.9, -0.6], [0, -0.15, -1], [-0.6, -0.4, -0.8], [0.6, -0.4, -0.8], [0, 0.4, -0.9]]
    .map(unit);

  // --------------------------------------------------------- a drawn board

  const corners = () => [[0, 0], [size.cols, 0], [size.cols, size.rows], [0, size.rows]];

  /** Looks for a board without printed markers, and starts to follow it. */
  function startBoard(use, grey, papers, shape) {
    const found = paper.find(use, grey, { papers, shape });
    if (!found.surface || !found.sure) return;
    letGo();
    surface = found.surface;
    size = { rows: found.rows, cols: found.cols };
    addSpots(use, grey);
    if (points.length < FEWEST * 1.5) {
      letGo();
      return;
    }
    kind = "board";
    keep(grey);
  }

  /**
   * Cars move and hands come and go, so the kept pictures get old. When they
   * don't fit any more, the drawn lines say where the board is.
   */
  function renewBoard(use, grey) {
    const found = paper.adjust(use, grey, { surface, ...size });
    if (!found?.sure) return;
    // Only a small correction can be right.
    const off = Math.max(...corners().map((corner) => {
      const [a, b] = [project(surface, corner), project(found.surface, corner)];
      return Math.hypot(a[0] - b[0], a[1] - b[1]);
    }));
    if (off > grey.cols * 0.05) return;
    surface = found.surface;
    const home = invert(surface);
    points = points.map((point) => ({ ...point, on: project(home, point.at) }));
    dropKept();
    keep(grey);
  }

  // ---------------------------------------------------- how the table lies

  // A square on the table must look like a real square, turned in space, from
  // every side. With the wrong way up or the wrong lens that doesn't work out,
  // so the best answer is the one where it works out in all views.

  /** How badly the squares are off: two numbers for each view. */
  function misfit(maps, board) {
    return maps.flatMap((map) => {
      const m = board ? multiply(map, board) : map;
      const a = [m[0], m[3], m[6]];
      const b = [m[1], m[4], m[7]];
      const [aa, bb] = [a, b].map((v) => v[0] ** 2 + v[1] ** 2 + v[2] ** 2);
      const ab = a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      return [(aa - bb) / (aa + bb), (2 * ab) / (aa + bb)];
    });
  }

  const between = (a, b) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2])));

  // Turns `up` a little, sideways and forwards.
  function lean(up, sideways, forwards) {
    const right = unit([1, 0, 0].map((v, i) => v - up[i] * up[0]));
    const towards = cross(right, up);
    return unit(up.map((v, i) => v + right[i] * sideways + towards[i] * forwards));
  }

  /**
   * Improves a guess { up, lens } step by step (Gauss-Newton). `up` is null on
   * a board, where only the lens is unknown.
   */
  function improve(guess, picture) {
    const NOISE = 0.012; // how far a good answer is still off
    const errors = ({ up, lens: strength }) => {
      const k = lensOf(picture, strength);
      const back = invert(k);
      const maps = views.map((view) => (up ? multiply(multiply(back, view), k) : multiply(back, view)));
      const list = misfit(maps, up && lay(up, strength, picture))
        .map((e) => (Math.abs(e) > 0.1 ? Math.sign(e) * Math.sqrt(0.1 * Math.abs(e)) : e));
      // What we believed before the first picture, as a weak pull.
      list.push((NOISE * Math.log(strength / USUAL_LENS)) / 0.1);
      // A sensor is about right or totally wrong, so being far off costs
      // hardly more than being a bit off.
      if (up) list.push(NOISE * Math.sqrt(Math.log(1 + (between(up, table.first) / table.doubt) ** 2)));
      return list;
    };
    const change = ({ up, lens: strength }, d) => (up
      ? { up: lean(up, d[1], d[2]), lens: strength * Math.exp(d[0]) }
      : { up: null, lens: strength * Math.exp(d[0]) });
    const size = guess.up ? 3 : 1;
    const total = (list) => list.reduce((sum, e) => sum + e * e, 0);

    let now = guess;
    let list = errors(now);
    let cost = total(list);
    let damping = 1e-3;
    let normal = null;
    for (let round = 0; round < 12; round++) {
      const slopes = Array.from({ length: size }, (_, i) => {
        const d = [0, 0, 0];
        d[i] = 1e-4;
        const moved = errors(change(now, d));
        return moved.map((e, j) => (e - list[j]) / 1e-4);
      });
      normal = slopes.map((a) => slopes.map((b) => a.reduce((sum, v, j) => sum + v * b[j], 0)));
      const pull = slopes.map((a) => -a.reduce((sum, v, j) => sum + v * list[j], 0));
      const step = solveSmall(normal.map((row, i) => row.map((v, j) => (i === j ? v * (1 + damping) + 1e-9 : v))), pull);
      if (!step) break;
      const length_ = length(step);
      const next = change(now, step.map((v) => v * Math.min(1, 0.5 / length_)));
      const nextList = errors(next);
      const nextCost = total(nextList);
      const fine = nextCost < cost && next.lens > (guess.up ? 0.55 : 0.68) && next.lens < (guess.up ? 1.6 : 0.95) && (!next.up || next.up[2] < -0.2);
      if (fine) {
        const small = cost - nextCost < cost * 1e-4;
        [now, list, cost] = [next, nextList, nextCost];
        damping = Math.max(1e-6, damping / 5);
        if (small) break;
      } else {
        damping *= 8;
        if (damping > 1e5) break;
      }
    }
    // How sure the way up is, in degrees, from how sharp the minimum is.
    let spread = 90;
    if (guess.up && normal) {
      const noise = Math.max(NOISE, Math.sqrt(cost / list.length));
      const parts = [1, 2].map((i) => solveSmall(normal, [0, 1, 2].map((j) => (i === j ? 1 : 0)))?.[i] ?? Infinity);
      spread = Math.min(90, (noise * Math.sqrt(Math.max(...parts)) * 180) / Math.PI);
    }
    return { ...now, cost, spread };
  }

  /** Solves a small set of equations, or returns null. */
  function solveSmall(matrix, right) {
    const n = right.length;
    const rows = matrix.map((row, i) => [...row, right[i]]);
    for (let col = 0; col < n; col++) {
      let pivot = col;
      for (let row = col + 1; row < n; row++) {
        if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
      }
      if (Math.abs(rows[pivot][col]) < 1e-14) return null;
      [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
      for (let row = 0; row < n; row++) {
        if (row === col) continue;
        const factor = rows[row][col] / rows[col][col];
        for (let k = col; k <= n; k++) rows[row][k] -= factor * rows[col][k];
      }
    }
    return rows.map((row, i) => row[n] / row[i]);
  }

  /** Keeps this view if it is from a new side, and then thinks again. */
  function learn(picture) {
    // Hand-drawn squares aren't square enough to learn anything from.
    if (kind === "board") return;
    // Four spots that are spread over the board, to compare views with.
    const spots = kind === "markers" ? corners()
      : [[0.2, 0.2], [0.8, 0.2], [0.8, 0.8], [0.2, 0.8]].map(([x, y]) => [x * picture.width, y * picture.height]);
    const shape = (view) => spots.map((spot) => project(view, spot));
    const now = shape(surface);
    // Shifting the picture alone teaches nothing, so ignore that part.
    const middle = (list) => [0, 1].map((k) => list.reduce((sum, p) => sum + p[k], 0) / 4);
    const apart = (list) => {
      const [m, o] = [middle(now), middle(list)];
      return Math.max(...now.map((p, i) =>
        Math.hypot(p[0] - m[0] - list[i][0] + o[0], p[1] - m[1] - list[i][1] + o[1])));
    };
    if (table && (table.learned > ENOUGH || picture.width !== table.picture.width)) return;
    if (views.length > 0 && Math.min(...views.map((view) => apart(shape(view)))) < picture.width * 0.025) return;
    views.push(surface);
    if (views.length > MOST_VIEWS) views.splice(1 + Math.floor((count * 7) % (MOST_VIEWS - 1)), 1);
    if (views.length < 3) return;

    if (kind === "markers") {
      lens = improve({ up: null, lens }, picture).lens;
      return;
    }
    // Start from several sides, a few at a time, so it can't get stuck on a
    // wrong one.
    const starts = [table.up];
    if (table.settled) table.learned++;
    if (!table.settled || table.learned < 12) {
      const turn = 2 * (views.length % 3);
      starts.push(table.first, OTHER_STARTS[turn], OTHER_STARTS[turn + 1]);
    }
    const best = starts.map((up) => improve({ up, lens: table.lens }, picture))
      .reduce((a, b) => (b.cost < a.cost * 0.98 ? b : a));
    table.up = best.up;
    table.lens = best.lens;
    // Only as sure as the last few ideas agree.
    table.ideas = [...table.ideas.slice(1 - IDEAS), best.up];
    // A motion sensor is either right or totally wrong. So when the pictures
    // roughly say the same, it can be trusted more.
    if (table.doubt === SENSED && best.spread < 12 && between(best.up, table.first) < 0.12) table.doubt = TRUSTED;
    const doubt = table.ideas.length < (table.doubt === TRUSTED ? 2 : IDEAS) ? 90
      : (Math.max(...table.ideas.map((up) => between(up, best.up))) * 180) / Math.PI;
    table.spread = Math.max(best.spread, doubt);
    if (table.spread < (table.doubt === TRUSTED ? 5 : 3)) table.settled = true;
  }

  /**
   * What to believe. A motion sensor knows which way is up, and real tables
   * are level, so the pictures may only correct it a little. When they say
   * something very different, they are wrong: on a real iPad they once were
   * by 50 degrees.
   */
  function believed() {
    if (!table.sensed) return { up: table.up, lens: table.lens };
    const off = between(table.first, table.up);
    if (off > 0.2) return { up: table.first, lens: USUAL_LENS };
    const part = Math.min(1, 0.052 / Math.max(off, 1e-6)); // at most 3 degrees
    // On real phones the pictures say a lens that is too short, so far for an
    // unknown reason. The usual one is closer.
    return { up: unit(table.first.map((v, i) => v + (table.up[i] - v) * part)), lens: USUAL_LENS };
  }

  /**
   * Lets the drawn board turn to what was learned. Quickly at first. Once the
   * angle is settled the board must lie still, so then it only turns when it is
   * clearly off, and so slowly that nobody sees it.
   */
  function turn() {
    const { up, lens: strength } = believed();
    const off = (between(table.shown, up) * 180) / Math.PI;
    if (table.settled) {
      if (!table.calm && off < 0.5) table.calm = true;
      if (off > 3) table.turning = true;
      if (off < 1) table.turning = false;
      if (table.calm && !table.turning) return;
    }
    const part = table.calm ? 0.015 : 0.25;
    table.shown = unit(table.shown.map((v, i) => v + (up[i] - v) * part));
    table.shownLens += (strength - table.shownLens) * part;
  }

  // ---------------------------------------------------------------- drawing

  /**
   * A 3 x 4 matrix from (x, y, height, 1) to parts of the picture. The surface
   * itself is exact, only the height uses the lens. The third row is the
   * distance from the camera, in squares.
   */
  function solidView(picture) {
    let k = lensOf(picture);
    let map = surface;
    if (table) {
      turn();
      k = lensOf(picture, table.shownLens);
      map = multiply(surface, multiply(k, lay(table.shown, table.shownLens, table.picture)));
    }
    const [f, , cx, , , cy] = k;
    const m = multiply(invert(k), map);
    let a = [m[0], m[3], m[6]];
    let b = [m[1], m[4], m[7]];
    let c = [m[2], m[5], m[8]];
    let scale = 2 / (length(a) + length(b));
    if (c[2] < 0) scale = -scale;
    [a, b, c] = [a, b, c].map((v) => v.map((n) => n * scale));
    const up = unit(cross(a, b)).map((v) => -v);
    const column = ([x, y, z]) =>
      [(f * x + cx * z) / picture.width, (f * y + cy * z) / picture.height, z];
    const columns = [a, b, up, c].map(column);
    return [0, 1, 2].flatMap((row) => columns.map((col) => col[row]));
  }

  return {
    forget,

    /**
     * For the test results: how the table looked from several sides, as plain
     * numbers, to find out why the lens comes out too short. Every view is a
     * homography from the first picture, in parts of its longer side.
     */
    report() {
      if (!table) return null;
      const size = table.picture.longSide;
      const some = views.filter((_, i) => i % Math.ceil(views.length / 8) === 0);
      return some.map((view) => {
        const m = multiply(multiply([1 / size, 0, 0, 0, 1 / size, 0, 0, 0, 1], view), [size, 0, 0, 0, size, 0, 0, 0, 1]);
        return m.slice(0, 8).map((v) => Math.round((v / m[8]) * 1e4) / 1e4);
      });
    },

    /**
     * picture: { data, width, height, longSide }, 4 bytes per pixel
     * options: { markers, up, sensed, board, papers, shape }
     *   markers  where they are on the board, or null to ignore markers
     *   board    also look for a board without markers, see paper.js
     *   papers   what is known about its corner papers, or null
     *   shape    { rows, cols } of the board, or null for any
     *   up       place the board on the table now, see placeOnTable
     *
     * Returns { view, kind, rows, cols, missing, points, lens, settled, spread, corrected, used }
     *   view       null when nothing is followed
     *   missing    whether it is looking for a table that it lost
     *   settled    whether it knows how the table lies
     *   spread     how sure it is about that, in degrees: small is sure
     *   corrected  how far off the pictures say the first idea was, in degrees
     *   used       how much of that was believed, in degrees
     */
    step(picture, { markers = null, up = null, sensed = true, board = false, papers = null, shape = null } = {}) {
      return tidily((use) => {
        const colour = use(new cv.Mat(picture.height, picture.width, cv.CV_8UC4));
        colour.data.set(picture.data);
        const grey = new cv.Mat();
        cv.cvtColor(colour, grey, cv.COLOR_RGBA2GRAY);
        if (before && (before.cols !== grey.cols || before.rows !== grey.rows)) {
          // Turned sideways.
          before.delete();
          before = null;
          if (surface) lose();
        }

        follow(use, grey);
        const due = count % FIND_MARKERS_EVERY === 0 || (kind === "markers" && points.length < 12);
        if (shape && kind === null) size = { rows: shape.rows, cols: shape.cols };
        const seen = markers && (kind === null || kind === "markers") && due &&
          useMarkers(findMarkers(use, grey, markers), markers);

        if (board && kind === null && count % FIND_BOARD_EVERY === 0) startBoard(use, grey, papers, shape);
        else if (up && kind !== "markers") {
          placeOnTable(use, grey, picture, up, sensed);
        } else if (missing) {
          // A drawn board may also be found afresh, when the cars have moved
          // too much to know it again.
          if (missing++ % 2 === 1) search(use, grey);
          else if (kind === "board" && missing % 6 === 0) startBoard(use, grey, papers, shape);
        } else if (kind) {
          const next = fit(use);
          if (next) surface = next;
          else lose();
          if (kind === "markers" && seen && points.filter((p) => p.fixed).length >= 11) addCrossings(grey);
          // The slow jobs take turns, so no single picture takes long.
          const own = kind === "table" || kind === "board";
          if (own && !missing && count % LINE_UP_EVERY === 1) {
            adrift = lineUp(use, grey) ? 0 : adrift + 1;
            if (kind === "board" && adrift >= 3) renewBoard(use, grey);
          }
          if (own && !missing && (count % REFILL_EVERY === 3 || points.length < MOST / 2)) addSpots(use, grey);
          if (surface && count % 3 === 2) learn(picture);
        }

        before?.delete();
        before = grey;
        count++;
        return {
          view: surface && solidView(picture), kind, ...size, missing: missing > 0, points: points.length,
          lens: table?.lens ?? lens,
          settled: table?.settled ?? true,
          spread: table?.spread ?? 0,
          corrected: table ? (between(table.first, table.up) * 180) / Math.PI : 0,
          used: table ? (between(table.first, table.shown) * 180) / Math.PI : 0,
        };
      });
    },
  };
}
