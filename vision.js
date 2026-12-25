// Finds the board in a picture. Runs inside vision-worker.js, and in Node for
// the tests. This is a classic script, not a module, because OpenCV.js can
// only be loaded into a classic worker.
//
// Pictures are { data, width, height } with 4 bytes per pixel, like ImageData.
// `markers` says where the markers are on the board, see geometry.js.

/* global createPaper */
/* exported createVision */
function createVision(cv) {
  const dictionary = cv.getPredefinedDictionary(cv.DICT_4X4_50);
  const refine = new cv.aruco_RefineParameters(10, 3, true);
  const detectorFor = (exact) => {
    const parameters = new cv.aruco_DetectorParameters();
    // Corners between pixels: slower, so only for the final photo.
    if (exact) parameters.cornerRefinementMethod = 1;
    return new cv.aruco_ArucoDetector(dictionary, parameters, refine);
  };
  const quick = detectorFor(false);
  const exact = detectorFor(true);

  const SIX = { rows: 6, cols: 6 }; // the printed board

  // OpenCV objects are not cleaned up by JavaScript. Everything made with
  // `use` inside `tidily` is deleted at the end, also after an error.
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

  function greyOf(use, picture) {
    const colour = use(new cv.Mat(picture.height, picture.width, cv.CV_8UC4));
    colour.data.set(picture.data);
    const grey = use(new cv.Mat());
    cv.cvtColor(colour, grey, cv.COLOR_RGBA2GRAY);
    return { colour, grey };
  }

  /** id -> 4 corners in pixels, only for markers that belong to the board. */
  function findMarkers(use, grey, detector, markers) {
    const corners = use(new cv.MatVector());
    const ids = use(new cv.Mat());
    detector.detectMarkers(grey, corners, ids);
    const found = {};
    // OpenCV 5 returns the ids as one row, so count the numbers, not the rows.
    for (let i = 0; i < corners.size(); i++) {
      const id = ids.data32S[i];
      if (!(id in markers) || id in found) continue;
      const mat = use(corners.get(i));
      const c = mat.data32F;
      found[id] = [[c[0], c[1]], [c[2], c[3]], [c[4], c[5]], [c[6], c[7]]];
    }
    return found;
  }

  /**
   * Where the board and the camera are, from the markers found:
   * {
   *   surface  homography from board squares to pixels, at the board's surface
   *   at(h)    the same for a plane h squares above the board
   *   angle    how steeply the camera looks down: 90 is straight above
   * }
   */
  function locate(use, found, markers, picture, { rows, cols } = SIX) {
    const board = [];
    const pixels = [];
    for (const id of Object.keys(found)) {
      for (let i = 0; i < 4; i++) {
        board.push(markers[id][i]);
        pixels.push(found[id][i]);
      }
    }
    const count = board.length;
    const to = use(cv.matFromArray(count, 1, cv.CV_32FC2, pixels.flat()));
    const from = use(cv.matFromArray(count, 1, cv.CV_32FC2, board.flat()));
    const flat = use(cv.findHomography(from, to));
    if (flat.rows !== 3) return null;
    const surface = [...flat.data64F];

    // The lens is not known. A typical phone is close enough: being 30% off
    // changes the angle by about 3 degrees.
    const focal = 0.8 * (picture.longSide ?? Math.max(picture.width, picture.height));
    const cx = picture.width / 2;
    const cy = picture.height / 2;
    const camera = use(cv.matFromArray(3, 3, cv.CV_64F, [focal, 0, cx, 0, focal, cy, 0, 0, 1]));
    const lens = use(new cv.Mat());
    const turn = use(new cv.Mat());
    const shift = use(new cv.Mat());
    const solid = use(cv.matFromArray(count, 1, cv.CV_32FC3, board.flatMap(([x, y]) => [x, y, 0])));
    if (!cv.solvePnP(solid, to, camera, lens, turn, shift)) return null;
    const rotation = use(new cv.Mat());
    cv.Rodrigues(turn, rotation);
    const r = [...rotation.data64F];
    const t = [...shift.data64F];

    // The camera's position on the board: minus R transposed times t.
    const [x, y, z] = [0, 1, 2].map((i) => -(r[i] * t[0] + r[i + 3] * t[1] + r[i + 6] * t[2]));
    const angle = Math.atan2(Math.abs(z), Math.hypot(x - cols / 2, y - rows / 2)) * 180 / Math.PI;

    // "Up" is towards the camera, whichever way OpenCV counts it.
    const up = Math.sign(z);
    const plane = (h) => {
      const column = [0, 1, 2].map((i) => r[i * 3 + 2] * h * up + t[i]);
      const p = [0, 1, 2].flatMap((i) => [r[i * 3], r[i * 3 + 1], column[i]]);
      return [
        focal * p[0] + cx * p[6], focal * p[1] + cx * p[7], focal * p[2] + cx * p[8],
        focal * p[3] + cy * p[6], focal * p[4] + cy * p[7], focal * p[5] + cy * p[8],
        p[6], p[7], p[8],
      ];
    };
    // The surface itself is known exactly. Only the step up to the roofs uses
    // the guessed lens, so a wrong guess matters little.
    const at = (h) => (h === 0 ? surface
      : multiply(surface, multiply(invert(plane(0)), plane(h))));
    return { surface, at, angle };
  }

  const multiply = (a, b) => a.map((_, i) => {
    const row = Math.floor(i / 3) * 3;
    const col = i % 3;
    return a[row] * b[col] + a[row + 1] * b[col + 3] + a[row + 2] * b[col + 6];
  });

  function invert([a, b, c, d, e, f, g, h, i]) {
    const A = e * i - f * h;
    const B = f * g - d * i;
    const C = d * h - e * g;
    const det = a * A + b * B + c * C;
    return [A, c * h - b * i, b * f - c * e, B, a * i - c * g, c * d - a * f, C, b * g - a * h, a * e - b * d]
      .map((v) => v / det);
  }

  const project = (m, [x, y]) => {
    const w = m[6] * x + m[7] * y + m[8];
    return [(m[0] * x + m[1] * y + m[2]) / w, (m[3] * x + m[4] * y + m[5]) / w];
  };

  /**
   * How crisp the markers are. Their edges go from black to white, so the
   * strongest edge compared with that contrast says how blurred the picture
   * is, whatever the light: about 1 is crisp, below 0.45 is blurred.
   */
  function crispness(use, grey, found) {
    const values = Object.values(found).map((corners) => {
      const xs = corners.map((c) => c[0]);
      const ys = corners.map((c) => c[1]);
      const x = Math.max(1, Math.floor(Math.min(...xs)) - 2);
      const y = Math.max(1, Math.floor(Math.min(...ys)) - 2);
      const right = Math.min(grey.cols - 2, Math.ceil(Math.max(...xs)) + 2);
      const bottom = Math.min(grey.rows - 2, Math.ceil(Math.max(...ys)) + 2);
      if (right - x < 8 || bottom - y < 8) return 0;
      const part = use(grey.roi(new cv.Rect(x, y, right - x, bottom - y)));
      // Not clone(): in OpenCV 5 that's the same picture again, not a copy.
      const copy = use(new cv.Mat());
      part.copyTo(copy);
      const d = copy.data;
      const w = copy.cols;
      const steps = [];
      let low = 255;
      let high = 0;
      for (let row = 1; row < copy.rows - 1; row++) {
        for (let col = 1; col < w - 1; col++) {
          const i = row * w + col;
          if (d[i] < low) low = d[i];
          if (d[i] > high) high = d[i];
          steps.push(Math.max(Math.abs(d[i + 1] - d[i - 1]), Math.abs(d[i + w] - d[i - w])));
        }
      }
      if (high - low < 30) return 0;
      steps.sort((a, b) => b - a);
      return steps[Math.floor(steps.length * 0.04)] / (high - low);
    });
    return values.length ? values.reduce((a, b) => a + b) / values.length : 0;
  }

  const cornersOf = ({ rows, cols }) => [[0, 0], [cols, 0], [cols, rows], [0, rows]];
  const paper = createPaper(cv, { multiply, invert, project });

  /**
   * A board without printed markers: hand-drawn, or with four papers around
   * it. The result is like locate(), plus what paper.js found.
   */
  function locateDrawn(use, grey, picture, options) {
    const drawn = paper.find(use, grey, options);
    if (!drawn.surface) return { drawn, place: null };
    const corners = cornersOf(drawn).map((c) => project(drawn.surface, c));
    return { drawn, corners, place: locate(use, { grid: corners }, { grid: cornersOf(drawn) }, picture, drawn) };
  }

  /** Squares around the four corners, to judge how crisp a drawn board is. */
  function patches(corners, { cols }) {
    const cell = Math.hypot(corners[1][0] - corners[0][0], corners[1][1] - corners[0][1]) / cols;
    const r = cell * 0.35;
    return Object.fromEntries(corners.map(([x, y], i) =>
      [i, [[x - r, y - r], [x + r, y - r], [x + r, y + r], [x - r, y + r]]]));
  }

  return {
    /** For tracker.js: markers in a grey picture, id -> 4 corners in pixels. */
    findMarkers: (use, grey, markers) => findMarkers(use, grey, exact, markers),
    paper,

    /**
     * What car-reader.js needs, from a picture where the board is known.
     * `board` is { surface, rows, cols }, with the homography from squares to
     * parts of the picture. `sign` is the one that came with the last answer.
     */
    read(picture, { surface, rows, cols }, sign = 0) {
      return tidily((use) => {
        const colour = use(new cv.Mat(picture.height, picture.width, cv.CV_8UC4));
        colour.data.set(picture.data);
        const pixels = surface.map((v, i) => (i < 3 ? v * picture.width : i < 6 ? v * picture.height : v));
        return paper.borders(use, colour, { surface: pixels, rows, cols }, { cell: 34, sign });
      });
    },

    /**
     * A quick look at a small live picture:
     * { found, grid, angle, crisp, drawn }  positions are parts of the
     * picture, 0 to 1. `grid` and `angle` are null with fewer than 2 markers.
     *
     * Without printed markers it looks for a drawn board, unless `papers` is
     * undefined. `papers` is null, or what is known about the papers, see
     * paper.js. `drawn` is then true, and `found` has the 4 grid corners, or
     * the few papers that were seen. `shape` is the size of a board with
     * printed markers, and `expect` what a drawn one probably has.
     */
    look(picture, markers, papers, shape = SIX, expect = SIX) {
      return tidily((use) => {
        const { grey } = greyOf(use, picture);
        const found = findMarkers(use, grey, quick, markers);
        const part = ([x, y]) => [x / picture.width, y / picture.height];
        if (papers !== undefined && Object.keys(found).length < 2) {
          const { drawn, corners, place } = locateDrawn(use, grey, picture, { papers, expect });
          if (place) {
            return {
              found: Object.fromEntries(corners.map((c, i) => [i, [part(c)]])),
              grid: corners.map(part), angle: Math.round(place.angle * 10) / 10, drawn: true,
              crisp: Math.round(crispness(use, grey, drawn.dice
                ? Object.fromEntries(drawn.dice.map((c, i) => [i, c])) : patches(corners, drawn)) * 100) / 100,
            };
          }
          if (drawn.seen.length) {
            return {
              found: Object.fromEntries(drawn.seen.map((c, i) => [`paper ${i}`, c.map(part)])),
              grid: null, angle: null, crisp: 0, drawn: true,
            };
          }
        }
        const place = Object.keys(found).length >= 2
          ? locate(use, found, markers, picture, shape) : null;
        return {
          found: Object.fromEntries(Object.entries(found).map(([id, c]) => [id, c.map(part)])),
          grid: place && cornersOf(shape).map((c) => part(project(place.surface, c))),
          angle: place && Math.round(place.angle * 10) / 10,
          crisp: Math.round(crispness(use, grey, found) * 100) / 100,
          drawn: false,
        };
      });
    },

    /**
     * Turns the final photo into a picture seen from straight above, at the
     * height of the car roofs. Returns null if it can't find the board.
     * `height` is the car height in squares, `cell` how many pixels a square
     * gets. `shape` is the size of a board with printed markers, or with
     * `grid`, and `expect` what a drawn one probably has.
     *
     * `grid` says where the 4 corners are, in parts of the picture, instead of
     * looking for them. `papers` is as in look(). A drawn board is taken at
     * the height of the paper, so its lines fit.
     *
     * The result also has what car-reader.js needs to find the cars, `rows`,
     * `cols` and `exit` (the row with the arrow, or null), `grid`, `sure`
     * (false when the corners are only a guess) and `dice` (the 4 papers, or
     * null), in parts of the picture.
     */
    flatten(picture, markers, { height = 0, cell = 100, papers, grid = null, shape = SIX, expect = SIX } = {}) {
      return tidily((use) => {
        const { colour, grey } = greyOf(use, picture);
        const part = ([x, y]) => [x / picture.width, y / picture.height];
        let place = null;
        let sure = true;
        let dice = null;
        let board = shape;
        const found = grid ? {} : findMarkers(use, grey, exact, markers);
        if (Object.keys(found).length >= 3) {
          place = locate(use, found, markers, picture, shape);
        } else if (grid || papers !== undefined) {
          height = 0;
          const seen = locateDrawn(use, grey, picture, { papers, expect, detail: 288 });
          dice = seen.drawn.dice;
          if (grid) {
            const corners = grid.map(([x, y]) => [x * picture.width, y * picture.height]);
            place = locate(use, { grid: corners }, { grid: cornersOf(shape) }, picture, shape);
            board = { ...shape, exit: place && paper.exitOf(use, grey, { ...shape, surface: place.surface }) };
          } else {
            sure = seen.drawn.sure;
            board = seen.drawn;
            place = seen.place;
          }
        }
        if (!place) return null;
        const { rows, cols, exit = null } = board;
        // From result pixels to board squares to photo pixels.
        const map = multiply(place.at(height), [1 / cell, 0, 0, 0, 1 / cell, 0, 0, 0, 1]);
        const matrix = use(cv.matFromArray(3, 3, cv.CV_64F, map));
        const flat = use(new cv.Mat());
        cv.warpPerspective(colour, flat, matrix, new cv.Size(cols * cell, rows * cell),
          cv.INTER_LINEAR | cv.WARP_INVERSE_MAP);
        return {
          data: new Uint8ClampedArray(flat.data), width: cols * cell, height: rows * cell, rows, cols, exit,
          angle: Math.round(place.angle * 10) / 10,
          grid: cornersOf(board).map((c) => part(project(place.surface, c))),
          sure, dice: dice && dice.map((corners) => corners.map(part)),
          ...paper.borders(use, colour, { surface: place.surface, rows, cols }),
        };
      });
    },
  };
}
