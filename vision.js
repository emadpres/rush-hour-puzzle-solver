// Finds the board in a picture. Runs inside vision-worker.js, and in Node for
// the tests. This is a classic script, not a module, because OpenCV.js can
// only be loaded into a classic worker.
//
// Pictures are { data, width, height } with 4 bytes per pixel, like ImageData.
// `markers` says where the markers are on the board, see geometry.js.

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
  function locate(use, found, markers, picture) {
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
    const angle = Math.atan2(Math.abs(z), Math.hypot(x - 3, y - 3)) * 180 / Math.PI;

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
   * is, whatever the light: about 1 is crisp, below 0.6 is blurred.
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
      const copy = use(part.clone());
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

  return {
    /** For tracker.js: markers in a grey picture, id -> 4 corners in pixels. */
    findMarkers: (use, grey, markers) => findMarkers(use, grey, exact, markers),

    /**
     * A quick look at a small live picture:
     * { found, grid, angle, crisp }  positions are parts of the picture, 0 to 1
     * `grid` and `angle` are null with fewer than 2 markers.
     */
    look(picture, markers) {
      return tidily((use) => {
        const { grey } = greyOf(use, picture);
        const found = findMarkers(use, grey, quick, markers);
        const part = ([x, y]) => [x / picture.width, y / picture.height];
        const place = Object.keys(found).length >= 2
          ? locate(use, found, markers, picture) : null;
        return {
          found: Object.fromEntries(Object.entries(found).map(([id, c]) => [id, c.map(part)])),
          grid: place && [[0, 0], [6, 0], [6, 6], [0, 6]].map((c) => part(project(place.surface, c))),
          angle: place && Math.round(place.angle * 10) / 10,
          crisp: Math.round(crispness(use, grey, found) * 100) / 100,
        };
      });
    },

    /**
     * Turns the final photo into a square picture seen from straight above, at
     * the height of the car roofs. Returns null if fewer than 3 markers show.
     * `height` is the car height in squares, `size` the result in pixels.
     */
    flatten(picture, markers, { height = 0, size = 600 } = {}) {
      return tidily((use) => {
        const { colour, grey } = greyOf(use, picture);
        const found = findMarkers(use, grey, exact, markers);
        if (Object.keys(found).length < 3) return null;
        const place = locate(use, found, markers, picture);
        if (!place) return null;
        // From result pixels to board squares to photo pixels.
        const scale = 6 / size;
        const map = multiply(place.at(height), [scale, 0, 0, 0, scale, 0, 0, 0, 1]);
        const matrix = use(cv.matFromArray(3, 3, cv.CV_64F, map));
        const flat = use(new cv.Mat());
        cv.warpPerspective(colour, flat, matrix, new cv.Size(size, size),
          cv.INTER_LINEAR | cv.WARP_INVERSE_MAP);
        return {
          data: new Uint8ClampedArray(flat.data), width: size, height: size,
          angle: Math.round(place.angle * 10) / 10,
        };
      });
    },
  };
}
