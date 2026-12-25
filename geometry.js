// Plane geometry for the camera. No browser features here.
//
// A homography maps points of one flat surface to another view of it, for
// example board squares to pixels in a photo. It is kept as 9 numbers, row by
// row.
//
// Board positions are measured in squares from the top-left corner of the
// grid: x to the right, y down. Marker corners go clockwise from the
// marker's own top left.

/** Where the markers are on the printed board, 6 x 6: id -> 4 corners. */
export const PRINTED_MARKERS = Object.fromEntries(
  [[-0.875, -0.875], [6.125, -0.875], [6.125, 6.125], [-0.875, 6.125]].map(([x, y], id) =>
    [id, [[x, y], [x + 0.75, y], [x + 0.75, y + 0.75], [x, y + 0.75]]]));

export const cornersOf = ({ rows, cols }) => [[0, 0], [cols, 0], [cols, rows], [0, rows]];

/** The homography that takes 4 points to 4 other points, or null. */
export function fourPoints(from, to) {
  const rows = [];
  for (let i = 0; i < 4; i++) {
    const [x, y] = from[i];
    const [u, v] = to[i];
    rows.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
    rows.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
  }
  // Gaussian elimination, always using the largest number as the pivot.
  for (let col = 0; col < 8; col++) {
    let pivot = col;
    for (let row = col + 1; row < 8; row++) {
      if (Math.abs(rows[row][col]) > Math.abs(rows[pivot][col])) pivot = row;
    }
    if (Math.abs(rows[pivot][col]) < 1e-9) return null;
    [rows[col], rows[pivot]] = [rows[pivot], rows[col]];
    for (let row = 0; row < 8; row++) {
      if (row === col) continue;
      const factor = rows[row][col] / rows[col][col];
      for (let k = col; k < 9; k++) rows[row][k] -= factor * rows[col][k];
    }
  }
  return [...rows.map((row, i) => row[8] / row[i]), 1];
}

export function apply(h, [x, y]) {
  const w = h[6] * x + h[7] * y + h[8];
  return [(h[0] * x + h[1] * y + h[2]) / w, (h[3] * x + h[4] * y + h[5]) / w];
}

/** True when the 4 points go round clockwise without a dent. */
export function isConvex(points) {
  return points.every((a, i) => {
    const b = points[(i + 1) % 4];
    const c = points[(i + 2) % 4];
    return (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0]) > 0;
  });
}

/**
 * Works out where the markers are on a board of any kind, from one photo.
 * `grid` is where the 4 corners of the grid are in the photo, `markers` is
 * id -> 4 corners in the same photo, and `shape` is { rows, cols }.
 */
export function measureMarkers(grid, markers, shape) {
  const toBoard = isConvex(grid) && fourPoints(grid, cornersOf(shape));
  if (!toBoard) return null;
  return Object.fromEntries(Object.entries(markers).map(([id, corners]) =>
    [id, corners.map((corner) => apply(toBoard, corner).map((v) => Math.round(v * 1000) / 1000))]));
}

/** What was saved about hand-made corners. Older versions only knew 6 x 6. */
export const toPapers = (saved) =>
  (Array.isArray(saved) ? { corners: saved, rows: 6, cols: 6 } : saved ?? null);
