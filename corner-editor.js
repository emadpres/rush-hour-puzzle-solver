// A photo with four handles to drag onto the corners of the grid. Used for
// boards the app can't find by itself.

import { cornersOf, fourPoints, apply, isConvex } from "./geometry.js";
import { changeShape } from "./grid.js";
import { createStepper } from "./stepper.js";
import { toCanvas, SHAPE } from "./scanner.js";

const LENS = 116; // size of the magnifying glass, in CSS pixels
const ZOOM = 3;
const NAMES = ["Top left", "Top right", "Bottom right", "Bottom left"];

/**
 * Fills `view`. `grid` is a first guess, 4 corners in parts of the picture
 * from 0 to 1, or null. `shape` is a first guess too, and `steppers` an
 * element where the person can change it. onChange(ok) says whether the
 * corners make sense. The result has grid(), the corners in parts of the
 * picture, and shape().
 */
export function createCornerEditor(view, { picture, grid = null, shape, steppers, onChange = () => {} }) {
  const { width, height } = picture;
  const usable = grid?.every(([x, y]) => x > 0 && x < 1 && y > 0 && y < 1) && isConvex(grid);
  const corners = (usable ? grid : [[0.2, 0.24], [0.8, 0.24], [0.8, 0.72], [0.2, 0.72]])
    .map(([x, y]) => [x * width, y * height]);

  view.innerHTML = `
    <div class="photo" style="--shape:${SHAPE}">
      <svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path></path><path class="exit-mark"></path></svg>
      ${NAMES.map((name, i) =>
        `<button type="button" class="handle" data-i="${i}" aria-label="${name} corner of the grid"></button>`).join("")}
      <canvas class="lens" width="${LENS * 2}" height="${LENS * 2}" hidden></canvas>
    </div>`;
  const frame = view.querySelector(".photo");
  const canvas = toCanvas(picture);
  canvas.className = "shot";
  frame.prepend(canvas);
  const [lines, exit] = frame.querySelectorAll("path");
  const handles = [...frame.querySelectorAll(".handle")];
  const lens = frame.querySelector(".lens");

  function draw() {
    const map = isConvex(corners) && fourPoints(cornersOf(shape), corners);
    const path = (...spots) => `M${spots.map((spot) => apply(map, spot).join(" ")).join("L")}`;
    const { rows, cols, exit: row } = shape;
    const list = (count, f) => Array.from({ length: count + 1 }, (_, i) => f(i)).join("");
    lines.setAttribute("d", map
      ? list(cols, (x) => path([x, 0], [x, rows])) + list(rows, (y) => path([0, y], [cols, y])) : "");
    // The way out, so nobody saves the board lying on its side.
    exit.setAttribute("d", map
      ? [0.2, 0.5].map((x) => path([cols + x, row + 0.2], [cols + x + 0.3, row + 0.5], [cols + x, row + 0.8])).join("") : "");
    handles.forEach((handle, i) => {
      handle.style.left = `${(corners[i][0] / width) * 100}%`;
      handle.style.top = `${(corners[i][1] / height) * 100}%`;
    });
    onChange(Boolean(map));
  }

  // The finger covers the corner, so show it enlarged on the other side.
  function magnify(i) {
    const [x, y] = corners[i];
    const context = lens.getContext("2d");
    const part = (LENS / ZOOM) * (width / frame.clientWidth);
    context.fillStyle = "#000";
    context.fillRect(0, 0, lens.width, lens.height);
    context.drawImage(canvas, x - part / 2, y - part / 2, part, part, 0, 0, lens.width, lens.height);
    context.strokeStyle = "#ffcf24";
    context.lineWidth = 3;
    context.beginPath();
    context.moveTo(LENS, 0);
    context.lineTo(LENS, LENS * 2);
    context.moveTo(0, LENS);
    context.lineTo(LENS * 2, LENS);
    context.stroke();
    lens.classList.toggle("right", x < width / 2);
    lens.hidden = false;
  }

  function moveTo(i, x, y) {
    corners[i] = [Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y))];
    draw();
  }

  // Otherwise a tap on a button right after a quick drag gets lost.
  frame.addEventListener("touchstart", (event) => event.preventDefault(), { passive: false });

  handles.forEach((handle, i) => {
    let grip = null;
    handle.addEventListener("pointerdown", (event) => {
      event.preventDefault();
      handle.setPointerCapture(event.pointerId);
      grip = { x: event.clientX, y: event.clientY, at: corners[i] };
      magnify(i);
    });
    handle.addEventListener("pointermove", (event) => {
      if (!grip) return;
      const scale = width / frame.clientWidth;
      moveTo(i, grip.at[0] + (event.clientX - grip.x) * scale, grip.at[1] + (event.clientY - grip.y) * scale);
      magnify(i);
    });
    const release = () => {
      grip = null;
      lens.hidden = true;
    };
    handle.addEventListener("pointerup", release);
    handle.addEventListener("pointercancel", release);
    handle.addEventListener("keydown", (event) => {
      const step = { ArrowLeft: [-2, 0], ArrowRight: [2, 0], ArrowUp: [0, -2], ArrowDown: [0, 2] }[event.key];
      if (!step) return;
      event.preventDefault();
      moveTo(i, corners[i][0] + step[0], corners[i][1] + step[1]);
    });
  });
  steppers.innerHTML = `
    <div class="stepper" data-key="rows"><span>Rows</span></div>
    <div class="stepper" data-key="cols"><span>Columns</span></div>`;
  for (const row of steppers.children) {
    const { key } = row.dataset;
    const show = createStepper(row, {
      name: row.textContent, text: () => shape[key],
      change(by) {
        shape = changeShape(shape, key, by);
        show();
        draw();
      },
    });
  }
  draw();
  return { grid: () => corners.map(([x, y]) => [x / width, y / height]), shape: () => shape };
}

/** The same in a dialog of its own. open() gives { grid, shape }, or null. */
export function createCornerDialog() {
  const dialog = document.createElement("dialog");
  dialog.className = "match corners";
  dialog.setAttribute("aria-label", "Corners of the board");
  dialog.innerHTML = `
    <div class="view"></div>
    <div class="sheet">
      <p class="say">Drag the four dots onto the corners of the grid.</p>
      <p class="note">The yellow lines should lie on your squares, and the arrows should be on the side with the exit.</p>
      <div class="sizes"></div>
      <div class="actions">
        <button type="button" data-do="cancel">Cancel</button>
        <button type="button" data-do="save" class="main">Use these</button>
      </div>
    </div>`;
  document.body.append(dialog);
  const save = dialog.querySelector('[data-do="save"]');
  let editor = null;
  let answer = null;

  function finish(result) {
    editor = null;
    dialog.querySelector(".view").innerHTML = ""; // lets go of the photo
    if (dialog.open) dialog.close();
    answer?.(result);
    answer = null;
  }
  save.addEventListener("click", () => finish({ grid: editor.grid(), shape: editor.shape() }));
  dialog.querySelector('[data-do="cancel"]').addEventListener("click", () => finish(null));
  dialog.addEventListener("close", () => finish(null));

  return {
    open(picture, grid, shape) {
      dialog.showModal();
      editor = createCornerEditor(dialog.querySelector(".view"), {
        picture, grid, shape, steppers: dialog.querySelector(".sizes"), onChange: (ok) => { save.disabled = !ok; },
      });
      return new Promise((resolve) => { answer = resolve; });
    },
  };
}
