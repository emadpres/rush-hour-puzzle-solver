// "Match with camera": one photo of the empty board, then the person drags
// four handles onto the corners of the 6 x 6 grid. From that the app works out
// where the markers are, so it can use any board.

import { createScanner, toCanvas, SHAPE } from "./scanner.js";
import { PRINTED_MARKERS, GRID_CORNERS, fourPoints, apply, isConvex, measureMarkers } from "./geometry.js";

const LENS = 116; // size of the magnifying glass, in CSS pixels
const ZOOM = 3;

export function createMatcher({ done }) {
  const dialog = document.createElement("dialog");
  dialog.className = "match";
  dialog.setAttribute("aria-label", "Match with camera");
  dialog.innerHTML = `
    <div class="view"></div>
    <div class="sheet">
      <p class="say" role="status"></p>
      <p class="note"></p>
      <div class="actions">
        <button type="button" data-do="cancel">Cancel</button>
        <button type="button" data-do="main" class="main"></button>
      </div>
    </div>`;
  document.body.append(dialog);
  const view = dialog.querySelector(".view");
  const say = dialog.querySelector(".say");
  const note = dialog.querySelector(".note");
  const main = dialog.querySelector('[data-do="main"]');

  let scanner = null;
  let photo = null; // { width, height, grid, markers } in photo pixels

  function show(text, small, label, off) {
    say.textContent = text;
    note.textContent = small;
    main.textContent = label;
    main.disabled = off;
  }

  function scan() {
    photo = null;
    scanner = createScanner(view, {
      markers: () => PRINTED_MARKERS,
      guide: () => ({ strict: true }),
      height: () => 0,
      onAdvice: ({ text, canTake }) =>
        show(text, "Take all cars off the board and hold the phone straight above it.", "Take it now", !canTake),
      onPhoto: adjust,
      onProblem: (text) => show(text, "", "Try again", false),
    });
    scanner.start();
  }

  // ------------------------------------------------------- the four handles

  function adjust({ picture, view: seen }) {
    scanner = null;
    const { width, height } = picture;
    const pixels = ([x, y]) => [x * width, y * height];
    const guess = seen.grid?.map(pixels);
    const inside = guess?.every(([x, y]) => x > 0 && x < width && y > 0 && y < height);
    photo = {
      width, height,
      markers: Object.fromEntries(Object.entries(seen.found).map(([id, c]) => [id, c.map(pixels)])),
      grid: inside && isConvex(guess) ? guess
        : [[0.25, 0.25], [0.75, 0.25], [0.75, 0.75], [0.25, 0.75]].map(pixels),
    };
    view.innerHTML = `
      <div class="photo" style="--shape:${SHAPE}">
        <svg viewBox="0 0 ${width} ${height}" aria-hidden="true"><path></path></svg>
        ${["Top left", "Top right", "Bottom right", "Bottom left"].map((name, i) =>
          `<button type="button" class="handle" data-i="${i}" aria-label="${name} corner of the grid"></button>`).join("")}
        <canvas class="lens" width="${LENS * 2}" height="${LENS * 2}" hidden></canvas>
      </div>`;
    const frame = view.querySelector(".photo");
    const canvas = toCanvas(picture);
    canvas.className = "shot";
    frame.prepend(canvas);
    const path = frame.querySelector("path");
    const handles = [...frame.querySelectorAll(".handle")];
    const lens = frame.querySelector(".lens");

    function draw() {
      const map = isConvex(photo.grid) && fourPoints(GRID_CORNERS, photo.grid);
      const line = (a, b) => `M${apply(map, a).join(" ")}L${apply(map, b).join(" ")}`;
      path.setAttribute("d", map
        ? [0, 1, 2, 3, 4, 5, 6].map((i) => line([i, 0], [i, 6]) + line([0, i], [6, i])).join("") : "");
      handles.forEach((handle, i) => {
        handle.style.left = `${(photo.grid[i][0] / width) * 100}%`;
        handle.style.top = `${(photo.grid[i][1] / height) * 100}%`;
      });
      main.disabled = !map;
    }

    // The finger covers the corner, so show it enlarged on the other side.
    function magnify(i) {
      const [x, y] = photo.grid[i];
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
      photo.grid[i] = [Math.max(0, Math.min(width, x)), Math.max(0, Math.min(height, y))];
      draw();
    }

    handles.forEach((handle, i) => {
      let grip = null;
      handle.addEventListener("pointerdown", (event) => {
        event.preventDefault();
        handle.setPointerCapture(event.pointerId);
        grip = { x: event.clientX, y: event.clientY, at: photo.grid[i] };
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
        moveTo(i, photo.grid[i][0] + step[0], photo.grid[i][1] + step[1]);
      });
    });

    show("Drag the four dots onto the corners of the grid.",
      "The yellow lines should lie exactly on the squares of your board.", "Save", false);
    draw();
  }

  // ---------------------------------------------------------------- buttons

  function close() {
    scanner?.stop();
    scanner = null;
    dialog.close();
  }

  dialog.querySelector('[data-do="cancel"]').addEventListener("click", close);
  dialog.addEventListener("cancel", () => scanner?.stop());
  main.addEventListener("click", () => {
    if (photo) {
      const markers = measureMarkers(photo.grid, photo.markers);
      if (!markers) return;
      close();
      done(markers);
    } else if (scanner?.isOn()) {
      scanner.take();
    } else {
      scan();
    }
  });
  document.addEventListener("visibilitychange", () => {
    if (!dialog.open || !scanner) return;
    if (document.hidden) scanner.stop();
    else scanner.start();
  });

  return {
    open() {
      dialog.showModal();
      scan();
    },
  };
}
