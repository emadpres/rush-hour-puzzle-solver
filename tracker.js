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
// without a board the same 6 x 6 grid is simply imagined there.

/* exported createTracker */
function createTracker(cv, findMarkers) {
  const MOST = 90; // points to follow
  const FEWEST = 10; // fewer than this is lost
  const CELLS = [7, 9]; // points are spread over this many parts of the picture
  const FIND_MARKERS_EVERY = 10; // pictures
  const REFILL_EVERY = 12;

  let before = null; // the last picture, in grey
  let points = []; // { on: [x, y] on the surface, at: [x, y] in the picture, fixed }
  let surface = null; // homography from the surface to the picture
  let kind = null; // "markers" or "table"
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

  // The lens is not known. 0.8 of the longer side fits a typical phone.
  const lensOf = (picture) => {
    const f = 0.8 * (picture.longSide ?? Math.max(picture.width, picture.height));
    return [f, 0, picture.width / 2, 0, f, picture.height / 2, 0, 0, 1];
  };

  function forget() {
    before?.delete();
    before = null;
    points = [];
    surface = null;
    kind = null;
    count = 0;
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
    const kept = points.filter((_, i) => agree.data[i]);
    const needed = kind === "markers" ? 7 : FEWEST;
    if (kept.length < needed || kept.length < n * 0.35) return null;
    points = kept;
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
    for (let x = 0; x <= 6; x++) {
      for (let y = 0; y <= 6; y++) {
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

  // --------------------------------------------------------------- placing

  /**
   * Imagines the board on the table in the middle of the picture. `up` is the
   * way up as the camera sees it: x right, y down, z away from the camera.
   */
  function placeOnTable(use, grey, picture, up) {
    const lens = lensOf(picture);
    // Too flat a view would put the board far away.
    if (up[2] > -0.35) return false;
    const right = unit([1, 0, 0].map((v, i) => v - up[i] * up[0]));
    const towards = cross(right, up); // down the board, to the person
    const away = (lens[0] * 8) / (0.8 * picture.width); // the board fills 80% of the width
    const origin = [0, 0, away].map((v, i) => v - 3 * right[i] - 3 * towards[i]);
    surface = multiply(lens, [
      right[0], towards[0], origin[0], right[1], towards[1], origin[1], right[2], towards[2], origin[2]]);
    points = [];
    kind = "table";
    addSpots(use, grey);
    if (points.length < FEWEST * 1.5) {
      surface = null;
      kind = null;
      points = [];
      return false;
    }
    return true;
  }

  /**
   * A 3 x 4 matrix from (x, y, height, 1) to parts of the picture. The surface
   * itself is exact, only the height uses the guessed lens. The third row is
   * the distance from the camera, in squares.
   */
  function solidView(picture) {
    const lens = lensOf(picture);
    const [f, , cx, , , cy] = lens;
    const m = multiply(invert(lens), surface);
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
     * picture: { data, width, height, longSide }, 4 bytes per pixel
     * options: { markers, up }
     *   markers  where they are on the board, or null to ignore markers
     *   up       place the board on the table now, see placeOnTable
     *
     * Returns { view, kind, points }. `view` is null when nothing is followed.
     */
    step(picture, { markers = null, up = null } = {}) {
      return tidily((use) => {
        const colour = use(new cv.Mat(picture.height, picture.width, cv.CV_8UC4));
        colour.data.set(picture.data);
        const grey = new cv.Mat();
        cv.cvtColor(colour, grey, cv.COLOR_RGBA2GRAY);
        if (before && (before.cols !== grey.cols || before.rows !== grey.rows)) forget();

        follow(use, grey);
        const due = count % FIND_MARKERS_EVERY === 0 || (kind === "markers" && points.length < 12);
        const seen = markers && kind !== "table" && due &&
          useMarkers(findMarkers(use, grey, markers), markers);

        if (up && kind !== "markers") {
          placeOnTable(use, grey, picture, up);
        } else if (kind) {
          const next = fit(use);
          if (next) surface = next;
          else {
            surface = null;
            kind = null;
            points = [];
          }
          if (kind === "markers" && seen && points.filter((p) => p.fixed).length >= 11) addCrossings(grey);
          if (kind === "table" && (count % REFILL_EVERY === 0 || points.length < MOST / 2)) addSpots(use, grey);
        }

        before?.delete();
        before = grey;
        count++;
        return { view: surface && solidView(picture), kind, points: points.length };
      });
    },
  };
}
